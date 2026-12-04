import { CHANNELS, CHANNEL_IDS } from './core/channels.js';
import { channelIssues } from './core/readiness.js';
import { isValidGtin } from './core/gtin.js';

const DEMO = document.documentElement.dataset.demo === '1' || new URLSearchParams(location.search).has('demo');
let demo = null;
async function api(method, path, body) {
  if (DEMO) { demo ??= await import('./demo.js'); return demo.demoApi(method, path, body); }
  const r = await fetch(path, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401) { showLogin(); throw new Error('Bitte anmelden'); }
  if (!r.ok) throw Object.assign(new Error(data.error ?? `Fehler ${r.status}`), { issues: data.issues });
  return data;
}

// ---------- Helfer ----------
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const eur = (c) => (Number(c || 0) / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
const time = (iso) => iso ? new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : '–';
const dt = (iso) => iso ? new Date(iso).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '–';
const ICON = {
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  box: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/></svg>',
};
function toast(msg, bad = false) {
  const t = document.createElement('div'); t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = msg;
  $('#toasts').append(t); setTimeout(() => t.remove(), 4200);
}
const SHORT = { EAN_FEHLT: 'EAN', EAN_UNGUELTIG: 'EAN', GPSR_HERSTELLER: 'Hersteller', BILD_FEHLT: 'Bild', MARKE_FEHLT: 'Marke', BESCHREIBUNG_FEHLT: 'Text', AMAZON_PRODUKTTYP: 'Typ', EBAY_KATEGORIE: 'Kategorie', OTTO_KATEGORIE: 'Kategorie', ETSY_KATEGORIE: 'Kategorie', ETSY_HERKUNFT: 'Herkunft', KANAL_KONFIG: 'Einstellung', PREIS_FEHLT: 'Preis', TITEL_ZU_LANG: 'Titel' };
const CH_ORDER = ['amazon', 'ebay', 'kaufland', 'otto', 'etsy', 'woocommerce', 'shopify'];
const CH_SHORT = { amazon: 'Amazon', ebay: 'eBay', kaufland: 'Kaufland', otto: 'OTTO', etsy: 'Etsy', woocommerce: 'Woo', shopify: 'Shopify' };

const state = { route: 'produkte', products: [], overview: null, orders: [], channels: [], log: [], filter: 'alle', open: null, draft: null, tab: 'daten', prevQty: new Map() };

// Status eines Produkts auf einem Kanal, zusammengefasst für eine Zelle.
function cell(p, ch) {
  const chan = state.overview?.channels.find((c) => c.id === ch);
  if (!chan?.enabled || p.channels?.[ch] === false) return { cls: 'mute', label: 'Aus', dot: false };
  const iss = p.status.issues.filter((i) => i.channel === ch);
  if (iss.length) return { cls: 'err', label: SHORT[iss[0].code] ?? 'Fehlt', title: iss.map((i) => i.message).join('\n') };
  const ls = p.status.listings.filter((l) => l.channel === ch);
  if (ls.some((l) => l.status === 'error')) return { cls: 'err', label: 'Fehler', title: ls.find((l) => l.status === 'error').message };
  if (ls.some((l) => l.status === 'review' || (ch === 'otto' && l.status === 'pending' && l.remote_id))) return { cls: 'run', label: 'Prüfung', title: 'OTTO prüft die Produktdaten' };
  if (!ls.length || ls.some((l) => l.status === 'pending')) return { cls: 'run', label: 'Sendet', title: 'Wird übertragen' };
  const qty = ls.reduce((s, l) => s + (l.last_qty ?? 0), 0);
  return { cls: qty === 0 ? 'warn' : 'ok', label: qty === 0 ? 'Leer' : String(qty), title: `Live, ${qty} Stück verfügbar`, qty };
}
const pill = (c) => `<span class="pill ${c.cls}" title="${esc(c.title ?? '')}">${c.dot === false ? '' : '<i></i>'}${esc(c.label)}</span>`;
const freeOf = (p) => p.variants.reduce((s, v) => s + (v.available ?? 0), 0);
const thumb = (p) => p.images?.[0] ? `<span class="thumb"><img src="${esc(p.images[0])}" alt="" loading="lazy"></span>` : `<span class="thumb">${ICON.box}</span>`;

// ---------- Laden ----------
async function refresh() {
  try {
    const [ov, products] = await Promise.all([api('GET', '/api/overview'), api('GET', '/api/products')]);
    state.overview = ov; state.products = products;
    if (state.route === 'bestellungen') state.orders = await api('GET', '/api/orders');
    if (state.route === 'kanaele') state.channels = await api('GET', '/api/channels');
    if (state.route === 'protokoll') state.log = await api('GET', '/api/log');
    render();
  } catch (e) { if (e.message !== 'Bitte anmelden') toast(e.message, true); }
}

function render() {
  for (const a of document.querySelectorAll('.nav a')) a.classList.toggle('on', a.dataset.route === state.route);
  const bo = $('#badge-orders'); const n = state.overview?.openOrders ?? 0; bo.hidden = !n; bo.textContent = n;
  const errs = state.overview?.channels.reduce((s, c) => s + c.errors24h, 0) ?? 0; const bl = $('#badge-log'); bl.hidden = !errs; bl.textContent = errs;
  $('#mode').innerHTML = DEMO ? '<strong>Vorschau mit Beispieldaten</strong>Kanäle simuliert, keine echten Marktplätze.' : '<strong>Live-Betrieb</strong>Änderungen gehen an die Kanäle.';
  const main = $('#main');
  const view = { produkte: viewProducts, bestellungen: viewOrders, kanaele: viewChannels, protokoll: viewLog }[state.route] ?? viewProducts;
  // Eingaben in Formularen der Seite über das Neuzeichnen retten (Auto-Aktualisierung).
  const keep = [...main.querySelectorAll('form [name]')].map((el) => ({ k: (el.form.id || el.form.dataset.ship) + '|' + el.name, v: el.value, f: el === document.activeElement, s: el.selectionStart }));
  main.innerHTML = view();
  for (const x of keep) {
    const [fid, name] = x.k.split('|');
    const form = main.querySelector(`form#${CSS.escape(fid)}`) ?? main.querySelector(`form[data-ship="${CSS.escape(fid)}"]`);
    const el = form?.querySelector(`[name="${CSS.escape(name)}"]`);
    if (!el) continue;
    if (el.tagName === 'SELECT' && ![...el.options].some((o) => o.value === x.v)) continue;
    el.value = x.v;
    if (x.f) { el.focus({ preventScroll: true }); try { el.setSelectionRange(x.s, x.s); } catch {} }
  }
  if (state.open) renderReady();
}

// ---------- Produkte ----------
function viewProducts() {
  const enabled = CH_ORDER.filter((c) => state.overview?.channels.find((x) => x.id === c)?.enabled);
  const withErr = state.products.filter((p) => p.status.issues.length || p.status.listings.some((l) => l.status === 'error'));
  const low = state.products.filter((p) => p.variants.some((v) => v.available <= 3));
  const list = state.filter === 'fehler' ? withErr : state.filter === 'wenig' ? low : state.products;
  const rows = list.map((p) => {
    const free = freeOf(p);
    return `<tr class="row${state.open === p.id ? ' sel' : ''}" data-open="${p.id}" tabindex="0">
      <td><div class="prod">${thumb(p)}<div><b>${esc(p.title)}</b><div class="sub">${p.variants.length} ${p.variants.length === 1 ? 'Variante' : 'Varianten'} · ${esc(p.variants[0]?.sku ?? '')}${p.variants.length > 1 ? ' …' : ''}</div></div></div></td>
      <td class="num free">${free}</td>
      ${enabled.map((c) => { const x = cell(p, c); const key = p.id + c; const changed = x.qty !== undefined && state.prevQty.has(key) && state.prevQty.get(key) !== x.qty; state.prevQty.set(key, x.qty); return `<td class="ch" data-label="${CH_SHORT[c]}"><span class="${changed ? 'qty-chg' : ''}">${pill(x)}</span></td>`; }).join('')}
    </tr>`;
  }).join('');
  return `<div class="top"><h1>Produkte</h1><div class="actions"><button class="btn" data-act="pull">Bestellungen abholen</button><button class="btn p" data-act="new">Neues Produkt</button></div></div>
  ${DEMO ? '<div class="banner">Vorschau: Lege ein Produkt an oder löse unter „Bestellungen“ eine Testbestellung aus. Der Bestand ändert sich dann auf allen Kanälen.</div>' : ''}
  <div class="seg" role="group" aria-label="Filter">
    <button data-filter="alle" aria-pressed="${state.filter === 'alle'}">Alle ${state.products.length}</button>
    <button data-filter="fehler" aria-pressed="${state.filter === 'fehler'}">Mit Fehlern ${withErr.length}</button>
    <button data-filter="wenig" aria-pressed="${state.filter === 'wenig'}">Wenig Bestand ${low.length}</button>
  </div>
  <div class="tbl"><table><thead><tr><th>Produkt</th><th class="num">Frei</th>${enabled.map((c) => `<th class="ch">${CH_SHORT[c]}</th>`).join('')}</tr></thead>
  <tbody>${rows || `<tr><td colspan="9" class="empty">${state.filter === 'alle' ? 'Noch keine Produkte. Lege das erste an.' : 'Nichts in diesem Filter.'}</td></tr>`}</tbody></table></div>`;
}

const blank = () => ({ title: '', brand: '', description: '', bullets: [], category: '', vatRate: 19, images: [], manufacturer: { name: '', address: '', email: '' }, channelData: {}, channels: {}, attributes: {}, variants: [{ sku: '', gtin: '', options: {}, priceCents: 0, prices: {}, onHand: 0, safetyStock: 0 }] });
function openProduct(id) {
  const p = id ? state.products.find((x) => x.id === id) : null;
  state.open = id ?? 'neu';
  state.draft = structuredClone(p ? { ...p, status: undefined } : blank());
  delete state.draft.status;
  state.tab = 'daten';
  renderDrawer();
  $('#drawer').classList.add('on'); $('#drawer').setAttribute('aria-hidden', 'false');
  const sc = $('#scrim'); sc.hidden = false; requestAnimationFrame(() => sc.classList.add('on'));
  setTimeout(() => $('#drawer [name="title"]')?.focus({ preventScroll: true }), 320);
  render();
}
function closeDrawer() {
  state.open = null; state.draft = null;
  $('#drawer').classList.remove('on'); $('#drawer').setAttribute('aria-hidden', 'true');
  const sc = $('#scrim'); sc.classList.remove('on'); setTimeout(() => (sc.hidden = true), 200);
  render();
}
const optStr = (o) => Object.entries(o ?? {}).map(([k, v]) => `${k}: ${v}`).join(', ');
const parseOpt = (s) => Object.fromEntries(String(s).split(',').map((x) => x.split(':').map((y) => y.trim())).filter((x) => x[0] && x[1]));

function renderDrawer() {
  const d = state.draft; const isNew = state.open === 'neu';
  const tab = state.tab;
  const t = (id, label) => `<button role="tab" data-tab="${id}" aria-selected="${tab === id}">${label}</button>`;
  let body = '';
  if (tab === 'daten') body = `
    <label for="f-title">Produktname</label><input id="f-title" name="title" value="${esc(d.title)}" maxlength="200" autocomplete="off">
    <div class="g2"><div><label for="f-brand">Marke</label><input id="f-brand" name="brand" value="${esc(d.brand)}"></div>
    <div><label for="f-vat">Mehrwertsteuer</label><select id="f-vat" name="vatRate"><option value="19"${d.vatRate == 19 ? ' selected' : ''}>19 %</option><option value="7"${d.vatRate == 7 ? ' selected' : ''}>7 %</option></select></div></div>
    <label for="f-desc">Beschreibung</label><textarea id="f-desc" name="description">${esc(d.description)}</textarea>
    <label for="f-bul">Stichpunkte, einer pro Zeile (max. 5)</label><textarea id="f-bul" name="bullets">${esc((d.bullets ?? []).join('\n'))}</textarea>
    <h3>Hersteller nach EU-Produktsicherheitsverordnung</h3>
    <div class="g2"><div><label for="f-mn">Name</label><input id="f-mn" name="m.name" value="${esc(d.manufacturer?.name)}"></div><div><label for="f-me">E-Mail</label><input id="f-me" name="m.email" type="email" value="${esc(d.manufacturer?.email)}"${d.manufacturer?.name && !d.manufacturer?.email ? ' aria-invalid="true"' : ''}></div></div>
    <label for="f-ma">Anschrift</label><input id="f-ma" name="m.address" value="${esc(d.manufacturer?.address)}">
    <h3>Bilder</h3><div class="imgs">${(d.images ?? []).map((u, i) => `<figure><img src="${esc(u)}" alt="Bild ${i + 1}"><button class="icon-btn" data-delimg="${i}" aria-label="Bild ${i + 1} entfernen">${ICON.x}</button></figure>`).join('')}</div>
    <div class="ship"><input name="newimg" placeholder="https://… Bildadresse" aria-label="Bildadresse"><span></span><button class="btn s" data-act="addimg">Bild hinzufügen</button></div>`;
  if (tab === 'varianten') body = `
    <p class="hint">Bestand hier ist der echte Lagerbestand. Der Hub zieht offene Bestellungen und den Sicherheitsbestand ab und meldet den Rest an alle Kanäle.</p>
    ${d.variants.map((v, i) => `<fieldset class="var">
      <legend>Variante ${i + 1}${d.variants.length > 1 ? `<button class="icon-btn" data-delvar="${i}" aria-label="Variante ${i + 1} entfernen">${ICON.x}</button>` : ''}</legend>
      <div class="g3"><div><label for="v${i}s">SKU</label><input id="v${i}s" name="v.${i}.sku" value="${esc(v.sku)}" placeholder="ABC-123"></div>
      <div><label for="v${i}g">EAN</label><input id="v${i}g" name="v.${i}.gtin" value="${esc(v.gtin)}" inputmode="numeric" placeholder="13 Ziffern"${v.gtin && !isValidGtin(v.gtin) ? ' aria-invalid="true"' : ''}></div>
      <div><label for="v${i}o">Merkmale</label><input id="v${i}o" name="v.${i}.options" value="${esc(optStr(v.options))}" placeholder="Farbe: Weiß"></div></div>
      <div class="g3"><div><label for="v${i}p">Preis in € (brutto)</label><input id="v${i}p" name="v.${i}.price" value="${v.priceCents ? (v.priceCents / 100).toFixed(2).replace('.', ',') : ''}" inputmode="decimal" class="num"></div>
      <div><label for="v${i}h">Lagerbestand</label><input id="v${i}h" name="v.${i}.onHand" value="${v.onHand ?? 0}" inputmode="numeric" class="num"></div>
      <div><label for="v${i}b">Puffer</label><input id="v${i}b" name="v.${i}.safety" value="${v.safetyStock ?? 0}" inputmode="numeric" class="num"></div></div>
      ${v.reserved ? `<p class="hint">${v.reserved} reserviert für offene Bestellungen · frei ${v.available ?? '–'}</p>` : ''}
    </fieldset>`).join('')}
    <div class="actions"><button class="btn s" data-act="addvar">Variante hinzufügen</button></div>
    <h3>Abweichende Preise je Kanal (leer = Standardpreis)</h3>
    <div class="vt"><table><thead><tr><th>SKU</th>${['amazon', 'ebay', 'kaufland', 'otto'].map((c) => `<th class="num">${CH_SHORT[c]}</th>`).join('')}</tr></thead><tbody>
    ${d.variants.map((v, i) => `<tr><td class="sub sku">${esc(v.sku || '–')}</td>${['amazon', 'ebay', 'kaufland', 'otto'].map((c) => `<td><input name="v.${i}.cp.${c}" value="${v.prices?.[c] ? (v.prices[c] / 100).toFixed(2).replace('.', ',') : ''}" aria-label="Preis ${CH_SHORT[c]}" inputmode="decimal" class="num"></td>`).join('')}</tr>`).join('')}
    </tbody></table></div>`;
  if (tab === 'kanaele') {
    const cdv = (ch, k) => esc(d.channelData?.[ch]?.[k] ?? '');
    const fields = {
      amazon: `<input name="cd.amazon.productType" value="${cdv('amazon', 'productType')}" placeholder="Produkttyp, z. B. BUILDING_MATERIAL" aria-label="Amazon-Produkttyp"><label class="sub"><input type="checkbox" name="cd.amazon.gtinExempt"${d.channelData?.amazon?.gtinExempt ? ' checked' : ''}> EAN-Befreiung (Eigenmarke)</label>`,
      ebay: `<input name="cd.ebay.categoryId" value="${cdv('ebay', 'categoryId')}" placeholder="Kategorie-ID" aria-label="eBay-Kategorie">`,
      kaufland: `<input name="cd.kaufland.category" value="${cdv('kaufland', 'category')}" placeholder="Kategorie (für neue EANs)" aria-label="Kaufland-Kategorie">`,
      otto: `<input name="cd.otto.category" value="${cdv('otto', 'category')}" placeholder="OTTO-Kategorie" aria-label="OTTO-Kategorie">`,
      etsy: `<input name="cd.etsy.taxonomyId" value="${cdv('etsy', 'taxonomyId')}" placeholder="taxonomy_id" aria-label="Etsy-Kategorie"><select name="cd.etsy.whoMade" aria-label="Wer hat es gemacht"><option value="">Wer hat es gemacht?</option>${['i_did:Ich selbst', 'someone_else:Jemand anderes', 'collective:Kollektiv'].map((o) => { const [k, l] = o.split(':'); return `<option value="${k}"${d.channelData?.etsy?.whoMade === k ? ' selected' : ''}>${l}</option>`; }).join('')}</select><select name="cd.etsy.whenMade" aria-label="Wann"><option value="">Wann?</option>${['made_to_order:Auf Bestellung', '2020_2026:2020–2026', '2010_2019:2010–2019', 'before_2007:Vor 2007'].map((o) => { const [k, l] = o.split(':'); return `<option value="${k}"${d.channelData?.etsy?.whenMade === k ? ' selected' : ''}>${l}</option>`; }).join('')}</select>`,
      woocommerce: '<span class="sub">Keine Pflichtangaben</span>', shopify: '<span class="sub">Keine Pflichtangaben</span>',
    };
    body = `<p class="hint">Haken setzen, wo das Produkt verkauft wird. Kategorie-Zuordnung je Kanal.</p>
      ${CH_ORDER.map((c) => { const gl = state.overview?.channels.find((x) => x.id === c)?.enabled; return `<div class="ch-row"><input type="checkbox" name="ch.${c}" id="ch-${c}"${d.channels?.[c] !== false ? ' checked' : ''}${gl ? '' : ' disabled'}><label for="ch-${c}" class="pill ${gl ? 'mute' : 'mute'}">${CHANNELS[c].name}</label><div class="fields">${gl ? fields[c] : '<span class="sub">Kanal ist unter „Kanäle“ ausgeschaltet</span>'}</div></div>`; }).join('')}`;
  }
  const p = state.products.find((x) => x.id === state.open);
  $('#drawer').innerHTML = `<div class="d-head"><h2>${isNew ? 'Neues Produkt' : esc(d.title || 'Produkt')}</h2><button class="icon-btn" data-act="close" aria-label="Schließen">${ICON.x}</button></div>
    <div class="d-body"><div class="tabs" role="tablist">${t('daten', 'Grunddaten')}${t('varianten', 'Varianten & Bestand')}${t('kanaele', 'Kanäle')}${t('status', 'Status')}</div>
    <form id="pform" autocomplete="off">${tab === 'status' ? statusTab(p) : body}</form>
    <h3>Bereit für</h3><div class="ready" id="ready"></div></div>
    <div class="d-foot">${isNew ? '<span></span>' : '<button class="btn danger" data-act="delete">Löschen</button>'}<div class="actions"><button class="btn" data-act="close">Abbrechen</button><button class="btn p" data-act="save">${isNew ? 'Anlegen und senden' : 'Speichern und senden'}</button></div></div>`;
  renderReady();
}
function statusTab(p) {
  if (!p) return '<p class="hint">Nach dem Anlegen siehst du hier den Stand je Kanal.</p>';
  const rows = p.status.listings.map((l) => { const v = p.variants.find((x) => x.id === l.variant_id); return `<tr><td>${CHANNELS[l.channel].name}</td><td class="sub">${esc(v?.sku)}</td><td>${pill(l.status === 'live' ? { cls: 'ok', label: 'Live' } : l.status === 'blocked' ? { cls: 'err', label: 'Gesperrt' } : l.status === 'error' ? { cls: 'err', label: 'Fehler' } : { cls: 'run', label: l.status === 'review' ? 'Prüfung' : 'Sendet' })}</td><td class="num">${l.last_qty ?? '–'}</td><td class="sub">${esc(l.remote_id ?? '')}</td></tr>`; }).join('');
  return `<div class="vt"><table><thead><tr><th>Kanal</th><th>SKU</th><th>Stand</th><th class="num">Bestand</th><th>Kanal-ID</th></tr></thead><tbody>${rows || '<tr><td colspan="5" class="empty">Noch nichts übertragen</td></tr>'}</tbody></table></div>
    <h3>Verlauf</h3><ul class="log-list">${p.status.log.map((l) => `<li><time>${time(l.at)}</time><span>${esc(l.message)}</span></li>`).join('') || '<li><span class="sub">Kein Eintrag</span></li>'}</ul>`;
}
// „Bereit für“: live aus dem Entwurf berechnet, mit denselben Regeln wie der Server.
function renderReady() {
  const el = $('#ready'); if (!el || !state.draft) return;
  const d = state.draft;
  el.innerHTML = CH_ORDER.map((c) => {
    const chan = state.overview?.channels.find((x) => x.id === c);
    if (!chan?.enabled || d.channels?.[c] === false) return `<div class="ready-row"><span class="pill mute">${CHANNELS[c].name}</span><span class="sub">nicht ausgewählt</span></div>`;
    const cfg = (state.channels.find((x) => x.id === c)?.config) ?? DEMO_CFG[c] ?? {};
    const iss = channelIssues({ ...d, variants: d.variants.map((v, i) => ({ id: v.id ?? 'neu' + i, ...v })) }, c, cfg).filter((i) => i.code !== 'KANAL_KONFIG');
    return iss.length ? `<div class="ready-row"><span class="pill err"><i></i>${CHANNELS[c].name}</span><ul>${iss.slice(0, 4).map((i) => `<li>${esc(i.message)}</li>`).join('')}</ul></div>`
      : `<div class="ready-row"><span class="pill ok"><i></i>${CHANNELS[c].name}</span><span class="sub">Alle Pflichtangaben da</span></div>`;
  }).join('');
}
const DEMO_CFG = {};

function readForm() {
  const f = $('#pform'); if (!f) return;
  const d = state.draft;
  for (const el of f.elements) {
    if (!el.name) continue;
    const n = el.name; const val = el.type === 'checkbox' ? el.checked : el.value;
    if (['title', 'brand', 'description'].includes(n)) d[n] = val;
    else if (n === 'vatRate') d.vatRate = Number(val);
    else if (n === 'bullets') d.bullets = val.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 5);
    else if (n.startsWith('m.')) (d.manufacturer ??= {})[n.slice(2)] = val.trim();
    else if (n.startsWith('ch.')) (d.channels ??= {})[n.slice(3)] = val ? undefined : false;
    else if (n.startsWith('cd.')) { const [, ch, k] = n.split('.'); ((d.channelData ??= {})[ch] ??= {})[k] = k === 'taxonomyId' ? (val ? Number(val) : '') : val; }
    else if (n.startsWith('v.')) {
      const [, i, k, c] = n.split('.'); const v = d.variants[Number(i)];
      const money = (s) => { const x = Math.round(Number(String(s).replace(/\./g, '').replace(',', '.')) * 100); return Number.isFinite(x) ? x : 0; };
      if (k === 'sku') v.sku = val.trim(); if (k === 'gtin') v.gtin = val.replace(/[\s-]/g, '');
      if (k === 'options') v.options = parseOpt(val); if (k === 'price') v.priceCents = money(val);
      if (k === 'onHand') v.onHand = Math.max(0, parseInt(val || '0', 10) || 0); if (k === 'safety') v.safetyStock = Math.max(0, parseInt(val || '0', 10) || 0);
      if (k === 'cp') { v.prices ??= {}; const m = money(val); if (val.trim() && m > 0) v.prices[c] = m; else delete v.prices[c]; }
    }
  }
  for (const k of Object.keys(d.channels ?? {})) if (d.channels[k] === undefined) delete d.channels[k];
}

