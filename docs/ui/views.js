import { saleDiscounts, returnable, returnPart } from './accounting.js';
import {
  S,
  esc,
  ico,
  nav,
  labels,
  methods,
  whName,
  whDocs,
  docLines,
  paid,
  due,
  status,
  statusPill,
  pill,
  sorted,
  thumb,
  balance,
  level,
  num,
  money,
  day,
  dateVN,
  shift,
  dailyStats,
  button,
  iconButton,
  link,
  empty,
  allowed,
  pageTitle,
  newSale,
  searchBox,
  selectUi,
  tbl,
  compactPage,
  match,
  csv,
  roleNames,
} from './kit.js?v=20261212-2';
import { salesTable, periodChart } from './dashboard.js?v=20261212-2';
export const actionNames = {
  document: 'Lập chứng từ',
  online: 'Đặt thực phẩm trực tuyến',
  fulfill: 'Xử lý đơn trực tuyến',
  post: 'Ghi sổ chứng từ',
  editDraft: 'Sửa bản nháp',
  cancel: 'Hủy bản nháp',
  return: 'Nhận trả hàng',
  payment: 'Thanh toán',
  product: 'Cập nhật sản phẩm',
  warehouse: 'Cập nhật kho',
  partner: 'Cập nhật đối tác',
  staff: 'Cập nhật nhân sự',
};
const statuses = [
  ['all', 'Tất cả trạng thái'],
  ['posted', 'Hoàn tất'],
  ['unpaid', 'Chưa thanh toán'],
  ['partial', 'Thanh toán một phần'],
  ['draft', 'Nháp'],
  ['returned', 'Đã trả hàng'],
  ['part-return', 'Trả một phần'],
  ['cancelled', 'Đã hủy'],
];
const levels = [
  ['all', 'Tất cả mức tồn'],
  ['ok', 'Đủ hàng'],
  ['low', 'Sắp hết'],
  ['out', 'Hết hàng'],
  ['alert', 'Cần bổ sung'],
];
export const sectionTabs = (name, items, value) =>
  `<div class="tabs" aria-label="${esc(name)}">${items.map(([id, l]) => `<button type="button" class="${id === value ? 'on' : ''}" data-act="tab" data-key="${esc(name)}" data-val="${esc(id)}" aria-pressed="${id === value}">${esc(l)}</button>`).join('')}</div>`;
export const listPanel = (toolbar, content) =>
  `<section class="panel list-panel"><div class="toolbar">${toolbar}</div>${content}</section>`;
const mini = (label, val, icon, tone = 'mint') =>
  `<div class="mini-stat"><span class="metric-icon ${tone}">${ico(icon)}</span><div><small>${esc(label)}</small><b>${esc(val)}</b></div></div>`;
