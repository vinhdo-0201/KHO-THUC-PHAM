import { esc, ico, money, stamp, topupStatusLabel } from './kit.js?v=20261212-2';


export function accountForm(register) {
  return `<form class="cart-body member-form" data-member-form="${register?'register':'login'}">
  ${register ? '' : `<a class="staff-login-link" href="/thuc-pham-sach/quan-tri/">${ico('store', 17)}Quản trị / Nhân viên</a>`}
  ${register ? '<label class="field"><span>Họ tên</span><input name="name" maxlength="100" required autocomplete="name"></label>' : ''}
  <label class="field"><span>${register ? 'Tên đăng nhập' : 'Tên đăng nhập hoặc số điện thoại'}</span><input name="username" required minlength="3" maxlength="40" autocomplete="username" autocapitalize="none"></label>
  ${register ? '<label class="field"><span>Số điện thoại (tùy chọn)</span><input name="phone" type="tel" autocomplete="tel" maxlength="30"></label>' : ''}
  <label class="field"><span>Mật khẩu</span><input type="password" name="password" required maxlength="200" ${register?'minlength="10" autocomplete="new-password"':'autocomplete="current-password"'}></label>
  ${register?'<small>Mật khẩu từ 10 ký tự.</small><label class="field"><span>Nhập lại mật khẩu</span><input type="password" name="repeat" autocomplete="new-password" required></label>':''}
  <p class="form-error" role="alert" hidden></p><button class="shop-primary" type="submit">${register?'Tạo tài khoản':'Đăng nhập'}</button>
  <button type="button" class="quiet" data-shop="${register?'login':'register'}">${register?'Đã có tài khoản? Đăng nhập':'Chưa có tài khoản? Đăng ký'}</button></form>`;
}
export function walletMarkup(member,wallet) {
  const {balance,entries,topups,bank}=wallet;
  return `<div class="cart-body member-wallet"><div class="wallet-balance"><small>Số dư của ${esc(member.name)}</small><strong>${money(balance)}</strong></div>
  ${member.role==='admin'?'<a class="shop-primary" href="/thuc-pham-sach/quan-tri/">Mở trang quản trị</a>':''}
  ${member.role === 'customer' && !member.hasPhone ? '<details><summary>Thêm số điện thoại để đăng nhập</summary><form class="member-form" data-member-form="phone"><label class="field"><span>Số điện thoại</span><input name="phone" type="tel" autocomplete="tel" maxlength="30" required></label><p class="form-error" role="alert" hidden></p><button type="submit" class="shop-primary">Lưu số điện thoại</button></form></details>' : ''}
  <h3>Nạp bằng chuyển khoản</h3>
  ${bank?`<form data-member-form="topup" class="member-form"><label class="field"><span>Số tiền (₫)</span><input type="number" name="amount" value="50000" min="10000" max="5000000" step="1" required></label><p class="form-error" role="alert" hidden></p><button type="submit" class="shop-primary">Tạo mã nạp</button></form>`:'<p>Cửa hàng chưa kết nối ngân hàng để nhận tiền nạp.</p>'}
  ${topups.length?'<h3>Yêu cầu nạp tiền</h3>':''}
  ${topups.map(t=>{const qr=new URLSearchParams({acc:t.account,bank:t.bank,amount:String(t.amount),des:t.code});
    return `<div class="wallet-row"><b>${money(t.amount)} · ${topupStatusLabel(t.status)}</b>
    ${t.status==='pending'?`<details ${t.id===topups[0].id?'open':''}><summary>Hướng dẫn chuyển khoản</summary><small>Ngân hàng ${esc(t.bank)} · STK ${esc(t.account)}</small><small>Nội dung chuyển khoản <strong>${esc(t.code)}</strong></small><img width="168" height="168" referrerpolicy="no-referrer" src="https://vietqr.app/img?${esc(qr.toString())}" alt="QR chuyển khoản ${esc(t.code)}"><small>Chuyển đúng số tiền và nội dung. Ví tự cập nhật sau khi đối soát được giao dịch.</small></details>`:`<small>${esc(t.code)}</small>`}</div>`}).join('')}
  <p id="wallet-check-status" role="status"></p><button data-shop="wallet-refresh" class="quiet">Kiểm tra lại số dư</button>
  <h3>Lịch sử ví</h3>${entries.length?entries.map(t=>`<div class="wallet-row"><b>${t.amount>0?'+':''}${money(t.amount)}</b><small>${esc(t.label)} · ${esc(stamp(t.createdAt))}</small></div>`).join(''):'<p>Ví chưa có giao dịch.</p>'}
  <button data-shop="logout" class="quiet">Đăng xuất</button></div>`;
}
