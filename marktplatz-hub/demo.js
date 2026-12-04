// Vorschau-Modus: dieselben Schnittstellen wie der echte Hub, aber im Browser mit Beispieldaten.
// Kanäle werden simuliert (Laufzeiten, OTTO-Prüfung, Bestandsabgleich). Keine echten Marktplätze.
import { CHANNELS, CHANNEL_IDS } from './core/channels.js';
import { channelIssues } from './core/readiness.js';
import { available } from './core/stock.js';

const KEY = 'pex-hub-demo-v3';
const uid = (p) => p + Math.random().toString(36).slice(2, 9);
const now = () => new Date().toISOString();
const IMG = (n) => new URL(`img/${n}.svg`, location.href).href; // absolute Adresse, wie Marktplätze sie brauchen
const MAN = { name: 'Demo Baustoffe GmbH', address: 'Musterstraße 1, 50667 Köln', email: 'produktsicherheit@example.com' };
const CFG = {
  amazon: { sellerId: 'A2DEMOSELLER', marketplaceId: 'A1PHAD7FCJMXGP' },
  ebay: { marketplaceId: 'EBAY_DE', fulfillmentPolicyId: '6196932000', paymentPolicyId: '6196933000', returnPolicyId: '6196934000', merchantLocationKey: 'lager-koeln' },
  kaufland: { storefront: 'de', shippingGroupId: '3457' },
  otto: { shipFrom: { city: 'Köln', countryCode: 'DEU', zipCode: '50667' } },
  etsy: { shopId: '41234567', shippingProfileId: '198765432' },
  woocommerce: { baseUrl: 'https://shop.beispiel.de' },
  shopify: { shopDomain: 'beispiel.myshopify.com', locationId: 'gid://shopify/Location/1' },
};
const cd = (amazon, ebay, otto, kaufland, etsy) => ({ amazon: { productType: amazon }, ebay: { categoryId: ebay }, otto: { category: otto }, kaufland: { category: kaufland }, ...(etsy ? { etsy } : {}) });
const v = (sku, gtin, options, priceCents, onHand, extra = {}) => ({ id: uid('v_'), sku, gtin, options, priceCents, prices: {}, onHand, reserved: 0, safetyStock: 0, ...extra });

