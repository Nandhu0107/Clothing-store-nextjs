# Going live

The code is ready for a first launch. These steps need your accounts, keys and
decisions, so they're a checklist rather than something the app does itself.
Do them in order; each one says how to check it worked.

> Keys and passwords go only into your host's environment settings (or `.env`
> on a server). Never paste them into chat, email, tickets or the code.

## 1. Pick hosting

| | Vercel + Neon (simplest) | Your own server (VPS) + Docker |
|---|---|---|
| App | Vercel project from this repo | `npm ci && npm run build && npm start` behind Nginx/Caddy (HTTPS) |
| Database | Neon Postgres, region **Mumbai/Singapore** | Postgres on the same server, or a managed one |
| Images | **Must move to Cloudinary or Cloudflare R2 first**: Vercel's disk isn't kept between deploys | Local disk works: keep `UPLOAD_DIR` on a backed-up volume |
| Scheduled job | `vercel.json` runs `/api/cron/orders` every 15 minutes | A crontab line (below) |
| Cost to start | Free tiers, then pay as you grow | ₹500–1,500 a month for a small VPS |

Pick a region close to India for the app and the database, so pages load fast
and personal data stays nearby (good practice under the DPDP Act).

## 2. Database

1. Create the production database and copy its connection string into
   `DATABASE_URL`. Leave `LOCAL_PRISMA_DEV` and `SHADOW_DATABASE_URL` unset.
   Set `DATABASE_POOL_MAX` to what your plan allows (e.g. 10).
2. Apply the schema: `npx prisma migrate deploy` (Vercel: add it to the
   build command, `prisma migrate deploy && next build`).
3. **Don't run the full seed in production**: it adds sample products and
   sample business details. Instead, sign up on the live site with your own
   email, then open Prisma Studio against the production database
   (`npx prisma studio`) and set your user's `role` to `admin`.
4. Turn on daily backups with point-in-time restore. Order and invoice
   records must be kept for 8 years.

Check: `/admin` opens for your account and shows the dashboard.

## 3. Environment settings

| Setting | Value |
|---|---|
| `NEXT_PUBLIC_SITE_URL`, `BETTER_AUTH_URL` | `https://your-domain.in` |
| `NEXT_PUBLIC_STORE_NAME` | Your store name |
| `BETTER_AUTH_SECRET` | A new random value (not the development one) |
| `CRON_SECRET` | A new random value, letters and numbers only |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | From step 4 |
| `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD`, `SHIPROCKET_WEBHOOK_TOKEN` | From step 5 |
| `RESEND_API_KEY`, `EMAIL_FROM`, `ORDER_NOTIFY_EMAIL` | From step 6 |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional: Google sign-in |

**Never set `PAYMENT_GATEWAY=fake` or `SHIPPING_PROVIDER=fake` in
production.** The app refuses to start payments or shipping with them there.

Random values: `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`

## 4. Razorpay (payments)

1. Finish KYC and website verification. Razorpay checks the policy pages,
   which are at `/policies/…` and linked from the footer.
2. Settings → API keys → generate **live** keys and set them as above.
3. Payment capture: **automatic**.
4. Webhooks → `https://your-domain.in/api/webhooks/razorpay`, secret =
   `RAZORPAY_WEBHOOK_SECRET`, events: `payment.captured`, `payment.failed`,
   `order.paid`, `refund.processed`, `refund.failed`.

Check: the real prepaid order in step 9 shows as paid in `/admin/orders`.

## 5. Shiprocket (shipping)

1. Add your pickup address in Shiprocket. Note its **pickup location name**.
2. Settings → API → Configure → create an **API user** (a separate email from
   your login) and set `SHIPROCKET_EMAIL` / `SHIPROCKET_PASSWORD`.
3. Settings → API → Webhooks: URL `https://your-domain.in/api/webhooks/courier`,
   token = `SHIPROCKET_WEBHOOK_TOKEN`. (The path avoids the words Shiprocket
   rejects in webhook URLs.)
4. In `/admin/settings` → Business, set the pickup PIN code and the same pickup
   location name.

Without Shiprocket, the store still works: the admin types the courier name and
AWB number when shipping, and marks orders delivered by hand.

Check: the product page's "Check delivery" gives a delivery estimate for a PIN.

## 6. Email (Resend)

1. Add and verify your domain in Resend (DNS records).
2. Set `RESEND_API_KEY` and `EMAIL_FROM` (e.g. `Your Store <orders@your-domain.in>`).

Check: the order confirmation email arrives (step 9).

## 7. Your business details and policies

1. `/admin/settings` → Business: legal name, GSTIN (if registered), state,
   address, contact email and phone, grievance officer, pickup PIN, parcel
   size, return window. These fill the GST invoices and the policy pages.
2. Read every page under `/policies/…`. They're plain-language starting
   points written from your settings; **have a lawyer or CA review them**,
   especially the privacy policy (DPDP Act) and returns.
3. Confirm the GST rate and HSN code on each product with your CA.

## 8. Scheduled job

Vercel: nothing to do (`vercel.json`). The Hobby plan runs it at most every 15
minutes, which is fine.

Server: add to crontab:

```
*/10 * * * * curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://your-domain.in/api/cron/orders > /dev/null
```

It expires unpaid orders (and returns their stock), resends missed emails,
refreshes shipment tracking, and clears old guest bags.

## 9. Final checks with real money

1. Place a small **prepaid** order and a **cash-on-delivery** order to your own
   address. Check the confirmation emails.
2. Ship both from `/admin/orders`; download the label and the invoice.
3. Watch the tracking update (webhook) until delivered.
4. Return one item and refund it; check the refund reaches your account.
5. Check `https://your-domain.in/sitemap.xml` and `/robots.txt`, and submit the
   sitemap in Google Search Console.

## Not set up yet (worth adding soon after launch)

- Error monitoring (e.g. Sentry) and uptime alerts.
- Image storage on Cloudinary/R2 (required on Vercel, see step 1).
- Rate limits on sign-in and checkout beyond Better Auth's defaults.