async function saveProduct() {
  readForm();
  const d = state.draft; const isNew = state.open === 'neu';
  const btn = $('[data-act="save"]'); btn.disabled = true; btn.textContent = 'Speichert …';
  try {
    const r = await api(isNew ? 'POST' : 'PUT', isNew ? '/api/products' : `/api/products/${state.open}`, d);
    const nCh = CH_ORDER.filter((c) => state.overview.channels.find((x) => x.id === c)?.enabled && d.channels?.[c] !== false).length;
    toast(`${r.title} gespeichert. Übertragung an ${nCh} Kanäle läuft.`);
    state.open = r.id; state.draft = structuredClone(r); delete state.draft.status;
    await refresh(); renderDrawer();
  } catch (e) { toast(e.message, true); }
  finally { const b = $('[data-act="save"]'); if (b) { b.disabled = false; b.textContent = 'Speichern und senden'; } }
}

// ---------- Bestellungen ----------
function viewOrders() {
  const rows = state.orders.map((o) => `<tr>
    <td><span class="pill mute">${CHANNELS[o.channel].name}</span></td>
    <td class="oid"><b>${esc(o.remote_id)}</b><div class="sub">${dt(o.created_at)}</div></td>
    <td>${o.lines.map((l) => `${l.qty}× ${esc(l.sku ?? '?')}${l.state === 'unknown' ? ' <span class="pill err">SKU unbekannt</span>' : ''}`).join('<br>')}</td>
    <td class="num">${eur(o.total_cents)}</td>
    <td>${o.status === 'open' ? `<span class="pill run"><i></i>Offen</span>${o.oversold ? ' <span class="pill err" title="Mehr bestellt als frei war">Überverkauf</span>' : ''}` : o.status === 'shipped' ? `<span class="pill ok"><i></i>Versendet</span><div class="sub">${o.shipments.map((s) => `${esc(s.carrier)} ${esc(s.tracking)} · ${s.status === 'confirmed' ? 'an Kanal gemeldet' : s.status === 'error' ? 'Meldung fehlgeschlagen' : 'wird gemeldet'}`).join('<br>')}</div>` : '<span class="pill mute">Storniert</span>'}</td>
    <td>${o.status === 'open' ? `<form class="ship" data-ship="${o.id}"><select name="carrier" aria-label="Versanddienst">${['DHL', 'DPD', 'Hermes', 'GLS', 'UPS'].map((c) => `<option>${c}</option>`).join('')}</select><input name="tracking" placeholder="Sendungsnummer" aria-label="Sendungsnummer" required><button class="btn s p">Versendet</button></form>` : ''}</td></tr>`).join('');
  const opts = state.products.flatMap((p) => p.variants.map((v) => `<option value="${esc(v.sku)}">${esc(p.title)}${p.variants.length > 1 ? ' – ' + esc(Object.values(v.options ?? {}).join(' ')) : ''} (frei ${v.available})</option>`)).join('');
  const enabled = CH_ORDER.filter((c) => state.overview?.channels.find((x) => x.id === c)?.enabled);
  return `<div class="top"><h1>Bestellungen</h1><div class="actions"><button class="btn" data-act="pull">Jetzt abholen</button></div></div>
    <p class="lead">Bestellungen kommen von den Kanälen. Jede reserviert sofort Bestand auf allen Kanälen. Mit „Versendet“ geht die Sendungsnummer an den Kanal zurück, auf dem bestellt wurde.</p>
    <div class="${DEMO ? 'split' : ''}"><div class="tbl"><table><thead><tr><th>Kanal</th><th>Bestellung</th><th>Positionen</th><th class="num">Summe</th><th>Stand</th><th>Versand</th></tr></thead><tbody>${rows || '<tr><td colspan="6" class="empty">Noch keine Bestellungen</td></tr>'}</tbody></table></div>
    ${DEMO ? `<form class="card panel" id="demo-order"><h2>Testbestellung</h2><p class="hint">Simuliert eine Bestellung auf einem Marktplatz. Danach siehst du unter „Produkte“, wie der Bestand überall sinkt.</p>
      <label for="do-ch">Kanal</label><select id="do-ch" name="channel">${enabled.map((c) => `<option value="${c}">${CHANNELS[c].name}</option>`).join('')}</select>
      <label for="do-sku">Artikel</label><select id="do-sku" name="sku">${opts}</select>
      <label for="do-q">Menge</label><input id="do-q" name="qty" value="1" inputmode="numeric">
      <div class="actions"><button class="btn p">Bestellung auslösen</button></div><div id="pulse" class="pulse-list"></div></form>` : ''}</div>`;
}