function seed() {
  const products = [
    { title: 'Spachtelmasse Edelmatt 5 kg', brand: 'PROJEKT EX Demo', category: 'Baustoffe', img: 'eimer', description: 'Feinspachtel für glatte, matte Wände. Innen, staubarm, nach 12 Stunden schleifbar.', bullets: ['Für Wand und Decke', 'Staubarm schleifbar', 'Ergiebig: ca. 1 kg/m² bei 1 mm'], channelData: cd('BUILDING_MATERIAL', '42283', 'Spachtelmasse', 'Baustoffe', { taxonomyId: 1633, whoMade: 'someone_else', whenMade: '2020_2026', isSupply: true }), variants: [v('EDM-5KG-WEISS', '4006381333931', { Farbe: 'Weiß' }, 2490, 10), v('EDM-5KG-GRAU', '', { Farbe: 'Grau' }, 2590, 4, { prices: { amazon: 2690 } })] },
    { title: 'Glättkelle Edelstahl 280 mm', brand: 'PROJEKT EX Demo', category: 'Werkzeug', img: 'kelle', description: 'Rostfreie Glättkelle mit Softgriff für Spachtel- und Putzarbeiten.', bullets: ['Edelstahl, 0,7 mm', 'Softgriff'], channelData: cd('HAND_TOOLS', '42290', 'Glättkellen', 'Werkzeug'), channels: { etsy: false }, variants: [v('GK-280', '4012345678901', {}, 1890, 62)] },
    { title: 'Tiefengrund LF 10 l', brand: 'PROJEKT EX Demo', category: 'Baustoffe', img: 'kanister', description: 'Lösemittelfreier Tiefengrund zur Verfestigung saugender Untergründe.', bullets: ['Lösemittelfrei', 'Für innen und außen'], channelData: cd('BUILDING_MATERIAL', '42283', 'Grundierung', 'Baustoffe'), channels: { etsy: false }, variants: [v('TG-10L', '4002432123452', {}, 3290, 3, { safetyStock: 1 })] },
    { title: 'Abdeckvlies 25 m²', brand: 'PROJEKT EX Demo', category: 'Zubehör', img: 'rolle', description: 'Saugfähiges, rutschfestes Malervlies mit Folienrückseite.', bullets: ['Rutschfest', 'Wiederverwendbar'], channelData: cd('HOME_IMPROVEMENT', '20584', 'Abdeckmaterial', 'Zubehör'), channels: { etsy: false }, manufacturer: { name: 'Demo Baustoffe GmbH', address: 'Musterstraße 1, 50667 Köln', email: '' }, variants: [v('AV-25', '4007841234560', {}, 1490, 120)] },
    { title: 'Marmorputz Venezia 2,5 kg', brand: 'PROJEKT EX Demo', category: 'Baustoffe', img: 'eimer2', description: 'Kalkputz für venezianische Spachteltechnik mit edlem Glanz.', bullets: ['Natürlicher Kalk', 'Polierbar'], channelData: cd('BUILDING_MATERIAL', '42283', 'Dekorputz', 'Baustoffe', { taxonomyId: 1633, whoMade: 'someone_else', whenMade: '2020_2026', isSupply: true }), variants: [v('MV-25-BIANCO', '4011905437873', { Farbton: 'Bianco' }, 4490, 12), v('MV-25-SABBIA', '4011905437880', { Farbton: 'Sabbia' }, 4490, 8), v('MV-25-GRIGIO', '4011905437897', { Farbton: 'Grigio' }, 4490, 6), v('MV-25-NERO', '4011905437903', { Farbton: 'Nero' }, 4690, 5)] },
    { title: 'Schleifgitter K120, 10 Stück', brand: 'PROJEKT EX Demo', category: 'Zubehör', img: 'gitter', description: 'Offenmaschiges Schleifgitter, setzt sich nicht zu.', bullets: ['Körnung 120', 'Für Handschleifer'], channelData: cd('ABRASIVE_SHEET', '42288', 'Schleifmittel', 'Zubehör'), channels: { etsy: false }, variants: [v('SG-K120-10', '4006381333948', {}, 790, 240)] },
  ].map((p) => ({ id: uid('p_'), vatRate: 19, images: [IMG(p.img)], manufacturer: MAN, channels: {}, attributes: {}, ...p, version: 1 }));
  for (const p of products) delete p.img;
  const s = { products, listings: {}, orders: [], log: [], jobs: [], channels: Object.fromEntries(CHANNEL_IDS.map((c) => [c, { id: c, enabled: c !== 'shopify', config: CFG[c], last_poll: now() }])), seq: 1000 };
  for (const p of s.products) plan(s, p, true);
  // Zwei offene Bestellungen als Ausgangslage.
  order(s, 'ebay', s.products[1].variants[0].sku, 2, true);
  order(s, 'amazon', s.products[4].variants[0].sku, 1, true);
  s.log.unshift({ id: 1, at: now(), level: 'info', code: 'START', message: 'Vorschau mit Beispieldaten gestartet', channel: null });
  return s;
}

let S;
let listeners = new Set();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} listeners.forEach((f) => f()); };
function load() { try { S = JSON.parse(localStorage.getItem(KEY)); } catch {} if (!S?.products) S = seed(); }
export const onDemoChange = (f) => listeners.add(f);

const lk = (vid, ch) => `${vid}|${ch}`;
const eff = (s, p) => CHANNEL_IDS.filter((c) => s.channels[c].enabled && p.channels?.[c] !== false);
const avail = (vv) => available(vv);
function log(s, level, code, message, extra = {}) { s.log.unshift({ id: ++s.seq, at: now(), level, code, message, ...extra }); s.log.length = Math.min(s.log.length, 300); }

function later(ms, fn) { setTimeout(() => { if (!S) return; fn(S); save(); }, ms); }

