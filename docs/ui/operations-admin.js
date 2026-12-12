import { S, esc, pageTitle, button, searchBox, tbl, csv, day, match, compactPage } from './kit.js?v=20261212-2';
import { actionNames } from './views.js?v=20261212-2';

const activityHeaders = ['Thời gian', 'Người thực hiện', 'Thao tác', 'Đối tượng'];
const stockHeaders = ['Mã SKU', 'Sản phẩm', 'Đơn vị', 'Tồn thực tế', 'Đã giữ cho đơn', 'Có thể bán', 'Tồn tối thiểu', 'Cần nhập'];
const dateText = at => new Date(at).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'});
const rowHtml = row => '<tr>' + row.map(value => '<td>' + esc(value) + '</td>').join('') + '</tr>';

function auditRows() {
  return S.data.audit.filter(a => {
    const d = day(Date.parse(a.at));
    return (!S.auditFrom || d >= S.auditFrom) && (!S.auditTo || d <= S.auditTo) &&
      match(a.actor, a.target, actionNames[a.action] || a.action);
  }).sort((a,b) => b.at.localeCompare(a.at)).map(a => [dateText(a.at),a.actor,actionNames[a.action] || a.action,a.target]);
}

export function replenishmentRows() {
  const warehouse = S.warehouse;
  const onHand = new Map(), reserved = new Map();
  for (const m of S.data.movements) {
    if (!warehouse || m.warehouse === warehouse) onHand.set(m.product,(onHand.get(m.product) || 0)+m.qty);
  }
  const orders = new Set(S.data.webOrders.filter(o => (!warehouse || o.warehouse === warehouse) &&
    ['pending','confirmed'].includes(o.status)).map(o => o.id));
  for (const item of S.data.webItems) {
    if (orders.has(item.webOrder)) reserved.set(item.product,(reserved.get(item.product) || 0)+item.qty);
  }
  return S.data.products.filter(p => p.active && p.minimum > 0 && match(p.name,p.sku,p.category)).map(p => {
    const qty = onHand.get(p.id) || 0, held = reserved.get(p.id) || 0, available = qty-held;
    return [p.sku,p.name,p.unit,qty,held,available,p.minimum,Math.max(0,p.minimum-available)];
  }).filter(row => row[7] > 0).sort((a,b) => b[7]-a[7] || a[1].localeCompare(b[1],'vi'));
}

export function operationsView() {
  const audit = S.page === 'activity';
  const rows = audit ? auditRows() : replenishmentRows();
  const section = audit ? 'Nhật ký hoạt động' : 'Đề xuất nhập hàng';
  const desc = audit ? 'Tra cứu lịch sử theo ngày, người thực hiện hoặc đối tượng.' :
    'Số lượng cần nhập để đủ mức tối thiểu sau khi trừ hàng đã giữ cho các đơn trực tuyến.';
  const headers = audit ? activityHeaders : stockHeaders;
  const filterDates = audit ? `<div class="display-dates"><label class="field"><span>Từ ngày</span><input type="date" id="audit-from" max="${esc(S.auditTo || '')}" value="${esc(S.auditFrom || '')}"></label>
    <label class="field"><span>Đến ngày</span><input type="date" id="audit-to" min="${esc(S.auditFrom || '')}" value="${esc(S.auditTo || '')}"></label></div>` : '';
  const table = rows.length ? compactPage(rows, page => tbl(headers, page.map(rowHtml).join(''))) : '';
  return pageTitle(section,desc,button('Xuất CSV','export-operations','download','secondary')) +
    `<section class="panel"><div class="panel-head ops-head">${searchBox(audit ? 'Tìm người, thao tác, đối tượng…' : 'Tìm SKU, sản phẩm, danh mục…')}${filterDates}</div>
      ${rows.length ? table : '<div class="setting-body"><p>' +
        (audit ? 'Không có hoạt động phù hợp.' : 'Không có sản phẩm cần nhập theo bộ lọc hiện tại.') + '</p></div>'}</section>`;
}

export function exportOperations() {
  if (S.page === 'activity') csv('Nhat-ky-hoat-dong.csv',activityHeaders,auditRows());
  if (S.page === 'replenish') csv('De-xuat-nhap-hang.csv',stockHeaders,replenishmentRows());
}
