import { reserved, placeOrder, updateOnlineOrder } from './storefront.mjs';
import { returnable, returnPart, receiptBalance } from '../public/ui/accounting.mjs';
import {
  kinds,
  methods,
  permissions,
  colors,
  icons,
  dayAt,
  uid,
  textValue,
  required,
  fail,
  int,
  findRow,
  stockOf,
  paidFor,
  returned,
  outstanding,
  ensureRole,
  newChanges,
} from './model.mjs';
const prefixes = { sale: 'BH', purchase: 'PN', count: 'KK', transfer: 'CK', return: 'TH' };
const known = (v, set, fallback) => (set.includes(v) ? v : fallback);
const sequence = (rows, prefix) =>
  prefix +
  '-' +
  String(
    Math.max(
      0,
      ...rows
        .filter((d) => d.code?.startsWith(prefix + '-'))
        .map((d) => Number(d.code.split('-')[1]) || 0),
    ) + 1,
  ).padStart(5, '0');

export function command(state, input, actor, now = new Date()) {
  if (input.method === 'wallet') fail('Thanh toán ví chỉ thực hiện qua đơn trực tuyến.');
  const batch = newChanges(state);
  const ctx = { state, input, actor, now, put: batch.put, removeLine: batch.removeLine };
  let result;
  switch (input.action) {
    case 'online':
      result = placeOrder(ctx, sequence);
      break;
    case 'fulfill':
      result = updateOnlineOrder(ctx, saveMaster, writeDocument);
      break;
    case 'product':
    case 'partner':
    case 'warehouse':
      result = saveMaster(ctx);
      break;
    case 'document':
      result = writeDocument(ctx, { ...input, fromReservation: false });
      break;
    case 'editDraft': {
      const d = findRow(state, 'documents', input.id, 'chứng từ');
      ensureRole(actor, permissions[d.kind]);
      if (d.status !== 'draft' || d.kind !== input.kind || d.createdAt !== input.version)
        fail('Bản nháp đã thay đổi. Mở lại chứng từ để cập nhật.', 409);
      result = writeDocument(ctx, { ...input, fromReservation: false }, d);
      break;
    }
    case 'post':
    case 'cancel': {
      const doc = findRow(state, 'documents', input.id, 'chứng từ');
      ensureRole(actor, permissions[doc.kind]);
      if (input.version && doc.createdAt !== input.version)
        fail('Bản nháp đã thay đổi. Mở lại chứng từ.', 409);
      if (doc.status !== 'draft') fail('Chỉ chứng từ nháp mới được thực hiện thao tác này.', 409);
      if (input.action === 'cancel') {
        result = batch.put('documents', { ...doc, status: 'cancelled' });
        break;
      }
      const items = state.lines
        .filter((l) => l.document === doc.id)
        .map((l) => ({ product: l.product, qty: l.qty, price: l.price, expected: l.expected }));
      result = writeDocument(
        ctx,
        { ...doc, items, paid: input.paid, method: input.method, draft: false },
        doc,
      );
      break;
    }
    case 'return':
      result = returnSale(ctx);
      break;
    case 'payment':
      result = pay(ctx);
      break;
    default:
      fail('Thao tác không hợp lệ.');
  }
  batch.put('audit', {
    id: uid(),
    at: now.toISOString(),
    actor: actor.name,
    action: input.action,
    target: result.code || result.sku || result.name || '',
  });
  return {
    changes: batch.changes,
    removed: batch.removed,
    result: { id: result.id, code: result.code || result.sku || result.name || '' },
  };
}
function saveMaster({ state, input: b, actor, put }) {
  if (b.action === 'warehouse') {
    ensureRole(actor, permissions.warehouse);
    if (b.id) findRow(state, 'warehouses', b.id, 'kho');
    const name = required(b.name, 'tên kho');
    if (
      state.warehouses.some(
        (w) => w.id !== b.id && w.name.toLocaleLowerCase('vi') === name.toLocaleLowerCase('vi'),
      )
    )
      fail('Tên kho đã tồn tại.', 409);
    return put('warehouses', { id: b.id || uid(), name, address: textValue(b.address) });
  }
  if (b.action === 'product') {
    ensureRole(actor, permissions.product);
    const prev = b.id ? findRow(state, 'products', b.id, 'sản phẩm') : null;
    const sku = required(b.sku, 'mã SKU', 40).toUpperCase();
    if (state.products.some((p) => p.id !== b.id && p.sku.toUpperCase() === sku))
      fail('Mã SKU đã tồn tại.', 409);
    return put('products', {
      id: prev?.id || uid(),
      sku,
      name: required(b.name, 'tên sản phẩm'),
      category: required(b.category, 'danh mục', 70),
      unit: required(b.unit, 'đơn vị tính', 24),
      cost: int(b.cost, 'Giá nhập tham khảo'),
      price: int(b.price, 'Giá bán'),
      minimum: int(b.minimum, 'Mức tồn tối thiểu', 1000000),
      active: b.active === false || b.active === 0 ? 0 : 1,
      icon: known(b.icon, icons, prev?.icon || 'box'),
      color: known(b.color, colors, prev?.color || 'sage'),
    });
  }
  const prev = b.id ? findRow(state, 'partners', b.id, 'đối tác') : null;
  const kind = prev?.kind || b.kind;
  if (!['customer', 'supplier'].includes(kind)) fail('Loại đối tác không hợp lệ.');
  ensureRole(actor, permissions[kind]);
  const email = textValue(b.email, 150);
  if (email && !/^\S+@\S+\.\S+$/.test(email)) fail('Email không hợp lệ.');
  return put('partners', {
    id: prev?.id || uid(),
    kind,
    code: prev?.code || sequence(state.partners, kind === 'customer' ? 'KH' : 'NCC'),
    name: required(b.name, 'tên đối tác'),
    phone: textValue(b.phone, 32),
    email,
    address: textValue(b.address),
    active: b.active === false || b.active === 0 ? 0 : 1,
  });
}
function addMovement(ctx, doc, line, warehouse, qty, value) {
  if (qty === 0 && value === 0) return;
  ctx.put('movements', {
    id: uid(),
    document: doc.id,
    product: line.product,
    warehouse,
    day: doc.day,
    qty,
    value,
  });
}
function addPayment(ctx, doc, amount, method) {
  if (!amount) return;
  if (!Object.hasOwn(methods, method)) fail('Hình thức thanh toán không hợp lệ.');
  ctx.put('payments', {
    id: uid(),
    document: doc.id,
    day: dayAt(ctx.now.getTime()),
    amount,
    method,
    actor: ctx.actor.name,
  });
}
function writeDocument(ctx, b, existing = null) {
  const { state, actor, now, put } = ctx;
  if (!['sale', 'purchase', 'count', 'transfer'].includes(b.kind)) fail('Loại chứng từ không hợp lệ.');
  ensureRole(actor, permissions[b.kind]);
  const wh = findRow(state, 'warehouses', b.warehouse, 'kho');
  const dest = b.kind === 'transfer' ? findRow(state, 'warehouses', b.destination, 'kho nhận') : null;
  if (dest?.id === wh.id) fail('Kho nhận phải khác kho xuất.');
  const financial = ['sale', 'purchase'].includes(b.kind);
  const draft = financial && b.draft === true;
  const party = financial && b.partner ? findRow(state, 'partners', b.partner, 'đối tác') : null;
  if (b.kind === 'purchase' && !party) fail('Hãy chọn nhà cung cấp.');
  if (party && (!party.active || party.kind !== (b.kind === 'sale' ? 'customer' : 'supplier')))
    fail('Đối tác đã ngừng hoạt động hoặc sai loại.');
  if (!Array.isArray(b.items) || !b.items.length || b.items.length > 50)
    fail('Chứng từ cần từ 1 đến 50 dòng hàng.');
  const seen = new Set(),
    id = existing?.id || uid(),
    previous = state.lines.filter((l) => l.document === id);
  const items = b.items.map((i) => {
    const p = findRow(state, 'products', i.product, 'sản phẩm');
    if (!p.active && !b.fromReservation && ['sale', 'purchase'].includes(b.kind))
      fail(p.name + ' đã ngừng kinh doanh.');
    if (seen.has(p.id)) fail('Sản phẩm bị trùng dòng. Hãy gộp số lượng.');
    seen.add(p.id);
    const balance = stockOf(state, p.id, wh.id);
    const held = reserved(state, p.id, wh.id),
      free = balance.qty - held;
    if (!draft && ['sale', 'transfer'].includes(b.kind) && Number(i.qty) > free && held > 0)
      fail(
        p.name +
          ' chỉ còn ' +
          Math.max(0, free) +
          ' ' +
          p.unit +
          ' có thể xuất vì đã giữ hàng cho đơn trực tuyến.',
        409,
      );
    if (b.kind === 'count' && Number(i.qty) < held)
      fail('Số thực đếm nhỏ hơn lượng đã giữ cho đơn trực tuyến. Xử lý đơn trước khi kiểm kê.', 409);
    const qty = int(i.qty, 'Số lượng', 1000000, b.kind === 'count' ? 0 : 1);
    if (!draft && ['sale', 'transfer'].includes(b.kind) && qty > balance.qty)
      fail(p.name + ' chỉ còn ' + balance.qty + ' ' + p.unit + ' tại ' + wh.name + '.', 409);
    if (b.kind === 'count' && int(i.expected, 'Tồn khi kiểm kê', 1000000000) !== balance.qty)
      fail('Tồn kho đã thay đổi. Mở lại phiếu kiểm kê để lấy số mới.', 409);
    const price = financial ? int(i.price, 'Đơn giá', 1000000000) : 0;
    const delta = b.kind === 'count' ? qty - balance.qty : b.kind === 'purchase' ? qty : -qty;
    const average = balance.qty ? balance.value / balance.qty : p.cost;
    const costValue = b.kind === 'purchase' ? qty * price : Math.round(Math.abs(delta) * average);
    if (!Number.isSafeInteger(costValue) || !Number.isSafeInteger(qty * price))
      fail('Giá trị dòng hàng quá lớn.');
    return {
      id: previous.find((l) => l.product === p.id)?.id || uid(),
      document: id,
      product: p.id,
      label: p.name,
      sku: p.sku,
      unit: p.unit,
      qty,
      price,
      costValue,
      expected: balance.qty,
      delta,
    };
  });
  const subtotal = items.reduce((a, l) => a + l.price * l.qty, 0);
  const discount = b.kind === 'sale' ? int(b.discount ?? 0, 'Chiết khấu', subtotal) : 0;
  const total = int(subtotal - discount, 'Tổng tiền', 1000000000000000);
  const amount = financial && !draft ? int(b.paid ?? total, 'Số tiền thanh toán', total) : 0;
  if (b.kind === 'sale' && !draft && amount < total && !party)
    fail('Vui lòng chọn khách hàng để ghi nhận công nợ.');
  const recordedTime = existing
    ? new Date(Math.max(now.getTime(), Date.parse(existing.createdAt) + 1))
    : now;
  const doc = put('documents', {
    id,
    code: existing?.code || sequence(state.documents, prefixes[b.kind]),
    kind: b.kind,
    status: draft ? 'draft' : 'posted',
    day: dayAt(now.getTime()),
    createdAt: recordedTime.toISOString(),
    warehouse: wh.id,
    destination: dest?.id || null,
    partner: party?.id || null,
    source: null,
    partnerName: party?.name || (b.kind === 'sale' ? 'Khách lẻ' : ''),
    subtotal,
    discount,
    total,
    note: textValue(b.note, 400),
    actor: actor.name,
  });
  for (const old of previous) if (!seen.has(old.product)) ctx.removeLine(old.id);
  for (const l of items) {
    put('lines', l);
    if (draft) continue;
    addMovement(ctx, doc, l, wh.id, l.delta, Math.sign(l.delta) * l.costValue);
    if (dest) addMovement(ctx, doc, l, dest.id, l.qty, l.costValue);
  }
  addPayment(ctx, doc, amount, b.method || 'cash');
  return doc;
}
function pay(ctx) {
  const { state, input: b, actor } = ctx;
  const d = findRow(state, 'documents', b.id, 'chứng từ');
  if (!['sale', 'purchase'].includes(d.kind)) fail('Chứng từ không có công nợ.');
  ensureRole(actor, permissions[d.kind]);
  const due = outstanding(state, d);
  if (due <= 0) fail('Chứng từ không còn công nợ.', 409);
  addPayment(ctx, d, int(b.amount, 'Số tiền', due, 1), b.method);
  return d;
}
function returnSale(ctx) {
  const { state, input: b, actor, now, put } = ctx;
  ensureRole(actor, permissions.return);
  const original = findRow(state, 'documents', b.id, 'đơn bán');
  if (original.kind !== 'sale' || original.status !== 'posted' || returned(state, original.id))
    fail('Đơn không còn đủ điều kiện trả hàng.', 409);
  const available = returnable(state, original);
  const requested =
    b.items === undefined
      ? available.filter((l) => l.remaining > 0).map((l) => ({ product: l.product, qty: l.remaining }))
      : b.items;
  if (!Array.isArray(requested) || !requested.length || requested.length > 50)
    fail('Chọn ít nhất một dòng hàng cần trả.');
  const seen = new Set();
  const parts = requested.map((i) => {
    const line = available.find((l) => l.product === i.product);
    if (!line || seen.has(i.product)) fail('Dòng hàng trả không hợp lệ.');
    seen.add(i.product);
    if (!line.remaining) fail('Sản phẩm đã được trả hết.', 409);
    const qty = int(i.qty, 'Số lượng trả của ' + line.label, line.remaining, 1);
    return { line, qty, ...returnPart(line, qty) };
  });
  const subtotal = parts.reduce((a, p) => a + p.qty * p.line.price, 0),
    discount = parts.reduce((a, p) => a + p.discount, 0),
    total = subtotal - discount;
  const refund = Math.max(0, total - receiptBalance(state, original).due);
  const d = put('documents', {
    ...original,
    id: uid(),
    code: sequence(state.documents, prefixes.return),
    kind: 'return',
    source: original.id,
    subtotal,
    discount,
    total,
    createdAt: now.toISOString(),
    day: dayAt(now.getTime()),
    actor: actor.name,
    note: required(b.note, 'lý do trả hàng', 400),
  });
  for (const { line, qty, cost } of parts) {
    const row = put('lines', {
      id: uid(),
      document: d.id,
      product: line.product,
      label: line.label,
      sku: line.sku,
      unit: line.unit,
      qty,
      price: line.price,
      costValue: cost,
      expected: stockOf(state, line.product, d.warehouse).qty,
      delta: qty,
    });
    addMovement(ctx, d, row, d.warehouse, qty, cost);
  }
  addPayment(ctx, d, -refund, b.method || 'cash');
  return d;
}
