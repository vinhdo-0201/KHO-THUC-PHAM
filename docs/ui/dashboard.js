import {
  S,
  esc,
  ico,
  whDocs,
  docLines,
  sorted,
  statusPill,
  thumb,
  dateVN,
  short,
  shift,
  day,
  money,
  num,
  button,
  link,
  rangeSelect,
  pageTitle,
  newSale,
  lowProducts,
  balance,
  level,
  dailyStats,
  empty,
  moneyShort,
  todayLabel,
  allowed,
  onlyStock,
  tbl,
} from './kit.js?v=20261212-2';

function change(curr, prev) {
  if (!prev) return curr ? 'Phát sinh mới' : 'Bằng kỳ trước';
  const pct = ((curr - prev) / Math.abs(prev)) * 100;
  return (pct > 0 ? '+' : '') + num(Math.round(pct * 10) / 10) + '%';
}
function card(label, value, icon, tone, foot, trend = null, prev = null) {
  const comparison =
    trend !== null
      ? `<span class="change ${trend >= prev ? 'positive' : 'negative'}">${ico(trend >= prev ? 'trend' : 'down', 13)}${esc(change(trend, prev))}</span>`
      : '';
  return `<article class="kpi"><div class="kpi-head"><span class="metric-icon ${tone}">${ico(icon, 19)}</span><span>${esc(label)}</span></div><div class="kpi-number">${esc(value)}</div><div class="kpi-foot">${comparison}<span>${esc(foot)}</span></div></article>`;
}
export function salesTable(docs, shortMode = false) {
  if (!docs.length) return empty('Chưa có chứng từ trong kỳ này');
  return tbl(
    shortMode
      ? ['Mã đơn', 'Khách hàng', 'Giá trị', 'Trạng thái']
      : ['Mã chứng từ', 'Ngày lập', 'Đối tác', 'Kho', 'Tổng tiền', 'Trạng thái'],
    docs
      .map(
        (d) =>
          `<tr data-doc="${esc(d.id)}"><td><button class="code-btn" data-act="detail" data-id="${esc(d.id)}">${esc(d.code)}</button>${shortMode ? `<small class="under">${dateVN(d.day)}</small>` : ''}</td>${shortMode ? '' : `<td>${dateVN(d.day)}</td>`}<td>${esc(d.partnerName || '—')}</td>${shortMode ? '' : `<td>${esc(S.data.warehouses.find((w) => w.id === d.warehouse)?.name || '')}</td>`}<td class="amount">${money(d.total)}</td><td>${statusPill(d)}</td></tr>`,
      )
      .join(''),
  );
}
function niceMax(max) {
  if (max <= 1) return 4;
  const step0 = max / 4,
    power = 10 ** Math.floor(Math.log10(step0));
  return ([1, 2, 2.5, 5, 10].find((x) => x * power >= step0) || 10) * power * 4;
}
function curve(points) {
  return points.reduce((p, [x, y], i, arr) => {
    if (!i) return `M${x},${y}`;
    const [px, py] = arr[i - 1],
      half = (x - px) / 2;
    return p + ` C${px + half},${py} ${x - half},${y} ${x},${y}`;
  }, '');
}
function chart(from, to, showProfit) {
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1,
    bin = Math.max(1, Math.ceil(days / 12)),
    points = [];
  for (let i = 0; i < days; i += bin) {
    const a = shift(from, i),
      b = shift(from, Math.min(days - 1, i + bin - 1)),
      v = dailyStats(a, b);
    points.push({ a, b, ...v });
  }
  const top = niceMax(Math.max(1, ...points.flatMap((p) => [p.revenue, showProfit ? p.profit : 0]))),
    min = Math.min(0, ...points.flatMap((p) => [p.revenue, showProfit ? p.profit : 0])),
    bottom = min < 0 ? -niceMax(Math.abs(min)) : 0;
  const W = 640,
    H = 190,
    left = 56,
    right = 16,
    up = 10,
    base = 162,
    plotW = W - left - right;
  const x = (i) => (points.length > 1 ? left + (i * plotW) / (points.length - 1) : left + plotW / 2),
    y = (v) => up + ((top - v) / (top - bottom)) * (base - up);
  const coords = (key) =>
    points.map((p, i) => [Math.round(x(i) * 10) / 10, Math.round(y(p[key]) * 10) / 10]);
  const p = coords('revenue'),
    q = coords('profit'),
    path = curve(p);
  const grid = Array.from({ length: 5 }, (_, i) => {
    const value = top - ((top - bottom) * i) / 4,
      h = y(value);
    return `<line x1="${left}" x2="${W - right}" y1="${h}" y2="${h}" class="grid-line"/><text x="${left - 12}" y="${h + 4}" text-anchor="end">${esc(moneyShort(value))}</text>`;
  }).join('');
  const ticks = points
    .map((z, i) =>
      points.length <= 8 || i % 2 === 0 || i === points.length - 1
        ? `<text x="${x(i)}" y="186" text-anchor="middle">${short(z.a)}</text>`
        : '',
    )
    .join('');
  return `<div class="chart-area"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Biểu đồ doanh thu theo thời gian" preserveAspectRatio="none"><defs><linearGradient id="area-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#59a27a" stop-opacity=".30"/><stop offset="100%" stop-color="#68b48a" stop-opacity=".025"/></linearGradient></defs>${grid}<path d="${path} L${p.at(-1)[0]},${y(0)} L${p[0][0]},${y(0)} Z" fill="url(#area-fill)"/><path d="${path}" fill="none" stroke="#29714e" stroke-width="2.9" vector-effect="non-scaling-stroke"/>${showProfit ? `<path d="${curve(q)}" fill="none" stroke="#c28b3f" stroke-width="2.1" stroke-dasharray="5 5" vector-effect="non-scaling-stroke"/>` : ''}${ticks}${points.map((v, i) => `<rect tabindex="0" class="chart-hit" data-tip="${esc(short(v.a) + (v.a !== v.b ? '–' + short(v.b) : '') + ' · Doanh thu ' + money(v.revenue) + (showProfit ? ' · Lợi nhuận ' + money(v.profit) : ''))}" x="${Math.max(left, x(i) - plotW / Math.max(1, points.length - 1) / 2)}" y="${up}" width="${points.length === 1 ? plotW : i === 0 || i === points.length - 1 ? plotW / (points.length - 1) / 2 : plotW / (points.length - 1)}" height="${base - up}" fill="transparent"><title>${dateVN(v.a)} · ${money(v.revenue)}</title></rect>`).join('')}</svg><div class="chart-tooltip" hidden></div></div>`;
}
function stockPanel() {
  const products = S.data.products.filter((p) => p.active),
    n = products.length;
  const groups = { ok: 0, low: 0, out: 0 };
  products.forEach((p) => groups[level(p, balance(p.id).qty)[2]]++);
  const seg = [
    ['ok', 'Đủ hàng', '#d3ee9b'],
    ['low', 'Sắp hết', '#e9b96b'],
    ['out', 'Hết hàng', '#eb8c7e'],
  ];
  let at = 0;
  const circle = 2 * Math.PI * 53;
  const arcs = seg
    .map(([key, , color]) => {
      const size = n ? (groups[key] / n) * circle : 0,
        offset = at;
      at += size;
      return size
        ? `<circle cx="67" cy="67" r="53" stroke="${color}" stroke-width="11" fill="none" stroke-dasharray="${Math.max(1, size - (size === circle ? 0 : 4))} ${circle}" stroke-dashoffset="${-offset}" transform="rotate(-90 67 67)"/>`
        : '';
    })
    .join('');
  return `<section class="stock-panel"><div class="panel-head"><div><div class="eyebrow"><span class="live-dot"></span> KHO HÀNG</div><h2>Tình trạng tồn kho</h2></div><span class="panel-glyph">${ico('layers', 23)}</span></div><div class="ring-row"><div class="ring"><svg viewBox="0 0 134 134" aria-hidden="true"><circle cx="67" cy="67" r="53" fill="none" stroke="#805b68" stroke-width="11"/>${arcs}</svg><div><strong>${n}</strong><span>Mã hàng</span></div></div><div class="ring-legend">${seg.map(([key, label, c]) => `<button data-act="stock-filter" data-level="${key}"><i style="background:${c}"></i><span>${label}</span><b>${groups[key]}</b></button>`).join('')}</div></div><div class="stock-bottom">${link('Xem tồn kho', 'nav', 'data-to="stock"')}${ico('warehouse', 20)}</div></section>`;
}
export function lowTable() {
  const low = lowProducts().slice(0, 4);
  return low.length
    ? `<div class="low-list">${low.map((p) => `<button class="low-row" data-act="product-view" data-id="${p.id}">${thumb(p, true)}<span><b>${esc(p.name)}</b><small>${esc(p.sku)}</small></span><em class="${p.qty ? 'near' : 'zero'}">${p.qty ? num(p.qty) + ' ' + esc(p.unit) : 'Hết hàng'}</em></button>`).join('')}</div>`
    : empty('Tất cả sản phẩm đang đủ hàng');
}
export function dashboard() {
  const to = day(),
    from = shift(to, 1 - S.days),
    prevTo = shift(from, -1),
    prevFrom = shift(from, -S.days);
  const s = dailyStats(from, to),
    p = dailyStats(prevFrom, prevTo),
    ps = S.data.products;
  const inv = ps.reduce((a, p) => a + balance(p.id).value, 0),
    qty = ps.reduce((a, p) => a + balance(p.id).qty, 0),
    admin = allowed('admin'),
    stock = onlyStock();
  const recent = sorted(
    whDocs().filter(
      (d) => d.day >= from && d.day <= to && (stock ? d.kind === 'purchase' : d.kind === 'sale'),
    ),
  ).slice(0, 5);
  const actions =
    rangeSelect() +
    (stock ? button('Tạo phiếu nhập', 'new-doc', 'plus', 'primary', 'data-kind="purchase"') : newSale());
  const shortcuts = stock ? [] : [
    ['online', 'basket', 'Đơn trực tuyến', num(S.data.webOrders.filter(o => o.status === 'pending').length) + ' đơn chờ xác nhận'],
  ];
  shortcuts.push(
    ['products', 'products', 'Danh mục sản phẩm', num(ps.filter(p => p.active).length) + ' mã đang bán'],
    ['stock', 'warehouse', 'Kiểm tra tồn kho', num(lowProducts().length) + ' mã cần bổ sung'],
  );
  return (
    pageTitle(stock ? 'Tổng quan kho hàng' : 'Tổng quan kinh doanh', todayLabel(), actions) +
    `<nav class="dashboard-shortcuts" aria-label="Truy cập nhanh">${shortcuts.map(([page, icon, title, detail]) =>
      `<button type="button" data-act="nav" data-to="${page}">${ico(icon,22)}<span><strong>${title}</strong><small>${detail}</small></span></button>`,
    ).join('')}</nav>` +
    `<div class="kpi-grid">${stock ? card('Giá trị nhập hàng', money(s.purchases), 'purchase', 'mint', 'so với kỳ trước', s.purchases, p.purchases) : card('Doanh thu thuần', money(s.revenue), 'wallet', 'mint', 'so với kỳ trước', s.revenue, p.revenue)}${stock ? card('Mã hàng đang bán', num(ps.filter((p) => p.active).length), 'box', 'blue', 'Trong danh mục') : card('Đơn bán', num(s.orders), 'orders', 'blue', 'so với kỳ trước', s.orders, p.orders)}${admin ? card('Lợi nhuận gộp', money(s.profit), 'trend', 'violet', 'so với kỳ trước', s.profit, p.profit) : card('Hàng cần bổ sung', num(lowProducts().length), 'alert', 'amber-bg', 'Sản phẩm dưới ngưỡng hoặc hết')}${allowed('admin stock') ? card('Giá trị tồn kho', money(inv), 'layers', 'amber-bg', num(qty) + ' đơn vị trong kho') : card('Số lượng tồn', num(qty), 'layers', 'amber-bg', 'Đơn vị trong kho')}</div>` +
    `<div class="dash-grid"><section class="panel chart-panel"><div class="panel-head"><div><h2>${stock ? 'Cảnh báo tồn kho' : 'Hiệu quả bán hàng'}</h2><p>${stock ? 'Hàng hóa cần bổ sung tại kho đang chọn' : dateVN(from) + ' – ' + dateVN(to)}</p></div>${stock ? '' : `<span class="period-tag">${ico('chart', 14)} Theo ${S.days > 7 ? 'kỳ' : 'ngày'}</span>`}</div>${stock ? lowTable() : `<div class="chart-key"><span><i></i>Doanh thu</span>${admin ? '<span><i class="dashed"></i>Lợi nhuận gộp</span>' : ''}</div>${chart(from, to, admin)}`}</section>${stockPanel()}</div>` +
    `<div class="dash-grid lower-grid"><section class="panel"><div class="panel-head"><div><h2>${stock ? 'Phiếu nhập gần đây' : 'Đơn bán gần đây'}</h2></div>${link('Xem tất cả', 'nav', `data-to="${stock ? 'purchases' : 'sales'}"`)}</div>${salesTable(recent, !stock)}</section><section class="panel"><div class="panel-head"><div><h2>${stock ? 'Kho hàng' : 'Cảnh báo tồn kho'}</h2></div>${stock ? '' : `<span class="count-badge">${lowProducts().length}</span>`}</div>${stock ? S.data.warehouses.map((w) => `<div class="mini-line">${ico('warehouse')} ${esc(w.name)}</div>`).join('') : lowTable()}</section></div>`
  );
}
export function periodChart(from, to) {
  return chart(from, to, true);
}