function plan(s, p, instant = false) {
  for (const ch of CHANNEL_IDS) {
    const on = eff(s, p).includes(ch);
    const issues = on ? channelIssues(p, ch, s.channels[ch].config) : [];
    for (const vv of p.variants) {
      const k = lk(vv.id, ch);
      if (!on) { if (s.listings[k]?.remote_id) log(s, 'info', 'ENTFERNT', `${p.title} auf ${CHANNELS[ch].name} entfernt`, { channel: ch, product_id: p.id }); delete s.listings[k]; continue; }
      const l = s.listings[k] ?? { variant_id: vv.id, channel: ch, product_id: p.id };
      l.issues = issues.filter((i) => !i.variantId || i.variantId === vv.id || true);
      if (issues.length) { l.status = 'blocked'; l.message = issues.map((i) => i.message).join(' · '); s.listings[k] = l; continue; }
      l.message = null;
      s.listings[k] = l;
      if (instant) { l.status = 'live'; l.remote_id = remoteId(ch, vv); l.last_qty = avail(vv); continue; }
      l.status = 'pending';
      const ms = { amazon: 900, ebay: 1300, kaufland: 1000, otto: 700, etsy: 1600, woocommerce: 500, shopify: 600 }[ch] + Math.random() * 500;
      later(ms, (st) => {
        const ll = st.listings[k]; const pp = st.products.find((x) => x.id === p.id); const vx = pp?.variants.find((x) => x.id === vv.id);
        if (!ll || !vx || ll.status !== 'pending') return;
        ll.remote_id = remoteId(ch, vx); ll.last_qty = avail(vx);
        if (ch === 'otto' && !ll.reviewed) { ll.status = 'review'; later(2600, (s3) => { const l3 = s3.listings[k]; if (l3?.status === 'review') { l3.status = 'live'; l3.reviewed = true; log(s3, 'info', 'GELISTET', `${pp.title}: OTTO hat die Daten freigegeben`, { channel: ch, product_id: p.id }); } }); }
        else ll.status = 'live';
        if (vx === pp.variants.at(-1)) log(st, 'info', 'GELISTET', `${pp.title} auf ${CHANNELS[ch].name} aktuell`, { channel: ch, product_id: p.id });
      });
    }
  }
}
function remoteId(ch, vv) { return { amazon: vv.sku, ebay: '1102' + Math.floor(Math.random() * 1e8), kaufland: String(Math.floor(Math.random() * 1e9)), otto: vv.sku, etsy: '1' + Math.floor(Math.random() * 1e9), woocommerce: String(Math.floor(Math.random() * 9000) + 100), shopify: 'gid://shopify/ProductVariant/' + Math.floor(Math.random() * 1e10) }[ch]; }

// Bestand überall nachziehen, gestaffelt wie bei echten API-Laufzeiten.
function pushStock(s, vv, p, skip) {
  for (const ch of CHANNEL_IDS) {
    const l = s.listings[lk(vv.id, ch)];
    if (!l || !['live', 'review'].includes(l.status)) continue;
    const ms = { woocommerce: 250, shopify: 350, amazon: 600, ebay: 800, kaufland: 700, otto: 950, etsy: 1100 }[ch];
    later(ms, (st) => { const l2 = st.listings[lk(vv.id, ch)]; const v2 = st.products.find((x) => x.id === p.id)?.variants.find((x) => x.id === vv.id); if (l2 && v2) { l2.last_qty = avail(v2); l2.changed = Date.now(); } });
  }
}

function findVariant(s, sku) { for (const p of s.products) { const vv = p.variants.find((x) => x.sku === sku); if (vv) return { p, v: vv }; } return {}; }

function order(s, ch, sku, qty, silent) {
  const { p, v: vv } = findVariant(s, sku);
  if (!vv) throw Object.assign(new Error('SKU unbekannt'), { status: 422 });
  const free = avail({ ...vv, safetyStock: 0 });
  const o = {
    id: ++s.seq, channel: ch, remote_id: { amazon: `302-${rand7()}-${rand7()}`, ebay: `25-${rand5()}-${rand5()}`, kaufland: 'M' + rand5(), otto: 'O' + rand7(), etsy: '3' + rand7(), woocommerce: String(4100 + s.seq % 900), shopify: '#' + (1000 + s.seq % 9000) }[ch],
    status: 'open', currency: 'EUR', total_cents: (vv.prices?.[ch] ?? vv.priceCents) * qty, created_at: now(), oversold: free < qty ? 1 : 0,
    lines: [{ id: ++s.seq, sku, variant_id: vv.id, qty, price_cents: vv.prices?.[ch] ?? vv.priceCents, state: 'reserved', title: p.title }], shipments: [],
  };
  vv.reserved += qty;
  s.orders.unshift(o);
  log(s, 'info', 'BESTELLUNG', `Neue Bestellung ${o.remote_id} auf ${CHANNELS[ch].name}: ${qty}× ${sku}`, { channel: ch, product_id: p.id });
  if (o.oversold) log(s, 'error', 'UEBERVERKAUF', `Überverkauf: ${sku} bestellt ${qty}, frei waren nur ${free}. Bitte Nachschub oder Storno klären.`, { channel: ch, product_id: p.id });
  if (!silent) pushStock(s, vv, p);
  return o;
}
const rand7 = () => String(Math.floor(Math.random() * 1e7)).padStart(7, '0');
const rand5 = () => String(Math.floor(Math.random() * 1e5)).padStart(5, '0');

