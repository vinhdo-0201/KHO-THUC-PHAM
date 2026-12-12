import { S, esc, money, stamp, tbl, pageTitle, topupStatusLabel } from './kit.js?v=20261212-2';

export function bankView() {
  if(S.data.actor.mode==='demo') return pageTitle('Ví và nạp tiền','Thiết lập tài khoản quản trị trong mục Quản trị để kết nối ngân hàng.','');
  const data=S.bankData;
  return pageTitle('Ví và nạp tiền','Đối soát chuyển khoản qua SePay.','')+
    `<section class="panel"><div class="panel-head"><h2>Tài khoản nhận tiền</h2></div><div class="setting-body">${data?.bank?`<p>Đã kết nối · ${esc(data.bank.bank)} · ${esc(data.bank.account)}</p>`:'<p>Chưa cấu hình kết nối ngân hàng.</p>'}
    <form id="bank-form" class="form-grid"><label class="field"><span>Mã ngân hàng trên SePay</span><input required name="bank" placeholder="Ví dụ: ACB" value="${esc(data?.bank?.bank||'')}"></label>
    <label class="field"><span>Số tài khoản đã liên kết</span><input required name="account" value="${esc(data?.bank?.account||'')}"></label>
    <label class="field"><span>Token SePay có quyền đọc giao dịch</span><input required name="token" type="password" autocomplete="off"></label>
    <button class="btn primary" type="submit">Kiểm tra và lưu kết nối</button><p class="form-error" role="alert"></p></form></div></section>
    <section class="panel"><div class="panel-head"><h2>Yêu cầu nạp gần đây</h2><button class="btn secondary" data-act="reload">Làm mới</button></div>
    ${tbl(['Mã nạp','Tài khoản','Số tiền','Thời gian','Trạng thái'],(data?.rows||[]).map(t=>`<tr><td>${esc(t.code)}</td><td>${esc(t.username)}</td><td>${money(t.amount)}</td><td>${esc(stamp(t.createdAt))}</td><td>${topupStatusLabel(t.status)}</td></tr>`).join(''))}</section>`;
}
