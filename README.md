# Clothing Store

An online clothing store for India: one seller, payments through Razorpay
(INR), shipping through Shiprocket.

**Stack:** Next.js 16 (App Router, Cache Components) · TypeScript · Tailwind CSS 4
+ shadcn/ui · PostgreSQL · Prisma ORM 7 · Better Auth · Zod · Vitest · Playwright

## Status

| Phase | What | Status |
|---|---|---|
| 1 | Foundation: project, database, sign-in, roles, store and admin layouts | Done |
| 2 | Catalogue: admin product editor, listing, filters, search, product page | Done |
| 3 | Cart and wishlist: database bag, guest bag merged at sign-in, bag panel, wishlist | Done |
| 4 | Checkout: addresses, coupons, COD, Razorpay payments, webhook, scheduled jobs, confirmation emails | Done |
| 5 | Orders: customer order pages and tracking, admin orders, Shiprocket (or manual) shipping, courier webhook, GST invoices | Done |
| 6 | After the sale: cancellations, returns and size exchanges, refunds, reviews, banners, dashboard, customers | Done |
| 7 | Launch: policy pages, sitemap, robots, security headers, deploy guide complete; going live needs your accounts: see [docs/DEPLOY.md](docs/DEPLOY.md) | In progress |

## Running it locally

