# Private Shopify Litlookz Importer

Local Next.js app and worker for importing Litlookz Studio product or collection URLs into one Shopify store as draft products.

## Installation

```bash
npm install
cp .env.example .env
npx playwright install chromium
npm run db:generate
npm run db:migrate
```

## Shopify Custom App Setup

Create a Shopify custom app in your store admin, install it, then copy the Admin API access token into `.env`.

Required scopes:

- `write_products`
- `read_products`
- `write_files`
- `read_files`
- `write_content`
- `read_content`

## Environment Variables

Use `.env.example` as the template. `SHOPIFY_ADMIN_ACCESS_TOKEN` is read only by server routes and the worker, never by browser code.

## Run

Start the app and worker in separate terminals:

```bash
npm run dev
npm run worker
```

Open `http://localhost:3000`, paste a Litlookz product or collection URL, review the extracted products, confirm permission, and import selected products.

## Product Imports

Product URLs use `/products/[handle]`. The worker fetches Shopify-style product JSON first, falls back to HTML, extracts a product-specific size chart with Playwright, and leaves the product in `READY_FOR_REVIEW`.

## Collection Imports

Collection URLs use `/collections/[handle]`. Discovery tries Shopify collection JSON, then paginated HTML. Each product is saved as its own queue item so failures do not stop the collection.

## Dawn Size Chart

Copy `shopify-theme/snippets/product-size-chart.liquid`, `shopify-theme/assets/product-size-chart.js`, and `shopify-theme/assets/product-size-chart.css` into Dawn. Follow `shopify-theme/README.md` to add the asset tags and render the snippet beside the Size selector.

## Tests

```bash
npm test
```

Fixtures live in `tests/fixtures` and do not depend on the live Litlookz site.

## Non-Destructive Source Inspection

You can inspect a Litlookz product without importing anything to Shopify:

```bash
npm run inspect:litlookz -- "https://www.litlookzstudio.com/products/example"
```

The command prints a sanitized summary only. It does not save downloaded product content or images.

## Validation Commands

```bash
npm ci
npm run db:generate
npm run typecheck
npm run lint
npm run test
npm run build
```

## Troubleshooting

- Shopify test fails: verify `SHOPIFY_STORE_DOMAIN`, token, and scopes.
- Worker does nothing: check that `npm run worker` is running and that items are selected.
- Size chart missing: the product can still be imported; the UI shows `NOT_FOUND`.
- Duplicate product skipped: the local `ImportedProduct` table already has the same source fingerprint.
- Prisma schema engine fails locally: the checked-in SQL migration can be applied with `sqlite3 prisma/dev.db < prisma/migrations/20260707143000_init/migration.sql` after setting `DATABASE_URL="file:./dev.db"`.
- If Playwright reports a missing browser for size-chart extraction, run `npx playwright install chromium`.
