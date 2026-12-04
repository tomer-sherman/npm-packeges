/*
 * Question scraper — DevTools console script (no libraries, no build step).
 *
 * HOW TO USE
 *   1. Open the exam page, answer the question you want (press Submit so the
 *      page shows the green/red marks and the explanation).
 *   2. Press F12 → Console tab.
 *   3. Paste this whole file and press Enter.
 *   4. A JSON file is downloaded automatically. The same data is also kept in
 *      `window.__lastScrape` and printed to the console.
 *
 * AFTER THE FIRST RUN you can re-run without pasting again:
 *   scrapeQuestions()                        // the question on screen (default)
 *   scrapeQuestions({ scope: "answered" })   // every question on the page that was already submitted
 *   scrapeQuestions({ scope: "all" })        // every question on the page (unanswered ones have no correct answer yet)
 *   scrapeQuestions({ embedImages: false })  // skip base64 image embedding (smaller file, needs internet to show images)
 *   scrapeQuestions({ download: false })     // just return the data, do not save a file
 *
 * WHAT YOU GET (one object per question, all linked by the question id):
 *   question   → text / html / images of the question stem
 *   answers[]  → letter, text, value, isCorrect, isSelected, highlight colors
 *   correctAnswer → letter + text + how it was detected (green mark or explanation text)
 *   userAnswer → what was picked and whether it was right
 *   explanation → html, text, paragraphs, "The correct answer is X", summary,
 *                 per-choice notes, learning objective, images[] (with base64
 *                 dataUrl when possible) and resources[] (animation/video/book links)
 */