Needs Node.js 20.19+, 22.12+ or 24+ (Prisma's minimum). No Docker needed:
`prisma dev` runs a local PostgreSQL server.

```bash
npm install                 # also generates the Prisma client
cp .env.example .env        # then fill in BETTER_AUTH_SECRET and SEED_ADMIN_PASSWORD
npm run db:start            # start the local database (runs in the background)
npm run db:migrate          # create the tables
npm run db:seed             # sample categories, products with photos, banners and the admin account
npm run dev                 # http://localhost:3000
```

`npm run dev` and `npm run test:integration` start the local database
first, so after a restart of your computer you only need `npm run dev`.

Sign in at `/login` with `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` from `.env`
to reach the admin panel at `/admin`. Products, categories, collections and
size charts are managed there; the storefront has `/shop`, `/c/[category]`,
`/collections/[slug]`, `/search`, `/p/[product]`, `/cart`, `/checkout`,
`/order/[id]`, `/account/addresses` and `/account/wishlist`.

**Bag and wishlist.** The bag is stored in the database. A signed-out visitor's
bag is found by the `cart_token` cookie (random, httpOnly, 30 days), set when
they first add something. Signing in or signing up moves that bag into the
account bag (quantities added, capped at 10 per item and by stock) and deletes
the cookie; see the hook in `lib/auth.ts`. The wishlist needs an account: a
signed-out tap on a heart goes to sign-in and back with `?save=<product>`.
Guest bags untouched for 30 days are deleted by the scheduled job (below).

### Checkout and payments

Checkout needs an account. The shopper picks or adds an address, may apply a
coupon, and pays online (Razorpay) or by cash on delivery (COD).

- **Prices are worked out on the server** when the order is placed
  (`server/checkout.ts`). The page sends the total it showed; if the server's
  total differs, nothing is charged and the shopper is asked to check again.
- **Placing an order reserves stock** for 30 minutes (guarded updates, so two
  shoppers can't buy the last piece) and records the coupon use. Unpaid orders
  expire after that and give the stock and the coupon use back. Starting a new
  checkout cancels the shopper's earlier unpaid ones.
- **Payment is confirmed twice over:** the browser sends Razorpay's signed
  result to `confirmPayment`, and Razorpay's webhook (`/api/webhooks/razorpay`)
  does the same if the tab was closed. Both check the HMAC signature; whichever
  comes first marks the order paid, and the bag lines are removed then. A
  payment that arrives after the order expired re-reserves the stock if it's
  still there; otherwise the order is flagged for a refund.
- **COD** is an admin setting (`/admin/settings`: on/off, maximum order, fee).
  A COD order is confirmed at once.
- **Coupons** are managed at `/admin/coupons` (percent or flat, minimum order,
  maximum discount, total and per-shopper limits, dates in India time). The
  seed adds `WELCOME10`.
- **Order numbers** start at 10001.

**Without Razorpay keys** (development), `PAYMENT_GATEWAY=fake` shows a test
payment window with Pay / Fail / Cancel buttons. It signs payments exactly like
Razorpay, so the same confirmation code runs. It refuses to start in
production.

**With Razorpay test keys:** put `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in
`.env` (never anywhere else), remove `PAYMENT_GATEWAY=fake`, and restart
`npm run dev`. In the Razorpay Dashboard:

1. Payments → Payment capture: **automatic capture** on.
2. Webhooks → add `https://<your-domain>/api/webhooks/razorpay` with the
   secret from `RAZORPAY_WEBHOOK_SECRET` and the events `payment.captured`,
   `payment.failed`, `order.paid`, `refund.processed` and `refund.failed`. For local testing, expose the dev server
   with a tunnel (e.g. `cloudflared tunnel --url http://localhost:3000`).

**Scheduled job:** call `GET /api/cron/orders` every 5–15 minutes with the
header `Authorization: Bearer <CRON_SECRET>` (`vercel.json` sets up Vercel Cron;
on a server, `curl` from cron). It expires unpaid orders, resends confirmation
emails that didn't go out, refreshes tracking for shipments the courier webhook
hasn't updated in 6 hours, and deletes old guest bags.

### Orders, shipping and after the sale

- **Customers** see their orders at `/account/orders`: progress, tracking,
  refunds, the GST invoice, and buttons to cancel (until shipped), return or
  exchange a size (within the return window after delivery), and review.
- **Admins** work from `/admin/orders` (tabs: to ship, shipped, delivered …).
  On an order: *Mark as packed* → *Ship* → tracking updates → delivered.
  Shipping assigns the **invoice number** (`INV2627-000001`: consecutive per
  financial year) and the invoice splits GST into CGST + SGST (same state as
  the store) or IGST.
- **Shipping modes** (`server/shipping/provider.ts`):
  - **Shiprocket** when `SHIPROCKET_EMAIL` and `SHIPROCKET_PASSWORD` are set:
    *Ship* books the courier, AWB, pickup and label in one go. Tracking comes in
    through the webhook `/api/webhooks/courier` (header `x-api-key` =
    `SHIPROCKET_WEBHOOK_TOKEN`), with the scheduled job as a backup.
  - **Manual** without them: the admin types the courier and AWB number, and
    marks the order delivered.
  - **Test courier** (`SHIPPING_PROVIDER=fake`, development only): every
    *Refresh tracking* moves one step (picked up → in transit → out for
    delivery → delivered). PIN codes starting `99` aren't served; `98` are
    served without cash on delivery.
- **Delivery checks** by PIN code on the product page and at checkout use the
  pickup PIN from `/admin/settings` → Business. Unknown results never block a
  sale.
- **Cancelling** a paid order refunds it in full through Razorpay; stock and
  the coupon use come back.
- **Returns and exchanges** (`/admin/returns`): approve (books a return pickup
  with Shiprocket) → received (optionally back into stock) → refund, or send the
  new size as a ₹0 order. COD orders are refunded by UPI/bank transfer: the
  admin records the reference.
- **Refunds** are recorded before Razorpay is called, so a failure can be
  retried from the order page; Razorpay's `refund.*` webhooks settle them.
- **Reviews** come only from delivered orders and show after an admin approves
  them (`/admin/reviews`).
- **Banners** (`/admin/banners`): the first live one is the home page hero, the
  rest show as tiles. Optional start and end times (India time).
- **Emails** for shipped, delivered, cancelled, return decisions, refunds and
  exchanges are best effort: a failed email never undoes the action.
- **Stock on product pages is always current:** pages are cached, but every
  stock change (orders, cancellations, returns, exchanges, expiry) expires
  that product's cached stock (`server/stock-cache.ts`).
- **Policy pages** (`/policies/about|contact|shipping|returns|privacy|terms`)
  are written from the Business settings. Have them reviewed before launch.

**Email:** order confirmations go through Resend when `RESEND_API_KEY` and
`EMAIL_FROM` are set, otherwise they're printed to the server log. Each order's
email is sent once (`Order.confirmationEmailSentAt`).

After a schema change, restart `npm run dev`: a running dev server keeps the
Prisma client it started with.

Uploaded product photos are re-encoded to WebP and stored in `UPLOAD_DIR`
(default `./uploads`, not committed), served from `/media/…`. Before launch
this moves to Cloudinary or S3-compatible storage (see `lib/storage.ts`).

The seed gives the sample products placeholder photos from
`prisma/sample-photos` (free Pexels photos; see `CREDITS.md` there) and adds
three home page banners, only where none exist yet. Replace them with photos
of your own stock before launch.

`LOCAL_PRISMA_DEV=1` in `.env` is for the local `prisma dev` database, which
serves one connection at a time: it releases idle connections at once and
makes `npm run build` prerender with a single worker. Leave it unset in
production.

Google sign-in turns on automatically when `GOOGLE_CLIENT_ID` and
`GOOGLE_CLIENT_SECRET` are set (redirect URI:
`http://localhost:3000/api/auth/callback/google`).

### Scripts

| Command | Does |
|---|---|
| `npm run dev` | Development server (starts the local database first) |
| `npm run build` / `npm start` | Production build / server (the database must be running) |
| `npm test` | Unit tests (Vitest) |
| `npm run test:integration` | Database tests for `server/` (Vitest; starts the local database first) |
| `npm run test:e2e` | Browser tests (Playwright; starts its own dev server with the test payment window and test courier, so stop `npm run dev` first. Needs seed data. First time: `npx playwright install chromium`) |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |
| `npm run db:start` / `db:stop` | Start / stop the local database |
| `npm run db:migrate` | Apply schema changes and regenerate the Prisma client |
| `npm run db:seed` | Load sample data (safe to re-run) |
| `npm run db:studio` | Browse the database in Prisma Studio |

## How the code is organised

```
app/
  (store)/        storefront pages (home, account …) with the store header/footer
  (auth)/         sign-in and sign-up
  admin/          admin panel (admins only)
  api/auth/       Better Auth endpoints
  api/admin/uploads/  admin image upload (re-encodes to WebP)
  api/webhooks/razorpay/  Razorpay webhook (signature-checked, de-duplicated)
  api/webhooks/courier/   Shiprocket tracking webhook (token-checked)
  api/cron/orders/    scheduled job: expire unpaid orders, resend emails, tracking, old guest bags
  (store)/account/orders/  customer orders, tracking, invoice, returns, reviews
  (store)/policies/   policy pages built from the business settings
  sitemap.ts robots.ts
  media/          serves uploaded images
components/
  ui/             shadcn/ui components
  store/ admin/ auth/
  store/shopper/  bag panel, bag page, wishlist hearts, and the client state
                  that holds the visitor's bag and wishlist
  store/checkout/ checkout page, Razorpay window, development test payment
  store/address/  address form and address book
  orders/         order status badges, action buttons, the GST invoice
server/           business logic and database reads/writes (server-only)
lib/
  db.ts           Prisma client
  auth.ts         Better Auth configuration
  session.ts      getCurrentUser / requireUser / requireAdmin
  money.ts        paise ⇄ ₹ helpers
  catalog/        sizes, variant matrix + SKUs, listing filters (URL ⇄ query)
  cart/           bag rules (quantity limits, line problems, totals), cookie name
  checkout/       pricing: coupons, delivery charge, COD rules
  invoice.ts      GST invoice maths (inclusive split, CGST/SGST/IGST, numbering)
  orders/ returns.ts  order and return statuses, return window
  shipping/       courier status mapping, webhook parsing
  policies.ts     policy page text
  payments/       Razorpay signature checks
  emails/         email templates
  email.ts        sends email (Resend, or the server log)
  validators/     Zod schemas
  storage.ts      uploaded-file storage (local disk for now)
prisma/           schema, migrations, seed
proxy.ts          quick sign-in redirect for /account and /admin
tests/unit/        Vitest unit tests
tests/integration/ Vitest tests against the local database
tests/e2e/         Playwright browser tests
```

## Rules to keep

- **Money is whole paise** (`₹1 = 100`) in every `…Paise` column and variable.
  Use `lib/money.ts` to display or parse it. GST rates are basis points
  (`500` = 5%).
- **Authorise on the server, close to the data.** Every admin page, Server
  Action and Route Handler calls `requireAdmin()`; every account page calls
  `requireUser()`. `proxy.ts` only checks that a cookie exists and is not a
  security boundary.
- **Cache Components is on.** Anything that reads the session, cookies or
  search params must sit inside `<Suspense>` (or a `loading.tsx`). Shared
  catalogue reads use `"use cache"` with the `catalog` tag; call
  `updateTag("catalog")` after admin edits. Under a shared layout (e.g. admin),
  each page needs its own `<Suspense>` around session/data reads so client
  navigations stay instant: the layout’s boundary doesn’t cover them.
- **Stock changes are deltas.** The product editor sends the stock it loaded
  (`originalStock`) and the new value; the server applies the difference and
  records a `StockMovement`, so sales made meanwhile aren’t overwritten.
- **The server decides what's in the bag.** Prices, stock limits and
  quantities come from the database on every read; Server Actions only take a
  variant id and a quantity, and check both.
- **Order and payment changes are guarded and repeatable.** Stock, coupon
  uses and order status change through `updateMany` calls that name the state
  they expect (`stock >= qty`, `status: "PENDING_PAYMENT"` …), so a repeated
  webhook, a double click or a race does nothing the second time. Payment
  results are trusted only after their Razorpay signature checks out.
- **Prisma stays on version 7.** Better Auth's Prisma adapter supports
  Prisma ≤ 7, and Prisma 8 changes the query API.

## Author

**Nandhagopal Rajasekaran** | [GitHub](https://github.com/Nandhu0107) | [LinkedIn](https://www.linkedin.com/in/nandhagopal-r-/)
