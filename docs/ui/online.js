import {
  S,
  esc,
  ico,
  button,
  link,
  tbl,
  compactPage,
  searchBox,
  selectUi,
  pageTitle,
  match,
  whName,
  money,
  dateVN,
  options,
  empty,
  pill,
  iconButton,
} from './kit.js?v=20261212-2';
const states = {
  pending: ['Chờ xác nhận', 'amber'],
  confirmed: ['Đang chuẩn bị', 'purple'],
  completed: ['Đã giao', 'green'],
  cancelled: ['Đã hủy', 'gray'],
};
export function onlineView() {
  const rows = [...S.data.webOrders]
    .filter(
      (o) =>
        (!S.warehouse || S.warehouse === o.warehouse) &&
        (S.filter === 'all' || o.status === S.filter) &&
        match(o.code, o.name, o.phone),
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    pageTitle(
      'Đơn trực tuyến',
      'Tiếp nhận đơn từ cửa hàng, xác nhận và ghi nhận giao hàng.',
      `<a href="/thuc-pham-sach/" class="btn secondary">${ico('basket', 16)}Mở cửa hàng</a>`,
    ) +
    `<section class="panel"><div class="toolbar">${searchBox('Tìm mã đơn, khách hàng, số điện thoại…')}${selectUi('list-filter', [['all', 'Mọi trạng thái'], ...Object.entries(states).map(([k, v]) => [k, v[0]])], S.filter, 'Lọc đơn trực tuyến')}</div>${compactPage(rows, (items) => tbl(['Mã đơn', 'Khách hàng', 'Ngày đặt', 'Tổng tiền', 'Trạng thái'], items.map((o) => `<tr><td><button class="code-btn" data-act="web-detail" data-id="${o.id}">${esc(o.code)}</button></td><td>${esc(o.name)}</td><td>${dateVN(o.createdAt.slice(0, 10))}</td><td class="amount">${money(o.total)}</td><td>${pill(...states[o.status])}</td></tr>`).join('')))}</section>`
  );
}
export function onlineDetail(id) {
  const o = S.data.webOrders.find((o) => o.id === id);
  if (!o) return;
  const d = document.getElementById('modal');
  d.className = 'wide-modal';
  const it = S.data.webItems.filter((i) => i.webOrder === id),
    attr = `data-id="${o.id}"`;
  const prepaid = S.data.prepaidOrders.includes(id);
  d.innerHTML = `<div class="modal-head"><h2 id="dialog-title">Đơn trực tuyến ${esc(o.code)}</h2>${iconButton('Đóng cửa sổ', 'close', 'close')}</div><div class="form-body">${pill(...states[o.status])}<div class="detail-grid"><div><small>Người nhận</small><b>${esc(o.name)}</b></div><div><small>Điện thoại</small><b>${esc(o.phone)}</b></div><div><small>Địa chỉ giao hàng</small><b>${esc(o.address)}</b></div><div><small>Kho giữ hàng</small><b>${esc(whName(o.warehouse))}</b></div></div>${o.note ? `<p class="form-note">Ghi chú · ${esc(o.note)}</p>` : ''}${tbl(['Thực phẩm', 'Số lượng', 'Đơn giá', 'Thành tiền'], it.map((l) => `<tr><td>${esc(l.label)}</td><td>${l.qty} ${esc(l.unit)}</td><td>${money(l.price)}</td><td>${money(l.price * l.qty)}</td></tr>`).join(''))}<div class="total-strip"><span>${prepaid ? 'Đã thanh toán qua ví' : 'Thu khi giao hàng'}</span><strong>${money(o.total)}</strong></div><p class="form-error" id="form-error" role="alert" hidden></p></div><div class="modal-footer"><div>${o.document ? button('Xem phiếu bán', 'detail', 'receipt', 'secondary', `data-id="${o.document}"`) : ''}</div><div class="inline">${['pending', 'confirmed'].includes(o.status) ? button('Hủy đơn', 'web-step', 'close', 'secondary', attr + ' data-status="cancelled"') : ''}${o.status === 'pending' ? button('Xác nhận, chuẩn bị hàng', 'web-step', 'check', 'primary', attr + ' data-status="confirmed"') : o.status === 'confirmed' ? button(prepaid ? 'Đã giao hàng' : 'Đã giao và thu tiền', 'web-step', 'cash', 'primary', attr + ' data-status="completed"') : ''}</div></div>`;
  if (!d.open) d.showModal();
}
export function confirmStep(buttonEl) {
  const id = buttonEl.dataset.id,
    status = buttonEl.dataset.status,
    d = document.getElementById('modal');
  const phrase = {
    cancelled: 'Hủy đơn sẽ giải phóng lượng hàng đang giữ.',
    confirmed: 'Xác nhận sẽ chuyển đơn sang bước chuẩn bị hàng.',
    completed: S.data.prepaidOrders.includes(id) ? 'Xác nhận đã giao hàng. Khách đã thanh toán qua ví.' :
      'Ghi nhận khi đã giao hàng và thu đủ tiền. Hệ thống sẽ xuất kho, lập phiếu bán và ghi doanh thu.',
  }[status];
  const footer = d.querySelector('.modal-footer');
  footer.innerHTML = `<p class="form-note">${esc(phrase)}</p><div class="inline">${button('Quay lại', 'web-detail', '', 'secondary', `data-id="${id}"`)}${button('Xác nhận thao tác', 'web-save', 'check', 'primary', `data-id="${id}" data-status="${status}" data-request="${crypto.randomUUID()}"`)}</div>`;
}
