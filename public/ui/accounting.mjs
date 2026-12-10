export const linesOf = (s, id) => s.lines.filter((l) => l.document === id);
export const paymentsOf = (s, id) =>
  s.payments.filter((p) => p.document === id).reduce((sum, p) => sum + p.amount, 0);
export function creditNotes(s, id) {
  return s.documents.filter((d) => d.kind === 'return' && d.status === 'posted' && d.source === id);
}
export function receiptBalance(s, d) {
  const notes = d.kind === 'sale' ? creditNotes(s, d.id) : [];
  const credited = notes.reduce((a, n) => a + n.total, 0);
  const refunded = -notes.reduce((a, n) => a + paymentsOf(s, n.id), 0);
  const paid = paymentsOf(s, d.id);
  const due =
    d.status === 'posted' && ['sale', 'purchase'].includes(d.kind)
      ? Math.max(0, d.total - credited - paid + refunded)
      : 0;
  return { credited, paid, refunded, due };
}
const prorate = (total, quantity, denom) =>
  denom ? Number((BigInt(total) * BigInt(quantity)) / BigInt(denom)) : 0;
export function saleDiscounts(lines, doc) {
  let remaining = doc.discount;
  const map = new Map();
  [...lines]
    .sort((a, b) => a.product.localeCompare(b.product))
    .forEach((l, i) => {
      const off =
        i === lines.length - 1 ? remaining : prorate(doc.discount, l.qty * l.price, doc.subtotal);
      remaining -= off;
      map.set(l.product, off);
    });
  return map;
}
export function returnable(s, original, beforeCode = null) {
  const notes = creditNotes(s, original.id).filter(
    (d) => !beforeCode || Number(d.code.slice(3)) < Number(beforeCode.slice(3)),
  );
  const ids = new Set(notes.map((n) => n.id)),
    done = new Map();
  for (const l of s.lines) {
    if (ids.has(l.document)) done.set(l.product, (done.get(l.product) || 0) + l.qty);
  }
  const originalLines = linesOf(s, original.id),
    discounts = saleDiscounts(originalLines, original);
  return originalLines.map((l) => ({
    ...l,
    already: done.get(l.product) || 0,
    remaining: l.qty - (done.get(l.product) || 0),
    lineDiscount: discounts.get(l.product),
  }));
}
export function returnPart(line, qty) {
  const part = (full) =>
    prorate(full, line.already + qty, line.qty) - prorate(full, line.already, line.qty);
  const discount = part(line.lineDiscount);
  return { discount, cost: part(line.costValue), net: qty * line.price - discount };
}
export function fullyReturned(s, id) {
  const original = s.documents.find((d) => d.id === id && d.kind === 'sale');
  return (
    !!original &&
    creditNotes(s, id).length > 0 &&
    returnable(s, original).every((l) => l.remaining === 0)
  );
}
