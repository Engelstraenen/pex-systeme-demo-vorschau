// Verfügbarer Bestand: Hub ist die Wahrheit. Reservierte Mengen (offene Bestellungen) und Sicherheitsbestand werden abgezogen.
export function available({ onHand = 0, reserved = 0, safetyStock = 0 }) {
  return Math.max(0, onHand - reserved - safetyStock);
}
export function priceFor(variant, channel) {
  const p = variant.prices?.[channel];
  return Number.isInteger(p) && p > 0 ? p : variant.priceCents;
}
export const euro = (cents) => (cents / 100).toFixed(2);
