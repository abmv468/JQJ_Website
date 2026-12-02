# JQD Group — E-Commerce Storefront

Natural stone jewellery storefront for **Jewellery Quintessential**, built with Next.js 14 (App Router), Tailwind CSS, Supabase, Airwallex and Resend.

## Getting started

```bash
npm install
cp .env.local.example .env.local   # then fill in your keys
npm run dev                        # http://localhost:3000
```

> This project uses a **portable Node.js** if a system install isn't available.
> Node + npm live at `%LOCALAPPDATA%\node-portable\node-v20.18.0-win-x64`.
> Add that folder to your PATH, or run commands with the full path.

## Scripts

| Command                    | Description                                                                  |
| -------------------------- | ---------------------------------------------------------------------------- |
| `npm run dev`              | Start the dev server on http://localhost:3000                                |
| `npm run build`            | Production build (TypeScript + lint checks)                                  |
| `npm run start`            | Serve the production build                                                   |
| `npm run lint`             | ESLint                                                                       |
| `npm run typecheck`        | `tsc --noEmit`                                                               |
| `npm test`                 | Vitest checkout, inventory, and schema contract tests                        |
| `npm run test:e2e`         | Playwright checkout smoke (build with fake env first; see `docs/TESTING.md`) |
| `npm run db:seed:generate` | Regenerate `supabase/seed.sql` from `data/products.ts`                       |

## Pages

- `/` — Home (hero, latest collections, top products, shop by stone, story)
- `/women` and `/men` — Shopping experiences with distinct visual treatments
- `/shop` — Complete public catalog
- `/new` — New arrivals listing
- `/bracelets` — Bracelets (supports `?tag=limited` and `?stone=`)
- `/necklaces` — Necklaces
- `/products/[slug]` — Product detail (statically generated)
- `/cart` — Cart
- `/checkout` — Checkout (Airwallex Hosted Payment Page **or** Cash on Delivery)
- `/order-confirmation` — Handles Airwallex verify + COD
- `/auth/login` — Sign in / create account
- `/account` — Profile + order history
- `/admin` — Admin dashboard (gated by `ADMIN_EMAIL`)

The draft product selections for the shopping experiences are defined in
`data/proposed-shop-edits.ts` and require owner approval before publication.
Selections can overlap and do not alter product or checkout data. Shared
shopping links carry the selected experience in the URL; Shop All removes the
selection and shows the complete public catalog.

## Customer care and policies

- `/help` and `/policies` group help topics and policy documents.
- `/measure` includes a centimetre/inch fit calculator based on the existing
  guide and an illustrated wrist-measurement walkthrough. It does not select an
  inventory size or change the cart.
- `/faqs` provides searchable topics and keyboard-accessible disclosures.
  Visible answers and FAQ structured data use the same source.
  Search and calculator controls wait for hydration to prevent lost early
  input. Without JavaScript, FAQ disclosures and the written sizing guide
  remain available.
- `/gift-packaging` directs customers to confirm available packaging before
  ordering. It does not promise complimentary wrapping or specific packaging.
- `/track-order` links to dispatch-email guidance, authenticated account
  history, and shipping support. It is not a public order lookup or carrier API.
- `/refund-policy` and `/returns` share `data/returns-policy.ts`, preserving
  the existing eligibility, exceptions, and refund terms.
- `/repair` includes warranty enquiry guidance without introducing a new
  coverage period or guarantee. Existing policy URLs and effective dates remain.

`components/trust/SupportLayout.tsx` and `app/support.css` provide the shared
responsive help layout and light/dark experience tokens. Footer and sidebar
links use `data/support-navigation.ts`. The decorative customer-care still life
at `public/images/customer-care.webp` is AI-generated, not product or packaging
photography. It was generated with the available image tool when Higgsfield's
account endpoint was unavailable; no reference-brand assets were copied.

Validate with `npm test -- tests/unit/support-pages.test.ts` and
`npx playwright test support-pages.spec.ts` (after a test-environment build).

## Backend setup

1. Create a Supabase project. In the SQL editor, run every file in `supabase/migrations/` in filename order, then `supabase/seed.sql`.
2. Add Supabase URL + anon key + service role key to `.env.local`.
3. Add Airwallex sandbox keys and webhook secret (`AIRWALLEX_*` variables in `.env.local.example`).
4. Configure Airwallex webhook URL to `/api/webhooks/airwallex`.
5. (Optional legacy) Add Stripe test keys if you still use Stripe routes.
6. Add a Resend API key and a verified `EMAIL_FROM` address.

The storefront runs with **static product data** (`data/products.ts`) even
without backend keys. Checkout, orders, auth and admin require the keys above.

## Database

- `supabase/migrations/` is the source of truth for the schema. Every migration is idempotent, so re-running one is safe.
- `supabase/seed.sql` holds the catalog and is generated from `data/products.ts`. After changing the catalog, run `npm run db:seed:generate` and apply the new seed, so checkout prices and stock match the product pages. Re-running the seed updates product details but never resets stock.
- This Supabase project is for the store only. Don't give other systems write access to it.

## Inventory model

- `products` now supports base `sku`, `stock_count`, `low_stock_threshold`, and `in_stock`.
- `product_variants` stores sellable combinations (size/material) with per-variant SKU and stock.
- Checkout (Airwallex + COD) validates inventory before order creation and reserves stock during order persistence.
- Storefront and admin show low-stock/out-of-stock states and block purchases when unavailable.

## Order lifecycle & refunds

- Order status pipeline: `paid -> packed -> shipped -> delivered` (+ terminal `refunded`).
- Admin status updates are validated to prevent backward/invalid transitions.
- Partial refunds are supported via `orders.refunded_amount` and `order_refunds` history.
- Multiple partial refunds are allowed; orders auto-transition to `refunded` only when fully refunded.

## Branding

- Background `#010101`, gold accents `#BB9D7B` / `#E1C19D`
- Headings: Instrument Sans · Body: Manrope
- Logo: `public/JQD-logo.png`
- Currency: USD via `formatPrice()` in `lib/utils.ts`