function productView(s, p) {
  const ls = Object.values(s.listings).filter((l) => l.product_id === p.id);
  const issues = [];
  for (const ch of eff(s, p)) for (const i of channelIssues(p, ch, s.channels[ch].config)) issues.push({ channel: ch, variant_id: i.variantId ?? null, code: i.code, message: i.message, field: i.field });
  return {
    ...p, variants: p.variants.map((vv) => ({ ...vv, available: avail(vv) })),
    status: { listings: ls.map(({ issues: _, ...l }) => l), issues, log: s.log.filter((l) => l.product_id === p.id).slice(0, 30) },
  };
}

export async function demoApi(method, path, body = {}) {
  if (!S) load();
  await new Promise((r) => setTimeout(r, 60 + Math.random() * 90));
  const s = S;
  let m;
  const r = (() => {
    if (path === '/api/overview') {
      const ls = Object.values(s.listings);
      return {
        channels: CHANNEL_IDS.map((c) => ({ id: c, name: CHANNELS[c].name, kind: CHANNELS[c].kind, enabled: s.channels[c].enabled, connected: true, lastPoll: s.channels[c].last_poll, orderSource: CHANNELS[c].orderSource, counts: ls.filter((l) => l.channel === c).reduce((a, l) => ((a[l.status] = (a[l.status] ?? 0) + 1), a), {}), errors24h: s.log.filter((l) => l.channel === c && l.level === 'error').length })),
        queue: [], openOrders: s.orders.filter((o) => o.status === 'open').length, oversold: s.orders.filter((o) => o.oversold && o.status === 'open').length, demo: true,
      };
    }
    if (path === '/api/products' && method === 'GET') return s.products.map((p) => productView(s, p));
    if ((m = path.match(/^\/api\/products\/([\w-]+)$/)) && method === 'GET') return productView(s, s.products.find((p) => p.id === m[1]));
    if ((path === '/api/products' && method === 'POST') || ((m = path.match(/^\/api\/products\/([\w-]+)$/)) && method === 'PUT')) {
      const id = m?.[1] ?? uid('p_');
      const prev = s.products.find((p) => p.id === id);
      if (!body.title?.trim()) throw Object.assign(new Error('Produktname fehlt'), { status: 422 });
      const skus = new Set();
      for (const vv of body.variants ?? []) {
        if (!vv.sku?.trim()) throw Object.assign(new Error('SKU fehlt'), { status: 422 });
        if (skus.has(vv.sku)) throw Object.assign(new Error(`SKU ${vv.sku} kommt doppelt vor`), { status: 422 });
        skus.add(vv.sku);
        const other = findVariant(s, vv.sku);
        if (other.p && other.p.id !== id) throw Object.assign(new Error(`SKU ${vv.sku} gehört schon zu „${other.p.title}“`), { status: 422 });
      }
      if (!body.variants?.length) throw Object.assign(new Error('Mindestens eine Variante anlegen'), { status: 422 });
      const variants = body.variants.map((vv) => {
        const old = prev?.variants.find((x) => x.id === vv.id);
        return { id: vv.id ?? uid('v_'), sku: vv.sku.trim(), gtin: (vv.gtin ?? '').replace(/[\s-]/g, ''), options: vv.options ?? {}, priceCents: Number(vv.priceCents), prices: vv.prices ?? {}, onHand: Math.max(0, Number(vv.onHand ?? old?.onHand ?? 0)), reserved: old?.reserved ?? 0, safetyStock: Math.max(0, Number(vv.safetyStock ?? old?.safetyStock ?? 0)) };
      });
      const { status: _s, ...clean } = body;
      const p = { ...clean, id, variants, version: (prev?.version ?? 0) + 1 };
      if (prev) s.products[s.products.indexOf(prev)] = p; else s.products.unshift(p);
      for (const old of prev?.variants ?? []) if (!variants.some((x) => x.id === old.id)) for (const ch of CHANNEL_IDS) delete s.listings[lk(old.id, ch)];
      log(s, 'info', prev ? 'GEAENDERT' : 'ANGELEGT', `${p.title} ${prev ? 'gespeichert' : 'angelegt'}, Übertragung an ${eff(s, p).length} Kanäle geplant`, { product_id: id });
      plan(s, p);
      for (const vv of variants) { const old = prev?.variants.find((x) => x.id === vv.id); if (old && avail(old) !== avail(vv)) pushStock(s, vv, p); }
      return productView(s, p);
    }
    if ((m = path.match(/^\/api\/products\/([\w-]+)$/)) && method === 'DELETE') {
      const p = s.products.find((x) => x.id === m[1]);
      s.products = s.products.filter((x) => x.id !== m[1]);
      for (const k of Object.keys(s.listings)) if (s.listings[k].product_id === m[1]) delete s.listings[k];
      log(s, 'info', 'ENTFERNT', `${p?.title} gelöscht und auf allen Kanälen entfernt`, {});
      return { ok: true };
    }
    if ((m = path.match(/^\/api\/stock\/([\w-]+)$/))) {
      for (const p of s.products) { const vv = p.variants.find((x) => x.id === m[1]); if (vv) { vv.onHand = Math.max(0, body.delta !== undefined ? vv.onHand + Number(body.delta) : Number(body.onHand)); log(s, 'info', 'BESTAND', `${vv.sku}: Bestand ${vv.onHand} (${body.reason ?? 'Korrektur'})`, { product_id: p.id }); pushStock(s, vv, p); return { available: avail(vv) }; } }
      throw Object.assign(new Error('Variante unbekannt'), { status: 404 });
    }
    if (path === '/api/orders') return s.orders;
    if ((m = path.match(/^\/api\/orders\/(\d+)\/ship$/))) {
      const o = s.orders.find((x) => x.id === Number(m[1]));
      if (!body.carrier || !body.tracking) throw Object.assign(new Error('Versanddienst und Sendungsnummer angeben'), { status: 422 });
      if (o.status !== 'open') throw Object.assign(new Error('Bestellung ist nicht mehr offen'), { status: 409 });
      for (const l of o.lines) { const { v: vv } = findVariant(s, l.sku); if (vv) { vv.onHand = Math.max(0, vv.onHand - l.qty); vv.reserved = Math.max(0, vv.reserved - l.qty); } l.state = 'consumed'; }
      o.status = 'shipped';
      const sh = { id: ++s.seq, carrier: body.carrier, tracking: body.tracking, shipped_at: now(), status: 'pending' };
      o.shipments.push(sh);
      later(900, (st) => { const oo = st.orders.find((x) => x.id === o.id); const s2 = oo?.shipments.find((x) => x.id === sh.id); if (s2) { s2.status = 'confirmed'; log(st, 'info', 'VERSAND', `Sendungsnummer ${body.tracking} an ${CHANNELS[o.channel].name} gemeldet (Bestellung ${o.remote_id})`, { channel: o.channel }); } });
      return { shipmentId: sh.id };
    }
    if (path === '/api/sync/orders') { for (const c of CHANNEL_IDS) s.channels[c].last_poll = now(); return { ok: true }; }
    if (path === '/api/sync/retry') return { ok: true };
    if (path === '/api/channels' && method === 'GET') return CHANNEL_IDS.map((c) => ({ ...s.channels[c], name: CHANNELS[c].name, kind: CHANNELS[c].kind, connected: true, demo: true, secrets: {} }));
    if ((m = path.match(/^\/api\/channels\/(\w+)$/)) && method === 'PUT') {
      const c = s.channels[m[1]]; if (body.enabled !== undefined) c.enabled = !!body.enabled; if (body.config) c.config = { ...c.config, ...body.config };
      log(s, 'info', 'KANAL', `${CHANNELS[m[1]].name} ${c.enabled ? 'eingeschaltet' : 'ausgeschaltet'}`, { channel: m[1] });
      for (const p of s.products) plan(s, p);
      return c;
    }
    if (path.startsWith('/api/log')) return s.log;
    if (path === '/api/jobs') return [];
    if (path === '/api/demo/order') return order(s, body.channel, body.sku, Number(body.qty) || 1);
    if (path === '/api/demo/reset') { S = seed(); return { ok: true }; }
    throw Object.assign(new Error('Unbekannte Adresse'), { status: 404 });
  })();
  save();
  return JSON.parse(JSON.stringify(r));
}
