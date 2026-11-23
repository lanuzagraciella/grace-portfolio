# Architecture

## Pages
`/` home · `/about` · `/grocery` · `/notion`, `/notion/[slug]` · `/blog`, `/blog/[slug]` ·
`/freebies` · `/contact` · `/checkout` (basket review) · `/order/[ref]` (receipt printer) ·
`/widgets/*` (embeddable Notion widgets, no site chrome).

## One catalog, one pricing function
`content/catalog.json` → `src/lib/catalog.ts` (zod-validated) → `priceBasket()` in
`src/lib/pricing.ts`. The basket UI uses `priceBasket()` for display; `/api/checkout`
runs it again on the server. The browser only ever sends product ids + quantities.
Sticker licences are capped at one per product (`maxQty` raises it).

## Purchase flow
```
basket ──POST ids──▶ /api/checkout ──▶ priceBasket() ──▶ createOrder(pending)
                                                    └─▶ provider.createCheckout() ─▶ hosted payment page
provider ──signed webhook──▶ /api/webhooks/[provider] ──▶ markPaid()  (idempotent; amount must match)
customer returns ──▶ /order/[ref] ──polls──▶ /api/orders/[ref]
                    status "paid" only ──▶ receipt printer animation + downloads
```
- Returning from the payment page proves nothing; only `markPaid()` from a trusted
  server path flips an order to paid.
- `markPaid()` is idempotent and checks amount + currency, so replays/duplicates never
  re-fulfil. Replaying the receipt animation is a client-side reprint, labelled as such.
- Order refs are 144-bit random tokens; the order number (#000001) is for humans.
- Downloads: `/api/download` needs an HMAC signature (`DOWNLOAD_SIGNING_SECRET`),
  expires after 24h, checks the order is paid and contains the item, then streams from
  `private-files/`. The order page mints fresh links on each visit.
- Receipts show only the payment method + last 4 digits supplied by the provider.

## Payment provider — still to choose
`src/lib/commerce/provider.ts` defines `PaymentProvider`. Only the dev sandbox exists today.
Before adding a real one, confirm it can pay out to your country and sell digital goods:

| Option | Notes |
| --- | --- |
| Shopify (Storefront API + Shopify Payments / other gateways) | Full admin for products & orders; Payments availability is country-specific. |
| Stripe Checkout | Excellent API; check country support for your account. |
| Lemon Squeezy / Paddle | Merchant of record — they handle global sales tax/VAT; wide payout support. |

Adding one = implement `createCheckout()` + `handleWebhook()` (verify the signature,
call `markPaid`/`markFailed`) and return it from `getProvider()`.

## What's dev-only today (needs a production choice)
- **Order storage** — `.data/orders.json`. Production: provider's order store or a database
  behind the same `orders.ts` functions.
- **Newsletter** — appends to `.data/subscribers.jsonl`; connect an email platform.
- **Contact** — emails via Resend when `RESEND_API_KEY`/`CONTACT_*` are set; otherwise
  dev-only file storage (production returns a clear error instead of dropping messages).
- **Admin/CMS** — content is file-based today. Planned: Keystatic (authenticated admin UI
  over these same files) for posts/freebies/copy; products & orders in the provider's admin.
- **Widget access** — widget pages are public URLs; add tokenised URLs if you want them
  usable only by buyers.