export function documentsView() {
  const sale = S.page === 'sales';
  const docs = sorted(
    whDocs().filter((d) => (sale ? ['sale', 'return'].includes(d.kind) : d.kind === 'purchase')),
  );
  const rows = docs.filter(
    (d) => match(d.code, d.partnerName, d.note) && (S.filter === 'all' || status(d)[2] === S.filter),
  );
  const total = docs
      .filter((d) => d.status === 'posted')
      .reduce((a, d) => a + (d.kind === 'return' ? -1 : 1) * d.total, 0),
    debt = docs.reduce((a, d) => a + due(d), 0);
  const actions =
    button('Xuất CSV', 'export', 'download') +
    (sale ? newSale() : button('Tạo phiếu nhập', 'new-doc', 'plus', 'primary', 'data-kind="purchase"'));
  return (
    pageTitle(
      sale ? 'Bán hàng' : 'Nhập hàng',
      sale
        ? 'Lập đơn, theo dõi thanh toán và xử lý trả hàng.'
        : 'Ghi nhận hàng nhập và theo dõi công nợ nhà cung cấp.',
      actions,
    ) +
    `<div class="mini-grid">${mini(sale ? 'Doanh thu thuần' : 'Giá trị nhập', money(total), 'wallet')}${mini(sale ? 'Phải thu' : 'Phải trả', money(debt), 'coins', 'amber-bg')}${mini('Chứng từ nháp', num(docs.filter((d) => d.status === 'draft').length), 'receipt', 'blue')}</div>` +
    listPanel(
      searchBox('Tìm mã chứng từ, đối tác…') + selectUi('list-filter', statuses, S.filter, 'Trạng thái'),
      compactPage(rows, salesTable),
    )
  );
}
export function productsView() {
  const rows = S.data.products.filter(
    (p) =>
      match(p.sku, p.name, p.category) &&
      (S.filter === 'all' || (S.filter === 'active' ? p.active : !p.active)),
  );
  return (
    pageTitle(
      'Sản phẩm',
      'Danh mục hàng hóa, đơn giá và định mức tồn kho.',
      button('Xuất CSV', 'export', 'download') +
        (allowed('admin stock') ? button('Thêm sản phẩm', 'edit-product', 'plus', 'primary') : ''),
    ) +
    listPanel(
      searchBox('Tìm tên, mã SKU, danh mục…') +
        selectUi(
          'list-filter',
          [
            ['all', 'Tất cả sản phẩm'],
            ['active', 'Đang kinh doanh'],
            ['inactive', 'Ngừng kinh doanh'],
          ],
          S.filter,
          'Trạng thái',
        ),
      compactPage(rows, (items) =>
        tbl(
          ['Sản phẩm', 'Danh mục', 'Đơn vị', 'Giá bán', 'Tồn kho', 'Trạng thái', ''],
          items
            .map(
              (p) =>
                `<tr><td><button class="product-cell" data-act="product-view" data-id="${p.id}">${thumb(p)}<span><b>${esc(p.name)}</b><small>${esc(p.sku)}</small></span></button></td><td>${esc(p.category)}</td><td>${esc(p.unit)}</td><td class="amount">${money(p.price)}</td><td>${num(balance(p.id).qty)}</td><td>${pill(p.active ? 'Đang bán' : 'Ngừng bán', p.active ? 'green' : 'gray')}</td><td>${allowed('admin stock') ? iconButton('Chỉnh sửa', 'edit-product', 'edit', `data-id="${p.id}"`) : ''}</td></tr>`,
            )
            .join(''),
        ),
      ),
    )
  );
}
export function stockRows() {
  return S.data.products
    .map((p) => ({ ...p, ...balance(p.id) }))
    .filter(
      (p) =>
        (p.active || p.qty) &&
        match(p.sku, p.name, p.category) &&
        (S.filter === 'all' ||
          level(p, p.qty)[2] === S.filter ||
          (S.filter === 'alert' && p.qty <= p.minimum)),
    );
}
function ledgerRows() {
  const docMap = new Map(S.data.documents.map((d) => [d.id, d])),
    productMap = new Map(S.data.products.map((p) => [p.id, p]));
  return [...S.data.movements]
    .reverse()
    .filter((m) => !S.warehouse || m.warehouse === S.warehouse)
    .map((m) => ({ ...m, doc: docMap.get(m.document), p: productMap.get(m.product) }))
    .filter((m) => match(m.p?.name, m.p?.sku, m.doc?.code, whName(m.warehouse)));
}
export function stockView() {
  const can = allowed('admin stock');
  const rows = stockRows();
  const actions = can
    ? button('Chuyển kho', 'new-doc', 'transfer', 'secondary', 'data-kind="transfer"') +
      button('Kiểm kê', 'new-doc', 'count', 'secondary', 'data-kind="count"') +
      button('Nhập kho', 'new-doc', 'plus', 'primary', 'data-kind="purchase"')
    : button('Xuất CSV', 'export', 'download');
  const tab = sectionTabs(
    'stockTab',
    [['levels', 'Tồn hiện tại'], ['ledger', 'Thẻ kho'], ...(can ? [['docs', 'Chứng từ kho']] : [])],
    S.stockTab,
  );
  let content,
    filter = '';
  if (S.stockTab === 'levels') {
    filter = selectUi('list-filter', levels, S.filter, 'Mức tồn');
    content = compactPage(rows, (items) =>
      tbl(
        [
          'Sản phẩm',
          'Đơn vị',
          'Tồn hiện tại',
          'Tồn tối thiểu',
          ...(allowed('admin stock') ? ['Giá trị tồn'] : []),
          'Mức tồn',
        ],
        items
          .map(
            (p) =>
              `<tr><td><button class="product-cell" data-act="product-view" data-id="${p.id}">${thumb(p, true)}<span><b>${esc(p.name)}</b><small>${esc(p.sku)}</small></span></button></td><td>${esc(p.unit)}</td><td class="amount">${num(p.qty)}</td><td>${num(p.minimum)}</td>${allowed('admin stock') ? `<td>${money(p.value)}</td>` : ''}<td>${pill(...level(p, p.qty))}</td></tr>`,
          )
          .join(''),
      ),
    );
  } else if (S.stockTab === 'ledger') {
    content = compactPage(ledgerRows(), (items) =>
      tbl(
        ['Ngày', 'Chứng từ', 'Sản phẩm', 'Kho', 'Biến động'],
        items
          .map(
            (m) =>
              `<tr><td>${dateVN(m.day)}</td><td>${m.doc ? `<button class="code-btn" data-act="detail" data-id="${m.doc.id}">${esc(m.doc.code)}</button>` : 'Biến động kho'}</td><td>${esc(m.p?.name)}</td><td>${esc(whName(m.warehouse))}</td><td class="amount ${m.qty > 0 ? 'ink-green' : 'ink-red'}">${m.qty > 0 ? '+' : ''}${num(m.qty)}</td></tr>`,
          )
          .join(''),
      ),
    );
  } else {
    content = compactPage(
      sorted(whDocs().filter((d) => ['count', 'transfer'].includes(d.kind) && match(d.code, d.note))),
      (items) =>
        tbl(
          ['Mã phiếu', 'Nghiệp vụ', 'Ngày', 'Kho lập', 'Kho nhận', 'Trạng thái'],
          items
            .map(
              (d) =>
                `<tr><td><button class="code-btn" data-act="detail" data-id="${d.id}">${esc(d.code)}</button></td><td>${labels[d.kind]}</td><td>${dateVN(d.day)}</td><td>${esc(whName(d.warehouse))}</td><td>${d.destination ? esc(whName(d.destination)) : '—'}</td><td>${statusPill(d)}</td></tr>`,
            )
            .join(''),
        ),
    );
  }
  return (
    pageTitle('Tồn kho', 'Tra cứu số lượng, kiểm kê và theo dõi luân chuyển hàng.', actions) +
    tab +
    listPanel(
      searchBox('Tìm sản phẩm hoặc mã phiếu…') +
        `<div class="inline">${filter}${iconButton('Xuất bảng hiện tại', 'export', 'download')}</div>`,
      content,
    )
  );
}
export function partnersView() {
  const opts = [
    ...(allowed('admin sales') ? [['customer', 'Khách hàng']] : []),
    ...(allowed('admin stock') ? [['supplier', 'Nhà cung cấp']] : []),
  ];
  if (!opts.some((o) => o[0] === S.partner)) S.partner = opts[0][0];
  const customer = S.partner === 'customer',
    rows = S.data.partners.filter(
      (p) => p.kind === S.partner && match(p.name, p.code, p.phone, p.email),
    );
  return (
    pageTitle(
      'Đối tác',
      'Thông tin liên hệ và công nợ theo từng đối tác.',
      button(customer ? 'Thêm khách hàng' : 'Thêm nhà cung cấp', 'edit-partner', 'plus', 'primary'),
    ) +
    sectionTabs('partner', opts, S.partner) +
    listPanel(
      searchBox('Tìm tên, mã hoặc số điện thoại…'),
      compactPage(rows, (items) =>
        tbl(
          [
            'Mã',
            'Tên đối tác',
            'Điện thoại',
            customer ? 'Còn phải thu' : 'Còn phải trả',
            'Trạng thái',
            '',
          ],
          items
            .map(
              (p) =>
                `<tr><td><button data-act="view-partner" class="code-btn" data-id="${p.id}">${esc(p.code)}</button></td><td><b>${esc(p.name)}</b><small class="under">${esc(p.email)}</small></td><td>${esc(p.phone || '—')}</td><td class="amount">${money(
                  whDocs()
                    .filter((d) => d.partner === p.id)
                    .reduce((a, d) => a + due(d), 0),
                )}</td><td>${pill(p.active ? 'Đang hoạt động' : 'Ngừng dùng', p.active ? 'green' : 'gray')}</td><td>${iconButton('Chỉnh sửa', 'edit-partner', 'edit', `data-id="${p.id}"`)}</td></tr>`,
            )
            .join(''),
        ),
      ),
    )
  );
}
export function reportData() {
  const from = S.from || shift(day(), -29),
    to = S.to || day(),
    s = dailyStats(from, to),
    by = new Map();
  for (const d of whDocs().filter(
    (d) => d.status === 'posted' && d.day >= from && d.day <= to && ['sale', 'return'].includes(d.kind),
  )) {
    const sign = d.kind === 'sale' ? 1 : -1,
      lines = docLines(d.id);
    let discounts;
    if (d.kind === 'sale') discounts = saleDiscounts(lines, d);
    else {
      const originals = returnable(
        S.data,
        S.data.documents.find((o) => o.id === d.source),
        d.code,
      );
      discounts = new Map(
        lines.map((l) => [
          l.product,
          returnPart(
            originals.find((o) => o.product === l.product),
            l.qty,
          ).discount,
        ]),
      );
    }
    lines.forEach((l) => {
      const v = by.get(l.product) || { name: l.label, sku: l.sku, qty: 0, value: 0, profit: 0 };
      const gross = l.qty * l.price,
        off = discounts.get(l.product);
      v.qty += sign * l.qty;
      v.value += sign * (gross - off);
      v.profit += sign * (gross - off - l.costValue);
      by.set(l.product, v);
    });
  }
  return { from, to, s, rows: [...by.values()].sort((a, b) => b.value - a.value) };
}
export function reportsView() {
  const { from, to, s, rows } = reportData();
  return (
    pageTitle(
      'Báo cáo kinh doanh',
      'Doanh thu thuần và lợi nhuận theo ngày ghi sổ.',
      button('Xuất báo cáo', 'export', 'download', 'primary'),
    ) +
    `<div class="range-line"><label>Từ ngày <input type="date" id="range-from" max="${to}" value="${from}"></label><label>Đến ngày <input type="date" id="range-to" min="${from}" max="${day()}" value="${to}"></label></div>` +
    `<div class="mini-grid">${mini('Doanh thu thuần', money(s.revenue), 'wallet')}${mini('Lợi nhuận gộp', money(s.profit), 'trend', 'violet')}${mini('Hàng trả lại', money(s.refund), 'return', 'amber-bg')}</div><section class="panel chart-panel standalone"><div class="panel-head"><h2>Doanh thu và lợi nhuận</h2><div class="chart-key"><span><i></i>Doanh thu</span><span><i class="dashed"></i>Lợi nhuận gộp</span></div></div>${periodChart(from, to)}</section><section class="panel"><div class="panel-head"><h2>Hiệu quả theo sản phẩm</h2></div>${rows.length ? tbl(['Mã SKU', 'Sản phẩm', 'Số lượng thuần', 'Doanh thu thuần', 'Lợi nhuận gộp'], rows.map((r) => `<tr><td class="muted">${esc(r.sku)}</td><td>${esc(r.name)}</td><td>${num(r.qty)}</td><td class="amount">${money(r.value)}</td><td>${money(r.profit)}</td></tr>`).join('')) : empty('Chưa có doanh số trong kỳ')}</section>`
  );
}
export function settingsView() {
  const admin = allowed('admin'),
    actor = S.data.actor;
  const cards = `<div class="settings-grid"><section class="panel"><div class="panel-head"><h2>Tài khoản</h2>${ico('shield')}</div><div class="setting-body"><b>${esc(actor.name)}</b><p>${esc(actor.email || (actor.memberAdmin ? 'Tài khoản quản trị riêng' : 'Chưa thiết lập đăng nhập'))} · ${esc(roleNames[actor.role])}</p>${actor.mode === 'demo' ? button('Thiết lập tài khoản quản trị', 'bootstrap', 'lock', 'primary') : button('Đăng xuất', 'logout', 'logout')}</div></section><section class="panel"><div class="panel-head"><h2>Mã nguồn VS Code</h2>${ico('code')}</div><div class="setting-body"><p>Trọn bộ giao diện, máy chủ Node.js, cơ sở dữ liệu SQLite và hướng dẫn chạy.</p><a class="btn secondary" href="${actor.mode === 'hosted' ? 'https://github.com/vinhdo-0201/thuc-pham-sach/archive/refs/heads/main.zip' : '/tai-ve/KhoThucPham_VSCode.zip'}" download>${ico('download', 16)}Tải mã nguồn</a></div></section></div>`;
  const storeContact = `<section class="panel"><div class="panel-head"><h2>Địa chỉ cửa hàng</h2></div><div class="setting-body">${admin && actor.mode !== 'demo'
    ? `<form id="store-address-form"><label class="field"><span>Địa chỉ hiển thị ngoài gian hàng</span><input name="address" maxlength="220" placeholder="Để trống để ẩn địa chỉ" value="${esc(S.data.storeAddress)}"></label><button class="btn primary" type="submit">Lưu địa chỉ</button><p role="status" aria-live="polite"></p></form>`
    : `<p>${esc(S.data.storeAddress || 'Chưa hiển thị địa chỉ.')}</p>`}</div></section>`;
  const warehouses = `<section class="panel"><div class="panel-head"><h2>Danh sách kho</h2>${allowed('admin stock') ? button('Thêm kho', 'edit-warehouse', 'plus', 'small') : ''}</div>${tbl(['Tên kho', 'Địa chỉ', ''], S.data.warehouses.map((w) => `<tr><td><b>${esc(w.name)}</b></td><td>${esc(w.address || '—')}</td><td>${allowed('admin stock') ? iconButton('Sửa kho', 'edit-warehouse', 'edit', `data-id="${w.id}"`) : ''}</td></tr>`).join(''))}</section>`;
  const staff = admin
    ? `<section class="panel"><div class="panel-head"><h2>Nhân sự và phân quyền</h2>${actor.mode === 'demo' ? '' : button('Thêm nhân sự', 'edit-staff', 'plus', 'small')}</div>${S.staff?.length ? tbl(['Họ tên', 'Email', 'Vai trò', 'Trạng thái', ''], S.staff.map((u) => `<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td><td>${esc(roleNames[u.role])}</td><td>${pill(u.active ? 'Hoạt động' : 'Đã khóa', u.active ? 'green' : 'gray')}</td><td>${iconButton('Sửa nhân sự', 'edit-staff', 'edit', `data-id="${u.id}"`)}</td></tr>`).join('')) : empty(actor.mode === 'demo' ? 'Thiết lập tài khoản quản trị để thêm nhân viên' : 'Chưa có nhân sự')}</section>`
    : '';
  const audit = admin
    ? `<section class="panel"><div class="panel-head"><h2>Nhật ký gần đây</h2>${ico('history')}</div>${tbl(
        ['Thời gian', 'Người thực hiện', 'Thao tác', 'Đối tượng'],
        [...S.data.audit]
          .sort((a, b) => b.at.localeCompare(a.at))
          .slice(0, 15)
          .map(
            (a) =>
              `<tr><td>${esc(new Date(a.at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }))}</td><td>${esc(a.actor)}</td><td>${esc(actionNames[a.action] || a.action)}</td><td>${esc(a.target)}</td></tr>`,
          )
          .join(''),
      )}</section>`
    : '';
  return (
    pageTitle('Quản trị', 'Quản lý kho, tài khoản và lịch sử thao tác.') +
    `<div class="settings-stack">${cards}${storeContact}${warehouses}${staff}${audit}</div>`
  );
}
export function exportCurrent() {
  let title, headers, rows;
  if (S.page === 'reports') {
    const r = reportData();
    title = 'Bao_cao_' + r.from + '_' + r.to;
    headers = ['SKU', 'Sản phẩm', 'Số lượng', 'Doanh thu thuần', 'Lợi nhuận gộp'];
    rows = r.rows.map((p) => [p.sku, p.name, p.qty, p.value, p.profit]);
  } else if (S.page === 'products') {
    title = 'San_pham';
    headers = ['SKU', 'Sản phẩm', 'Danh mục', 'Đơn vị', 'Giá bán', 'Tồn kho'];
    rows = S.data.products
      .filter(
        (p) =>
          match(p.sku, p.name, p.category) &&
          (S.filter === 'all' || (S.filter === 'active' ? p.active : !p.active)),
      )
      .map((p) => [p.sku, p.name, p.category, p.unit, p.price, balance(p.id).qty]);
  } else if (S.page === 'stock' && S.stockTab === 'levels') {
    title = 'Ton_kho';
    headers = ['SKU', 'Sản phẩm', 'Tồn kho', 'Tối thiểu'];
    rows = stockRows().map((p) => [p.sku, p.name, p.qty, p.minimum]);
  } else if (S.page === 'stock' && S.stockTab === 'ledger') {
    title = 'The_kho';
    headers = ['Ngày', 'Chứng từ', 'Sản phẩm', 'Kho', 'Biến động'];
    rows = ledgerRows().map((m) => [m.day, m.doc?.code || '', m.p?.name, whName(m.warehouse), m.qty]);
  } else {
    const kinds =
      S.page === 'stock'
        ? ['count', 'transfer']
        : S.page === 'sales'
          ? ['sale', 'return']
          : ['purchase'];
    title = 'Chung_tu';
    headers = ['Mã', 'Ngày', 'Loại', 'Đối tác', 'Kho', 'Giá trị', 'Còn nợ', 'Trạng thái'];
    rows = sorted(
      whDocs().filter(
        (d) =>
          kinds.includes(d.kind) &&
          match(d.code, d.partnerName, d.note) &&
          (S.filter === 'all' || status(d)[2] === S.filter),
      ),
    ).map((d) => [
      d.code,
      d.day,
      labels[d.kind],
      d.partnerName,
      whName(d.warehouse),
      d.total,
      due(d),
      status(d)[0],
    ]);
  }
  csv('KhoThucPham_' + title + '.csv', headers, rows);
}
