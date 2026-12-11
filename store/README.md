# Storefront foundation

Storefront for a premium minimalist shop: sticky navigation, editorial hero, a filterable product catalog, a cart with a slide-out bag, a two-step checkout, customer accounts with order history, promo codes, and an admin dashboard for orders, inventory and promotions. Payments go through Stripe (test mode), or through a built-in demo stand-in until Stripe keys are added; see [Payments](#payments-stripe). Search still points to `#`.

## Running it
Accounts and orders need the small server in `server/`. It has no dependencies; it uses Node's built-in SQLite, so you need Node 22.13 or newer. From this folder:

```bash
npm start
```

Then open http://127.0.0.1:3000. Run the API tests with:

```bash
npm test
```

You can still open `index.html` directly from disk to browse the catalog and use the bag. Sign-in, account pages and placing orders then show a message asking you to start the server.

Settings (environment variables): `PORT` (default 3000), `HOST` (default 127.0.0.1), `DB_FILE` (default `server/var/atelier.db`, which git ignores), and `SECURE_COOKIES=1` when the site is served over HTTPS.

## Files
- `styles/tokens.css`: colours, type scale, spacing scale and layout sizes. Change values here only.
- `styles/main.css`: reset, layout primitives, dividers and components.
- `scripts/nav.js`: collapses the announcement bar on scroll and opens and closes the mobile menu.
- `checkout.html`: the checkout page (shipping, review, confirmation).
- `login.html`, `signup.html`: sign-in and sign-up. Both accept `?next=` to return to checkout.
- `account.html`: the customer dashboard with profile details and order history.
- `scripts/auth.js`: talks to the account API and updates the account link in the nav.
- `scripts/auth-pages.js`: the sign-in and sign-up forms.
- `scripts/account.js`: the dashboard.
- `server/server.js`: the HTTP server. It serves the storefront and the JSON API, and never serves `server/`, `tools/` or the database.
- `server/db.js`: the SQLite schema. On start, new products in `data/products.js` are added and titles, descriptions, categories and images are refreshed. Price and stock are owned by the database once a product exists, so admin edits survive restarts.
- `server/auth.js`: password hashing, sessions and the login rate limit.
- `server/orders.js`: order creation and the owner-only order queries.
- `server/products.js`: the related-products query.
- `server/discounts.js`: promo codes: lookup, discount maths, and admin create/activate/deactivate.
- `server/test/discounts.test.js`: promo code tests.
- `server/test/products.test.js`: recommendation tests.
- `server/test/api.test.js`: API tests, including the isolation tests.
- `admin.html`, `scripts/admin.js`: the admin dashboard.
- `server/admin.js`: admin queries (summary, all orders, status changes, product edits) and the audit log.
- `server/admin-cli.js`: makes and removes admins (`npm run admin`).
- `server/test/admin.test.js`: admin access, inventory and order-status tests.
- `scripts/products-live.js`: loads current prices and stock from the server and keeps open pages up to date.
- `scripts/cart.js`: cart state saved in `localStorage`, the nav badge, the "Add to cart" buttons, and the bag drawer. It exposes `window.Cart`.
- `scripts/checkout.js`: the checkout steps, form validation, shipping options and order placement.
- `scripts/catalog.js`: renders product cards, builds the category filter pills from the data, filters without reloading, and opens the product details dialog.
- `data/products.js`: the product table (12 mock products) and the seed for the database. Edit copy here; edit price and stock in the admin dashboard.
- `data/schema.sql`: the same table as SQL (`CREATE TABLE` plus `INSERT`s), for PostgreSQL, MySQL 8 or SQLite. It's generated, so don't edit it by hand.
- `tools/build-sql.js`: regenerates `schema.sql`. Run `node tools/build-sql.js` from `store/` after changing products.
- `images/products/`: placeholder product illustrations (SVG). Replace them with photography at a 4:5 ratio.

## Product table
| field | type | notes |
|---|---|---|
| `product_id` | string, primary key | e.g. `ATL-0001` |
| `title` | string | |
| `description` | text | |
| `price` | number (USD, 2 decimals) | |
| `category` | string | filter pills are built from the distinct values |
| `image` | string | path relative to `store/` |
| `stock_count` | integer | 0 shows "Out of stock"; 3 or fewer shows "Only N left" |

## Catalog behaviour
- Filter pills show a count per category. A new category in the data gets a pill automatically.
- Filtering happens in place and updates the URL (`?category=linen`), so a filtered view can be linked to.
- Footer and nav links with `data-filter-link="<category>"` jump to the catalog with that filter applied.
- **View details** opens a dialog with the description, availability, reference and Add to cart.
- **Recommended for you:** the dialog shows up to 2 other products from the same category, fetched from the database each time (`GET /api/products/:id/related`). The query is `WHERE category = <current category> AND product_id != <current id>`, with in-stock products first, then best sellers, then catalogue order. An animated skeleton holds the space while they load (shown for at least 300 ms so it doesn't flicker; the shimmer is turned off for people who prefer reduced motion). Clicking one shows that product in the same dialog. If the request fails or there are no other products in the category, the section is hidden. No outside service or AI model is involved. When the page is opened from disk without the server, the same rule runs on the bundled data.

## Layout rules
- **Palette:** porcelain `#f7f5f0` background, charcoal `#222120` for text, rules and primary buttons.
- **Dividers:** every rule is `var(--rule)` (1px solid charcoal). Adjacent `.section`s get a full-width top rule automatically.
- **Spacing:** 4px base on an 8px rhythm (`--space-1` to `--space-10`). Page margin, gutter and section padding are fluid (`--page-margin`, `--gutter`, `--section-space`).
- **Grid:** `.container` caps width at 1440px. Inside it, `.grid` is 12 columns. Children span the full width on mobile and use `.md:span-*` from 768px up.
- **Vertical rhythm:** use `.stack` with `--stack-space` instead of one-off margins.
- **Type:** Cormorant Garamond for display, Inter for body. Uppercase tracked `.eyebrow` for labels.

The bottle illustrations are placeholders: swap the SVG paths in `data/products.js` and the hero `<img>` for photography when it is ready.

## Phones and tablets
- **Navigation:** below 1024px (`64rem`) the header collapses to a hamburger. The menu closes when you tap one of its links, tap outside the header, press Escape, or widen the window past 1024px.
- **Catalog grid:** 1 column on phones, 2 from 640px (`40rem`), 3 from 768px (`48rem`), 4 from 1200px (`75rem`).
- **Tap targets:** every button, link-button, form input, stepper, pill and header link is at least 44×44px (`--tap-target` in `tokens.css`, applied in section 22 of `main.css`). Inline text links (`.link`) get invisible vertical padding so their hit area reaches 44px without shifting the layout.
- **Admin tables:** orders, inventory and promo tables scroll sideways on phones rather than squashing their columns.
- These changes are front end only. No database, order or authentication code was touched.

## Perfume edition: catalog and visual style
- **Brand:** the storefront sells small-batch perfume under the name **Halden**. Internal identifiers (`ATL-` product IDs, the `atl_session` cookie, `atelier.*` localStorage keys) are unchanged, so existing carts, sessions and orders keep working.
- **Catalog:** the 12 products are fragrances grouped by scent family (Floral, Woody, Citrus, Amber). Product IDs, prices and stock levels are the same as before; only titles, descriptions, categories and images changed. Restarting the server applies the new copy to an existing database, while price and stock stay as the admin set them.
- **Images:** `images/products/atl-00xx-*.svg` and `images/hero-pale-iris.svg` are drawn by `tools/draw-bottles.py` (`python3 tools/draw-bottles.py images/products`). The older ceramics and linen SVGs stay in the folder only because orders placed before the change still point at them.
- **Scent families:** the homepage guide links to the catalog filters with `data-filter-link`, the same mechanism the footer uses.
- **Type hierarchy:** light (300) Cormorant for `h1`, `h2` and statements with tighter tracking; regular (400) for `h3` and below. Labels (`.eyebrow`) always use Inter, even on heading elements.
- **Spacing:** `--section-space` (72→144px) between sections and `--head-space` (32→56px) between a section head and its content.
- **Hover:** buttons sweep in their opposite colour (`.btn::before`); product cards slowly zoom the image towards the bottle and underline the title (hover-capable devices only). Durations come from `--duration`, `--duration-slow` and `--ease-soft`, and are switched off under `prefers-reduced-motion`.

## Cart and checkout
- **Storage:** the cart lives in `localStorage` under `atelier.cart.v1`, so it survives refreshes and stays in sync across tabs. Only product IDs and quantities are stored. Prices, names and stock always come from the current product data, so a saved cart can't show an old price. If a product sells out while it's in someone's bag, it's removed and the bag says why.
- **Stock limits:** quantities can't go above `stock_count`. Sold-out products can't be added.
- **Shipping:** Standard is $12, or free when the subtotal is $150 or more. Express is $28. Change these in `Cart.shippingOptions()` and `FREE_SHIPPING_THRESHOLD` in `scripts/cart.js`.
- **Checkout steps:** each step is in the URL (`checkout.html#shipping`, `#review`, `#confirmed`), so the browser's Back button works. Shipping details are kept in `sessionStorage` for the current browser session only.
- **Placing an order:** customers must be signed in. Guests who reach the review step are asked to sign in or create an account, and come straight back with their bag and details intact. The browser sends only product IDs, quantities, the address, the shipping method and the promo code. The server prices the order from its own products table, checks stock, and starts a payment session. The order is saved only after Stripe confirms the payment; see [Payments](#payments-stripe).
- `index.html#bag` opens the page with the bag drawer already open; the checkout page's "Edit bag" links use this.

## Accounts and security
- **Passwords:** hashed with scrypt and a per-user salt, then compared in constant time. Logins for unknown emails take the same time as wrong passwords, and both get the same message.
- **Sessions:** a random 32-byte token in an `HttpOnly`, `SameSite=Lax` cookie. Only its SHA-256 hash is stored in the database. Sessions last 30 days, and signing out deletes the session on the server.
- **Login limits:** 10 attempts per IP and email per 15 minutes. This limit is kept in memory, so it resets on restart and isn't shared between multiple server processes.
- **CSRF:** write requests must be JSON, and when the browser sends an `Origin` header it must be this site.
- **Headers:** every response sends a strict Content-Security-Policy (scripts only from this site), plus `X-Frame-Options: DENY` and `nosniff`.
- **Customer data isolation:** every order query in `server/orders.js` includes `WHERE user_id = ?`, using the signed-in session's user. Any `user_id` sent in a request is ignored, and no function looks up an order by its ID alone. Asking for someone else's order returns the same 404 as an order that doesn't exist. Order IDs are random UUIDs, not sequential numbers. `npm test` checks all of this with two customers. As a check, I broke the scoping on purpose and the isolation test failed.
- **Not yet done:** email verification, password reset and account deletion.

## Admin dashboard
Open `admin.html` (there's also an **Admin** link in the nav for admins).

- **Making an admin:** sign up normally, then from `store/` run:

  ```bash
  npm run admin -- promote you@example.com
  ```

  `npm run admin -- demote you@example.com` removes the role and signs that person out everywhere; `npm run admin -- list` shows admins. Use `DB_FILE=...` if the database isn't in the default place. There's no way to become an admin from the website: sign-up always creates a customer, and any `role` in the request is ignored.
- **Access:** the role is read from the database on every request. Signed-out visitors to `admin.html` are sent to sign in; signed-in customers get a 404, so the page's existence isn't revealed. Every `/api/admin/*` call answers 401 to guests and 403 to customers.
- **Metrics:** total sales revenue (including shipping, with the product-only figure underneath), order count by status, low stock alerts (stock of 3 or fewer, including out of stock), and units in stock. Low stock items are listed with a Restock button that jumps to that product's stock field.
- **Orders:** every customer's orders, filterable by status. Change the status between Processing, Shipped and Delivered from the dropdown. Customers see the new status in their account.
- **Inventory:** edit price and stock per product and press Save. The storefront updates straight away in every open tab, without a reload (the server pushes changes with Server-Sent Events). Stock 0 shows the product as "Out of stock", disables Add to cart, and removes it from bags. Price must be 0 to 100,000 with at most 2 decimals; stock must be a whole number from 0 to 100,000.
- **Promotions tab:** see "Promo codes" below.
- **Audit log:** every price, stock, status and promo code change is recorded in the `admin_audit` table with the admin, the old and new values, and the time.
- **Limitations:** adding or deleting products is still done in `data/products.js` (a new product appears on open pages after a reload). There's one admin role, with no finer permissions.

## Promo codes
- **Table:** `discounts` holds each code with its type: `percent` (`percent_off`, a whole number from 1 to 100) or `fixed` (`amount_off_cents`). It also has an optional minimum order (`min_subtotal_cents`), an `active` flag, and three optional limits: an end time (`expires_at`), a total number of uses (`max_uses`), and uses per customer (`max_uses_per_customer`). Codes are stored in upper case and matched without regard to case. Orders record `discount_code` and `discount_cents`.
- **Shoppers:** the promo field is in the bag drawer and in the checkout order summary. A valid code shows the discount and a new total straight away, and the amount recalculates as quantities change. A code with a minimum shows how much more to add until it applies. The applied code is saved in `localStorage` (`atelier.promo.v1`), so it survives reloads and appears in other tabs. It's checked again on each page load and cleared once an order is placed.
- **Error messages:** "“X” isn't a valid promo code. Check the spelling and try again." for unknown codes, "“X” is no longer active." for deactivated ones, "“X” applies to orders of $N or more." when the minimum isn't met, "“X” has expired.", "“X” has reached its usage limit." and "You've already used “X”. It can be used once per customer." A code that has an end date shows it to the shopper once applied ("10% off · ends Dec 18").
- **The maths:** discounts apply to the product subtotal only, never shipping. Percentages round to the nearest cent, and fixed amounts never exceed the subtotal. Free standard shipping is judged on the subtotal before the discount, so applying a code never adds a shipping charge. The browser only sends the code: the server works out the discount again from the database when the order is placed, and ignores any amount sent with it.
- **Turning a code off:** this takes effect immediately, even for shoppers who already applied it. If someone tries to place an order with it, the order is refused before anything is saved or any stock is taken. The code is removed, the new total is shown, and they are asked to place the order again, so nobody is charged an amount they haven't seen.
- **Admin:** the Promotions tab creates codes (percentage or fixed, optional minimum, active or not), and activates or deactivates them. Each code shows how many orders used it and how much customers saved. The revenue card shows the total given away in promo codes, and the orders table shows the code under each discounted total. Codes can't be edited or deleted, so past orders always match a real code; to change one, deactivate it and create a new code.
- **Expiry and usage limits:** in the admin form, "Ends on" is a calendar day; the code works until 23:59:59 that day in the admin's time zone. Total uses counts every order placed with the code; uses per customer counts that customer's orders. Limits are checked inside the order transaction, so two shoppers can't both take the last use. A guest can only be checked against the per-customer limit once they sign in, which is required before placing an order anyway. The admin list shows each code's state: Active, Inactive, Expired or Used up.
- **Rate limit:** checking codes is limited to 30 attempts per IP address every 15 minutes, to slow down guessing.


## Payments (Stripe)

Step 2 of checkout ("Review and pay") takes payment with Stripe's Payment Element, using the Checkout Sessions API (`ui_mode: "elements"`). **Orders are written only by the webhook** after Stripe sends `checkout.session.completed` with `payment_status: "paid"`. The browser never creates an order.

```
browser                         server                              Stripe
review step ── POST /api/checkout/sessions ─▶ price bag (DB prices, stock, promo)
                                              create Checkout Session ─────────▶
            ◀── client_secret ─────────────────
Payment Element ── confirm() ────────────────────────────────────────────────────▶
#processing ── poll GET /api/checkout/sessions/:id
                                POST /api/stripe/webhook ◀── checkout.session.completed
                                verify signature, amount, customer
                                save order + take stock (one transaction)
            ◀── status: paid, order ─ #confirmed
```

- **Checks at the webhook:**
  - The signature is checked against `STRIPE_WEBHOOK_SECRET`, with a 5-minute tolerance.
  - The amount, currency and customer must match the session the server stored.
  - Repeat deliveries are ignored.
- **Sold out after payment:** if the item sold out while the customer was paying, the payment is refunded in full and no order is created.
- **Promo codes:** they are re-checked when the payment session is created, and sent to Stripe as a one-off coupon. Stripe's total must equal the server's total, or the session is cancelled.

### Adding your Stripe keys (no code changes)

Set these environment variables before `npm start`:

| Variable | Where to find it |
|---|---|
| `STRIPE_SECRET_KEY` | Dashboard → Developers → API keys (`sk_test_…`) |
| `STRIPE_PUBLISHABLE_KEY` | Same page (`pk_test_…`) |
| `STRIPE_WEBHOOK_SECRET` | `whsec_…` printed by `stripe listen` (local), or from the webhook endpoint you add in the Dashboard |
| `PUBLIC_URL` | Optional. The site's public address, used for Stripe's return URL. Defaults to the request's host. |

For local testing, run this in a second terminal:

```
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

In production, add a webhook endpoint at `https://your-site/api/stripe/webhook` and subscribe it to these events:
- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`
- `checkout.session.async_payment_failed`
- `checkout.session.expired`

The key rules:
- Live keys (`sk_live_…`) are refused unless you also set `STRIPE_ALLOW_LIVE=1`.
- If only some of the keys are set, the server won't start, and it names the missing variables.

### Demo mode (no keys)

With no Stripe variables set, the server runs in demo mode, and the startup log says so.

- **The payment form:** step 2 shows a clearly labelled test-card form in place of Stripe's.
- **Test cards:**
  - `4242 4242 4242 4242` succeeds.
  - `4000 0000 0000 0002` is declined.
- **Card details stay in the browser.** Only "succeed" or "decline" is sent to the server.
- **Same webhook as Stripe:** on success, the server sends itself a signed `checkout.session.completed` event at `/api/stripe/webhook`. The order goes through the same webhook code as a real Stripe payment.

Orders show how they were paid: "Paid · Stripe" or "Paid · Demo" in the admin dashboard, and a Payment line in the customer's order history.

### End-to-end audit

1. **Start the store:** run `npm start`, sign up as `you@example.com`, then run `npm run admin -- promote you@example.com`.
2. **Create a promo code:** as admin, go to Admin → Promotions and create one (for example, `HALDEN20`, 20% off).
3. **Shop with the code:** in a private window, sign up as a customer, add two perfumes, and apply the code in the bag.
4. **Get to payment:** go to Checkout and fill in shipping. On Review and pay, the payment form loads. Check that the Pay button shows the discounted total.
5. **Decline:** pay with `4000 0000 0000 0002`. You should see a decline message, and no order should appear.
6. **Pay:**
   - Pay with `4242 4242 4242 4242` (expiry `12/34`, CVC `123`).
   - You'll see "Processing…", then "Confirming your payment…", then the confirmation with the order and tracking numbers.
   - With real keys, `stripe listen` shows the webhook being delivered.
7. **Check the customer's history:** open Account → Order history. The order shows the items, the discount, "Payment: paid…" and the status Processing.
8. **Fulfil the order:**
   - In Admin → Orders, the order shows the discount and "Paid · Demo/Stripe".
   - Set its status to Shipped, then Delivered.
   - The promo's use count goes up by one, and the stock drops by the quantities ordered.
9. **Check the status:** reload the customer's order history. The status now reads Delivered.

## Hosting on Render

Create a **Web Service** from this repository with these settings:
- **Root Directory:** `store`
- **Build Command:** `npm install` (there are no dependencies, so it finishes at once)
- **Start Command:** `npm start`

Set these environment variables:

| Variable | Value |
|---|---|
| `NODE_VERSION` | `22` |
| `HOST` | `0.0.0.0` |
| `SECURE_COOKIES` | `1` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | This account is created as an admin at startup, because the free plan has no shell for `npm run admin`. |

- **Defaults:** Render sets `PORT` and `RENDER_EXTERNAL_URL` itself.
- **Data on the free plan:** the free plan has no persistent disk, so the SQLite database starts empty again after each deploy or restart. The free plan also sleeps when idle. For data that stays, add a persistent disk (paid) and point `DB_FILE` at it.
