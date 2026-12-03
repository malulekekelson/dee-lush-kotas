# Dee-Lush Kota's — *Cravings Made Delicious*

Online ordering for Dee-Lush Kota's, 6812 Molware Estate, Centurion.

- **Storefront** (`/`): mobile-first menu, live open/closed badge (Africa/Johannesburg time), customisable kotas (sauces, spices, remove ingredients, paid add-ons, kitchen notes), cart and checkout, Paystack or Cash in Person, order tracking.
- **Hidden admin portal** (`/<ADMIN_PATH_SLUG>`): kitchen order board, daily metrics, Out-of-Order stock controls, menu editor with photo upload, shop open/closed/busy override and hours.

**Stack:** Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS 4, running on **Cloudflare Workers** via `@opennextjs/cloudflare`, with **D1** (database), **R2** (photos) and **Paystack** (online payments).

---

## Contents

1. [Project structure](#project-structure)
2. [How it works](#how-it-works)
3. [Local development](#local-development)
4. [Deploying to Cloudflare](#deploying-to-cloudflare)
5. [Custom domain & DNS](#custom-domain--dns)
6. [Paystack setup](#paystack-setup)
7. [Using the admin portal](#using-the-admin-portal)
8. [Environment variables & secrets](#environment-variables--secrets)
9. [API reference](#api-reference)
10. [Operations notes](#operations-notes)

---

## Project structure

```
migrations/
  0001_schema.sql            D1 schema (schema.sql)
  0002_seed.sql              Menu, ingredients, sauces, add-ons, hours, settings (seed.sql)
  0003_spices.sql            Spice options (starter list) + per-item spices switch
scripts/
  hash-passcode.mjs          Generates ADMIN_PASSCODE_HASH
src/
  app/
    page.tsx                 Storefront
    order/[code]/page.tsx    Order confirmation + live tracking (+ Paystack return)
    track/page.tsx           Look up an order by code
    [slug]/...               Hidden admin portal (404 unless slug == ADMIN_PATH_SLUG)
    media/[...key]/route.ts  Serves menu photos from R2
    api/
      menu, shop                     Public menu + live shop status
      orders, orders/quote, orders/[code]
      paystack/verify, paystack/webhook
      admin/...                      Auth-guarded admin endpoints (404 without a session)
  components/
    storefront/              Storefront, item customiser, cart/checkout sheet, tracker
    admin/                   Orders board, stock manager, menu editor, shop settings
    ui/                      Sheet, status badge, food image
  db/                        D1 queries (client, menu, orders, settings)
  lib/
    pricing.ts               Pricing rules (shared; the server is authoritative)
    hours.ts                 SAST open/closed logic
    validation.ts            Zod schemas
    server/                  auth, paystack, http helpers, order service
wrangler.jsonc  open-next.config.ts  next.config.ts  .env.example
```

## How it works

**Server-side pricing.** The browser sends only item ids, quantities and options. `/api/orders` reloads the menu from D1, re-runs `priceCart()` (prices, add-ons, availability, sauce rules) and stores the server total. Any `total` the client sends is ignored. The checkout also calls `/api/orders/quote` so customers see the server total before paying.

**Out of Order.**
- *Global:* `ingredients.is_available = 0` marks an ingredient out across the menu. Add-ons linked to it are disabled too.
- *Per item:* `menu_item_ingredients.is_out_of_order = 1` marks it out on one item only (e.g. Cheese on Cheesy Russian Kota).
- A **removable** ingredient that is out is badged, its checkbox is disabled, and it is left out automatically (the kitchen sees "Out of order (left out): Cheese").
- A **core** ingredient (not removable, e.g. Vienna on a Vienna Kota) that is out makes the whole item unorderable.
- The server re-checks all of this when an order is placed, so stale browser data can't get round it.

**Shop status.** `auto` follows the operating hours in SAST (UTC+2 all year). Outside hours, orders are accepted as **pre-orders** if that setting is on. Admins can force `open`, `busy` (orders allowed, with a delay warning) or `closed` (no orders).

**Payments.**
- *Cash in Person:* the order is created as `received` with payment status **Pending Cash**. It becomes **Paid** when the kitchen marks it Completed.
- *Paystack:* the order is created as `pending_payment` (**Unpaid**) and the server initialises a Paystack transaction for the server total, in cents, ZAR. The order **only reaches the kitchen once the server has verified the payment**: either when the customer returns (`/api/paystack/verify` → Paystack `transaction/verify`) or through the signed webhook. Both paths check the reference, the amount and the currency against D1, then update the order with a conditional `UPDATE … WHERE payment_status <> 'paid'`. Duplicate webhooks are recorded in `paystack_events` and ignored.

**Order status flow:** `Received → Preparing → Ready → Completed`, or `Cancelled` from any open state. Transitions are validated on the server and use optimistic concurrency (`WHERE status = <current>`).

**Admin security.**
- The admin path is a secret slug (`ADMIN_PATH_SLUG`). Any other value of `[slug]` returns 404. There are no links to it from the storefront, `robots.txt` or a sitemap.
- The passcode is checked against a PBKDF2-SHA256 hash (`ADMIN_PASSCODE_HASH`), and login is throttled to 5 failures per 15 minutes per IP.
- A successful login sets an HMAC-signed session cookie (`HttpOnly`, `Secure`, `SameSite=Lax`, 12 h). Rotating `SESSION_SECRET` or the passcode hash signs everyone out.
- `/api/admin/*` returns **404** without a valid session, and mutating requests must also come from the same origin.
- No secret is ever sent to the browser. Nothing uses a `NEXT_PUBLIC_` variable.

**Images.** Uploads are checked by their magic bytes (JPEG/PNG/WebP), limited to 5 MB, stored in R2 as `menu/<uuid>.<ext>` and served from `/media/…` with immutable caching (or from your public R2 domain if `MEDIA_BASE_URL` is set). Replacing or deleting a photo removes the old object.

---

## Local development

Prerequisites: Node.js 20+ and npm. On Windows the OpenNext build works natively (tested). WSL is also fine.

```bash
npm install
cp .env.example .dev.vars          # dev-only defaults; admin passcode is "change-me-now"
npm run db:migrate:local           # creates + seeds the local D1 database (.wrangler/state)
npm run dev                        # http://localhost:3000
```

- Storefront: <http://localhost:3000>
- Admin: <http://localhost:3000/ops-dlk-94x> (passcode `change-me-now`)

`next dev` gets real local D1/R2 bindings through `initOpenNextCloudflareForDev()` in `next.config.ts`.

**Run the real Worker locally (workerd)** before deploying:

```bash
npm run preview                    # opennextjs-cloudflare build && preview
```

**Paystack in development:** put your `sk_test_…` key in `.dev.vars`. Webhooks can't reach `localhost`, but the return-URL verification works without them. To test webhooks, expose your dev server with a tunnel (e.g. `cloudflared tunnel --url http://localhost:8787`) and set that URL in the Paystack test dashboard.

Other scripts: `npm run typecheck`, `npm run cf-typegen` (regenerates `cloudflare-env.d.ts` after you change `wrangler.jsonc`).

---

## Deploying to Cloudflare

### 1. Log in

```bash
npx wrangler login
```

### 2. Create the D1 database

```bash
npx wrangler d1 create dee-lush-kotas-db
```

Copy the printed `database_id` into `wrangler.jsonc` → `d1_databases[0].database_id`.

### 3. Create the R2 bucket

```bash
npx wrangler r2 bucket create dee-lush-kotas-media
```

### 4. Apply the schema and seed data to production D1

```bash
npm run db:migrate:remote          # = wrangler d1 migrations apply DB --remote
```

Check it:

```bash
npx wrangler d1 execute DB --remote --command "SELECT name, price_cents FROM menu_items ORDER BY id"
```

### 5. Set production vars and secrets

In `wrangler.jsonc` → `vars`, set `SITE_URL` to your public origin (e.g. `https://deelushkotas.co.za`). Then:

```bash
# A long, unguessable admin path, e.g. "ops-dlk-" + random:
node -e "console.log('ops-dlk-' + require('crypto').randomBytes(9).toString('base64url'))"
npx wrangler secret put ADMIN_PATH_SLUG

# Admin passcode hash (use a strong passcode; share it only with staff):
npm run hash-passcode -- "a-long-staff-passcode"
npx wrangler secret put ADMIN_PASSCODE_HASH          # paste the pbkdf2-sha256$... line

# Session signing key:
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
npx wrangler secret put SESSION_SECRET

# Paystack live secret key (Dashboard → Settings → API Keys & Webhooks):
npx wrangler secret put PAYSTACK_SECRET_KEY
```

> `wrangler secret put` on a Worker that doesn't exist yet creates it. If you prefer, deploy once first (step 6) and then add the secrets.

### 6. Build and deploy

```bash
npm run deploy                     # opennextjs-cloudflare build && opennextjs-cloudflare deploy
```

The Worker is now live at `https://dee-lush-kotas.<your-subdomain>.workers.dev`.

---

## Custom domain & DNS

1. **Add the domain to Cloudflare** (Dashboard → *Add a domain*) and change the nameservers at your registrar (e.g. your `.co.za` registrar) to the two Cloudflare nameservers shown. Wait until the zone is **Active**.
2. **Attach the domain to the Worker.** Uncomment `routes` in `wrangler.jsonc` and set your hostnames:
   ```jsonc
   "routes": [
     { "pattern": "deelushkotas.co.za", "custom_domain": true },
     { "pattern": "www.deelushkotas.co.za", "custom_domain": true }
   ]
   ```
   then `npm run deploy`. With `custom_domain: true`, Cloudflare creates the DNS records and the TLS certificate for you. Don't add conflicting A/CNAME records by hand.
   *(Alternatively: Workers & Pages → dee-lush-kotas → Settings → Domains & Routes → Add → Custom domain.)*
3. Set `SITE_URL` in `wrangler.jsonc` to the same origin and redeploy. It is used for the Paystack callback URL.
4. Recommended zone settings: SSL/TLS mode **Full (strict)** and **Always Use HTTPS** on.
5. *(Optional)* **Public R2 domain for images:** R2 → `dee-lush-kotas-media` → Settings → Custom Domains → add e.g. `media.deelushkotas.co.za`, then set `MEDIA_BASE_URL` to `https://media.deelushkotas.co.za` and redeploy. If you leave it empty, images are served by the Worker at `/media/...`, which works fine.
6. *(Optional)* Redirect `www` → apex with a Single Redirect rule.

---

## Paystack setup

1. Dashboard → **Settings → API Keys & Webhooks**.
2. **Webhook URL:** `https://<your-domain>/api/paystack/webhook`. Do this for **Test** and **Live** modes separately.
3. The callback URL is set per transaction by the server (`<SITE_URL>/order/<code>`), so the dashboard callback URL isn't used.
4. Use `sk_test_…` until you've placed a test order end to end, then switch the secret to `sk_live_…`:
   `npx wrangler secret put PAYSTACK_SECRET_KEY`.
5. Refunds for cancelled online orders are made in the Paystack dashboard. The admin portal reminds staff about this when they cancel a paid online order.

Test cards: see Paystack docs → *Test Payments*.

---

## Using the admin portal

Open `https://<your-domain>/<ADMIN_PATH_SLUG>` and sign in with the passcode. Bookmark it on the kitchen device. Nothing on the public site links to it.

| Tab | What it does |
| --- | --- |
| **Orders** | Kitchen queue (auto-refresh every 15 s, chime on new orders). Filter by status and by payment (Paystack / Cash). Each order shows its payment state: Paid / Pending Cash / Unpaid. One-tap **Mark Preparing → Ready → Completed** (cash orders: "Cash received · Complete") or **Cancel**. Daily metrics: total orders, Paystack revenue, cash orders/total/collected, cancelled and awaiting payment. Pick any date. |
| **Stock** | Turn ingredients Out of Order across the whole menu; tap an ingredient on one item to mark it out there only; mark whole items Sold out; switch sauces and spices on/off, add or delete them; edit add-on prices and switch add-ons on or off; add new ingredients, sauces and add-ons. |
| **Menu** | Create and edit items: name, category (or a new one), price in rand, description, display order, ingredients (removable or core), sauce choice, spices on/off, add-ons, availability, and **photo upload** (JPEG/PNG/WebP ≤ 5 MB → R2). Delete items. |
| **Shop** | Override **Auto / Open / Busy / Closed**, busy message, pre-orders on or off, delivery on or off and fee, max sauces and max spices per item, and weekly operating hours. |

> **Seeded spices** (Chip Spice, Aromat, Chilli, Peri-Peri, Salt & Vinegar) are a starter list — rename by deleting and re-adding under **Stock**. Spices are free and optional (up to 2 per item by default).
>
> **Seeded add-ons** (Extra Cheese R5, Extra Egg R6, Extra Vienna R7, Extra Polony R5, Extra Chips R6, Extra Atchaar R3) are a starter set, not prices from the printed menu. Adjust or switch them off under **Stock** before going live. The delivery fee starts at R0.

---

## Environment variables & secrets

| Name | Where | Purpose |
| --- | --- | --- |
| `DB` | binding (`wrangler.jsonc`) | D1 database |
| `MEDIA_BUCKET` | binding (`wrangler.jsonc`) | R2 bucket for photos |
| `SITE_URL` | var | Public origin, used for Paystack callback URLs |
| `MEDIA_BASE_URL` | var (optional) | Public R2 domain; empty = serve via `/media/*` |
| `ADMIN_PATH_SLUG` | **secret** | Hidden admin path segment (≥ 6 chars; admin is disabled if unset) |
| `ADMIN_PASSCODE_HASH` | **secret** | `pbkdf2-sha256$…` from `npm run hash-passcode` |
| `SESSION_SECRET` | **secret** | ≥ 32 chars, signs admin session cookies |
| `PAYSTACK_SECRET_KEY` | **secret** | Paystack secret key (server only) |

Locally, all of these come from `.dev.vars` (copy `.env.example`). `.dev.vars` and `.env*` are git-ignored.

---

## API reference

Public:

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/menu` | Menu with resolved availability |
| GET | `/api/shop` | Open/closed status, hours, delivery + sauce settings |
| POST | `/api/orders/quote` | `{ lines, fulfillment }` → server-priced quote |
| POST | `/api/orders` | Place order (cash or paystack) → `{ code, paymentUrl }` |
| GET | `/api/orders/:code` | Public tracking (first name, items, status; no phone/email) |
| GET | `/api/paystack/verify?reference=` | Server-to-server verification on return from Paystack |
| POST | `/api/paystack/webhook` | Signed Paystack webhook (`charge.success`) |
| GET | `/media/menu/<uuid>.<ext>` | Menu photo from R2 |

Admin (session cookie required; 404 otherwise):

`POST /api/admin/login` · `POST /api/admin/logout` · `GET /api/admin/orders?date&status&payment` · `PATCH /api/admin/orders/:id` · `GET /api/admin/summary?date` · `GET|POST /api/admin/menu` · `PUT|PATCH|DELETE /api/admin/menu/:id` · `POST|DELETE /api/admin/menu/:id/image` · `PATCH /api/admin/menu/:id/ingredients/:ingredientId` · `GET|POST /api/admin/ingredients` · `PATCH /api/admin/ingredients/:id` · `POST /api/admin/sauces` · `PATCH|DELETE /api/admin/sauces/:id` · `POST /api/admin/spices` · `PATCH|DELETE /api/admin/spices/:id` · `POST /api/admin/extras` · `PATCH /api/admin/extras/:id` · `GET|PUT /api/admin/settings`

---

## Operations notes

- **Schema changes:** add a new numbered file in `migrations/`, then run `npm run db:migrate:local` and `npm run db:migrate:remote`. Don't edit migrations that are already applied.
- **Backups:** D1 Time Travel lets you restore to any point in the last 30 days (`npx wrangler d1 time-travel --help`).
- **Logs:** `observability` is enabled; view them in Workers → dee-lush-kotas → Logs, or run `npx wrangler tail`.
- **Unpaid online orders** stay under *Awaiting payment*. The customer can resume payment from their order page. Cancel stale ones from the admin board.
- **Next.js version is pinned to 16.4.6.** Next 16.5.0 adds a runtime manifest `require()` that `@opennextjs/cloudflare` 1.20.19 doesn't patch yet (every request returns 500). Upgrade Next only together with an OpenNext release that supports it, and test with `npm run preview` first.
- **Abuse protection (optional):** consider a Cloudflare WAF rate-limiting rule on `POST /api/orders`, or adding Turnstile to checkout.
