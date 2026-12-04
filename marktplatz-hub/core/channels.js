// Stammdaten der Kanäle. Werte aus der offiziellen Doku (Stand 04.12.2026), siehe docs/QUELLEN.md.
export const CHANNELS = {
  amazon: {
    name: 'Amazon', kind: 'marketplace', granularity: 'variant',
    // putListingsItem/patchListingsItem: 5 rps, Burst 10. searchOrders: 0.0056 rps, Burst 20. confirmShipment: 2 rps, Burst 10.
    limits: { listing: { rps: 5, burst: 10 }, orders: { rps: 0.0056, burst: 20 }, ship: { rps: 2, burst: 10 } },
    orderSource: 'Polling (searchOrders, Orders API v2026-01-01); optional ORDER_CHANGE über SQS',
  },
  ebay: {
    name: 'eBay', kind: 'marketplace', granularity: 'variant',
    limits: { listing: { rps: 5, burst: 10 }, orders: { rps: 2, burst: 5 }, ship: { rps: 2, burst: 5 } },
    orderSource: 'Polling (Fulfillment API getOrders, Filter lastmodifieddate)',
  },
  kaufland: {
    name: 'Kaufland', kind: 'marketplace', granularity: 'variant',
    limits: { listing: { rps: 5, burst: 10 }, orders: { rps: 1, burst: 5 }, ship: { rps: 2, burst: 5 } },
    orderSource: 'Polling (/v2/order-units); Push-Abos möglich',
  },
  otto: {
    name: 'OTTO Market', kind: 'marketplace', granularity: 'variant',
    limits: { listing: { rps: 2, burst: 5 }, orders: { rps: 1, burst: 3 }, ship: { rps: 1, burst: 3 } },
    orderSource: 'Polling (/v4/orders), OTTO bietet Verkäufern keine Push-Nachrichten',
  },
  etsy: {
    name: 'Etsy', kind: 'marketplace', granularity: 'product', stockGranularity: 'product',
    limits: { listing: { rps: 5, burst: 5 }, orders: { rps: 1, burst: 3 }, ship: { rps: 2, burst: 3 } },
    orderSource: 'Polling (getShopReceipts, min_last_modified)',
  },
  woocommerce: {
    name: 'WooCommerce', kind: 'shop', granularity: 'product',
    limits: { listing: { rps: 5, burst: 10 }, orders: { rps: 2, burst: 5 }, ship: { rps: 2, burst: 5 } },
    orderSource: 'Webhook order.created/order.updated (HMAC) plus Polling als Netz',
  },
  shopify: {
    name: 'Shopify', kind: 'shop', granularity: 'product',
    limits: { listing: { rps: 2, burst: 4 }, orders: { rps: 2, burst: 4 }, ship: { rps: 2, burst: 4 } },
    orderSource: 'Webhook orders/create, orders/updated (HMAC) plus Polling als Netz',
  },
};
export const CHANNEL_IDS = Object.keys(CHANNELS);