// ---------- Kanäle ----------
const CFG_FIELDS = {
  amazon: [['sellerId', 'Verkäufer-ID (Merchant Token)'], ['marketplaceId', 'Marktplatz-ID']],
  ebay: [['marketplaceId', 'Marktplatz'], ['fulfillmentPolicyId', 'Versand-Richtlinie'], ['paymentPolicyId', 'Zahlungs-Richtlinie'], ['returnPolicyId', 'Rückgabe-Richtlinie'], ['merchantLocationKey', 'Lagerort']],
  kaufland: [['storefront', 'Land'], ['shippingGroupId', 'Versandgruppe']],
  otto: [],
  etsy: [['shopId', 'Shop-ID'], ['shippingProfileId', 'Versandprofil'], ['readinessStateId', 'Bearbeitungsprofil']],
  woocommerce: [['baseUrl', 'Shop-Adresse']],
  shopify: [['shopDomain', 'Shop-Domain'], ['locationId', 'Lagerort']],
};
function viewChannels() {
  const ov = state.overview?.channels ?? [];
  return `<div class="top"><h1>Kanäle</h1></div><p class="lead">Zugangsdaten liegen verschlüsselt auf dem Server und werden hier nie angezeigt. Einrichtung je Kanal: docs/einrichtung.</p>
  <div class="chgrid">${CH_ORDER.map((c) => {
    const ch = state.channels.find((x) => x.id === c) ?? {}; const o = ov.find((x) => x.id === c) ?? {};
    const conn = DEMO ? '<span class="pill run">Simuliert</span>' : ch.connected ? '<span class="pill ok"><i></i>Zugang hinterlegt</span>' : '<span class="pill warn"><i></i>Zugang fehlt</span>';
    return `<section class="card chcard"><header><h2>${CHANNELS[c].name}</h2><label class="switch" title="Kanal ein/aus"><input type="checkbox" data-chtoggle="${c}"${ch.enabled ? ' checked' : ''} aria-label="${CHANNELS[c].name} einschalten"><span></span></label></header>
      <div>${conn} <span class="pill mute">${o.counts?.live ?? 0} live</span>${o.counts?.blocked ? ` <span class="pill err">${o.counts.blocked} gesperrt</span>` : ''}${o.counts?.error ? ` <span class="pill err">${o.counts.error} Fehler</span>` : ''}</div>
      <dl class="kv"><dt>Bestellungen</dt><dd>${esc(CHANNELS[c].orderSource)}</dd><dt>Zuletzt geholt</dt><dd>${dt(ch.last_poll)}</dd>
      ${(CFG_FIELDS[c] ?? []).map(([k, l]) => `<dt>${l}</dt><dd>${esc(ch.config?.[k] ?? '–')}</dd>`).join('')}
      ${!DEMO && ch.secrets ? `<dt>Zugang</dt><dd>${Object.entries(ch.secrets).map(([k, v]) => `${v ? '✓' : '✗'} ${esc(k)}`).join(' · ')}</dd>` : ''}</dl></section>`;
  }).join('')}</div>`;
}

