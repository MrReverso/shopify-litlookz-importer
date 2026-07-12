# Private Shopify Product Importer

A local, personal-use catalog workspace for reviewing and importing products from supported storefronts into one Shopify store. Litlookz Studio is the first source adapter. Products are always created as Shopify drafts.

## What It Does

- Accepts a supported product or collection URL.
- Discovers paginated collections in source order without loading every product in the request.
- Extracts product copy, images, options, variants, prices, SKUs, barcodes, and variant images.
- Extracts product-specific size charts from structured HTML first and Playwright as a fallback.
- Lets you edit products, choose images and variants, bulk-adjust prices, and assign a destination collection.
- Imports selected products as drafts, uploads files to Shopify, attaches size-chart metafields, and avoids duplicate products.
- Processes each catalog item independently through a persistent SQLite queue.

This is not a public Shopify app. It has no accounts, OAuth onboarding, billing, subscriptions, or multi-store support.

## Architecture

The Next.js app creates and edits import jobs. A separate worker extracts and publishes queued products. Source-specific behavior lives behind `SourceAdapter`; normalized catalog models, Shopify operations, size-chart extraction, queue logic, and UI code remain separate.

```text
Source URL -> SourceAdapter -> NormalizedProduct -> Review/edit -> Shopify draft
                   |                                  |
                   +-> collection discovery           +-> images, variants,
                   +-> size-chart extraction               collection, metafields
```

SQLite is the durable local queue. No Redis is required. Playwright uses one shared browser with a configurable page limit.

## Setup

Requirements: Node.js 22+, npm, and a Shopify custom app for your store.

```bash
npm ci
cp .env.example .env
npm run db:generate
npm run db:migrate
npx playwright install chromium
```

Fill in the local `.env` file. Never paste the Admin token into chat or commit it.

```env
DATABASE_URL="file:./dev.db"
SHOPIFY_STORE_DOMAIN="your-store.myshopify.com"
SHOPIFY_CLIENT_ID="your-dev-dashboard-client-id"
SHOPIFY_CLIENT_SECRET="your-dev-dashboard-client-secret"
SHOPIFY_API_VERSION="2026-07"
EXTRACTION_CONCURRENCY="3"
SHOPIFY_IMPORT_CONCURRENCY="1"
PLAYWRIGHT_HEADLESS="true"
PLAYWRIGHT_MAX_PAGES="3"
```

For current Dev Dashboard apps, the importer exchanges the Client ID and secret for a 24-hour access token and refreshes it automatically. Legacy admin-created custom apps can set `SHOPIFY_ADMIN_ACCESS_TOKEN` instead. All credentials and generated tokens remain server-side. The configured API version is used for every Admin GraphQL request.

## Shopify Scopes

Create and install a custom app in Shopify admin with:

- `read_products`
- `write_products`
- `read_files`
- `write_files`
- `read_content`
- `write_content`

Use the dashboard's **Test Shopify** button after adding the credentials.

## Run

Start these in separate terminals:

```bash
npm run dev
npm run worker
```

Open [http://localhost:3000](http://localhost:3000). Paste a Litlookz product or collection URL, wait for extraction, review the catalog, confirm content permission, and import the selected products.

The worker extracts three products concurrently by default while keeping Shopify publishing sequential to reduce throttling. You can import products that are ready while the rest of a collection continues extracting. The worker retries transient failures with backoff, one failed product does not stop a collection, and restarted workers recover interrupted extraction and publishing work independently.

## Size Charts In Dawn

The importer writes table charts to `custom.size_chart_data` and uploaded image/screenshot charts to the `custom.size_chart_file` file-reference metafield. It never stores local paths or relies on source image URLs in storefront metafields.

Copy the files from `shopify-theme/` into Dawn and follow [shopify-theme/README.md](shopify-theme/README.md). The snippet renders beside the size selector only when the product has chart data.

## Source Inspection

Inspect a public Litlookz product without importing or saving its content:

```bash
npm run inspect:litlookz -- "https://www.litlookzstudio.com/products/example"
```

## Verification

```bash
npm ci
npm run db:generate
npm run typecheck
npm run lint
npm run test
npm run build
```

CI runs the same checks on Node.js 22 without Shopify credentials.

## Current Limits

- Litlookz Studio is the only registered source adapter. The generic Shopify-store adapter is the base for future source-specific integrations.
- A real end-to-end publish requires your private Shopify custom-app credentials in local `.env`.
- Dawn theme files must be installed manually because this local tool does not modify your live theme.
- Source storefront changes can require adapter maintenance; extraction failures remain visible and retryable per product.

## Troubleshooting

- **Database table missing:** run `npm run db:migrate` after creating `.env`.
- **Shopify connection fails:** verify the store domain, token, API version, and scopes.
- **Items remain queued:** keep `npm run worker` running in the second terminal.
- **Chromium is missing:** run `npx playwright install chromium`.
- **Size chart is not found:** the product can still import; the preview reports `NOT_FOUND`.
- **Product is skipped:** the importer found the same source fingerprint locally or in Shopify metafields and reused the existing draft/product assignment.
