# Shopify Store Intelligence, Apps & Catalog + MCP

[![Glama MCP Server](https://glama.ai/mcp/servers/Mr-Wolf-Dev/shopify-store-intel-mcp-server/badges/score.svg)](https://glama.ai/mcp/servers/Mr-Wolf-Dev/shopify-store-intel-mcp-server)

Find out **what a Shopify store runs on** and **what it sells**: active theme, 28 detectable apps and marketing pixels, payment and BNPL methods, public contact emails, social profiles, collections and `/products.json` pricing stats. Give it a list of domains and get one clean record per store.

It is a **keyless, HTTP-only Apify Actor** (no headless browser, no proxy, < 512 MB RAM) and a **Standby MCP Server** for AI agents such as Claude Desktop and Cursor.

- **Apify Store:** `https://apify.com/mr.wolf/shopify-store-intel-mcp-server`
- **Standby MCP endpoint:** `https://mr-wolf-1--shopify-store-intel-mcp-server.apify.actor/mcp`
- **Source code:** `https://github.com/Mr-Wolf-Dev/shopify-store-intel-mcp-server`

---

## What it extracts

- **Store and theme metadata:** Shopify platform detection, underlying `.myshopify.com` domain, active theme name and ID, currency, country code, homepage title and meta description.
- **28 apps and marketing pixels:** Klaviyo, Omnisend, Postscript, Attentive, Privy, Judge.me, Yotpo, Loox, Okendo, Stamped.io, Gorgias, Zendesk, Intercom, Recharge, Bold Commerce, Smile.io, Rebuy, Loop Returns, AfterShip, Triple Whale, Northbeam, Elevar, Google Tag Manager / GA4, Hotjar, Microsoft Clarity, Meta Pixel, TikTok Pixel, Pinterest Tag. Each app comes with a category (`email_marketing`, `reviews`, `support`, `subscriptions`, `upsell`, `loyalty`, `analytics`, `ads_pixel`, `returns`, `shipping`, `popup`).
- **Payments and BNPL:** Shop Pay, Apple Pay, Google Pay, PayPal, Klarna, Afterpay, Affirm, Sezzle.
- **Contacts and socials:** up to 10 public emails from the homepage and the first link found for Instagram, TikTok, Facebook, X/Twitter, YouTube, LinkedIn and Pinterest.
- **Catalog and pricing stats:** normalized products from `/products.json` and collections from `/collections.json`, with min/max/average price, on-sale count, in-stock count, top 5 vendors and top 5 product types.
- **Per-store error isolation:** every domain is processed on its own. If a store is unreachable or answers HTTP 429/403/5xx, its record has `isShopify: null` (unknown, never `false`), `httpStatus` and an `error` message, and the other stores are still analyzed. Stores with an `error` are **not billed**.

## Popular use cases

- **Ecommerce agencies and SaaS sales teams:** build lead lists of stores that use (or do not use) Klaviyo, Recharge, Gorgias or a competitor app.
- **Competitor research:** compare themes, app stacks, payment options and price ranges of up to 5 stores side by side.
- **Catalog and price monitoring:** schedule a run and track min/max/average prices, discounts and stock of a store's catalog.
- **AI agents:** let Claude or Cursor answer "which apps does this store use?" or "show me products under $50" through MCP.

---

## How to use

### As an Apify Actor (batch)

1. Open the Actor in the Apify Console and enter one or more store domains or URLs (`allbirds.com`, `https://www.gymshark.com/`).
2. Choose whether to fetch the product catalog and collections, and how many products per store.
3. Run it. Each store becomes one dataset record; export it as JSON, CSV or Excel, or read it from n8n, Make or the Apify API.

Input example:

```json
{
  "domains": ["allbirds.com", "gymshark.com"],
  "includeProducts": true,
  "maxProductsPerStore": 100,
  "includeCollections": true
}
```

Tech-stack only (cheaper, no product events):

```json
{
  "domains": ["allbirds.com", "gymshark.com"],
  "includeProducts": false,
  "includeCollections": false
}
```

### As an MCP server (Standby)

Connect any Streamable HTTP MCP client to the Standby endpoint with your Apify token:

```json
{
  "mcpServers": {
    "shopify-store-intel": {
      "url": "https://mr-wolf-1--shopify-store-intel-mcp-server.apify.actor/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_APIFY_API_TOKEN"
      }
    }
  }
}
```

Exposed MCP tools:

- `analyze_shopify_store(domain, includeProducts, maxProducts, includeCollections)`: full store stack, theme, apps, payments, contacts and catalog summary.
- `extract_shopify_products(domain, keyword, vendor, productType, minPrice, maxPrice, inStockOnly, limit)`: read `/products.json` (up to 250 products) and filter by keyword, vendor, product type, price range and stock.
- `compare_shopify_stores(domains, maxProductsPerStore)`: compare 1 to 5 stores on theme, apps, payment methods and pricing stats.

Claude Desktop (via `mcp-remote`) and Cursor snippets are in [`docs/integrations/mcp-clients.md`](./docs/integrations/mcp-clients.md). For local development the same tools are available over stdio: `node dist/main.js --stdio`.

---

## Input parameters

| Field                 | Type       | Description                                                                                       | Default            |
| --------------------- | ---------- | ------------------------------------------------------------------------------------------------- | ------------------ |
| `domains`             | `string[]` | Store domains or URLs. Protocol, path and duplicates are removed. An empty list produces no data. | `["allbirds.com"]` |
| `includeProducts`     | `boolean`  | Fetch `/products.json` and compute pricing stats.                                                 | `true`             |
| `maxProductsPerStore` | `integer`  | Maximum products read per store (`1`–`250`).                                                      | `50`               |
| `includeCollections`  | `boolean`  | Fetch `/collections.json` (first 50 collections).                                                 | `true`             |

---

## Output

One record per store. Example (real run, trimmed):

```json
{
  "domain": "allbirds.com",
  "storeUrl": "https://www.allbirds.com/",
  "isShopify": true,
  "myshopifyDomain": "weareallbirds.myshopify.com",
  "title": "Allbirds: Comfortable, Sustainable Shoes & Apparel",
  "metaDescription": "Allbirds: The world's most comfortable shoes, flats, and clothing made with natural materials like merino wool and eucalyptus. FREE shipping & returns.",
  "themeName": "[DNAM Theme July 2026]",
  "themeId": "130450260048",
  "currency": "USD",
  "countryCode": "US",
  "apps": [
    { "name": "Attentive", "category": "email_marketing" },
    { "name": "Triple Whale", "category": "analytics" },
    { "name": "Microsoft Clarity", "category": "analytics" }
  ],
  "appNames": ["Attentive", "Triple Whale", "Microsoft Clarity"],
  "paymentMethods": ["Apple Pay"],
  "emails": ["help@allbirds.com"],
  "socialLinks": {
    "instagram": "https://www.instagram.com/allbirds",
    "tiktok": "https://www.tiktok.com/@weareallbirds"
  },
  "catalogStatus": "rate_limited",
  "collectionsStatus": "rate_limited",
  "pricingStats": {
    "productCount": 0,
    "minPrice": null,
    "maxPrice": null,
    "avgPrice": null,
    "onSaleCount": 0,
    "inStockCount": 0,
    "topVendors": [],
    "topProductTypes": []
  },
  "products": [],
  "collections": [],
  "httpStatus": 200,
  "error": null,
  "extractedAt": "2026-11-26T16:59:31.341Z"
}
```

In this run the store answered `429` on `/products.json`, so `catalogStatus` is `rate_limited` and the store-level data is still returned.

### Fields

| Field                                                                | Description                                                                                                                                                                                  |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `domain`, `storeUrl`                                                 | Normalized input domain and final URL after redirects.                                                                                                                                       |
| `isShopify`                                                          | `true`/`false` from Shopify markers in the homepage HTML; `null` when the store could not be loaded.                                                                                         |
| `myshopifyDomain`, `themeName`, `themeId`, `currency`, `countryCode` | Shopify metadata found in the page, `null` when not exposed.                                                                                                                                 |
| `title`, `metaDescription`                                           | Homepage `<title>` and meta (or Open Graph) description.                                                                                                                                     |
| `apps`, `appNames`                                                   | Detected apps and pixels with category, and the same list as plain names.                                                                                                                    |
| `paymentMethods`                                                     | Detected payment and BNPL methods.                                                                                                                                                           |
| `emails`, `socialLinks`                                              | Public emails (max 10) and social profile URLs keyed by network.                                                                                                                             |
| `catalogStatus`, `collectionsStatus`                                 | `ok`, `rate_limited` (HTTP 429), `disabled` (401/403/404 or no JSON list), `skipped` (option off or store failed) or `error`.                                                                |
| `pricingStats`                                                       | `productCount`, `minPrice`, `maxPrice`, `avgPrice`, `onSaleCount`, `inStockCount`, `topVendors`, `topProductTypes`.                                                                          |
| `products`                                                           | `id`, `title`, `handle`, `vendor`, `productType`, `priceMin`, `priceMax`, `compareAtPriceMax`, `onSale`, `available`, `variantCount`, `tags`, `url`, `imageUrl`, `publishedAt`, `updatedAt`. |
| `collections`                                                        | `id`, `title`, `handle`, `productsCount`, `url`, `updatedAt`.                                                                                                                                |
| `httpStatus`, `error`                                                | Homepage HTTP status (`null` on network failure) and the failure reason (`null` on success).                                                                                                 |
| `extractedAt`                                                        | ISO 8601 timestamp of the analysis.                                                                                                                                                          |

The **Overview** tab of the dataset shows domain, Shopify flag, error, theme, currency, apps, payments and catalog status.

---

## Pricing (Pay-Per-Event)

| Event               | When it is charged                                                                         | FREE tier price | BRONZE   | SILVER   | GOLD and above |
| ------------------- | ------------------------------------------------------------------------------------------ | --------------- | -------- | -------- | -------------- |
| `apify-actor-start` | Once per run, one event per GB of memory (minimum one).                                    | $0.00005        | $0.00005 | $0.00005 | $0.00005       |
| `store-analyzed`    | Once per store loaded successfully in a batch run. Stores with an `error` are not charged. | $0.005          | $0.0045  | $0.004   | $0.0035        |
| `product-extracted` | Once per product written to the dataset in a batch run.                                    | $0.0005         | $0.00045 | $0.0004  | $0.00035       |
| `mcp-query`         | Once per MCP tool call in Standby mode (see below).                                        | $0.005          | $0.0045  | $0.004   | $0.0035        |

Higher Apify plans get the store discount automatically: 10% on BRONZE, 20% on SILVER, 30% on GOLD, PLATINUM and DIAMOND.

MCP calls are charged only as `mcp-query`, never as `store-analyzed` or `product-extracted`. `analyze_shopify_store` is charged only when the store loads, `compare_shopify_stores` only when at least one store loads, and `extract_shopify_products` on every call.

Example on the FREE tier: 2 stores with 50 products each = 2 × $0.005 + 100 × $0.0005 = **$0.06** (plus the start event). The same 2 stores with `includeProducts: false` cost **$0.01**.

---

## FAQ

**Do I need a Shopify API key, an account or a proxy?**
No. The Actor reads the public storefront homepage, `/products.json` and `/collections.json` over plain HTTP, the same pages any visitor can open.

**Why is `catalogStatus` `rate_limited` or `disabled`?**
Many large stores rate-limit `/products.json` (HTTP 429) or block it (401/403/404). The tech stack, contacts and theme are still returned; retry later or with fewer stores for the catalog.

**Why does a store show `isShopify: false`?**
None of the Shopify markers (`cdn.shopify.com`, `Shopify.theme`, `.myshopify.com`, Shopify wallet scripts) appear in the homepage HTML. Headless storefronts built on Shopify may not include these markers.

**Why was an app I know the store uses not detected?**
Detection matches known script and CDN patterns in the homepage HTML only. Apps loaded later by JavaScript, only on product or cart pages, or not in the list of 28 are not reported.

**Can I use it from n8n or Make?**
Yes. Templates are in [`docs/integrations/n8n-workflow.json`](./docs/integrations/n8n-workflow.json) and [`docs/integrations/make-scenario.json`](./docs/integrations/make-scenario.json).

---

## Limitations

- **One catalog page per store:** `/products.json` is read once with `limit` up to 250 products, without pagination. Stores with larger catalogs return their first 250 products only. Collections are limited to the first 50.
- **Homepage-only detection:** apps, payments, emails and socials come from the homepage HTML. No other pages are crawled and no JavaScript is executed.
- **Emails are pattern-matched:** `mailto:` links and email-like strings in the HTML are collected (max 10). Some may be addresses of third-party services rather than the store's support contact.
- **Prices are in the store's display currency** as published in `/products.json`; no currency conversion is applied. `avgPrice` uses each product's lowest variant price.
- **Sequential, no proxies:** stores are analyzed one after another with a 15-second timeout per request. Stores behind bot protection answer 403/429 and are reported with an `error`.
- This Actor is an independent tool, not affiliated with or endorsed by Shopify. Use the data in line with each store's terms and applicable law.

---

## Quick REST API call

```bash
curl -X POST "https://api.apify.com/v2/acts/mr.wolf~shopify-store-intel-mcp-server/run-sync-get-dataset-items?token=YOUR_APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"domains": ["allbirds.com"], "maxProductsPerStore": 20}'
```

## Local development

```bash
npm run typecheck && npm run lint && npm test && npm run build
apify run --purge
```

## Related HTTP-Only MCP Actors by Mr. Wolf

All Actors run HTTP-only (< 512 MB RAM, zero headless browsers) with Pay-Per-Event pricing and Streamable HTTP Standby MCP endpoints:

| Actor                                          | Use Case                                                   | Apify Store                                                           | Source                                                                |
| ---------------------------------------------- | ---------------------------------------------------------- | --------------------------------------------------------------------- | --------------------------------------------------------------------- |
| **EU VAT Validator (VIES) & GLEIF LEI Lookup** | GLEIF LEI parent trees, EU VIES VAT, French SIRENE         | [Apify Store](https://apify.com/mr.wolf/global-kyb-entity-mcp-server) | [GitHub](https://github.com/Mr-Wolf-Dev/global-kyb-entity-mcp-server) |
| **FDA Recalls, 510(k) & Clinical Trials**      | openFDA recalls, 510(k) clearances, ClinicalTrials.gov v2  | [Apify Store](https://apify.com/mr.wolf/pharma-regulatory-mcp-server) | [GitHub](https://github.com/Mr-Wolf-Dev/pharma-regulatory-mcp-server) |
| **SEC EDGAR Filings & XBRL Financials**        | 10-K, 10-Q, 8-K, Form 4 & US-GAAP XBRL metrics             | [Apify Store](https://apify.com/mr.wolf/sec-edgar-mcp-server)         | [GitHub](https://github.com/Mr-Wolf-Dev/sec-edgar-mcp-server)         |
| **Tech & Startup Jobs (4 ATS APIs)**           | Greenhouse, Lever, Ashby, SmartRecruiters + hiring signals | [Apify Store](https://apify.com/mr.wolf/ats-jobs-mcp-server)          | [GitHub](https://github.com/Mr-Wolf-Dev/ats-jobs-mcp-server)          |
| **B2B Domain Intel & Email Verifier**          | DNS/MX/SPF/DMARC deliverability, tech stack & contacts     | [Apify Store](https://apify.com/mr.wolf/domain-intel-mcp-server)      | [GitHub](https://github.com/Mr-Wolf-Dev/domain-intel-mcp-server)      |
| **EU Public Tenders & Grants (TED Europa)**    | European procurement notices by CPV, country & budget      | [Apify Store](https://apify.com/mr.wolf/eu-tenders-mcp-server)        | [GitHub](https://github.com/Mr-Wolf-Dev/eu-tenders-mcp-server)        |
| **SAM.gov US Federal Contracts**               | Keyless US federal RFPs, NAICS & contracting officers      | [Apify Store](https://apify.com/mr.wolf/us-sam-tenders-mcp-server)    | [GitHub](https://github.com/Mr-Wolf-Dev/us-sam-tenders-mcp-server)    |