(function () {
  "use strict";

  var DEFAULTS = {
    scope: "current",   // "current" | "answered" | "all"
    embedImages: true,  // try to inline every image as a base64 data URL
    download: true,     // save a .json file
    fileName: ""        // leave empty for an automatic name
  };

  // ------------------------------------------------------------ helpers ----

  function clean(s) {
    return String(s == null ? "" : s).replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
  }

  function pad(n) { return (n < 10 ? "0" : "") + n; }

  function stamp() {
    var d = new Date();
    return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + "-" + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds());
  }

  function absUrl(u) {
    if (!u) return null;
    try { return new URL(u, document.baseURI).href; } catch (e) { return u; }
  }

  function inlineColor(el, prop) {
    if (!el) return "";
    var v = (el.style && el.style[prop]) || "";
    if (!v && el.getAttribute) {
      // some browsers normalise the style attribute; read it raw as a fallback
      var raw = el.getAttribute("style") || "";
      var m = raw.match(new RegExp((prop === "backgroundColor" ? "background-color" : prop) + "\\s*:\\s*([^;]+)", "i"));
      if (m) v = m[1];
    }
    return clean(v).toLowerCase();
  }

  function computedColor(el, prop) {
    try { return clean(getComputedStyle(el)[prop]).toLowerCase(); } catch (e) { return ""; }
  }

  function isGreen(c) { return c === "green" || c === "rgb(0, 128, 0)" || c === "#008000" || c === "#00ff00" || c === "lime"; }
  function isRed(c) { return c === "red" || c === "rgb(255, 0, 0)" || c === "#ff0000"; }

  // "green" | "red" | null — reads inline style first, computed style second
  function highlightOf(el, prop) {
    if (!el) return null;
    var inline = inlineColor(el, prop);
    if (isGreen(inline)) return "green";
    if (isRed(inline)) return "red";
    var comp = computedColor(el, prop);
    if (isGreen(comp)) return "green";
    if (isRed(comp)) return "red";
    return null;
  }

  // Remove browser-extension noise (Weava highlights, ad-blocker attributes)
  // so the saved HTML is clean and renders the same in a local page.
  function cleanHtml(el) {
    if (!el) return null;
    var clone = el.cloneNode(true);
    var wrappers = clone.querySelectorAll("weava-highlight-wrapper, [class*='weava-highlight']");
    for (var i = 0; i < wrappers.length; i++) {
      var w = wrappers[i];
      if (!w.parentNode) continue;
      while (w.firstChild) w.parentNode.insertBefore(w.firstChild, w);
      w.parentNode.removeChild(w);
    }
    var all = clone.querySelectorAll("*");
    for (var j = 0; j < all.length; j++) {
      var node = all[j];
      var attrs = Array.prototype.slice.call(node.attributes);
      for (var k = 0; k < attrs.length; k++) {
        var name = attrs[k].name;
        if (/^(bis_|__processed|data-weava|highlightid|colornum|data-bs-)/i.test(name)) node.removeAttribute(name);
      }
      // make relative image/link URLs absolute so they still work offline/elsewhere
      if (node.tagName === "IMG" && node.getAttribute("src")) node.setAttribute("src", absUrl(node.getAttribute("src")));
      if (node.tagName === "A" && node.getAttribute("href")) node.setAttribute("href", absUrl(node.getAttribute("href")));
    }
    return clone.innerHTML.trim();
  }

  // Paragraph-aware plain text: one entry per <p>/<li>/<div> that has text.
  function paragraphsOf(el) {
    if (!el) return [];
    var blocks = el.querySelectorAll("p, li, h1, h2, h3, h4, h5, h6");
    var out = [];
    if (blocks.length) {
      for (var i = 0; i < blocks.length; i++) {
        var t = clean(blocks[i].textContent);
        if (t) out.push(t);
      }
    }
    if (!out.length) {
      var whole = clean(el.textContent);
      if (whole) out.push(whole);
    }
    return out;
  }

  // ------------------------------------------------------------- images ----

  function describeImage(img) {
    var link = img.closest ? img.closest("a[href]") : null;
    var src = absUrl(img.getAttribute("src") || img.currentSrc || img.src);
    var styleW = parseInt(img.style && img.style.width, 10);
    var styleH = parseInt(img.style && img.style.height, 10);
    var width = parseInt(img.getAttribute("width"), 10) || styleW || img.naturalWidth || null;
    var height = parseInt(img.getAttribute("height"), 10) || styleH || img.naturalHeight || null;
    var small = (width && width <= 80) && (height && height <= 80);
    var fileName = null;
    try { fileName = decodeURIComponent(new URL(src).pathname.split("/").pop()); } catch (e) { fileName = (src || "").split("/").pop(); }
    return {
      src: src,
      fileName: fileName,
      alt: img.getAttribute("alt") || "",
      title: img.getAttribute("title") || "",
      width: width,
      height: height,
      naturalWidth: img.naturalWidth || null,
      naturalHeight: img.naturalHeight || null,
      // "figure" = a real picture; "link-icon" = a small clickable icon that opens a resource
      role: link ? "link-icon" : (small ? "icon" : "figure"),
      linkHref: link ? absUrl(link.getAttribute("href")) : null,
      dataUrl: null,
      embedError: null
    };
  }

  function blobToDataUrl(blob) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(r.result); };
      r.onerror = function () { reject(r.error || new Error("FileReader failed")); };
      r.readAsDataURL(blob);
    });
  }

  function fetchAsDataUrl(src, credentials) {
    return fetch(src, { mode: "cors", credentials: credentials, cache: "force-cache" }).then(function (res) {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.blob();
    }).then(blobToDataUrl);
  }

  function canvasAsDataUrl(src) {
    return new Promise(function (resolve, reject) {
      var im = new Image();
      im.crossOrigin = "anonymous";
      im.onload = function () {
        try {
          var c = document.createElement("canvas");
          c.width = im.naturalWidth; c.height = im.naturalHeight;
          c.getContext("2d").drawImage(im, 0, 0);
          resolve(c.toDataURL("image/png"));
        } catch (e) { reject(e); }
      };
      im.onerror = function () { reject(new Error("image failed to load with CORS")); };
      im.src = src;
    });
  }

  // Try several strategies; each one needs the image host to allow CORS.
  // If all fail the image keeps its URL only (still displays online).
  function embedImage(info) {
    if (!info.src || /^data:/i.test(info.src)) { info.dataUrl = info.src || null; return Promise.resolve(info); }
    return fetchAsDataUrl(info.src, "omit")
      .catch(function () { return fetchAsDataUrl(info.src, "include"); })
      .catch(function () { return canvasAsDataUrl(info.src); })
      .then(function (dataUrl) { info.dataUrl = dataUrl; info.embedError = null; return info; })
      .catch(function (err) { info.dataUrl = null; info.embedError = String(err && err.message || err); return info; });
  }

  function describeLink(a) {
    var href = absUrl(a.getAttribute("href"));
    var m = (href || "").match(/\/(animation|video|book|image|article|note|lecture)s?\/([\w-]+)/i);
    var img = a.querySelector("img");
    // Text that follows the link inside the same paragraph, e.g. "page 3"
    var note = "";
    var n = a.nextSibling;
    while (n) {
      if (n.nodeType === 1 && n.tagName === "A") break;
      note += n.textContent || "";
      n = n.nextSibling;
    }
    return {
      type: m ? m[1].toLowerCase() : "link",
      id: m ? m[2] : null,
      url: href,
      target: a.getAttribute("target") || null,
      label: clean(a.textContent),
      iconSrc: img ? absUrl(img.getAttribute("src")) : null,
      note: clean(note)
    };
  }

  // ------------------------------------------------------------ answers ----

  function parseAnswer(container, index) {
    var input = container.querySelector("input[type='radio'], input[type='checkbox']");
    var label = container.querySelector("label") || (input && input.id ? container.querySelector("label[for='" + input.id + "']") : null);
    var raw = clean(label ? label.textContent : container.textContent);
    var m = raw.match(/^([A-Za-z]|[0-9]{1,2})\s*[:.)\-–]\s*(.*)$/);
    var letter = m ? m[1].toUpperCase() : String.fromCharCode(65 + index);
    var text = m ? clean(m[2]) : raw;

    var labelColor = highlightOf(label, "color");
    var inputBg = highlightOf(input, "backgroundColor") || highlightOf(input, "borderColor");

    // Site logic: picked+right → input & label green; picked+wrong → input & label red
    // and the true answer's label turns green. So: label green ⇒ correct,
    // input colored (any color) ⇒ this is the one the user picked.
    var isCorrect = labelColor === "green" || inputBg === "green";
    var isSelected = !!(input && input.checked) || inputBg !== null;

    return {
      index: index,
      letter: letter,
      text: text,
      html: label ? cleanHtml(label) : null,
      value: input ? input.value : null,
      inputId: input ? input.id || null : null,
      inputName: input ? input.name || null : null,
      isCorrect: isCorrect,
      isSelected: isSelected,
      highlight: { label: labelColor, input: inputBg },
      images: Array.prototype.map.call(container.querySelectorAll("img"), describeImage)
    };
  }

  function findAnswerContainers(row) {
    var list = row.querySelectorAll(".pespAH .form-check");
    if (!list.length) list = row.querySelectorAll(".form-check");
    if (!list.length) {
      // last resort: every radio's nearest block
      var radios = row.querySelectorAll("input[type='radio']");
      var set = [];
      for (var i = 0; i < radios.length; i++) {
        var box = radios[i].closest("div, li, label") || radios[i].parentElement;
        if (box && set.indexOf(box) === -1) set.push(box);
      }
      return set;
    }
    return Array.prototype.slice.call(list);
  }

  // -------------------------------------------------------- explanation ----

  function parseExplanation(ansEl) {
    if (!ansEl) return null;
    var hasText = !!clean(ansEl.textContent);
    var hasImg = !!ansEl.querySelector("img");
    if (!hasText && !hasImg) return null;

    var paragraphs = paragraphsOf(ansEl);
    var text = paragraphs.join("\n\n");

    var correctStatement = null, correctLetter = null, summary = null, learningObjective = null;
    var choiceNotes = {};
    for (var i = 0; i < paragraphs.length; i++) {
      var p = paragraphs[i];
      var mc = p.match(/correct (?:answer|option|choice) is\s*[:\-]?\s*\(?([A-Z])\)?(?:\b|[.,;])/i);
      if (mc && !correctLetter) { correctStatement = p; correctLetter = mc[1].toUpperCase(); continue; }
      var me = p.match(/^explanation\s*[:\-]\s*(.*)$/i);
      if (me && summary == null) { summary = me[1].trim(); continue; }
      var mo = p.match(/^(?:choice|option|answer)\s+\(?([A-Z])\)?\s*[:\-]?\s*(.*)$/i);
      if (mo) { choiceNotes[mo[1].toUpperCase()] = mo[2].trim(); continue; }
      var ml = p.match(/^learning objectives?\s*[:\-]\s*(.*)$/i);
      if (ml) { learningObjective = ml[1].trim(); continue; }
    }
    if (summary == null) {
      // No "Explanation:" label — use the first paragraph that is not the answer statement
      for (var j = 0; j < paragraphs.length; j++) {
        if (paragraphs[j] !== correctStatement && !/^(choice|option|answer)\s+[A-Z]\b/i.test(paragraphs[j]) && !/^learning objective/i.test(paragraphs[j])) { summary = paragraphs[j]; break; }
      }
    }

    return {
      html: cleanHtml(ansEl),
      text: text,
      paragraphs: paragraphs,
      correctAnswerStatement: correctStatement,
      correctLetterFromText: correctLetter,
      summary: summary,
      choiceNotes: choiceNotes,
      learningObjective: learningObjective,
      images: Array.prototype.map.call(ansEl.querySelectorAll("img"), describeImage),
      resources: Array.prototype.map.call(ansEl.querySelectorAll("a[href]"), describeLink)
    };
  }

  // ----------------------------------------------------------- question ----

  function sidebarInfo(id) {
    var dot = document.querySelector(".examNumS[data-id='" + id + "']");
    if (!dot) return { answeredDot: null, flagged: null };
    var holder = dot.closest(".examNumH") || dot.parentElement;
    return {
      answeredDot: dot.classList.contains("bi-dot"),
      flagged: !!(holder && holder.querySelector(".bi-flag-fill"))
    };
  }

  function scrapeOne(row, number) {
    var id = row.getAttribute("data-question-id") || row.id || String(number);
    var stem = row.querySelector(".quesP") || row.querySelector("p");
    var ansEl = row.querySelector(".ans") || row.querySelector(".pepspAH");
    var containers = findAnswerContainers(row);
    var answers = containers.map(parseAnswer);
    var explanation = parseExplanation(ansEl);

    // correct answer: prefer the page's green mark, fall back to explanation text
    var correct = null, detectedBy = null;
    var greens = answers.filter(function (a) { return a.isCorrect; });
    if (greens.length) { correct = greens[0]; detectedBy = "green-highlight"; }
    var letterFromText = explanation && explanation.correctLetterFromText;
    if (!correct && letterFromText) {
      correct = answers.filter(function (a) { return a.letter === letterFromText; })[0] || null;
      if (correct) { correct.isCorrect = true; detectedBy = "explanation-text"; }
    }
    var warnings = [];
    if (greens.length > 1) warnings.push("More than one answer is marked green: " + greens.map(function (a) { return a.letter; }).join(", "));
    if (correct && letterFromText && letterFromText !== correct.letter) warnings.push("Green mark says " + correct.letter + " but the explanation text says " + letterFromText);

    var picked = answers.filter(function (a) { return a.isSelected; })[0] || null;
    var submitBtn = row.querySelector(".examBtnSubmit, button[type='submit']");
    var radiosDisabled = !!row.querySelector("input[type='radio'][disabled]");
    var answered = !!(explanation || correct || radiosDisabled || (submitBtn && submitBtn.disabled));
    var sb = sidebarInfo(id);

    var stemImages = stem ? Array.prototype.map.call(stem.querySelectorAll("img"), describeImage) : [];
    var stemParagraphs = paragraphsOf(stem);

    return {
      id: isNaN(+id) ? id : +id,
      number: number,
      answered: answered,
      flagged: sb.flagged,
      question: {
        text: stemParagraphs.join("\n\n"),
        paragraphs: stemParagraphs,
        html: cleanHtml(stem),
        images: stemImages
      },
      answers: answers,
      correctAnswer: correct ? { letter: correct.letter, text: correct.text, value: correct.value, index: correct.index, detectedBy: detectedBy } : null,
      userAnswer: picked ? { letter: picked.letter, text: picked.text, value: picked.value, index: picked.index, isCorrect: !!(correct && picked.value === correct.value && picked.letter === correct.letter) } : null,
      explanation: explanation,
      allImages: [],   // filled below: every image of this question in one flat list
      warnings: warnings
    };
  }

  function collectImages(q) {
    var list = [];
    q.question.images.forEach(function (im) { list.push(Object.assign({ where: "question" }, im)); });
    q.answers.forEach(function (a) { a.images.forEach(function (im) { list.push(Object.assign({ where: "answer-" + a.letter }, im)); }); });
    if (q.explanation) q.explanation.images.forEach(function (im) { list.push(Object.assign({ where: "explanation" }, im)); });
    return list;
  }

  function findCurrent(rows) {
    // 1) the header shows the id of the question on screen
    var idEl = document.querySelector("#qId");
    var id = idEl ? clean(idEl.textContent) : "";
    if (id) {
      for (var i = 0; i < rows.length; i++) if (rows[i].getAttribute("data-question-id") === id) return rows[i];
    }
    // 2) the one that is not display:none
    for (var j = 0; j < rows.length; j++) {
      var disp = "";
      try { disp = getComputedStyle(rows[j]).display; } catch (e) { disp = rows[j].style.display; }
      if (disp !== "none") return rows[j];
    }
    return rows[0] || null;
  }

  function hasExplanation(row) {
    var ansEl = row.querySelector(".ans");
    return !!(ansEl && (clean(ansEl.textContent) || ansEl.querySelector("img")));
  }

  function examInfo(rows) {
    var ids = rows.map(function (r) { return r.getAttribute("data-question-id"); });
    var order = Array.isArray(window.examQuestions) ? window.examQuestions.slice() : ids.map(function (x) { return isNaN(+x) ? x : +x; });
    var totalText = clean((document.querySelector(".qNo") && document.querySelector(".qNo").parentElement || {}).textContent || "");
    var total = (totalText.match(/of\s+(\d+)/i) || [])[1];
    var modeEl = document.querySelector("#qType");
    return {
      mode: modeEl ? modeEl.value : ((clean(document.body.textContent).match(/Mode:\s*(\w+)/) || [])[1] || null),
      totalQuestions: total ? +total : rows.length,
      questionIds: order,
      currentNumber: (function () { var n = document.querySelector(".qNo"); return n ? +clean(n.textContent) || null : null; })(),
      currentId: (function () { var n = document.querySelector("#qId"); return n ? clean(n.textContent) : null; })()
    };
  }

  // --------------------------------------------------------------- save ----

  function downloadJson(obj, fileName) {
    var json = JSON.stringify(obj, null, 2);
    var blob = new Blob([json], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      if (a.parentNode) a.parentNode.removeChild(a);
      URL.revokeObjectURL(url);
    }, 2000);
    return json.length;
  }

  // --------------------------------------------------------------- main ----

  function scrapeQuestions(options) {
    var opts = Object.assign({}, DEFAULTS, options || {});
    var rows = Array.prototype.slice.call(document.querySelectorAll(".question[data-question-id]"));
    if (!rows.length) rows = Array.prototype.slice.call(document.querySelectorAll(".question"));
    if (!rows.length) {
      console.error("[scraper] No question blocks (.question) found on this page.");
      return Promise.resolve(null);
    }

    var targets;
    if (opts.scope === "all") targets = rows;
    else if (opts.scope === "answered") targets = rows.filter(hasExplanation);
    else { var cur = findCurrent(rows); targets = cur ? [cur] : []; }

    if (!targets.length) {
      console.warn("[scraper] Nothing to scrape for scope \"" + opts.scope + "\".");
      return Promise.resolve(null);
    }

    var questions = targets.map(function (row) { return scrapeOne(row, rows.indexOf(row) + 1); });
    questions.forEach(function (q) { q.allImages = collectImages(q); });

    var unanswered = questions.filter(function (q) { return !q.answered; });
    if (unanswered.length) {
      console.warn("[scraper] " + unanswered.length + " question(s) have not been submitted yet, so they have no correct answer / explanation: " +
        unanswered.map(function (q) { return "#" + q.id; }).join(", "));
    }

    var result = {
      scrapedAt: new Date().toISOString(),
      sourceUrl: location.href,
      pageTitle: document.title,
      scope: opts.scope,
      exam: examInfo(rows),
      count: questions.length,
      questions: questions
    };

    var pending = Promise.resolve();
    if (opts.embedImages) {
      var all = [];
      questions.forEach(function (q) {
        q.question.images.forEach(function (im) { all.push(im); });
        q.answers.forEach(function (a) { a.images.forEach(function (im) { all.push(im); }); });
        if (q.explanation) q.explanation.images.forEach(function (im) { all.push(im); });
      });
      if (all.length) console.log("[scraper] Embedding " + all.length + " image(s) as base64…");
      pending = Promise.all(all.map(embedImage)).then(function () {
        // mirror the embedded data into the flat list
        questions.forEach(function (q) {
          q.allImages.forEach(function (flat) {
            var src = all.filter(function (im) { return im.src === flat.src; })[0];
            if (src) { flat.dataUrl = src.dataUrl; flat.embedError = src.embedError; }
          });
        });
        var failed = all.filter(function (im) { return !im.dataUrl; });
        if (failed.length) console.warn("[scraper] " + failed.length + " image(s) could not be embedded (host blocks CORS); their URLs are still saved.", failed.map(function (f) { return f.src; }));
      });
    }

    return pending.then(function () {
      window.__lastScrape = result;

      console.table(questions.map(function (q) {
        return {
          id: q.id,
          no: q.number,
          answered: q.answered,
          correct: q.correctAnswer ? q.correctAnswer.letter : "-",
          picked: q.userAnswer ? q.userAnswer.letter + (q.userAnswer.isCorrect ? " ✓" : " ✗") : "-",
          answers: q.answers.length,
          images: q.allImages.length,
          resources: q.explanation ? q.explanation.resources.length : 0,
          question: q.question.text.slice(0, 70) + (q.question.text.length > 70 ? "…" : "")
        };
      }));
      questions.forEach(function (q) { q.warnings.forEach(function (w) { console.warn("[scraper] #" + q.id + ": " + w); }); });

      if (opts.download) {
        var name = opts.fileName || (
          opts.scope === "current" && questions.length === 1
            ? "question-" + questions[0].id + "-" + stamp() + ".json"
            : "questions-" + opts.scope + "-" + questions.length + "-" + stamp() + ".json");
        var bytes = downloadJson(result, name);
        console.log("[scraper] Downloaded " + name + " (" + (bytes / 1024).toFixed(1) + " KB). Data also in window.__lastScrape");
      } else {
        console.log("[scraper] Done. Data in window.__lastScrape");
      }
      return result;
    });
  }

  window.scrapeQuestions = scrapeQuestions;
  return scrapeQuestions();
})();
