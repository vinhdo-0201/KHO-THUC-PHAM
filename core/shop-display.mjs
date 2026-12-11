import { dayAt, fail, uid } from './model.mjs';

const defaults = { revision: 0, notice: '', startsOn: '', endsOn: '', enabled: false, featured: [] };

export async function readDisplay(db) {
  const row = await db.prepare('SELECT revision,notice,startsOn,endsOn,enabled,featured FROM shopDisplay WHERE id=1').first();
  return row ? { ...row, enabled: Boolean(row.enabled), featured: JSON.parse(row.featured) } : { ...defaults, featured: [] };
}

export function publicDisplay(display, products, day = dayAt()) {
  const active = new Set(products.map(p => p.id));
  const inPeriod = (!display.startsOn || display.startsOn <= day) && (!display.endsOn || day <= display.endsOn);
  return {
    notice: display.enabled && inPeriod ? display.notice : '',
    featured: display.featured.filter(id => active.has(id)),
  };
}

function calendarDate(value) {
  if (value === '') return '';
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) fail('Ngày không hợp lệ.');
  const d = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(d.valueOf()) || d.toISOString().slice(0, 10) !== value) fail('Ngày không hợp lệ.');
  return value;
}

export async function saveDisplay(db, actor, input) {
  if (actor.role !== 'admin' || actor.mode === 'demo') fail('Cần đăng nhập bằng tài khoản quản trị.', 403);
  const { revision, enabled, featured } = input;
  if (!Number.isSafeInteger(revision) || revision < 0) fail('Phiên bản thiết lập không hợp lệ.');
  if (typeof enabled !== 'boolean' || typeof input.notice !== 'string' || input.notice.trim().length > 160)
    fail('Nội dung thông báo tối đa 160 ký tự.');
  const notice = input.notice.trim(), startsOn = calendarDate(input.startsOn), endsOn = calendarDate(input.endsOn);
  if (enabled && !notice) fail('Nhập nội dung trước khi bật thông báo.');
  if (startsOn && endsOn && startsOn > endsOn) fail('Ngày kết thúc phải từ ngày bắt đầu trở đi.');
  if (!Array.isArray(featured) || featured.length > 6 || new Set(featured).size !== featured.length ||
      featured.some(id => typeof id !== 'string' || id.length > 100)) fail('Chọn tối đa 6 sản phẩm khác nhau.');
  if (featured.length) {
    const found = await db.prepare('SELECT COUNT(*) AS n FROM products WHERE active=1 AND id IN (' +
      featured.map(() => '?').join(',') + ')').bind(...featured).first();
    if (found.n !== featured.length) fail('Một sản phẩm đã ngừng bán. Hãy tải lại danh sách.', 409);
  }
  const previous = await readDisplay(db);
  const saved = { revision, enabled, featured, notice, startsOn, endsOn };
  const same = previous.enabled === enabled && previous.notice === notice && previous.startsOn === startsOn &&
    previous.endsOn === endsOn && JSON.stringify(previous.featured) === JSON.stringify(featured);
  if (same) return { ...saved, revision: previous.revision };
  if (previous.revision !== revision) fail('Thiết lập đã thay đổi. Hãy tải lại trang trước khi lưu.', 409);
  const changes = await db.batch([
    db.prepare('INSERT OR IGNORE INTO shopDisplay(id) VALUES(1)'),
    db.prepare('INSERT INTO audit(id,at,actor,action,target) SELECT ?,?,?,?,? WHERE (SELECT revision FROM shopDisplay WHERE id=1)=?')
      .bind(uid(), new Date().toISOString(), actor.name, 'Cập nhật trưng bày', 'Thông báo và sản phẩm nổi bật', revision),
    db.prepare('UPDATE shopDisplay SET revision=revision+1,notice=?,startsOn=?,endsOn=?,enabled=?,featured=? WHERE id=1 AND revision=?')
      .bind(notice, startsOn, endsOn, Number(enabled), JSON.stringify(featured), revision),
  ]);
  if (!changes[2].meta.changes) fail('Thiết lập đã thay đổi. Hãy tải lại trang trước khi lưu.', 409);
  return { ...saved, revision: revision + 1 };
}
