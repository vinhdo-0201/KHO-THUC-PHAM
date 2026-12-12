import { receiptBalance, fullyReturned, creditNotes } from './accounting.js';
export const S = {
  data: null,
  page: 'overview',
  warehouse: '',
  days: 7,
  filter: 'all',
  q: '',
  partner: 'customer',
  stockTab: 'levels',
  offset: 0,
  from: '',
  to: '',
  mobile: false,
};
export const roleNames = { admin: 'Quản trị viên', sales: 'Nhân viên bán hàng', stock: 'Nhân viên kho' };
export const labels = {
  sale: 'Đơn bán',
  purchase: 'Phiếu nhập',
  transfer: 'Chuyển kho',
  count: 'Kiểm kê',
  return: 'Trả hàng',
};
export const methods = { cash: 'Tiền mặt', bank: 'Chuyển khoản' };
export const nav = [
  ['overview', 'Tổng quan', 'overview', 'Điều hành'],
  ['customers', 'Tài khoản khách', 'user', 'Hệ thống', 'admin'],
  ['wallet', 'Ví và nạp tiền', 'cash', 'Điều hành', 'admin'],
  ['online', 'Đơn trực tuyến', 'basket', 'Điều hành', 'admin sales'],
  ['sales', 'Bán hàng', 'cart', 'Điều hành', 'admin sales'],
  ['purchases', 'Nhập hàng', 'purchase', 'Điều hành', 'admin stock'],
  ['stock', 'Tồn kho', 'warehouse', 'Điều hành'],
  ['products', 'Sản phẩm', 'products', 'Danh mục'],
  ['partners', 'Đối tác', 'partners', 'Danh mục'],
  ['reports', 'Báo cáo', 'report', 'Phân tích', 'admin'],
  ['display', 'Trưng bày gian hàng', 'store', 'Hệ thống', 'admin'],
  ['replenish', 'Đề xuất nhập hàng', 'purchase', 'Phân tích', 'admin'],
  ['activity', 'Nhật ký hoạt động', 'history', 'Hệ thống', 'admin'],
  ['settings', 'Quản trị', 'settings', 'Hệ thống'],
];
export function esc(v) {
  return String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
}
export function ico(name, size = 18) {
  return `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="/thuc-pham-sach/ui/icons.svg#${esc(name)}"></use></svg>`;
}
const nf = new Intl.NumberFormat('vi-VN');
export const num = (n) => nf.format(Number(n) || 0);
export const money = (n) => num(n) + ' ₫';
const topupStatuses = {pending: 'Chờ tiền vào', approved: 'Đã cộng ví', rejected: 'Đã từ chối'};
export const topupStatusLabel = status => topupStatuses[status] ?? 'Chưa rõ trạng thái';
export const day = (n = Date.now()) => new Date(Number(n) + 25200000).toISOString().slice(0, 10);
export const short = (d) => (d ? d.slice(8, 10) + '/' + d.slice(5, 7) : '');
export const dateVN = (d) => (d ? short(d) + '/' + d.slice(0, 4) : '');
export const todayLabel = () => {
  const t = new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date());
  return t.charAt(0).toUpperCase() + t.slice(1);
};
export const stamp = (v) =>
  new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(v));
export const shift = (d, n) =>
  new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
export const allowed = (str) => !str || str.split(' ').includes(S.data?.actor.role);
export const whName = (id) => S.data.warehouses.find((w) => w.id === id)?.name || 'Tất cả kho';
export const whDocs = () =>
  S.data.documents.filter(
    (d) => !S.warehouse || d.warehouse === S.warehouse || d.destination === S.warehouse,
  );
export const docLines = (id) => S.data.lines.filter((l) => l.document === id);
export const paid = (id) =>
  S.data.payments.filter((p) => p.document === id).reduce((s, p) => s + p.amount, 0);
export const hasReturn = (id) => fullyReturned(S.data, id);
export const due = (d) => receiptBalance(S.data, d).due;
export function status(d) {
  if (d.status === 'draft') return ['Nháp', 'gray', 'draft'];
  if (d.status === 'cancelled') return ['Đã hủy', 'gray', 'cancelled'];
  if (d.kind === 'return' || hasReturn(d.id)) return ['Đã trả hàng', 'purple', 'returned'];
  if (d.kind === 'sale' && creditNotes(S.data, d.id).length)
    return ['Trả một phần', 'purple', 'part-return'];
  if (['purchase', 'sale'].includes(d.kind) && due(d))
    return paid(d.id) > 0
      ? ['Thanh toán một phần', 'amber', 'partial']
      : ['Chưa thanh toán', 'amber', 'unpaid'];
  return ['Hoàn tất', 'green', 'posted'];
}
export const pill = (label, tone) => `<span class="pill ${esc(tone)}"><i></i>${esc(label)}</span>`;
export const statusPill = (d) => pill(...status(d));
export function balance(product, warehouse = S.warehouse) {
  return S.data.movements.reduce(
    (acc, m) => {
      if (m.product === product && (!warehouse || m.warehouse === warehouse)) {
        acc.qty += m.qty;
        acc.value += m.value;
      }
      return acc;
    },
    { qty: 0, value: 0 },
  );
}
export const level = (p, qty) =>
  qty === 0
    ? ['Hết hàng', 'red', 'out']
    : qty <= p.minimum
      ? ['Sắp hết', 'amber', 'low']
      : ['Đủ hàng', 'green', 'ok'];
export const lowProducts = () =>
  S.data.products
    .filter((p) => p.active)
    .map((p) => ({ ...p, ...balance(p.id) }))
    .filter((p) => p.qty <= p.minimum)
    .sort((a, b) => a.qty - b.qty || a.name.localeCompare(b.name, 'vi'));
