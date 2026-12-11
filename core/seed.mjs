import { emptyState, dayAt } from './model.mjs';
import { command } from './business.mjs';

import { inventory } from './seed-catalog.mjs';
const customers = [
  'Bếp An Nhiên',
  'Minh Anh',
  'Bếp ăn Hướng Dương',
  'Khánh Linh',
  'Nhà hàng Mộc',
  'Hoàng Nam',
];
const suppliers = ['HTX Rau củ Đà Lạt', 'Nông sản An Phú', 'Trang trại Trứng Việt'];
export function sampleState(now = new Date()) {
  const s = emptyState(),
    actor = { name: 'Thực phẩm sạch', role: 'admin' };
  s.warehouses = [
    { id: 'wh-hn', name: 'Kho trung tâm', address: 'Hà Nội' },
    { id: 'wh-store', name: 'Kho cửa hàng', address: 'Hà Đông, Hà Nội' },
  ];
  s.products = inventory.map(([sku, name, category, unit, cost, price, minimum, icon, color], i) => ({
    id: 'food-' + (i + 1),
    sku,
    name,
    category,
    unit,
    cost,
    price,
    minimum,
    icon,
    color,
    active: 1,
  }));
  for (const [kind, names, prefix] of [
    ['customer', customers, 'KH'],
    ['supplier', suppliers, 'NCC'],
  ]) {
    names.forEach((name, i) =>
      s.partners.push({
        id: kind + i,
        kind,
        code: prefix + '-' + String(i + 1).padStart(5, '0'),
        name,
        phone: '',
        email: '',
        address: '',
        active: 1,
      }),
    );
  }
  const reference = new Date(dayAt(now.getTime()) + 'T00:00:00+07:00').getTime();
  const time = (ago, hour) => new Date(reference - ago * 86400000 + hour * 3600000);
  function doc(data, t) {
    return command(s, { action: 'document', ...data }, actor, t).result;
  }
  for (const w of s.warehouses) {
    doc(
      {
        kind: 'purchase',
        partner: 'supplier0',
        warehouse: w.id,
        method: 'bank',
        items: s.products.map((p) => ({
          product: p.id,
          price: p.cost,
          qty: w.id === 'wh-hn' ? 220 : 85,
        })),
        note: 'Nhập hàng đầu kỳ',
      },
      time(62, 8),
    );
  }
  for (let ago = 59; ago >= 0; ago--) {
    const day = 59 - ago,
      count = 1 + (day % 3 === 0 ? 1 : 0) + (ago < 16 ? 1 : 0);
    for (let k = 0; k < count; k++) {
      const a = s.products[(day * 5 + k * 3) % 12],
        b = s.products[(day * 5 + k * 3 + 4) % 12];
      const items = [
        { product: a.id, qty: 1 + ((day + 2 * k) % 3), price: a.price },
        { product: b.id, qty: 1 + ((day + k) % 2), price: b.price },
      ];
      const total = items.reduce((x, l) => x + l.qty * l.price, 0);
      doc(
        {
          kind: 'sale',
          warehouse: k === 1 ? 'wh-store' : 'wh-hn',
          partner: 'customer' + ((day + k) % customers.length),
          items,
          method: day % 3 ? 'bank' : 'cash',
          paid: day % 7 === 0 ? 0 : day % 8 === 0 ? Math.floor(total / 2) : total,
        },
        time(ago, ago === 0 ? 0.05 + k / 100 : 9 + k * 2),
      );
    }
  }
  // Four sample SKUs intentionally finish below the threshold, across both warehouses.
  for (const [i, w] of s.warehouses.entries()) {
    const items = [0, 1, 2, 5].map((p, j) => {
      const product = s.products[p],
        expected = s.movements
          .filter((m) => m.warehouse === w.id && m.product === product.id)
          .reduce((a, m) => a + m.qty, 0);
      return { product: product.id, expected, qty: i === 0 ? [7, 5, 6, 0][j] : [2, 1, 2, 0][j] };
    });
    doc(
      { kind: 'count', warehouse: w.id, items, note: 'Đối chiếu tồn thực tế cuối ca' },
      time(0, 0.09 + i / 100),
    );
  }
  return s;
}
