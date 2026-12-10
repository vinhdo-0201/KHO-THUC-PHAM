import { receiptBalance, fullyReturned } from '../public/ui/accounting.mjs';
export const roles = { admin: 'Quản trị viên', sales: 'Nhân viên bán hàng', stock: 'Nhân viên kho' };
export const kinds = {
  sale: 'Đơn bán',
  purchase: 'Phiếu nhập',
  count: 'Phiếu kiểm kê',
  transfer: 'Phiếu chuyển kho',
  return: 'Phiếu trả hàng',
};
export const methods = { cash: 'Tiền mặt', bank: 'Chuyển khoản', wallet: 'Ví cửa hàng' };
export const tables = [
  'warehouses',
  'products',
  'partners',
  'documents',
  'lines',
  'movements',
  'payments',
  'audit',
  'webOrders',
  'webItems',
];
export const icons = [
  'box',
  'beef',
  'fish',
  'drumstick',
  'leaf',
  'egg',
  'wheat',
  'carrot',
  'cherry',
  'sprout',
  'citrus',
  'trees',
  'banana',
  'salad',
  'bag',
  'bottle',
];
export const colors = ['sage', 'sand', 'lilac', 'sky', 'rose', 'stone'];
export const uid = () => crypto.randomUUID();
export const dayAt = (timestamp = Date.now()) =>
  new Date(Number(timestamp) + 7 * 3600000).toISOString().slice(0, 10);
export const textValue = (v, max = 180) =>
  String(v ?? '')
    .trim()
    .slice(0, max);
export function required(value, label, max = 120) {
  const out = textValue(value, max);
  if (!out) fail('Vui lòng nhập ' + label + '.');
  return out;
}
export function fail(message, status = 400) {
  throw Object.assign(new Error(message), { status });
}
export function int(value, label, max = 1000000000000, min = 0) {
  if (
    value === null ||
    value === undefined ||
    value === '' ||
    !Number.isSafeInteger(Number(value)) ||
    Number(value) < min ||
    Number(value) > max
  )
    fail(label + ' không hợp lệ.');
  return Number(value);
}
export function findRow(state, table, id, label) {
  const row = state[table].find((i) => i.id === id);
  if (!row) fail('Không tìm thấy ' + label + '.', 404);
  return row;
}
export function stockOf(state, product, warehouse) {
  let qty = 0,
    value = 0;
  for (const m of state.movements) {
    if (m.product === product && (!warehouse || m.warehouse === warehouse)) {
      qty += m.qty;
      value += m.value;
    }
  }
  return { qty, value };
}
export function paidFor(state, id) {
  return state.payments.filter((p) => p.document === id).reduce((a, p) => a + p.amount, 0);
}
export const returned = fullyReturned;
export const outstanding = (state, doc) => receiptBalance(state, doc).due;
export function ensureRole(actor, allowed) {
  if (!allowed.includes(actor.role)) fail('Tài khoản này chưa có quyền thực hiện thao tác.', 403);
}
export function emptyState() {
  return Object.fromEntries(tables.map((t) => [t, []]));
}
export const permissions = {
  product: ['admin', 'stock'],
  warehouse: ['admin', 'stock'],
  customer: ['admin', 'sales'],
  supplier: ['admin', 'stock'],
  sale: ['admin', 'sales'],
  purchase: ['admin', 'stock'],
  return: ['admin', 'sales'],
  transfer: ['admin', 'stock'],
  count: ['admin', 'stock'],
};
export function newChanges(state) {
  const changes = Object.fromEntries(tables.map((t) => [t, new Map()]));
  const removed = [];
  return {
    changes,
    removed,
    removeLine(id) {
      state.lines = state.lines.filter((l) => l.id !== id);
      removed.push(id);
    },
    put(table, row) {
      const idx = state[table].findIndex((r) => r.id === row.id);
      if (idx < 0) state[table].push(row);
      else state[table][idx] = row;
      changes[table].set(row.id, row);
      return row;
    },
  };
}
