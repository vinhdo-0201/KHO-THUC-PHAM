import { preparePhoto } from './product-photo.js?v=20261212-2';
import { receiptBalance, returnable, returnPart } from './accounting.js';
import {
  S,
  esc,
  ico,
  labels,
  methods,
  roleNames,
  num,
  money,
  day,
  dateVN,
  stamp,
  whName,
  docLines,
  paid,
  due,
  hasReturn,
  statusPill,
  thumb,
  balance,
  level,
  allowed,
  options,
  pill,
  button,
  iconButton,
  empty,
  tbl,
  sorted,
  fuzzy,
} from './kit.js?v=20261212-2';
import { salesTable } from './dashboard.js?v=20261212-2';
let current = null,
  edit = null,
  lastFocus = null;
const sel = (selector) => document.querySelector(selector);
const fval = (key) => document.querySelector('#edit-form [name="' + key + '"]')?.value;
const formData = () => Object.fromEntries(new FormData(sel('#edit-form')));
const field = (label, name, value = '', type = 'text', attr = '') =>
  `<label class="field"><span>${esc(label)}</span><input name="${esc(name)}" type="${type}" value="${esc(value)}" ${attr}></label>`;
const select = (label, name, items, v, attr = '') =>
  `<label class="field"><span>${esc(label)}</span><span class="field-select"><select name="${esc(name)}" ${attr}>${options(items, v)}</select>${ico('chevron', 15)}</span></label>`;
const area = (label, name, v = '') =>
  `<label class="field wide"><span>${esc(label)}</span><textarea name="${esc(name)}" rows="2" maxlength="400">${esc(v)}</textarea></label>`;
const msg = '<p class="form-error" id="form-error" role="alert" hidden></p>';
const save = (label, secondary = '') =>
  `<div class="modal-footer">${button('Đóng', 'close')}<div class="inline">${secondary}<button class="btn primary" type="submit">${ico('check', 16)}${esc(label)}</button></div></div>`;
const form = (body, footer) =>
  `<form id="edit-form" autocomplete="off"><div class="form-body">${body}${msg}</div>${footer}</form>`;
