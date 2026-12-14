// Pure Liquidity Book math, no network. Covered by test/dlmm.test.js.
export const ID_ONE = 2 ** 23;
const PRECISION = 10n ** 18n;

/** Human price (quote per base) of a bin. */
export function priceFromId(id, binStep, decX, decY) {
  return Math.pow(1 + binStep / 1e4, id - ID_ONE) * Math.pow(10, decX - decY);
}

/** Bin id for a human price, rounded to the nearest bin. */
export function idFromPrice(price, binStep, decX, decY) {
  const raw = price / Math.pow(10, decX - decY);
  return ID_ONE + Math.round(Math.log(raw) / Math.log(1 + binStep / 1e4));
}

/** Weight of a bin at offset k in a range of half-width n for a shape. */
export function weight(shape, k, n) {
  const a = n ? Math.abs(k) / n : 0;
  if (shape === 'curve') return Math.exp(-3 * a * a);
  if (shape === 'bidask') return 0.15 + a * a;
  return 1; // spot
}

/**
 * Router distributions for a range [-n, n] around the active bin.
 * Base token (X) goes to bins >= active, quote (Y) to bins <= active; each side sums to 1e18.
 */
export function distributions(shape, n) {
  const deltaIds = [];
  const wx = [];
  const wy = [];
  for (let k = -n; k <= n; k++) {
    deltaIds.push(BigInt(k));
    const w = weight(shape, k, n);
    wx.push(k >= 0 ? w : 0);
    wy.push(k <= 0 ? w : 0);
  }
  return { deltaIds, distributionX: normalize(wx), distributionY: normalize(wy) };
}

function normalize(ws) {
  const sum = ws.reduce((s, w) => s + w, 0);
  if (!sum) return ws.map(() => 0n);
  const out = ws.map((w) => (BigInt(Math.floor((w / sum) * 1e12)) * PRECISION) / 10n ** 12n);
  // put rounding dust on the largest entry so the total is exactly 1e18
  const total = out.reduce((s, v) => s + v, 0n);
  const i = ws.indexOf(Math.max(...ws));
  out[i] += PRECISION - total;
  return out;
}

/** Parse "1.5" into base units without float error. */
export function toUnits(text, decimals) {
  const s = String(text).trim();
  if (!/^\d+(\.\d+)?$/.test(s)) throw new Error(`Not a number: ${text}`);
  const [i, f = ''] = s.split('.');
  return BigInt(i) * 10n ** BigInt(decimals) + BigInt((f + '0'.repeat(decimals)).slice(0, decimals) || '0');
}

export function fromUnits(v, decimals, shown = 6) {
  const neg = v < 0n;
  const a = neg ? -v : v;
  const d = 10n ** BigInt(decimals);
  const frac = (a % d).toString().padStart(decimals, '0').slice(0, shown).replace(/0+$/, '');
  return `${neg ? '-' : ''}${a / d}${frac ? `.${frac}` : ''}`;
}

export const minOut = (amount, bps) => (amount * BigInt(10_000 - bps)) / 10_000n;
