import { request as call } from './session.js?v=20261212-2';
import { displayView, editShelf, submitDisplay } from './merch-admin.js?v=20261212-2';
import { operationsView, exportOperations } from './operations-admin.js?v=20261212-2';
import { customersView, customerDialog } from './customers.js?v=20261212-2';
import { bankView } from './bank.js?v=20261212-2';
import { onlineView, onlineDetail, confirmStep } from './online.js?v=20261212-2';
import {
  S,
  nav,
  allowed,
  esc,
  ico,
  roleNames,
  initials,
  lowProducts,
  balance,
  selectUi,
  whName,
  button,
  iconButton,
  day,
  shift,
} from './kit.js?v=20261212-2';
import { dashboard } from './dashboard.js?v=20261212-2';
import {
  documentsView,
  productsView,
  stockView,
  partnersView,
  reportsView,
  settingsView,
  exportCurrent,
} from './views.js?v=20261212-2';
import {
  master,
  newDocument,
  closeModal,
  detail,
  productDetail,
  partnerDetail,
  actionDoc,
  editDraft,
  lineAction,
  formChange,
  formInput,
  modalError,
  submitData,
  notify,
  bootstrap,
  searchDialog,
  searchResults,
} from './forms.js?v=20261212-2';
const root = document.getElementById('kho-thuc-pham');
const pages = {
  overview: dashboard,
  display: displayView,
  activity: operationsView,
  replenish: operationsView,
  online: onlineView,
  customers: customersView,
  wallet: bankView,
  sales: documentsView,
  purchases: documentsView,
  stock: stockView,
  products: productsView,
  partners: partnersView,
  reports: reportsView,
  settings: settingsView,
};
let pending = false;
async function loadCustomers() {
  if (S.page==='customers' && S.data.actor.mode!=='demo' && allowed('admin'))
    S.customerAccounts=(await call('admin/customers')).rows;
}
async function refresh() {
  S.data = await call('state');
  await loadPageData();
}
async function loadPageData() {
  await loadCustomers();
  if (S.page === 'display' && allowed('admin') && S.data.actor.mode !== 'demo') S.shopDisplay = await call('admin/display');
  if (S.page==='wallet' && S.data.actor.mode!=='demo') S.bankData = await call('bank/topups');
  if (S.page === 'settings' && allowed('admin')) S.staff = (await call('staff')).rows;
}
function sidebar() {
  const entries = nav.filter((n) => allowed(n[4])),
    groups = [...new Set(entries.map((n) => n[3]))];
  const actor = S.data.actor;
  return `<aside class="side ${S.mobile ? 'show' : ''}" id="sidebar" aria-label="Điều hướng chính"><a class="brand" href="#overview"><img src="/thuc-pham-sach/mark.svg" alt="" width="40" height="40"><span>Thực phẩm sạch</span></a><div class="scope"><span class="scope-icon">${ico('store', 18)}</span><div><small>Phạm vi dữ liệu</small><select id="wh-filter" aria-label="Phạm vi kho"><option value="">Tất cả kho</option>${S.data.warehouses.map((w) => `<option ${S.warehouse === w.id ? 'selected' : ''} value="${esc(w.id)}">${esc(w.name)}</option>`).join('')}</select></div>${ico('chevron', 14)}</div><nav>${groups
    .map(
      (g) =>
        `<div class="nav-group"><div class="group-label">${esc(g)}</div>${entries
          .filter((n) => n[3] === g)
          .map(
            ([key, label, ic]) =>
              `<a href="#${key}" class="nav-link ${S.page === key ? 'active' : ''}" ${S.page === key ? 'aria-current="page"' : ''}>${ico(ic, 19)}<span>${esc(label)}</span>${S.page === key ? '<i></i>' : ''}</a>`,
          )
          .join('')}</div>`,
    )
    .join(
      '',
    )}</nav><a href="/thuc-pham-sach/" class="nav-link" style="margin-bottom:12px">${ico('basket', 18)}Cửa hàng thực phẩm</a><button class="side-user" data-act="nav" data-to="settings"><span class="avatar">${esc(initials(actor.name))}</span><span><b>${esc(actor.name)}</b><small>${esc(roleNames[actor.role])}</small></span>${ico('chevron', 15)}</button></aside>`;
}
function frame() {
  const name = nav.find((n) => n[0] === S.page)[1],
    notifications = lowProducts().length;
  root.innerHTML = `${sidebar()}<button class="scrim ${S.mobile ? 'show' : ''}" data-act="toggle-side" aria-label="Đóng điều hướng"></button><div class="shell"><header class="topbar"><div class="crumb">${iconButton('Mở menu', 'toggle-side', 'menu', 'id="mobile-menu"')}<span class="crumb-root">${ico('grid', 17)}Không gian làm việc</span><span class="crumb-slash">/</span><b>${esc(name)}</b></div><div class="top-actions"><button class="global-search" data-act="search" aria-label="Tìm kiếm toàn hệ thống">${ico('search', 16)}<span>Tìm kiếm…</span><kbd>/</kbd></button><button class="bell-btn" data-act="alerts" aria-label="Cảnh báo tồn kho (${notifications})">${ico('bell', 19)}${notifications ? '<i></i>' : ''}</button>${S.data.actor.mode === 'demo' ? '' : iconButton('Đăng xuất', 'logout', 'logout')}</div></header><main id="content" tabindex="-1">${pages[S.page]()}</main></div><dialog id="modal" aria-labelledby="dialog-title"></dialog><div id="toast" role="status" hidden></div>`;
  document.title = (S.page === 'overview' ? 'Tổng quan kinh doanh' : name) + ' · Thực phẩm sạch';
}
function content() {
  const el = document.getElementById('content');
  if (el) el.innerHTML = pages[S.page]();
}
const resetList = () => {
  S.q = '';
  S.filter = 'all';
  S.offset = 0;
};
function pageFromHash() {
  const key = location.hash.slice(1),
    entry = nav.find((n) => n[0] === key && allowed(n[4]));
  return entry ? key : 'overview';
}
async function navigate(key, level) {
  if (!nav.some((n) => n[0] === key && allowed(n[4]))) return;
  closeModal();
  S.mobile = false;
  S.page = key;
  resetList();
  if (level) {
    S.stockTab = 'levels';
    S.filter = level;
  }
  if (location.hash !== '#' + key) history.pushState({}, '', '#' + key);
  frame();
  window.scrollTo(0, 0);
  if (key === 'display' && allowed('admin') && S.data.actor.mode !== 'demo') {
    try {
      S.shopDisplay = await call('admin/display');
      if (S.page === key && !document.querySelector('#display-form[data-dirty]')) content();
    } catch (e) { notify(e.message); }
  }
  if (key==='customers') {await loadCustomers(); if (S.page===key) content();}
  if (key==='wallet' && S.data.actor.mode!=='demo') { S.bankData=await call('bank/topups'); if(S.page===key) content(); }
  if (key === 'settings' && allowed('admin')) {
    try {
      S.staff = (await call('staff')).rows;
      if (S.page === 'settings' && !document.querySelector('dialog[open]')) content();
    } catch (e) {
      notify(e.message);
    }
  }
}
function loginScreen(message = '') {
  document.title = 'Đăng nhập quản trị · Thực phẩm sạch';
  root.innerHTML = `<main class="admin-entry">
    <div class="admin-entry-card">
      <div class="admin-entry-photo" aria-hidden="true"><img src="/thuc-pham-sach/food/gian-rau.webp" alt=""></div>
      <section class="admin-entry-form" aria-labelledby="admin-login-title">
        <a class="admin-wordmark" href="/thuc-pham-sach/"><img src="/thuc-pham-sach/mark.svg" width="38" height="38" alt="">Thực phẩm sạch</a>
        <h1 id="admin-login-title">Đăng nhập quản trị</h1>
        <p>Dùng tài khoản cửa hàng để quản lý đơn bán, sản phẩm và tồn kho.</p>
        <form id="login-form">
          <label class="field"><span>Email quản trị hoặc nhân viên</span><input name="email" type="email" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="150" required></label>
          <div class="field"><label for="admin-password">Mật khẩu</label><div class="admin-password">
            <input id="admin-password" name="password" type="password" maxlength="200" autocomplete="current-password" required>
            <button type="button" data-act="show-password" aria-label="Hiện mật khẩu" aria-pressed="false" aria-controls="admin-password">${ico('eye',19)}</button>
          </div></div>
          <p class="form-error" id="login-error" role="alert">${esc(message)}</p>
          <button class="btn primary" type="submit">Đăng nhập</button>
        </form>
        <a class="admin-back" href="/thuc-pham-sach/">Về gian hàng</a>
      </section>
    </div>
  </main>`;
}
async function init(afterLogin = false) {
  try {
    S.data = await call('state');
    S.page = pageFromHash();
    await loadPageData();
    frame();
  } catch (e) {
    if (afterLogin && document.getElementById('login-form')) {
      document.querySelector('#login-error').textContent = e.status === 401
        ? 'Không duy trì được phiên đăng nhập. Hãy tải lại trang và thử lại.'
        : e.message;
      return;
    }
    if (e.status === 401) loginScreen();
    else if (e.status === 403) loginScreen(e.message);
    else
      root.innerHTML = `<div class="boot"><img src="/thuc-pham-sach/mark.svg" width="48" height="48" alt=""><strong>Chưa thể mở cửa hàng</strong><p>${esc(e.message)}</p>${button('Thử lại', 'reload', 'rotate')}</div>`;
  }
}
document.addEventListener('click', async (ev) => {
  const anchor = ev.target.closest('.brand,.nav-link');
  if (anchor && anchor.hash) {
    ev.preventDefault();
    await navigate(anchor.hash.slice(1));
    return;
  }
  const shelfButton = ev.target.closest('[data-shelf-edit]');
  if (shelfButton) { editShelf(shelfButton); return; }
  const btn = ev.target.closest('[data-act]');
  if (!btn) {
    if (ev.target.tagName === 'DIALOG') {
      const rect = ev.target.getBoundingClientRect();
      if (
        ev.clientX < rect.left ||
        ev.clientX > rect.right ||
        ev.clientY < rect.top ||
        ev.clientY > rect.bottom
      )
        closeModal();
    }
    const row = ev.target.closest('tr[data-doc]');
    if (row) detail(row.dataset.doc);
    return;
  }
  const a = btn.dataset.act,
    id = btn.dataset.id;
  try {
    switch (a) {
      case 'export-operations':
        exportOperations();
        break;
      case 'show-password': {
        const input = document.getElementById('admin-password');
        const visible = input.type === 'password';
        input.type = visible ? 'text' : 'password';
        btn.setAttribute('aria-pressed', String(visible));
        btn.setAttribute('aria-label', visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu');
        break;
      }
      case 'customer-orders':
      case 'customer-lock': {
        const customer=S.customerAccounts.find(c=>c.id===id);
        const orders=a==='customer-orders' ? (await call('admin/customers/orders/'+encodeURIComponent(id))).rows : null;
        customerDialog(customer,orders);
        break;
      }
      case 'customer-lock-save': {
        btn.disabled=true;
        try {
          await call('admin/customers/lock',{id,locked:btn.dataset.locked==='true'});
          await loadCustomers(); closeModal(); content(); notify('Đã cập nhật trạng thái tài khoản.');
        } finally {btn.disabled=false;}
        break;
      }
      case 'web-detail':
        onlineDetail(id);
        break;
      case 'web-step':
        confirmStep(btn);
        break;
      case 'web-save': {
        btn.disabled = true;
        try {
          await call('commands', {
            action: 'fulfill',
            id,
            status: btn.dataset.status,
            requestId: btn.dataset.request,
          });
          await refresh();
          closeModal();
          frame();
          onlineDetail(id);
          notify('Đã cập nhật trạng thái giao hàng.');
        } finally {
          btn.disabled = false;
        }
        break;
      }
      case 'nav':
        await navigate(btn.dataset.to);
        break;
      case 'alerts':
        await navigate('stock', 'alert');
        break;
      case 'stock-filter':
        await navigate('stock', btn.dataset.level);
        break;
      case 'toggle-side':
        S.mobile = !S.mobile;
        document.querySelector('.side').classList.toggle('show', S.mobile);
        document.querySelector('.scrim').classList.toggle('show', S.mobile);
        break;
      case 'new-doc':
        newDocument(btn.dataset.kind, id);
        break;
      case 'edit-product':
      case 'edit-partner':
      case 'edit-warehouse':
      case 'edit-staff':
        master(a.slice(5), id);
        break;
      case 'detail':
        detail(id);
        break;
      case 'product-view':
        productDetail(id);
        break;
      case 'view-partner':
        partnerDetail(id);
        break;
      case 'edit-draft':
        editDraft(id);
        break;
      case 'doc-act':
        actionDoc(btn.dataset.op, id);
        break;
      case 'line-add':
      case 'line-remove':
        lineAction(a, btn.dataset.index);
        break;
      case 'bootstrap':
        bootstrap();
        break;
      case 'export':
        exportCurrent();
        break;
      case 'print':
        window.print();
        break;
      case 'close':
        closeModal();
        break;
      case 'search':
        searchDialog();
        break;
      case 'reload':
        await init();
        break;
      case 'tab':
        resetList();
        S[btn.dataset.key] = btn.dataset.val;
        content();
        break;
      case 'pg-prev':
        S.offset--;
        content();
        break;
      case 'pg-next':
        S.offset++;
        content();
        break;
      case 'logout':
        await call(S.data.actor.memberAdmin?'member/logout':'logout', {});
        S.data = null;
        S.staff = [];
        S.customerAccounts = [];
        S.bankData = null;
        S.shopDisplay = null;
        S.warehouse = '';
        S.mobile = false;
        resetList();
        history.replaceState({}, '', location.pathname);
        loginScreen();
        break;
    }
  } catch (e) {
    modalError(e.message);
  }
});
document.addEventListener('change', e => {
  if (!['audit-from','audit-to'].includes(e.target.id)) return;
  const key = e.target.id === 'audit-from' ? 'auditFrom' : 'auditTo';
  if (!e.target.validity.valid) { e.target.reportValidity(); return; }
  S[key] = e.target.value; S.offset = 0; content();
});
document.addEventListener('input', e => {
  const form = e.target.closest('#display-form');
  if (form) form.dataset.dirty = 'true';
});
document.addEventListener('change', (ev) => {
  const el = ev.target;
  if (el.closest('#edit-form')) {
    formChange(el);
    return;
  }
  if (el.id === 'period') {
    S.days = Number(el.value);
    content();
  }
  if (el.id === 'wh-filter') {
    S.warehouse = el.value;
    S.offset = 0;
    frame();
  }
  if (el.id === 'list-filter') {
    S.filter = el.value;
    S.offset = 0;
    content();
  }
  if (el.id === 'range-from' || el.id === 'range-to') {
    const from = document.querySelector('#range-from').value,
      to = document.querySelector('#range-to').value;
    if (!from || !to || from > to || to > day() || from < shift(to, -365)) {
      notify('Chọn khoảng từ 1 đến 366 ngày, kết thúc muộn nhất hôm nay.');
      content();
      return;
    }
    S.from = from;
    S.to = to;
    content();
  }
});
function showTip(el) {
  const parent = el.closest('.chart-area'),
    n = parent.querySelector('.chart-tooltip');
  n.textContent = el.dataset.tip;
  n.hidden = false;
}
document.addEventListener('pointerover', (e) => {
  if (e.target.matches('.chart-hit')) showTip(e.target);
});
document.addEventListener('pointerout', (e) => {
  if (e.target.matches('.chart-hit'))
    e.target.closest('.chart-area').querySelector('.chart-tooltip').hidden = true;
});
document.addEventListener('focusin', (e) => {
  if (e.target.matches('.chart-hit')) showTip(e.target);
});
document.addEventListener('focusout', (e) => {
  if (e.target.matches('.chart-hit'))
    e.target.closest('.chart-area').querySelector('.chart-tooltip').hidden = true;
});
document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.id === 'list-search') {
    const pos = el.selectionStart;
    S.q = el.value;
    S.offset = 0;
    content();
    const next = document.querySelector('#list-search');
    next.focus();
    next.setSelectionRange(pos, pos);
  } else if (el.id === 'global-search') searchResults(el.value);
  else if (el.closest('#edit-form')) formInput(el);
});
document.addEventListener('keydown', (e) => {
  if (
    e.key === '/' &&
    S.data &&
    !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) &&
    !document.querySelector('dialog[open]')
  ) {
    e.preventDefault();
    searchDialog();
  }
  if (e.key === 'Escape' && S.mobile) {
    S.mobile = false;
    frame();
  }
});
document.addEventListener('submit', async (e) => {
  if (e.target.id === 'display-form') {
    e.preventDefault();
    await submitDisplay(e.target, call);
    return;
  }
  if (e.target.id === 'store-address-form') {
    e.preventDefault();
    const form = e.target, save = form.querySelector('button'), status = form.querySelector('[role=status]');
    save.disabled = true;
    try {
      const result = await call('admin/store-address', { address: form.elements.address.value });
      form.elements.address.value = S.data.storeAddress = result.storeAddress;
      status.textContent = 'Đã lưu địa chỉ cửa hàng.';
    } catch (err) {
      status.textContent = err.message;
    } finally {
      save.disabled = false;
    }
    return;
  }
  if (e.target.id==='bank-form') {
    e.preventDefault();const form=e.target;const btn=form.querySelector('button');btn.disabled=true;
    try{await call('bank/config',Object.fromEntries(new FormData(form)));form.reset();await navigate('wallet');notify('Đã lưu kết nối ngân hàng.');}
    catch(err){form.querySelector('[role=alert]').textContent=err.message;}finally{btn.disabled=false;}
    return;
  }
  if (!['edit-form', 'login-form'].includes(e.target.id)) return;
  e.preventDefault();
  if (pending) return;
  pending = true;
  const submits = [...e.target.querySelectorAll('button[type=submit]')];
  submits.forEach((b) => (b.disabled = true));
  try {
    if (e.target.id === 'login-form') {
      document.querySelector('#login-error').textContent = '';
      submits[0].textContent = 'Đang đăng nhập…';
      await call('login', Object.fromEntries(new FormData(e.target)));
      e.target.elements.password.value = '';
      await init(true);
      return;
    }
    const data = await submitData(e.submitter);
    if (!data) return;
    const result = await call(data.path, data.body);
    await refresh();
    closeModal();
    frame();
    if (data.openDoc && result.id) detail(result.id);
    notify(result.code ? 'Đã lưu ' + result.code + '.' : 'Đã lưu thay đổi.');
  } catch (err) {
    if (e.target.id === 'login-form') document.querySelector('#login-error').textContent = err.message;
    else modalError(err.message);
  } finally {
    if (e.target.id === 'login-form') submits[0].textContent = 'Đăng nhập';
    pending = false;
    submits.forEach((b) => (b.disabled = false));
  }
});
window.addEventListener('popstate', () => {
  if (S.data) navigate(pageFromHash());
});
window.addEventListener('focus', async () => {
  if (
    !S.data ||
    pending ||
    document.querySelector('dialog[open]') ||
    document.querySelector('#display-form[data-dirty]') ||
    document.activeElement?.matches('input,textarea,select')
  )
    return;
  try {
    await refresh();
    if (!document.querySelector('dialog[open]')) frame();
  } catch (e) {
    if (e.status === 401) {
      S.data = null;
      loginScreen();
    }
  }
});
init();
