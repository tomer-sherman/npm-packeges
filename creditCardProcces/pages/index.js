// Group card number digits in fours: 1234 5678 9012 3456
document.getElementById("cardNumber").addEventListener("input", (e) => {
  const digits = e.target.value.replace(/\D/g, "").slice(0, 16);
  e.target.value = digits.replace(/(.{4})/g, "$1 ").trim();
});

// Insert the slash in the expiry date automatically: MM/YY
document.getElementById("expiry").addEventListener("input", (e) => {
  const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
  e.target.value = digits.length > 2 ? digits.slice(0, 2) + "/" + digits.slice(2) : digits;

  // Only the current month or a future one is allowed
  const match = e.target.value.match(/^(0[1-9]|1[0-2])\/(\d{2})$/);
  const now = new Date();
  const expired = match && new Date(2000 + Number(match[2]), Number(match[1]), 1) <= now;
  e.target.setCustomValidity(expired ? "Card is expired" : "");
});

// CVV: digits only
document.getElementById("cvv").addEventListener("input", (e) => {
  e.target.value = e.target.value.replace(/\D/g, "");
});

// Submit the form to the server as JSON, without reloading the page
const form = document.getElementById("paymentForm");
const result = document.getElementById("result");

form.addEventListener("submit", async (e) => {
  e.preventDefault(); // stop the browser's normal form submit

  const data = Object.fromEntries(new FormData(form)); // { cardName, cardNumber, expiry, cvv }
  data.cardNumber = data.cardNumber.replace(/\s/g, ""); // send digits only

  const button = form.querySelector("button");
  button.disabled = true;
  result.className = "result";
  result.textContent = "Processing...";

  try {
    // The page is opened on /api/form/<sessionUid>, so the id is the last path segment
    const sessionUid = window.location.pathname.split("/").pop();

    const response = await fetch("/api/procces-card-details/" + sessionUid ,{
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });

    const body = await response.json();

    if (!response.ok) throw new Error(body.message);
    
    window.location.href = body.redirectUrl;

   
  } catch (err) {
    result.className = "result error";
    result.textContent = err.message || "Something went wrong";
    button.disabled = false;
  }
});
