import { Actor } from 'apify';
import {
  analyzeStoreHtml,
  computePricingStats,
  normalizeShopifyCollections,
  normalizeShopifyProducts,
} from '../domain/shopify-analyzer.js';
import {
  parseActorInput,
  type ActorInput,
  type ShopifyStoreIntel,
} from '../domain/shopify-schema.js';
import type { ShopifySource } from '../ports/shopify-source.js';
import type { BillingMeter } from '../shared/billing-meter.js';

export type ShopifyBillingEvent = 'store-analyzed' | 'product-extracted' | 'mcp-query';

export interface ExtractionDependencies {
  source: ShopifySource;
  billing: BillingMeter<ShopifyBillingEvent>;
  pushData: (items: ShopifyStoreIntel[]) => Promise<void>;
}

function errorMessage(err: unknown): string {
  if (err instanceof Error) {
    const code = (err as { code?: unknown }).code;
    return typeof code === 'string' && !err.message.includes(code)
      ? `${code}: ${err.message}`
      : err.message;
  }
  return String(err);
}

function describeHttpFailure(status: number): string {
  if (status === 429) return 'HTTP 429: rate limited by the store, try again later';
  if (status === 401 || status === 403) return `HTTP ${status}: access blocked by the store`;
  if (status >= 500) return `HTTP ${status}: store server error`;
  return `HTTP ${status}: homepage not available`;
}

/** Record for a store that could not be loaded: platform detection is unknown, not negative. */
function buildFailedIntel(
  domain: string,
  httpStatus: number | null,
  error: string,
  storeUrl?: string,
): ShopifyStoreIntel {
  return {
    domain,
    storeUrl: storeUrl || `https://${domain}/`,
    isShopify: null,
    myshopifyDomain: null,
    title: null,
    metaDescription: null,
    themeName: null,
    themeId: null,
    currency: null,
    countryCode: null,
    apps: [],
    appNames: [],
    paymentMethods: [],
    emails: [],
    socialLinks: {},
    catalogStatus: 'skipped',
    collectionsStatus: 'skipped',
    pricingStats: computePricingStats([]),
    products: [],
    collections: [],
    httpStatus,
    error,
    extractedAt: new Date().toISOString(),
  };
}

/**
 * Analyzes a single Shopify store domain (HTML tech stack + optional products/collections).
 */
export async function analyzeSingleStore(
  domain: string,
  source: ShopifySource,
  options: Pick<ActorInput, 'includeProducts' | 'maxProductsPerStore' | 'includeCollections'>,
): Promise<ShopifyStoreIntel> {
  let homepage;
  try {
    homepage = await source.fetchStoreHomepage(domain);
  } catch (err) {
    return buildFailedIntel(domain, null, `Network error: ${errorMessage(err)}`);
  }
  if (homepage.statusCode < 200 || homepage.statusCode >= 300) {
    return buildFailedIntel(
      domain,
      homepage.statusCode,
      describeHttpFailure(homepage.statusCode),
      homepage.finalUrl,
    );
  }
  const htmlAnalysis = analyzeStoreHtml(homepage.html);

  const productsResult = options.includeProducts
    ? await source.fetchStoreProducts(domain, options.maxProductsPerStore)
    : { status: 'skipped' as const, products: [] };

  const collectionsResult = options.includeCollections
    ? await source.fetchStoreCollections(domain, 50)
    : { status: 'skipped' as const, collections: [] };

  const products = normalizeShopifyProducts(
    domain,
    productsResult.products,
    options.maxProductsPerStore,
  );
  const collections = normalizeShopifyCollections(domain, collectionsResult.collections);
  const pricingStats = computePricingStats(products);

  return {
    domain,
    storeUrl: homepage.finalUrl,
    isShopify: htmlAnalysis.isShopify,
    myshopifyDomain: htmlAnalysis.myshopifyDomain,
    title: htmlAnalysis.title,
    metaDescription: htmlAnalysis.metaDescription,
    themeName: htmlAnalysis.themeName,
    themeId: htmlAnalysis.themeId,
    currency: htmlAnalysis.currency,
    countryCode: htmlAnalysis.countryCode,
    apps: htmlAnalysis.apps,
    appNames: htmlAnalysis.apps.map((a) => a.name),
    paymentMethods: htmlAnalysis.paymentMethods,
    emails: htmlAnalysis.emails,
    socialLinks: htmlAnalysis.socialLinks,
    catalogStatus: productsResult.status,
    collectionsStatus: collectionsResult.status,
    pricingStats,
    products,
    collections,
    httpStatus: homepage.statusCode,
    error: null,
    extractedAt: new Date().toISOString(),
  };
}

/**
 * Validates input, analyzes each Shopify store, pushes to dataset, and charges PPE events.
 */
export async function runShopifyStoreExtraction(
  rawInput: unknown,
  deps: ExtractionDependencies,
): Promise<ShopifyStoreIntel[]> {
  const input = parseActorInput(rawInput);
  if (input.domains.length === 0) {
    return [];
  }

  const results: ShopifyStoreIntel[] = [];
  let totalProducts = 0;

  for (const domain of input.domains) {
    const intel = await analyzeSingleStore(domain, deps.source, input);
    results.push(intel);
    totalProducts += intel.products.length;
  }

  if (results.length > 0) {
    await deps.pushData(results);
  }
  // Stores that failed to load are pushed (with `error`) but never billed.
  const analyzedCount = results.filter((r) => r.error === null).length;
  if (analyzedCount > 0) {
    await deps.billing.charge('store-analyzed', analyzedCount);
  }
  if (totalProducts > 0) {
    await deps.billing.charge('product-extracted', totalProducts);
  }

  return results;
}

/**
 * Runs the standard batch Apify Actor extraction mode.
 */
export async function runActorBatch(
  source: ShopifySource,
  billing: BillingMeter<ShopifyBillingEvent>,
): Promise<void> {
  const input = await Actor.getInput();
  await runShopifyStoreExtraction(input, {
    source,
    billing,
    pushData: async (items) => {
      await Actor.pushData(items);
    },
  });
}
