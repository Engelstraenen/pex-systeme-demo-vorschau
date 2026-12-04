// GTIN/EAN-Prüfung (GTIN-8, -12, -13, -14) nach GS1-Prüfziffernverfahren.
export function normalizeGtin(raw) {
  return String(raw ?? '').replace(/[\s-]/g, '');
}

export function gtinCheckDigit(body) {
  let sum = 0;
  const digits = body.split('').reverse();
  for (let i = 0; i < digits.length; i++) sum += Number(digits[i]) * (i % 2 === 0 ? 3 : 1);
  return (10 - (sum % 10)) % 10;
}

export function isValidGtin(raw) {
  const g = normalizeGtin(raw);
  if (!/^\d+$/.test(g) || ![8, 12, 13, 14].includes(g.length)) return false;
  return gtinCheckDigit(g.slice(0, -1)) === Number(g.at(-1));
}