function open(title, body, wide = false, kind = 'view', extra = '') {
  current = kind;
  const d = sel('#modal');
  if (!d.open) lastFocus = document.activeElement;
  d.className = wide ? 'wide-modal' : '';
  d.innerHTML = `<div class="modal-head"><div>${extra ? `<div class="modal-kicker">${esc(extra)}</div>` : ''}<h2 id="dialog-title">${esc(title)}</h2></div>${iconButton('Đóng cửa sổ', 'close', 'close')}</div>${body}`;
  if (!d.open) d.showModal();
  d.scrollTop = 0;
}
export function closeModal() {
  const d = sel('#modal');
  if (d?.open) d.close();
  current = null;
  edit = null;
  lastFocus?.focus?.();
}
export function modalError(message) {
  const p = sel('#form-error');
  if (p) {
    p.hidden = false;
    p.textContent = message;
  } else notify(message);
}
let timer;
export function notify(message) {
  const n = sel('#toast');
  if (!n) return;
  n.hidden = false;
  n.textContent = message;
  clearTimeout(timer);
  timer = setTimeout(() => {
    n.hidden = true;
  }, 4300);
}
function setForm(kind, title, body, id = '', label = 'Lưu thay đổi', wide = false) {
  edit = { kind, id, requestId: crypto.randomUUID() };
  open(title, form(body, save(label)), wide, kind);
}
export function master(kind, id) {
  let b = '';
  if (kind === 'product') {
    const p = S.data.products.find((p) => p.id === id) || {
      sku: '',
      name: '',
      category: '',
      unit: 'gói',
      cost: 0,
      price: 0,
      minimum: 5,
      active: 1,
    };
    b = `<div class="form-grid">${field('Mã SKU', 'sku', p.sku, 'text', 'required maxlength="40"')}${field('Tên sản phẩm', 'name', p.name, 'text', 'required maxlength="120"')}${field('Danh mục', 'category', p.category, 'text', 'required list="cats" maxlength="70"')}<datalist id="cats">${[...new Set(S.data.products.map((p) => p.category))].map((c) => `<option value="${esc(c)}"></option>`).join('')}</datalist>${field('Đơn vị tính', 'unit', p.unit, 'text', 'required maxlength="24"')}${field('Giá nhập tham khảo (₫)', 'cost', p.cost, 'number', 'min="0" max="1000000000" required')}${field('Giá bán (₫)', 'price', p.price, 'number', 'min="0" max="1000000000" required')}${field('Tồn tối thiểu', 'minimum', p.minimum, 'number', 'min="0" max="1000000" required')}${select(
      'Trạng thái',
      'active',
      [
        [1, 'Đang kinh doanh'],
        [0, 'Ngừng kinh doanh'],
      ],
      p.active,
    )}</div><label class="field"><span>Ảnh sản phẩm</span><input type="file" name="photoFile" accept="image/jpeg,image/png,image/webp"><small>JPG, PNG hoặc WebP, tối đa 12 MB. Ảnh được thu nhỏ tự động.</small></label><img id="product-photo-preview" alt="Ảnh sản phẩm" width="120" height="100" style="object-fit:contain" ${p.photoRevision && p.active ? 'src="https://thuc-pham-sach.kh-ng-gian-l-1704.chatgpt.site/api/shop/photos/' + esc(p.photoRevision) + '"' : 'hidden'}>`;
    setForm(kind, id ? 'Sửa sản phẩm' : 'Thêm sản phẩm', b, id, 'Lưu sản phẩm', true);
    const input = sel('#edit-form input[name="photoFile"]');
    const preview = sel('#product-photo-preview');
    const original = preview.getAttribute('src');
    let temp = '';
    input.addEventListener('change', () => {
      if (temp) URL.revokeObjectURL(temp);
      temp = input.files[0] ? URL.createObjectURL(input.files[0]) : '';
      if (temp || original) preview.src = temp || original;
      preview.hidden = !(temp || original);
    });
    input.closest('dialog')?.addEventListener('close', () => { if (temp) URL.revokeObjectURL(temp); }, {once:true});
  } else if (kind === 'partner') {
    const p = S.data.partners.find((p) => p.id === id) || { kind: S.partner, active: 1 },
      what = p.kind === 'customer' ? 'khách hàng' : 'nhà cung cấp';
    b = `<input type="hidden" name="kind" value="${esc(p.kind)}"><div class="form-grid">${field('Tên ' + what, 'name', p.name, 'text', 'required maxlength="120"')}${field('Số điện thoại', 'phone', p.phone, 'tel', 'maxlength="32"')}${field('Email', 'email', p.email, 'email', 'maxlength="150"')}${select(
      'Trạng thái',
      'active',
      [
        [1, 'Hoạt động'],
        [0, 'Ngừng dùng'],
      ],
      p.active,
    )}${area('Địa chỉ', 'address', p.address)}</div>`;
    setForm(kind, (id ? 'Sửa ' : 'Thêm ') + what, b, id, 'Lưu đối tác');
  } else if (kind === 'warehouse') {
    const w = S.data.warehouses.find((w) => w.id === id) || {};
    setForm(
      kind,
      id ? 'Sửa kho' : 'Thêm kho',
      field('Tên kho', 'name', w.name, 'text', 'required maxlength="120"') +
        area('Địa chỉ kho', 'address', w.address),
      id,
      'Lưu kho',
    );
  } else if (kind === 'staff') {
    const u = S.staff?.find((u) => u.id === id) || { role: 'sales', active: 1 };
    b = `<div class="form-grid">${field('Họ tên', 'name', u.name, 'text', 'required')}${field('Email đăng nhập', 'email', u.email, 'email', 'required')}${select('Vai trò', 'role', Object.entries(roleNames).filter(([r])=>S.data.actor.mode !== 'hosted' || r !== 'admin'), u.role)}${select(
      'Trạng thái',
      'active',
      [
        [1, 'Hoạt động'],
        [0, 'Khóa tài khoản'],
      ],
      u.active,
    )}${field(id ? 'Mật khẩu mới (tùy chọn)' : 'Mật khẩu (tối thiểu 10 ký tự)', 'password', '', 'password', 'minlength="10" autocomplete="new-password" ' + (id ? '' : 'required'))}</div>`;
    setForm(kind, id ? 'Sửa tài khoản' : 'Thêm nhân sự', b, id, 'Lưu tài khoản');
  }
}
export function bootstrap() {
  setForm(
    'bootstrap',
    'Thiết lập tài khoản quản trị',
    `<p class="form-note">Sau khi lưu, cửa hàng này yêu cầu đăng nhập. Dữ liệu hiện có được giữ lại.</p>${field('Họ tên', 'name', '', 'text', 'required')}${field('Email đăng nhập', 'email', '', 'email', 'required autocomplete="username"')}${field('Mật khẩu (tối thiểu 10 ký tự)', 'password', '', 'password', 'required minlength="10" autocomplete="new-password"')}`,
    '',
    'Tạo tài khoản',
  );
}
export function newDocument(kind, product = null) {
  const w = S.warehouse || S.data.warehouses[0].id;
  const archiveOK = ['count', 'transfer'].includes(kind),
    first =
      S.data.products.find((p) => p.id === product) ||
      S.data.products.find((p) => p.active || archiveOK);
  if (!first) {
    notify('Hãy tạo một sản phẩm trước khi lập phiếu.');
    return;
  }
  if (kind === 'transfer' && S.data.warehouses.length < 2) {
    notify('Cần có ít nhất hai kho để chuyển hàng.');
    return;
  }
  edit = {
    kind: 'document',
    docKind: kind,
    requestId: crypto.randomUUID(),
    warehouse: w,
    destination: S.data.warehouses.find((x) => x.id !== w)?.id || '',
    partner: '',
    discount: 0,
    paid: '',
    method: 'cash',
    note: '',
    items: [lineFor(first, kind, w)],
  };
  renderDocument();
}
export function editDraft(id) {
  const d = S.data.documents.find((d) => d.id === id);
  if (!d || d.status !== 'draft') return;
  edit = {
    kind: 'document',
    docKind: d.kind,
    id,
    version: d.createdAt,
    requestId: crypto.randomUUID(),
    warehouse: d.warehouse,
    destination: d.destination || '',
    partner: d.partner || '',
    discount: d.discount,
    paid: '',
    method: 'cash',
    note: d.note,
    items: docLines(id).map((l) => ({
      product: l.product,
      qty: l.qty,
      price: l.price,
      expected: balance(l.product, d.warehouse).qty,
    })),
  };
  renderDocument();
}
function lineFor(p, kind, w) {
  const expected = balance(p.id, w).qty;
  return {
    product: p.id,
    qty: kind === 'count' ? expected : 1,
    price: kind === 'purchase' ? p.cost : p.price,
    expected,
  };
}
function readDocForm() {
  if (!edit || current !== 'document') return;
  for (const k of ['warehouse', 'destination', 'partner', 'discount', 'paid', 'method', 'note'])
    if (fval(k) !== undefined) edit[k] = fval(k);
  sel('#modal')
    .querySelectorAll('[data-line]')
    .forEach((row) => {
      const i = Number(row.dataset.line),
        l = edit.items[i];
      if (!l) return;
      for (const k of ['qty', 'price']) {
        const el = row.querySelector('[data-key="' + k + '"]');
        if (el) l[k] = el.value;
      }
    });
}
function docTotals() {
  const raw = edit.items.reduce((a, l) => a + Number(l.qty || 0) * Number(l.price || 0), 0);
  return Math.max(0, raw - (edit.docKind === 'sale' ? Number(edit.discount || 0) : 0));
}
function totalsUI() {
  const total = docTotals(),
    el = sel('#doc-total');
  if (el) el.textContent = money(total);
  const inp = sel('[name="paid"]');
  if (inp) {
    inp.max = total;
    inp.placeholder = String(total);
  }
  sel('#modal')
    .querySelectorAll('[data-rowtotal]')
    .forEach((e) => {
      const l = edit.items[Number(e.dataset.rowtotal)];
      e.textContent = money(Number(l.qty || 0) * Number(l.price || 0));
    });
}
function renderDocument() {
  const e = edit,
    k = e.docKind,
    finance = ['sale', 'purchase'].includes(k),
    ws = S.data.warehouses.map((w) => [w.id, w.name]);
  const prod = S.data.products.filter((p) => p.active || !finance);
  const partyOpts = [
    ['', k === 'sale' ? 'Khách lẻ' : 'Chọn nhà cung cấp'],
    ...S.data.partners
      .filter((p) => p.active && p.kind === (k === 'sale' ? 'customer' : 'supplier'))
      .map((p) => [p.id, p.name]),
  ];
  const lineRows = e.items
    .map(
      (l, i) =>
        `<div class="edit-line" data-line="${i}"><div class="line-main"><span class="field-select"><select data-key="product" aria-label="Sản phẩm dòng ${i + 1}">${options(
          prod.map((p) => [p.id, p.sku + ' · ' + p.name]),
          l.product,
        )}</select>${ico('chevron', 14)}</span><small>Tồn tại kho ${num(l.expected)}</small></div><label><span>${k === 'count' ? 'Thực đếm' : 'Số lượng'}</span><input type="number" aria-label="Số lượng dòng ${i + 1}" data-key="qty" min="${k === 'count' ? 0 : 1}" max="1000000" required value="${esc(l.qty)}"></label>${finance ? `<label><span>Đơn giá (₫)</span><input type="number" aria-label="Đơn giá dòng ${i + 1}" data-key="price" min="0" max="1000000000" required value="${esc(l.price)}"></label><b data-rowtotal="${i}">${money(l.qty * l.price)}</b>` : ''}${iconButton('Bỏ dòng ' + (i + 1), 'line-remove', 'trash', `data-index="${i}" ${e.items.length === 1 ? 'disabled' : ''}`)}</div>`,
    )
    .join('');
  const body = `<div class="form-grid">${select(k === 'transfer' ? 'Kho xuất' : 'Kho lập phiếu', 'warehouse', ws, e.warehouse, 'required')}${
    finance
      ? select(
          k === 'sale' ? 'Khách hàng' : 'Nhà cung cấp',
          'partner',
          partyOpts,
          e.partner,
          k === 'purchase' ? 'required' : '',
        )
      : k === 'transfer'
        ? select(
            'Kho nhận',
            'destination',
            ws.filter((w) => w[0] !== e.warehouse),
            e.destination,
            'required',
          )
        : ''
  }</div><div class="editor-section"><div class="list-heading"><h3>Chi tiết hàng hóa</h3>${button('Thêm dòng', 'line-add', 'plus', 'small')}</div>${lineRows}</div><div class="form-grid">${k === 'sale' ? field('Chiết khấu toàn đơn (₫)', 'discount', e.discount, 'number', 'min="0" required') : ''}${finance ? field(k === 'sale' ? 'Khách thanh toán (₫)' : 'Trả nhà cung cấp (₫)', 'paid', e.paid, 'number', `min="0" max="${docTotals()}" placeholder="${docTotals()}"`) + select('Hình thức thanh toán', 'method', Object.entries(methods), e.method) : ''}${area('Ghi chú', 'note', e.note)}</div>${finance ? `<div class="total-strip"><span>Tổng thanh toán</span><strong id="doc-total">${money(docTotals())}</strong></div><small class="form-hint">Để trống số tiền thanh toán nếu thanh toán đủ. Nhập 0 để ghi nợ toàn bộ.</small>` : ''}`;
  const draftBtn = finance
    ? '<button class="btn secondary" type="submit" name="draft" value="1">Lưu nháp</button>'
    : '';
  open(
    e.id
      ? 'Chỉnh sửa bản nháp'
      : {
          sale: 'Tạo đơn bán',
          purchase: 'Lập phiếu nhập',
          count: 'Lập phiếu kiểm kê',
          transfer: 'Lập phiếu chuyển kho',
        }[k],
    form(body, save(finance ? 'Ghi sổ' : 'Xác nhận', draftBtn)),
    true,
    'document',
  );
}
export function lineAction(name, i) {
  readDocForm();
  if (name === 'line-remove') {
    if (edit.items.length > 1) edit.items.splice(Number(i), 1);
  } else {
    const p = S.data.products.find(
      (p) =>
        (p.active || ['count', 'transfer'].includes(edit.docKind)) &&
        !edit.items.some((l) => l.product === p.id),
    );
    if (!p) {
      notify('Tất cả sản phẩm đã có trong phiếu.');
      return;
    }
    edit.items.push(lineFor(p, edit.docKind, edit.warehouse));
  }
  renderDocument();
}
export function formChange(el) {
  if (current !== 'document') return;
  if (el.dataset.key === 'product') {
    readDocForm();
    const p = S.data.products.find((p) => p.id === el.value),
      i = Number(el.closest('[data-line]').dataset.line);
    edit.items[i] = lineFor(p, edit.docKind, edit.warehouse);
    renderDocument();
  } else if (el.name === 'warehouse') {
    readDocForm();
    if (edit.destination === edit.warehouse)
      edit.destination = S.data.warehouses.find((w) => w.id !== edit.warehouse)?.id || '';
    edit.items = edit.items.map((l) => {
      const expected = balance(l.product, edit.warehouse).qty;
      return { ...l, expected, qty: edit.docKind === 'count' ? expected : l.qty };
    });
    renderDocument();
  }
}
export function formInput(el) {
  if (current === 'return' && el.dataset.refundProduct) {
    updateRefund();
    return;
  }
  if (current === 'document' && (el.dataset.key || el.name === 'discount')) {
    readDocForm();
    totalsUI();
  }
}
export function detail(id) {
  const d = S.data.documents.find((d) => d.id === id);
  if (!d) return;
  edit = null;
  const amounts = receiptBalance(S.data, d);
  const financial = ['sale', 'purchase', 'return'].includes(d.kind),
    lines = docLines(d.id),
    payments = S.data.payments.filter((p) => p.document === d.id);
  const view = `<div class="detail-sheet" id="print-sheet"><div class="print-brand"><img src="/thuc-pham-sach/mark.svg" width="28" height="28" alt=""> Thực phẩm sạch</div><div class="detail-title"><div><h3>${esc(d.code)}</h3><p>${esc(labels[d.kind])} · ${dateVN(d.day)} · ${stamp(d.createdAt)}</p></div>${statusPill(d)}</div><div class="detail-grid"><div><small>Kho lập phiếu</small><b>${esc(whName(d.warehouse))}</b></div><div><small>${d.kind === 'transfer' ? 'Kho nhận' : 'Người lập'}</small><b>${esc(d.kind === 'transfer' ? whName(d.destination) : d.actor)}</b></div>${financial ? `<div><small>Đối tác</small><b>${esc(d.partnerName)}</b></div>` : ''}${d.source ? `<div><small>Đơn gốc</small><b>${esc(S.data.documents.find((z) => z.id === d.source)?.code || '')}</b></div>` : ''}</div>${tbl(['Hàng hóa', ...(d.kind === 'count' ? ['Tồn sổ', 'Thực đếm', 'Chênh lệch'] : ['SL', ...(financial ? ['Đơn giá', 'Thành tiền'] : [])])], lines.map((l) => `<tr><td><b>${esc(l.label)}</b><small class="under">${esc(l.sku)}</small></td>${d.kind === 'count' ? `<td>${num(l.expected)}</td><td>${num(l.qty)}</td><td>${num(l.delta)}</td>` : `<td>${num(l.qty)} ${esc(l.unit)}</td>${financial ? `<td>${money(l.price)}</td><td class="amount">${money(l.price * l.qty)}</td>` : ''}`}</tr>`).join(''))}${financial ? `<div class="bill-totals"><div><span>Tiền hàng</span><b>${money(d.subtotal)}</b></div>${d.discount ? `<div><span>Chiết khấu</span><b>−${money(d.discount)}</b></div>` : ''}<div class="bill-grand"><span>Tổng cộng</span><b>${money(d.total)}</b></div>${d.status === 'posted' ? `<div><span>${d.kind === 'return' ? 'Đã hoàn tiền' : 'Đã thanh toán'}</span><b>${money(Math.abs(paid(d.id)))}</b></div>${d.kind === 'sale' && amounts.credited ? `<div><span>Giá trị hàng đã trả</span><b>${money(amounts.credited)}</b></div><div><span>Tiền đã hoàn</span><b>${money(amounts.refunded)}</b></div>` : ''}${d.kind !== 'return' ? `<div><span>Còn nợ</span><b>${money(due(d))}</b></div>` : ''}` : ''}</div>` : ''}${d.note ? `<p class="form-note">Ghi chú · ${esc(d.note)}</p>` : ''}${payments.length ? `<details class="payment-history"><summary>Lịch sử thanh toán (${payments.length})</summary>${payments.map((p) => `<div class="mini-line">${dateVN(p.day)} · ${esc(p.method === 'wallet' ? 'Ví cửa hàng' : methods[p.method])}<b>${money(p.amount)}</b></div>`).join('')}</details>` : ''}</div>`;
  const attr = `data-id="${d.id}"`,
    can = d.kind === 'sale' || d.kind === 'return' ? allowed('admin sales') : allowed('admin stock');
  const acts =
    (d.status === 'draft' && can
      ? button('Sửa nháp', 'edit-draft', 'edit', 'secondary', attr) +
        button('Hủy nháp', 'doc-act', 'close', 'secondary', attr + ' data-op="cancel"') +
        button('Ghi sổ', 'doc-act', 'check', 'primary', attr + ' data-op="post"')
      : '') +
    (d.status === 'posted' && can && due(d) > 0
      ? button('Ghi thanh toán', 'doc-act', 'wallet', 'primary', attr + ' data-op="payment"')
      : '') +
    (d.status === 'posted' && can && d.kind === 'sale' && !hasReturn(d.id)
      ? button('Trả hàng', 'doc-act', 'return', 'secondary', attr + ' data-op="return"')
      : '');
  open(
    'Chi tiết chứng từ',
    view +
      `<div class="modal-footer">${button('In phiếu', 'print', 'print')}<div class="inline">${acts}</div></div>`,
    true,
    'detail',
  );
}
export function actionDoc(op, id) {
  const d = S.data.documents.find((d) => d.id === id);
  if (!d) return;
  const title = {
    payment: 'Ghi nhận thanh toán',
    return: 'Trả hàng theo đơn bán',
    cancel: 'Hủy chứng từ nháp',
    post: 'Ghi sổ chứng từ',
  }[op];
  const b =
    `<div class="callout">${ico('receipt')}<div><b>${esc(d.code)}</b><span>${esc(d.partnerName)} · ${money(d.total)}</span></div></div>` +
    (op === 'return'
      ? returnFields(d) +
        area('Lý do trả hàng', 'note') +
        select('Hình thức hoàn', 'method', Object.entries(methods), 'cash')
      : op === 'cancel'
        ? '<p class="form-note">Chứng từ sẽ chuyển sang trạng thái đã hủy.</p>'
        : field(
            op === 'post' ? 'Số tiền thanh toán (₫)' : 'Số tiền ghi nhận (₫)',
            op === 'post' ? 'paid' : 'amount',
            op === 'post' ? d.total : due(d),
            'number',
            `required min="${op === 'post' ? 0 : 1}" max="${op === 'post' ? d.total : due(d)}"`,
          ) + select('Hình thức thanh toán', 'method', Object.entries(methods), 'cash'));
  setForm(op, title, b, id, 'Xác nhận');
  edit.version = d.createdAt;
  if (op === 'return') updateRefund();
}
function returnFields(d) {
  const available = returnable(S.data, d).filter((l) => l.remaining > 0);
  return `<p class="form-note">Nhập số lượng thực nhận về kho. Để 0 ở những dòng khách giữ lại. Giá trị trả được trừ vào công nợ trước khi hoàn tiền.</p>${available.map((l) => `<label class="return-line"><span><b>${esc(l.label)}</b><small>Có thể trả ${num(l.remaining)} ${esc(l.unit)}</small></span><input type="number" data-refund-product="${esc(l.product)}" aria-label="Số lượng trả ${esc(l.label)}" min="0" max="${l.remaining}" value="${l.remaining}" required></label>`).join('')}<div class="refund-summary" id="refund-summary"></div>`;
}
function refundItems() {
  return [...sel('#edit-form').querySelectorAll('[data-refund-product]')]
    .map((i) => ({ product: i.dataset.refundProduct, qty: Number(i.value || 0) }))
    .filter((i) => i.qty > 0);
}
function updateRefund() {
  const d = S.data.documents.find((d) => d.id === edit.id),
    available = returnable(S.data, d),
    items = refundItems();
  const valid = items.every(
    (i) => Number.isInteger(i.qty) && i.qty <= available.find((l) => l.product === i.product).remaining,
  );
  const el = sel('#refund-summary');
  if (!valid) {
    el.textContent = 'Số lượng trả vượt mức còn lại.';
    return;
  }
  const value = items.reduce(
      (a, i) =>
        a +
        returnPart(
          available.find((l) => l.product === i.product),
          i.qty,
        ).net,
      0,
    ),
    debt = due(d);
  el.innerHTML = `<div>Giá trị trả lại <b>${money(value)}</b></div><div>Cấn trừ công nợ <b>${money(Math.min(value, debt))}</b></div><div>Hoàn tiền cho khách <b>${money(Math.max(0, value - debt))}</b></div>`;
}
export function productDetail(id) {
  const p = S.data.products.find((p) => p.id === id);
  if (!p) return;
  const rows = S.data.warehouses
    .map((w) => {
      const b = balance(p.id, w.id);
      return `<tr><td>${esc(w.name)}</td><td>${num(b.qty)} ${esc(p.unit)}</td><td>${pill(...level(p, b.qty))}</td></tr>`;
    })
    .join('');
  open(
    'Thông tin sản phẩm',
    `<div class="form-body"><div class="product-intro">${thumb(p)}<div><h3>${esc(p.name)}</h3><small>${esc(p.sku)} · ${esc(p.category)}</small></div></div><div class="detail-grid"><div><small>Giá bán</small><b>${money(p.price)}</b></div><div><small>Định mức tồn tối thiểu</small><b>${num(p.minimum)} ${esc(p.unit)}</b></div></div>${tbl(['Kho', 'Tồn thực tế', 'Mức tồn'], rows)}</div><div class="modal-footer">${button('Đóng', 'close')}<div class="inline">${allowed('admin stock') ? button('Chỉnh sửa', 'edit-product', 'edit', 'secondary', `data-id="${p.id}"`) + (p.active ? button('Nhập thêm hàng', 'new-doc', 'plus', 'primary', `data-kind="purchase" data-id="${p.id}"`) : '') : ''}</div></div>`,
  );
}
export function partnerDetail(id) {
  const p = S.data.partners.find((p) => p.id === id);
  if (!p) return;
  const docs = sorted(
    S.data.documents.filter((d) => d.partner === id && (!S.warehouse || d.warehouse === S.warehouse)),
  );
  open(
    p.name,
    `<div class="form-body"><div class="detail-grid"><div><small>Mã đối tác</small><b>${esc(p.code)}</b></div><div><small>Liên hệ</small><b>${esc(p.phone || p.email || '—')}</b></div><div><small>Công nợ</small><b>${money(docs.reduce((a, d) => a + due(d), 0))}</b></div></div><h3>Chứng từ liên quan</h3>${salesTable(docs)}</div><div class="modal-footer">${button('Đóng', 'close')}${button('Chỉnh sửa', 'edit-partner', 'edit', 'secondary', `data-id="${p.id}"`)}</div>`,
    true,
  );
}
export function searchDialog() {
  open(
    'Tìm kiếm trong cửa hàng',
    `<div class="form-body"><label class="search-box full">${ico('search')}<input id="global-search" placeholder="Tên sản phẩm, SKU, mã chứng từ, đối tác…" aria-label="Từ khóa tìm kiếm" type="search" autofocus></label><div class="search-results" id="global-results"></div></div>`,
    false,
    'search',
  );
  sel('#global-search').focus();
  searchResults('');
}
export function searchResults(value) {
  const q = fuzzy(value),
    el = sel('#global-results');
  if (!el) return;
  if (!q) {
    el.innerHTML =
      '<p class="form-note">Nhập tên hoặc mã để tìm trong sản phẩm, chứng từ và đối tác.</p>';
    return;
  }
  const rows = [];
  for (const [set, act, icon] of [
    [S.data.products, 'product-view', 'box'],
    [sorted(S.data.documents), 'detail', 'receipt'],
    [S.data.partners, 'view-partner', 'partners'],
  ]) {
    for (const v of set) {
      const title = v.name || v.code,
        meta = v.sku || v.partnerName || v.code;
      if (fuzzy([title, meta].join(' ')).includes(q))
        rows.push(
          `<button class="search-result" data-act="${act}" data-id="${v.id}">${ico(icon, 17)}<span><b>${esc(title)}</b><small>${esc(meta)}</small></span>${ico('right', 14)}</button>`,
        );
      if (rows.length >= 24) break;
    }
    if (rows.length >= 24) break;
  }
  el.innerHTML = rows.join('') || empty('Không tìm thấy kết quả');
}
export async function submitData(submitter) {
  if (!edit) return null;
  if (edit.kind === 'document') {
    readDocForm();
    const e = edit;
    return {
      path: 'commands',
      body: {
        action: e.id ? 'editDraft' : 'document',
        id: e.id,
        version: e.version,
        requestId: e.requestId,
        kind: e.docKind,
        warehouse: e.warehouse,
        destination: e.destination,
        partner: e.partner || null,
        discount: Number(e.discount || 0),
        method: e.method,
        paid: e.paid === '' ? null : Number(e.paid),
        note: e.note,
        draft: submitter?.name === 'draft',
        items: e.items.map((l) => ({ ...l, qty: Number(l.qty), price: Number(l.price) })),
      },
      openDoc: true,
    };
  }
  const currentEdit = edit, b = formData(),
    k = currentEdit.kind;
  if (k === 'product') {
    const file = b.photoFile;
    delete b.photoFile;
    if (file?.size) b.photoJpeg = await preparePhoto(file);
    if (edit !== currentEdit) return null;
  }
  if (k === 'return') b.items = refundItems();
  if (edit.version) b.version = edit.version;
  if ('active' in b) b.active = b.active === '1';
  if (k === 'bootstrap') return { path: 'bootstrap', body: b };
  if (k === 'staff') return { path: 'staff', body: { ...b, id: edit.id || undefined } };
  return {
    path: 'commands',
    body: { ...b, action: k, id: edit.id || undefined, requestId: edit.requestId },
    openDoc: ['cancel', 'post', 'payment', 'return'].includes(k),
  };
}