// ---------- Protokoll ----------
function viewLog() {
  const rows = state.log.slice(0, 150).map((l) => `<tr><td class="sub num">${dt(l.at)}</td><td>${l.level === 'error' ? '<span class="pill err">Fehler</span>' : l.level === 'warn' ? '<span class="pill warn">Hinweis</span>' : '<span class="pill mute">Info</span>'}</td><td>${l.channel ? esc(CHANNELS[l.channel]?.name ?? l.channel) : '–'}</td><td>${esc(l.message)}</td></tr>`).join('');
  return `<div class="top"><h1>Protokoll</h1>${DEMO ? '' : '<div class="actions"><button class="btn" data-act="retry">Fehlgeschlagene erneut senden</button></div>'}</div>
  <div class="tbl"><table><thead><tr><th>Zeit</th><th>Art</th><th>Kanal</th><th>Meldung</th></tr></thead><tbody>${rows || '<tr><td colspan="4" class="empty">Noch keine Einträge</td></tr>'}</tbody></table></div>`;
}

// ---------- Ereignisse ----------
document.addEventListener('click', async (e) => {
  const t = e.target.closest('[data-act],[data-open],[data-filter],[data-tab],[data-delvar],[data-delimg]');
  if (!t) { if (e.target.id === 'scrim') closeDrawer(); return; }
  if (t.dataset.open) return openProduct(t.dataset.open);
  if (t.dataset.filter) { state.filter = t.dataset.filter; return render(); }
  if (t.dataset.tab) { e.preventDefault(); readForm(); state.tab = t.dataset.tab; return renderDrawer(); }
  if (t.dataset.delvar) { e.preventDefault(); readForm(); state.draft.variants.splice(Number(t.dataset.delvar), 1); return renderDrawer(); }
  if (t.dataset.delimg) { e.preventDefault(); readForm(); state.draft.images.splice(Number(t.dataset.delimg), 1); return renderDrawer(); }
  const a = t.dataset.act; e.preventDefault();
  if (a === 'new') openProduct(null);
  if (a === 'close') closeDrawer();
  if (a === 'save') saveProduct();
  if (a === 'addvar') { readForm(); state.draft.variants.push({ sku: '', gtin: '', options: {}, priceCents: state.draft.variants[0]?.priceCents ?? 0, prices: {}, onHand: 0, safetyStock: 0 }); renderDrawer(); }
  if (a === 'addimg') { readForm(); const u = $('[name="newimg"]').value.trim(); if (!/^https:\/\//.test(u) && !DEMO) return toast('Bildadresse muss mit https:// beginnen', true); if (u) { state.draft.images.push(DEMO ? new URL(u, location.href).href : u); renderDrawer(); } }
  if (a === 'delete') { if (!confirm(`„${state.draft.title}“ löschen und auf allen Kanälen entfernen?`)) return; await api('DELETE', `/api/products/${state.open}`); toast('Gelöscht. Angebote werden auf allen Kanälen entfernt.'); closeDrawer(); refresh(); }
  if (a === 'pull') { await api('POST', '/api/sync/orders'); toast('Bestellungen werden abgeholt.'); refresh(); }
  if (a === 'retry') { await api('POST', '/api/sync/retry', {}); toast('Fehlgeschlagene Übertragungen neu eingeplant.'); refresh(); }
});
// Nicht ladbare Bilder (falsche Adresse, kein https) sichtbar markieren statt kaputtem Symbol.
document.addEventListener('error', (e) => {
  const img = e.target; if (img?.tagName !== 'IMG') return;
  const t = img.closest('.thumb'); if (t) { t.innerHTML = ICON.box; t.title = 'Bild nicht ladbar'; return; }
  const f = img.closest('figure'); if (f) { f.classList.add('broken'); img.alt = 'Bild nicht ladbar'; }
}, true);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && state.open) closeDrawer();
  if (e.key === 'Enter' && e.target.matches('tr.row')) openProduct(e.target.dataset.open);
});
document.addEventListener('input', (e) => { if (e.target.closest('#pform')) { readForm(); renderReady(); if (e.target.name?.endsWith('.gtin')) e.target.setAttribute('aria-invalid', e.target.value && !isValidGtin(e.target.value) ? 'true' : 'false'); } });
document.addEventListener('change', async (e) => {
  const t = e.target;
  if (t.dataset.chtoggle) { try { await api('PUT', `/api/channels/${t.dataset.chtoggle}`, { enabled: t.checked }); toast(`${CHANNELS[t.dataset.chtoggle].name} ${t.checked ? 'eingeschaltet' : 'ausgeschaltet'}`); refresh(); } catch (x) { toast(x.message, true); } }
  if (t.closest('#pform')) { readForm(); renderReady(); }
});
document.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  if (f.dataset.ship) {
    const fd = new FormData(f);
    try { await api('POST', `/api/orders/${f.dataset.ship}/ship`, { carrier: fd.get('carrier'), tracking: String(fd.get('tracking')).trim() }); toast('Versand gemeldet. Bestand ausgebucht.'); refresh(); } catch (x) { toast(x.message, true); }
  }
  if (f.id === 'demo-order') {
    const fd = new FormData(f);
    try {
      const o = await api('POST', '/api/demo/order', { channel: fd.get('channel'), sku: fd.get('sku'), qty: fd.get('qty') });
      toast(`Bestellung ${o.remote_id} auf ${CHANNELS[o.channel].name}: Bestand wird auf allen Kanälen angepasst.`);
      state.orders = await api('GET', '/api/orders'); render();
    } catch (x) { toast(x.message, true); }
  }
  if (f.id === 'login') {
    try { await api('POST', '/api/login', { password: new FormData(f).get('password') }); location.reload(); } catch (x) { toast(x.message, true); }
  }
});
function route() { state.route = (location.hash.slice(1) || 'produkte'); $('#main').focus({ preventScroll: true }); refresh(); }
window.addEventListener('hashchange', route);
function showLogin() { $('#main').innerHTML = `<form class="card login" id="login"><h1>Anmelden</h1><label for="pw">Passwort</label><input id="pw" name="password" type="password" autocomplete="current-password" required><div class="actions"><button class="btn p">Anmelden</button></div></form>`; }

if (DEMO) { const { onDemoChange } = await import('./demo.js'); let tm; onDemoChange(() => { clearTimeout(tm); tm = setTimeout(() => { if (!state.open || state.route !== 'produkte') refresh(); else refresh(); }, 120); }); }
route();
setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, DEMO ? 4000 : 6000);