export const sorted = (arr) =>
  [...arr].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.code.localeCompare(a.code));
export const fuzzy = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .trim();
export const match = (...txt) => fuzzy(txt.join(' ')).includes(fuzzy(S.q));
export const thumb = (p, sm = false) =>
  `<span class="thumb ${esc(p?.color || 'sage')} ${sm ? 'sm' : ''}">${p?.photoRevision && p.active ? '<img src="https://thuc-pham-sach.kh-ng-gian-l-1704.chatgpt.site/api/shop/photos/' + esc(p.photoRevision) + '" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:inherit">' : ico(p?.icon || 'box', sm ? 18 : 23)}</span>`;
export const initials = (name) =>
  name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((i) => i[0])
    .join('')
    .toLocaleUpperCase('vi')
    .slice(0, 2);
export function button(label, action, icon = '', style = 'secondary', attrs = '') {
  return `<button type="button" class="btn ${style}" data-act="${esc(action)}" ${attrs}>${icon ? ico(icon, 16) : ''}${esc(label)}</button>`;
}
export const iconButton = (label, action, icon, attrs = '') =>
  `<button type="button" class="icon-btn" aria-label="${esc(label)}" title="${esc(label)}" data-act="${esc(action)}" ${attrs}>${ico(icon)}</button>`;
export const link = (label, action, attrs = '') =>
  `<button type="button" class="text-link" data-act="${esc(action)}" ${attrs}>${esc(label)}${ico('right', 14)}</button>`;
export const empty = (message = 'Chưa có dữ liệu', hint = '') =>
  `<div class="empty">${ico('empty', 28)}<strong>${esc(message)}</strong>${hint ? `<span>${esc(hint)}</span>` : ''}</div>`;
export function options(arr, value) {
  return arr
    .map(
      ([v, l]) =>
        `<option value="${esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${esc(l)}</option>`,
    )
    .join('');
}
export function selectUi(id, items, value, label, icon = '') {
  return `<label class="select-wrap">${icon ? ico(icon, 15) : ''}<select aria-label="${esc(label)}" id="${esc(id)}">${options(items, value)}</select>${ico('chevron', 14)}</label>`;
}
export const ranges = [
  [7, '7 ngày qua'],
  [30, '30 ngày qua'],
  [90, '90 ngày qua'],
];
export const rangeSelect = () => selectUi('period', ranges, S.days, 'Khoảng thời gian', 'calendar');
export const pageTitle = (title, sub, actions = '') =>
  `<div class="page-head"><div><h1>${esc(title)}</h1><div class="page-sub">${esc(sub)}</div></div><div class="actions">${actions}</div></div>`;
export const tbl = (headers, body) =>
  `<div class="table-wrap"><table><thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
export function compactPage(rows, make) {
  if (!rows.length) return empty('Không có kết quả', 'Thử đổi bộ lọc hoặc thêm dữ liệu mới.');
  const pages = Math.ceil(rows.length / 14);
  S.offset = Math.max(0, Math.min(S.offset, pages - 1));
  return (
    make(rows.slice(14 * S.offset, 14 * S.offset + 14)) +
    `<div class="pagination"><span>${num(S.offset * 14 + 1)}–${num(Math.min(rows.length, (S.offset + 1) * 14))} trên ${num(rows.length)}</span><div>${button('Trước', 'pg-prev', '', 'small', S.offset ? '' : 'disabled')}${button('Sau', 'pg-next', '', 'small', S.offset + 1 < pages ? '' : 'disabled')}</div></div>`
  );
}
export const searchBox = (ph = 'Tìm kiếm…') =>
  `<label class="search-box">${ico('search', 16)}<input id="list-search" type="search" aria-label="${esc(ph)}" placeholder="${esc(ph)}" value="${esc(S.q)}"></label>`;
export const newSale = () =>
  allowed('admin sales') ? button('Tạo đơn bán', 'new-doc', 'plus', 'primary', 'data-kind="sale"') : '';
export const onlyStock = () => S.data.actor.role === 'stock';
export function moneyShort(n) {
  const a = Math.abs(n);
  return a >= 1e9
    ? num(Math.round(n / 1e7) / 100) + ' tỷ'
    : a >= 1e6
      ? num(Math.round(n / 1e4) / 100) + ' tr'
      : a >= 1000
        ? num(Math.round(n / 100) / 10) + ' N'
        : num(n);
}
export function dailyStats(from, to) {
  const out = { revenue: 0, profit: 0, orders: 0, units: 0, purchases: 0, refund: 0 };
  for (const d of whDocs().filter((d) => d.status === 'posted' && d.day >= from && d.day <= to)) {
    if (d.kind === 'purchase') {
      out.purchases += d.total;
      continue;
    }
    if (!['sale', 'return'].includes(d.kind)) continue;
    const sign = d.kind === 'return' ? -1 : 1,
      lines = docLines(d.id);
    out.revenue += sign * d.total;
    out.profit += sign * (d.total - lines.reduce((a, l) => a + l.costValue, 0));
    out.units += sign * lines.reduce((a, l) => a + l.qty, 0);
    if (sign === 1) out.orders++;
    else out.refund += d.total;
  }
  return out;
}
export function csv(filename, headers, rows) {
  const cell = (v) => {
    let s = String(v ?? '');
    if (typeof v !== 'number' && /^[\s]*[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  const blob = new Blob(['\uFEFF' + [headers, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')], {
    type: 'text/csv;charset=utf-8',
  });
  const u = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = u;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
}
