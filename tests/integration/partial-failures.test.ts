import type { AddressInfo } from 'node:net';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { http, HttpResponse, passthrough } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  runShopifyStoreExtraction,
  type ShopifyBillingEvent,
} from '../../src/adapters/apify-actor.js';
import { createShopifyMcpHttpServer } from '../../src/adapters/mcp-server.js';
import { ShopifyHttpClient } from '../../src/adapters/shopify-http-client.js';
import type { ShopifyStoreIntel } from '../../src/domain/shopify-schema.js';
import type { BillingMeter } from '../../src/shared/billing-meter.js';

const server = setupServer();
const source = new ShopifyHttpClient();

const OK_HTML =
  '<html><head><title>Good Shop</title><script src="https://cdn.shopify.com/x.js"></script>' +
  '<script>Shopify.theme = {"name":"Dawn","id":1}; Shopify.currency = {"active":"EUR"};</script></head></html>';

function useHandlers(): void {
  server.use(
    http.get('http://127.0.0.1:*/*', () => passthrough()),
    http.get('https://down-shop.com/', () => HttpResponse.error()),
    http.get('https://limited-shop.com/', () => HttpResponse.text('slow down', { status: 429 })),
    http.get('https://blocked-shop.com/', () => HttpResponse.text('no', { status: 403 })),
    http.get('https://broken-shop.com/', () => HttpResponse.text('boom', { status: 503 })),
    http.get('https://good-shop.com/', () => HttpResponse.html(OK_HTML)),
    http.get('https://good-shop.com/products.json', () =>
      HttpResponse.json({
        products: [{ id: 1, title: 'Tote', handle: 'tote', variants: [{ price: '20.00' }] }],
      }),
    ),
    http.get('https://good-shop.com/collections.json', () => HttpResponse.json({ collections: [] })),
  );
}

describe('per-domain failure isolation', () => {
  beforeAll(() => server.listen());
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());

  it('batch: one network error + one 429 + one OK -> 3 records, OK complete, billing only for OK', async () => {
    useHandlers();
    const charges: Array<{ eventName: ShopifyBillingEvent; count: number }> = [];
    const billing: BillingMeter<ShopifyBillingEvent> = {
      async charge(eventName, count = 1) {
        charges.push({ eventName, count });
      },
    };
    const pushed: ShopifyStoreIntel[] = [];

    const results = await runShopifyStoreExtraction(
      { domains: ['down-shop.com', 'limited-shop.com', 'good-shop.com'] },
      { source, billing, pushData: async (items) => void pushed.push(...items) },
    );

    expect(results).toHaveLength(3);
    expect(pushed).toHaveLength(3);
    const [down, limited, good] = results as [ShopifyStoreIntel, ShopifyStoreIntel, ShopifyStoreIntel];

    expect(down.domain).toBe('down-shop.com');
    expect(down.isShopify).toBeNull();
    expect(down.error).toBeTruthy();
    expect(down.httpStatus).toBeNull();
    expect(down.products).toEqual([]);

    expect(limited.isShopify).toBeNull();
    expect(limited.httpStatus).toBe(429);
    expect(limited.error).toMatch(/429|rate/i);

    expect(good.isShopify).toBe(true);
    expect(good.error).toBeNull();
    expect(good.httpStatus).toBe(200);
    expect(good.themeName).toBe('Dawn');
    expect(good.currency).toBe('EUR');
    expect(good.catalogStatus).toBe('ok');
    expect(good.products).toHaveLength(1);

    expect(charges).toEqual([
      { eventName: 'store-analyzed', count: 1 },
      { eventName: 'product-extracted', count: 1 },
    ]);
  });

  it('403 and 5xx homepages are unknown, not isShopify=false', async () => {
    useHandlers();
    const billing: BillingMeter<ShopifyBillingEvent> = { async charge() {} };
    const results = await runShopifyStoreExtraction(
      { domains: ['blocked-shop.com', 'broken-shop.com'], includeProducts: false },
      { source, billing, pushData: async () => {} },
    );
    expect(results.map((r) => [r.isShopify, r.httpStatus])).toEqual([
      [null, 403],
      [null, 503],
    ]);
    expect(results.every((r) => r.error)).toBe(true);
  });

  it('no charge at all when every store fails', async () => {
    useHandlers();
    const charges: unknown[] = [];
    const billing: BillingMeter<ShopifyBillingEvent> = {
      async charge(e, c = 1) {
        charges.push([e, c]);
      },
    };
    await runShopifyStoreExtraction(
      { domains: ['down-shop.com'] },
      { source, billing, pushData: async () => {} },
    );
    expect(charges).toEqual([]);
  });

  it('compare_shopify_stores keeps going and reports the error per store', async () => {
    useHandlers();
    const charges: unknown[] = [];
    const billing: BillingMeter<ShopifyBillingEvent> = {
      async charge(e, c = 1) {
        charges.push([e, c]);
      },
    };
    const mcp = createShopifyMcpHttpServer({ source, billing });
    await new Promise<void>((r) => mcp.listen(0, '127.0.0.1', () => r()));
    const base = `http://127.0.0.1:${(mcp.address() as AddressInfo).port}`;
    const client = new Client({ name: 't', version: '1' });
    const transport = new StreamableHTTPClientTransport(new URL(`${base}/mcp`));
    await client.connect(transport);

    const res = await client.callTool({
      name: 'compare_shopify_stores',
      arguments: { domains: ['down-shop.com', 'limited-shop.com', 'good-shop.com'] },
    });
    const json = JSON.parse((res.content as Array<{ text: string }>)[0]?.text ?? '{}');
    expect(json.count).toBe(3);
    expect(json.stores[0]).toMatchObject({ domain: 'down-shop.com', isShopify: null });
    expect(json.stores[0].error).toBeTruthy();
    expect(json.stores[1]).toMatchObject({ isShopify: null, httpStatus: 429 });
    expect(json.stores[2]).toMatchObject({ domain: 'good-shop.com', isShopify: true, error: null });
    expect(charges).toEqual([['mcp-query', 1]]);

    await transport.close();
    await new Promise<void>((r) => mcp.close(() => r()));
  });
});
