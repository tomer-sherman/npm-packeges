import express from "express";
import crypto from "node:crypto";

// Must match the "secret" sent in the payment form.
const SECRET = "my-webhook-signing-secret";

const server = express();

// express.raw keeps the body as the exact bytes that were sent (a Buffer).
server.post("/api/payment-webhook", express.raw({ type: "*/*" }), (req, res) => {

    const rawBody = (req.body as Buffer).toString("utf8");

    const expected = crypto
        .createHmac("sha256", SECRET)
        .update(rawBody)
        .digest("hex");

    const received = (req.headers.authorization ?? "").replace("Bearer ", "");

    const expectedBuf = Buffer.from(expected, "hex");
    const receivedBuf = Buffer.from(received, "hex");

    const isValid = receivedBuf.length === expectedBuf.length
        && crypto.timingSafeEqual(receivedBuf, expectedBuf);

    if (!isValid) {
        res.status(401).send("Webhook Failed: invalid signature");
        return;
    }

    res.status(200).send("Webhook Succeded");
});

server.listen(3000, () => console.log("Webhook test server listening on 3000..."));
