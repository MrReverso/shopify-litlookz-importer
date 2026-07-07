# Private Shopify Litlookz Importer

Local, personal-use importer for one Shopify store. This branch intentionally contains Phase 1 and Phase 2 only: app foundation, safe URL detection, Shopify connection testing, Litlookz single-product extraction, normalization, and editable preview.

It does not contain public OAuth, accounts, subscriptions, billing, Shopify App Store infrastructure, multi-store support, collection imports, size-chart extraction, or Shopify product creation yet.

## Current Phase

Phase 1:

- Next.js App Router with strict TypeScript
- Tailwind CSS admin-style dashboard
- Prisma + SQLite
- Zod environment validation
- Safe Litlookz URL parser and product/collection detection
- Server-only Shopify GraphQL client
- Shopify connection test endpoint
- `.env.example`, `.gitignore`, tests, and docs

Phase 2:

- Litlookz `/products/{handle}.js` extraction
- Product normalization for images, options, variants, prices, and compare-at prices
- Sanitized HTML description storage
- Product preview and editing
- Fixture-based tests with no live Litlookz dependency

## Install

```bash
npm install
cp .env.example .env
npm run db:generate
npm run db:migrate
```

If Prisma's schema engine fails on your local Node/OS combination, apply the checked-in SQLite migration directly:

```bash
sqlite3 prisma/dev.db < prisma/migrations/20260707143000_init/migration.sql
```

## Shopify Custom App Setup

Create a Shopify custom app in your store admin and install it to your own store. Put the real values in your local `.env`; never commit that file.

Minimum scope for Phase 1 connection testing:

- `read_products`

Later import phases will require write scopes, but they are not used in this branch.

## Environment

```env
DATABASE_URL="file:./dev.db"
SHOPIFY_STORE_DOMAIN="your-store.myshopify.com"
SHOPIFY_ADMIN_ACCESS_TOKEN="shpat_xxxxxxxxx"
SHOPIFY_API_VERSION="2026-07"
IMPORT_CONCURRENCY="1"
PLAYWRIGHT_HEADLESS="true"
```

The Shopify Admin token is only read by server route handlers and is never exposed to client-side code.

## Run

```bash
npm run dev
```

Open `http://localhost:3000`.

Use the Shopify test button after `.env` is configured. Paste a Litlookz product URL such as:

```text
https://www.litlookzstudio.com/products/example-product
```

Collection URLs are recognized by the parser, but collection importing starts in Phase 3 and is intentionally blocked here.

## Checks

```bash
npm run format:check
npm run lint
npm run test -- --run
npm run db:generate
npm run build
npx tsc --noEmit
```

## Security Notes

- `.env`, `.env.local`, SQLite database files, downloads, screenshots, temporary files, and logs are ignored.
- Source URLs must be HTTPS Litlookz Studio URLs.
- Unsupported domains, URL credentials, custom ports, fragments, and query parameters are rejected or stripped.
- Browser-submitted edited product JSON is validated with Zod before being saved.

## Not Implemented Yet

- Collection discovery/imports
- Background worker queue
- Size-chart extraction
- Shopify draft product creation
- Shopify media upload
- Dawn theme integration
