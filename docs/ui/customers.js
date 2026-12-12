import { S, esc, money, match, tbl, searchBox, selectUi, compactPage, pageTitle, stamp, button, pill } from './kit.js?v=20261212-2';

export function customersView() {
  const heading = pageTitle('Tài khoản khách hàng','Tra cứu tài khoản, xem đơn hàng và quản lý quyền mua hàng.','');
  if(S.data.actor.mode==='demo') return heading+'<p>Đăng nhập quản trị để xem tài khoản khách.</p>';
  if(!S.customerAccounts) return heading+'<p role="status">Đang tải danh sách khách hàng…</p>';
  const rows=S.customerAccounts.filter(c=>match(c.name,c.username) &&
    (S.filter==='all' || (S.filter==='locked')===Boolean(c.lockedAt)));
  const tools=searchBox('Tìm tên khách hoặc tên đăng nhập…')+selectUi('list-filter',[['all','Tất cả trạng thái'],['active','Đang hoạt động'],['locked','Đã khóa']],S.filter,'Trạng thái tài khoản');
  return heading+`<section class="panel"><div class="toolbar">${tools}</div>`+compactPage(rows,items=>
    tbl(['Khách hàng','Trạng thái','Số đơn','Tiền hàng đã giao','Thao tác'],items.map(c=>`<tr>
    <td><b>${esc(c.name)}</b><small class="under">${esc(c.username)}</small></td>
    <td>${c.lockedAt?pill('Đã khóa','gray'):pill('Hoạt động','green')}</td><td>${c.orderCount}</td><td>${money(c.deliveredTotal)}</td>
    <td><div class="inline">${button('Xem đơn','customer-orders','receipt','small',`data-id="${esc(c.id)}"`)}${button(c.lockedAt?'Mở khóa':'Khóa','customer-lock','lock','small',`data-id="${esc(c.id)}"`)}</div></td></tr>`).join('')) )+'</section>';
}
export function customerDialog(customer,orders) {
  const dialog=document.getElementById('modal');
  let body;
  if (orders) {
    const status={pending:'Chờ xác nhận',confirmed:'Đang chuẩn bị',completed:'Đã giao',cancelled:'Đã hủy'};
    body=orders.length ? tbl(['Mã đơn','Ngày đặt','Tổng tiền','Trạng thái'],orders.map(o=>`<tr><td><button class="code-btn" data-act="web-detail" data-id="${esc(o.id)}">${esc(o.code)}</button></td><td>${esc(stamp(o.createdAt))}</td><td>${money(o.total)}</td><td>${esc(status[o.status])}</td></tr>`).join('')) : '<p>Khách hàng chưa đặt đơn nào.</p>';
  } else {
    body=`<p>${customer.lockedAt?'Cho phép khách đăng nhập và mua hàng trở lại?':'Khóa tài khoản và đăng xuất khách trên các thiết bị? Các đơn đã đặt vẫn được giữ lại.'}</p>
    ${button(customer.lockedAt?'Xác nhận mở khóa':'Xác nhận khóa','customer-lock-save','check','primary',`data-id="${esc(customer.id)}" data-locked="${!customer.lockedAt}"`)}`;
  }
  dialog.innerHTML=`<div class="modal-head"><h2 id="dialog-title">${orders?'Đơn hàng':'Quyền truy cập'} · ${esc(customer.username)}</h2>${button('Đóng','close','','secondary')}</div><div class="form-body">${body}</div>`;
  if(!dialog.open) dialog.showModal();
}
