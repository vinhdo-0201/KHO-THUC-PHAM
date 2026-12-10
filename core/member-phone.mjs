import { fail } from './model.mjs';

export function normalizedPhone(value) {
  const digits = String(value ?? '').trim().replace(/[ .()-]/g, '').replace(/^(?:\+84|0084)/, '0');
  return /^0[1-9]\d{8,9}$/.test(digits) ? digits : '';
}

export function phoneBinding(db, id, value) {
  const phone = normalizedPhone(value);
  if (!phone) fail('Số điện thoại chưa hợp lệ. Hãy nhập số Việt Nam bắt đầu bằng 0 hoặc +84.');
  // A numeric username created before phone sign-in keeps its original account.
  return db.prepare(`INSERT INTO memberPhones(phone,member) VALUES(?,CASE WHEN EXISTS
    (SELECT 1 FROM members WHERE id<>? AND (username=? OR username=?))
    THEN NULL ELSE ? END)`).bind(phone, id, phone, '0084' + phone.slice(1), id);
}

export function registrationError(error) {
  const message = [error.message, error.cause?.message].join(' ');
  if (/constraint failed: memberPhones[.]/i.test(message)) fail('Số điện thoại đã được sử dụng.', 409);
  if (/unique constraint failed: members.username/i.test(message)) fail('Tên đăng nhập đã được sử dụng.', 409);
  throw error;
}
