// Single source of truth for bill maths. Used by the server (authoritative) and the browser (preview).
// All money is integer paise, so there are no floating point rounding errors.
export const GST_SLAB_LIMIT = 250000; // Rs 2,500 taxable value per piece
export const GST_LOW = 5;
export const GST_HIGH = 18;

export function autoRate(pieceValue, inclusive) {
  const taxable = inclusive ? (pieceValue * 100) / (100 + GST_LOW) : pieceValue;
  return taxable <= GST_SLAB_LIMIT ? GST_LOW : GST_HIGH;
}

// Split `amount` across `weights` so the parts add up exactly to `amount`.
export function allocate(amount, weights) {
  const total = weights.reduce((a, b) => a + b, 0);
  if (!total) return weights.map(() => 0);
  const raw = weights.map((w) => (amount * w) / total);
  const out = raw.map(Math.floor);
  let left = amount - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - out[i], i]).sort((a, b) => b[0] - a[0]);
  for (let k = 0; left > 0; k++, left--) out[order[k % order.length][1]]++;
  return out;
}

/** lines: [{price, qty, discount, taxRate|null}] */
export function computeBill(lines, billDiscount = 0, { inclusive = true } = {}) {
  const nets = lines.map((l) => l.price * l.qty - (l.discount || 0));
  const netSum = nets.reduce((a, b) => a + b, 0);
  const disc = Math.min(Math.max(0, billDiscount), Math.max(0, netSum));
  const shares = allocate(disc, nets);
  const out = lines.map((l, i) => {
    const value = nets[i] - shares[i];
    const rate = l.taxRate ?? autoRate(value / l.qty, inclusive);
    const tax = inclusive ? Math.round((value * rate) / (100 + rate)) : Math.round((value * rate) / 100);
    return { ...l, discountTotal: (l.discount || 0) + shares[i], rate, tax, total: inclusive ? value : value + tax };
  });
  const sum = (k) => out.reduce((a, l) => a + l[k], 0);
  const gross = lines.reduce((a, l) => a + l.price * l.qty, 0);
  const exact = sum('total');
  const total = Math.round(exact / 100) * 100;
  return { lines: out, gross, discount: sum('discountTotal'), tax: sum('tax'), roundOff: total - exact, total };
}

export const pointsFor = (amount, step, per) => (step > 0 ? Math.floor(Math.max(0, amount) / step) * per : 0);
export const rupees = (p) => '₹' + ((p || 0) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
