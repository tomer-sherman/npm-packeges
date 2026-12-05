# northwind-creditcard

A mock credit card processing REST API for local development. Payment sessions are stored in memory, so nothing persists between runs.

## Install & Run

Requires Node.js 20 or newer.

```bash
npm install -g northwind-creditcard
northwind-creditcard
```

Or run it without installing:

```bash
npx northwind-creditcard
```

The server runs in the foreground at `http://localhost:3040` and only accepts connections from your own machine. Press `Ctrl+C` to stop it.

### Choosing a port

```bash
northwind-creditcard --port 4000   # flag takes priority
PORT=4000 northwind-creditcard      # then the PORT env var
                                    # otherwise the default, 3040
```

Other options: `--help`, `--version`.

### How it works

**1. Request a payment form URL.** Your backend sends the order details:

```http
POST http://localhost:3040/api/get-payment-form
Content-Type: application/json

{
  "price": 149.9,
  "description": "Order #1042",
  "customerDetails": "John Doe, john.doe@example.com",
  "items": ["Wireless Mouse", "USB-C Cable"],
  "secret": "my-webhook-signing-secret",
  "successUrl": "http://localhost:3000/payment/success",
  "failureUrl": "http://localhost:3000/payment/failure",
  "domainUrl": "http://localhost:3000/api/payment-webhook",
  "webhookDelay": 5000
}
```

The response is the URL of a hosted payment form, for example `"http://localhost:3040/api/form/<sessionUid>"`.

**2. Redirect the user's browser to that URL.** This is the `GET /api/form/:sessionUid` page, where the user enters their card details. The link expires after 5 minutes. When the user submits the form, the browser is sent to your `successUrl` or `failureUrl`.

**3. Receive the webhook.** If the payment is approved, the server waits `webhookDelay` ms and then POSTs to your `domainUrl`:

```json
{ "customerDetails": "...", "items": ["..."], "description": "...", "price": 149.9 }
```

The `Authorization: Bearer <signature>` header is the hex HMAC-SHA256 of the raw request body, signed with your `secret`. Compute the same value on your side to verify that the webhook is genuine. Declined payments don't send a webhook.

Test cards: `1111111111111111` is always approved, and `2222222222222222` is always declined.
