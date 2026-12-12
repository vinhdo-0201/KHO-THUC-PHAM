import { S, esc, ico, pageTitle } from './kit.js?v=20261212-2';

function liveProducts() {
  return S.data.products.filter(p => p.active).sort((a,b) => a.name.localeCompare(b.name,'vi'));
}

function picker(selected) {
  const products = liveProducts();
  const picks = selected.map(id => products.find(p => p.id === id)).filter(Boolean);
  const remaining = products.filter(p => !selected.includes(p.id));
  const options = remaining.map(p => `<option value="${esc(p.id)}">${esc(p.name)} · ${esc(p.sku)}</option>`).join('');
  const itemButton = (op, label, name, disabled) =>
    `<button class="btn secondary small" type="button" data-shelf-edit="${op}" aria-label="${esc(label + ' ' + name)}"${disabled ? ' disabled' : ''}>${label}</button>`;
  return `<ol class="display-picks">${picks.map((p,i) =>
    `<li data-pick="${esc(p.id)}"><span><strong>${esc(p.name)}</strong><small>${esc(p.category)} · ${esc(p.sku)}</small></span>
      <div>${itemButton('up','Lên',p.name,!i)}${itemButton('down','Xuống',p.name,i===picks.length-1)}${itemButton('remove','Gỡ',p.name,false)}</div></li>`).join('')}</ol>
    ${picks.length === 0 ? '<p>Gian hàng đang dùng thứ tự mặc định.</p>' : ''}
    ${picks.length < 6 && remaining.length ? `<div class="display-add"><label class="field"><span>Sản phẩm đang bán</span>
      <select id="display-add-product">${options}</select></label><button type="button" class="btn secondary" data-shelf-edit="add">${ico('plus',16)} Thêm vào danh sách</button></div>` : ''}`;
}

const pickedIds = form => [...form.querySelectorAll('[data-pick]')].map(row => row.dataset.pick);

export function displayView() {
  const heading = pageTitle('Trưng bày gian hàng','Chọn sản phẩm nổi bật và lên lịch thông báo ở trang chủ.');
  if (S.data.actor.mode === 'demo') return heading + '<p>Đăng nhập quản trị để chỉnh gian hàng.</p>';
  const d = S.shopDisplay;
  if (!d) return heading + '<p role="status">Đang tải thiết lập…</p>';
  return heading + `<form id="display-form" class="settings-stack" data-revision="${d.revision}">
    <section class="panel"><div class="panel-head"><h2>Sản phẩm nổi bật</h2>${ico('basket')}</div>
      <div class="setting-body"><p>Chọn tối đa 6 sản phẩm. Các sản phẩm đã chọn sẽ đứng đầu gian hàng khi khách sắp xếp theo “Nổi bật”.</p>
      <div id="display-picker">${picker(d.featured)}</div></div></section>
    <section class="panel"><div class="panel-head"><h2>Thông báo cửa hàng</h2>${ico('bell')}</div>
      <div class="setting-body display-fields"><label class="display-check"><input type="checkbox" name="enabled" ${d.enabled ? 'checked' : ''}> Hiện thông báo trên trang chủ</label>
      <label class="field"><span>Nội dung thông báo</span><textarea name="notice" maxlength="160" rows="2" placeholder="Nhập thông tin cần gửi đến khách hàng">${esc(d.notice)}</textarea></label>
      <div class="display-dates"><label class="field"><span>Ngày bắt đầu</span><input type="date" name="startsOn" value="${esc(d.startsOn)}"></label>
        <label class="field"><span>Ngày kết thúc</span><input type="date" name="endsOn" value="${esc(d.endsOn)}"></label></div>
      <p>Ngày tính theo giờ Việt Nam. Để trống ngày nếu muốn hiển thị liên tục.</p></div></section>
    <div class="display-save"><button class="btn primary" type="submit">${ico('check',16)} Lưu trưng bày</button>
      <a class="btn secondary" href="/thuc-pham-sach/" target="_blank" rel="noopener">Mở gian hàng</a><p data-display-status role="status"></p></div></form>`;
}

export function editShelf(btn) {
  const form = btn.closest('#display-form');
  if (!form) return;
  const ids = pickedIds(form), id = btn.closest('[data-pick]')?.dataset.pick;
  const i = ids.indexOf(id), op = btn.dataset.shelfEdit;
  if (op === 'add') {
    const value = form.querySelector('#display-add-product')?.value;
    if (value && ids.length < 6 && !ids.includes(value)) ids.push(value);
  } else if (i >= 0) {
    if (op === 'remove') ids.splice(i,1);
    if (op === 'up' && i > 0) [ids[i-1],ids[i]] = [ids[i],ids[i-1]];
    if (op === 'down' && i+1 < ids.length) [ids[i+1],ids[i]] = [ids[i],ids[i+1]];
  }
  form.dataset.dirty = 'true';
  form.querySelector('#display-picker').innerHTML = picker(ids);
  const focusRow = [...form.querySelectorAll('[data-pick]')].find(row => row.dataset.pick === id);
  (focusRow?.querySelector('button:not(:disabled)') || form.querySelector('#display-add-product') || form.querySelector('[type=submit]'))?.focus();
}

export async function submitDisplay(form, call) {
  const save = form.querySelector('[type=submit]'), status = form.querySelector('[data-display-status]');
  if (save.disabled) return;
  const values = new FormData(form);
  save.disabled = true;
  status.textContent = 'Đang lưu…';
  try {
    const saved = await call('admin/display', {revision:Number(form.dataset.revision), featured:pickedIds(form),
      notice:values.get('notice'), startsOn:values.get('startsOn'), endsOn:values.get('endsOn'), enabled:values.has('enabled')});
    S.shopDisplay = saved;
    form.dataset.revision = String(saved.revision);
    delete form.dataset.dirty;
    status.textContent = 'Đã lưu trưng bày gian hàng.';
  } catch (error) {
    status.textContent = error.message;
  } finally {
    save.disabled = false;
  }
}
