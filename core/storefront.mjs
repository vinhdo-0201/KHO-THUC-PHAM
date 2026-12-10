import { uid, int, fail, stockOf, required, textValue, ensureRole, findRow } from './model.mjs';
import { inventory, freshInventory, extraInventory } from './seed-catalog.mjs';
export const orderStates = {
  pending: 'Chờ xác nhận',
  confirmed: 'Đang chuẩn bị',
  completed: 'Đã giao',
  cancelled: 'Đã hủy',
};
const photos = new Set([...inventory, ...freshInventory, ...extraInventory].map((p) => p[0]));
export function fulfillmentWarehouse(state) {
  return state.warehouses.find((w) => w.id === 'wh-hn') ?? state.warehouses[0];
}
export function reserved(state, product, warehouse) {
  const active = new Set(
    state.webOrders
      .filter((o) => o.warehouse === warehouse && ['pending', 'confirmed'].includes(o.status))
      .map((o) => o.id),
  );
  return state.webItems.reduce(
    (q, l) => q + (l.product === product && active.has(l.webOrder) ? l.qty : 0),
    0,
  );
}
export function shopCatalog(state) {
  const w = fulfillmentWarehouse(state);
  return {
    warehouse: w?.name || '',
    products: state.products
      .filter((p) => p.active)
      .map((p) => ({
        id: p.id,
        sku: p.sku,
        name: p.name,
        category: p.category,
        unit: p.unit,
        price: p.price,
        photo: p.photoRevision ? '/api/shop/photos/' + p.photoRevision : photos.has(p.sku) ? '/food/' + p.sku.toLowerCase() + '.webp' : null,
        available: w ? Math.max(0, stockOf(state, p.id, w.id).qty - reserved(state, p.id, w.id)) : 0,
      })),
  };
}
export function placeOrder(ctx, sequence) {
  const { state, input: b, actor, now, put } = ctx;
  if (actor.role !== 'shop') fail('Hãy đặt hàng từ cửa hàng trực tuyến.', 403);
  const name = required(b.name, 'tên người nhận', 100),
    phone = textValue(b.phone, 30).replace(/[\s().-]/g, '');
  if (!/^(0\d{9,10}|\+84\d{9,10})$/.test(phone)) fail('Vui lòng nhập số điện thoại Việt Nam hợp lệ.');
  const address = required(b.address, 'địa chỉ giao hàng', 240);
  if (address.length < 6) fail('Vui lòng nhập địa chỉ giao hàng đầy đủ.');
  if (!Array.isArray(b.items) || !b.items.length || b.items.length > 50)
    fail('Giỏ hàng cần từ 1 đến 50 mặt hàng.');
  const warehouse = fulfillmentWarehouse(state),
    seen = new Set(),
    id = uid();
  if (!warehouse) fail('Cửa hàng chưa có kho xuất hàng.', 409);
  const items = b.items.map((i) => {
    const p = findRow(state, 'products', i.product, 'thực phẩm'),
      qty = int(i.qty, 'Số lượng', 999, 1);
    if (!p.active || seen.has(p.id)) fail('Mặt hàng đã ngừng bán hoặc bị trùng.');
    seen.add(p.id);
    const available = stockOf(state, p.id, warehouse.id).qty - reserved(state, p.id, warehouse.id);
    if (qty > available)
      fail(p.name + ' còn ' + Math.max(0, available) + ' ' + p.unit + ' có thể đặt.', 409);
    if (Number(i.price) !== p.price)
      fail('Giá của ' + p.name + ' đã thay đổi. Hãy tải lại giỏ hàng.', 409);
    return { id: uid(), webOrder: id, product: p.id, label: p.name, unit: p.unit, qty, price: p.price };
  });
  const total = int(
    items.reduce((a, i) => a + i.qty * i.price, 0),
    'Giá trị đơn',
    1000000000000000,
  );
  const order = put('webOrders', {
    id,
    code: sequence(state.webOrders, 'DH'),
    createdAt: now.toISOString(),
    status: 'pending',
    name,
    phone,
    address,
    note: textValue(b.note, 300),
    total,
    warehouse: warehouse.id,
    document: null,
  });
  for (const item of items) put('webItems', item);
  return order;
}
export function updateOnlineOrder(ctx, saveMaster, writeDocument) {
  const { state, input: b, actor, put } = ctx;
  ensureRole(actor, ['admin', 'sales']);
  const old = findRow(state, 'webOrders', b.id, 'đơn trực tuyến');
  const next = b.status;
  if (
    !(
      { pending: ['confirmed', 'cancelled'], confirmed: ['completed', 'cancelled'] }[old.status] || []
    ).includes(next)
  )
    fail('Trạng thái đơn đã thay đổi. Vui lòng tải lại.', 409);
  const order = put('webOrders', { ...old, status: next });
  if (next !== 'completed') return order;
  const party =
    state.partners.find((p) => p.kind === 'customer' && p.active && p.phone === old.phone) ||
    saveMaster({
      ...ctx,
      input: {
        action: 'partner',
        kind: 'customer',
        name: old.name,
        phone: old.phone,
        address: old.address,
      },
    });
  const items = state.webItems
    .filter((l) => l.webOrder === old.id)
    .map((l) => ({ product: l.product, qty: l.qty, price: l.price }));
  const doc = writeDocument(ctx, {
    kind: 'sale',
    warehouse: old.warehouse,
    partner: party.id,
    items,
    paid: old.total,
    method: state.prepaidOrders?.includes(old.id) ? 'wallet' : 'cash',
    note: 'Bán trực tuyến · ' + old.code,
    fromReservation: true,
  });
  return put('webOrders', { ...order, document: doc.id });
}
export function tracking(state, id) {
  const order = state.webOrders.find((o) => o.id === id);
  if (!order) fail('Không tìm thấy đơn hàng.', 404);
  return {
    id: order.id,
    code: order.code,
    status: order.status,
    createdAt: order.createdAt,
    total: order.total,
    items: state.webItems
      .filter((i) => i.webOrder === id)
      .map((i) => ({ label: i.label, qty: i.qty, price: i.price, unit: i.unit })),
  };
}
