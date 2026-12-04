// Pflichtfeld-Prüfung je Kanal, bevor etwas gesendet wird. Codes sind stabil, Texte für Kunden auf Deutsch.
// Grundlage: Pflichtfelder der offiziellen APIs (docs/QUELLEN.md) und GPSR-Herstellerangaben für EU-Marktplätze.
import { isValidGtin } from './gtin.js';
import { CHANNELS } from './channels.js';

const issue = (code, message, field, variantId) => ({ code, message, field, ...(variantId ? { variantId } : {}) });

export function baseIssues(p) {
  const out = [];
  if (!p.title?.trim()) out.push(issue('TITEL_FEHLT', 'Produktname fehlt', 'title'));
  if (!p.variants?.length) out.push(issue('KEINE_VARIANTE', 'Mindestens eine Variante mit SKU anlegen', 'variants'));
  const seen = new Set();
  for (const v of p.variants ?? []) {
    if (!v.sku?.trim()) out.push(issue('SKU_FEHLT', 'SKU fehlt', 'sku', v.id));
    else if (seen.has(v.sku)) out.push(issue('SKU_DOPPELT', `SKU ${v.sku} kommt doppelt vor`, 'sku', v.id));
    seen.add(v.sku);
    if (v.sku && !/^[A-Za-z0-9._-]{1,40}$/.test(v.sku)) out.push(issue('SKU_ZEICHEN', `SKU ${v.sku}: nur Buchstaben, Ziffern, Punkt, Minus, Unterstrich, max. 40 Zeichen`, 'sku', v.id));
    if (v.gtin && !isValidGtin(v.gtin)) out.push(issue('EAN_UNGUELTIG', `EAN ${v.gtin} hat eine falsche Prüfziffer`, 'gtin', v.id));
    if (!Number.isInteger(v.priceCents) || v.priceCents <= 0) out.push(issue('PREIS_FEHLT', `Preis für ${v.sku || 'Variante'} fehlt`, 'priceCents', v.id));
  }
  // Marktplätze laden Bilder selbst aus dem Netz: nur öffentliche https-Adressen (lokal nur für Tests).
  for (const u of p.images ?? []) if (!/^https:\/\//.test(u) && !/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(u)) { out.push(issue('BILD_URL', `Bildadresse muss mit https:// beginnen: ${u.slice(0, 60)}`, 'images')); break; }
  return out;
}

function gpsr(p, out) {
  const m = p.manufacturer ?? {};
  if (!m.name || !m.address || !m.email) out.push(issue('GPSR_HERSTELLER', 'Herstellerangaben (Name, Anschrift, E-Mail) fehlen, Pflicht nach EU-Produktsicherheitsverordnung', 'manufacturer'));
}
function needEan(p, out) {
  for (const v of p.variants ?? []) if (!v.gtin) out.push(issue('EAN_FEHLT', `EAN fehlt bei ${v.sku}`, 'gtin', v.id));
}
function needImage(p, out, min = 1) {
  if ((p.images?.length ?? 0) < min) out.push(issue('BILD_FEHLT', 'Mindestens ein Produktbild nötig', 'images'));
}
function needBrand(p, out) { if (!p.brand?.trim()) out.push(issue('MARKE_FEHLT', 'Marke fehlt', 'brand')); }
function needDesc(p, out) { if (!p.description?.trim()) out.push(issue('BESCHREIBUNG_FEHLT', 'Beschreibung fehlt', 'description')); }

const RULES = {
  amazon(p, cfg, out) {
    needBrand(p, out); needImage(p, out); needDesc(p, out); gpsr(p, out);
    if (!p.channelData?.amazon?.productType) out.push(issue('AMAZON_PRODUKTTYP', 'Amazon-Produkttyp fehlt (Kategorie-Zuordnung)', 'channelData.amazon.productType'));
    if (!p.channelData?.amazon?.gtinExempt) needEan(p, out);
    if (!cfg.sellerId) out.push(issue('KANAL_KONFIG', 'Amazon: Verkäufer-ID (Merchant Token) fehlt in der Kanal-Einstellung', 'channel'));
  },
  ebay(p, cfg, out) {
    needImage(p, out); needDesc(p, out); gpsr(p, out);
    if (!p.channelData?.ebay?.categoryId) out.push(issue('EBAY_KATEGORIE', 'eBay-Kategorie fehlt', 'channelData.ebay.categoryId'));
    for (const k of ['fulfillmentPolicyId', 'paymentPolicyId', 'returnPolicyId', 'merchantLocationKey'])
      if (!cfg[k]) out.push(issue('KANAL_KONFIG', `eBay: ${k} fehlt in der Kanal-Einstellung (Versand-, Zahlungs-, Rückgabe-Richtlinie, Lagerort)`, 'channel'));
  },
  kaufland(p, cfg, out) {
    needEan(p, out); needImage(p, out); gpsr(p, out);
    if (!cfg.shippingGroupId) out.push(issue('KANAL_KONFIG', 'Kaufland: Versandgruppe fehlt in der Kanal-Einstellung', 'channel'));
  },
  otto(p, cfg, out) {
    needEan(p, out); needBrand(p, out); needImage(p, out); needDesc(p, out); gpsr(p, out);
    if (!p.channelData?.otto?.category) out.push(issue('OTTO_KATEGORIE', 'OTTO-Kategorie fehlt', 'channelData.otto.category'));
  },
  etsy(p, cfg, out) {
    needImage(p, out); needDesc(p, out);
    const e = p.channelData?.etsy ?? {};
    if (!e.taxonomyId) out.push(issue('ETSY_KATEGORIE', 'Etsy-Kategorie (taxonomy_id) fehlt', 'channelData.etsy.taxonomyId'));
    if (!e.whoMade || !e.whenMade) out.push(issue('ETSY_HERKUNFT', 'Etsy verlangt „Wer hat es gemacht“ und „Wann“', 'channelData.etsy'));
    if (!cfg.shopId || !cfg.shippingProfileId) out.push(issue('KANAL_KONFIG', 'Etsy: Shop-ID oder Versandprofil fehlt in der Kanal-Einstellung', 'channel'));
    if (p.title && p.title.length > 140) out.push(issue('TITEL_ZU_LANG', 'Etsy erlaubt höchstens 140 Zeichen im Titel', 'title'));
  },
  woocommerce() {},
  shopify(p, cfg, out) {
    if (!cfg.locationId) out.push(issue('KANAL_KONFIG', 'Shopify: Lagerort (locationId) fehlt in der Kanal-Einstellung', 'channel'));
  },
};

export function channelIssues(p, channel, cfg = {}) {
  if (!CHANNELS[channel]) throw new Error(`Unbekannter Kanal ${channel}`);
  const out = baseIssues(p);
  RULES[channel](p, cfg, out);
  return out;
}
