import { uid, required, textValue, fail, roles, ensureRole } from './model.mjs';
const enc = new TextEncoder();
const hex = (bytes) =>
  Array.from(new Uint8Array(bytes), (x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (s) => Uint8Array.from(s.match(/../g), (x) => parseInt(x, 16));
export const digest = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const sql = (db, s, ...a) => db.prepare(s).bind(...a);
function emailOf(s) {
  const e = required(s, 'email', 150).toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(e)) fail('Email không hợp lệ.');
  return e;
}
export async function hashPassword(pass, salt = hex(crypto.getRandomValues(new Uint8Array(18))), minimum = 10) {
  if (typeof pass !== 'string' || pass.length < minimum || pass.length > 200)
    fail('Mật khẩu cần từ 10 đến 200 ký tự.');
  const key = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']);
  const h = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: unhex(salt), iterations: 100000, hash: 'SHA-256' },
    key,
    256,
  );
  return salt + '.' + hex(h);
}
function account(row, mode) {
  return { id: row.id, email: row.email, name: row.name, role: row.role, mode };
}
async function sessionUser(db, req) {
  const value = (req.headers.get('cookie') || '').match(
    /(?:^|;\s*)ktp_session=([0-9a-f-]{36,80})(?:;|$)/,
  )?.[1];
  if (!value) return null;
  return sql(
    db,
    'SELECT staff.* FROM staff JOIN sessions ON sessions.staffId=staff.id WHERE sessions.id=? AND sessions.expires>? AND staff.active=1',
    await digest(value),
    Date.now(),
  ).first();
}
export async function identify(db, req, mode, allowDemo = true) {
  const user = await sessionUser(db, req);
  if (user && !(mode === 'hosted' && user.role === 'admin')) return account(user, mode);
  if (mode !== 'hosted' && allowDemo && !(await db.prepare('SELECT id FROM staff UNION ALL SELECT member AS id FROM shopOwners LIMIT 1').first()))
    return { id: 'local-demo', name: 'Cửa hàng mẫu', role: 'admin', email: '', mode: 'demo' };
  fail('Vui lòng đăng nhập tài khoản quản trị hoặc nhân viên.', 401);
}
export async function localLogin(db, body, bootstrap, req, mode = 'local') {
  const email = emailOf(body.email),
    pass = body.password;
  let user;
  if (bootstrap) {
    if (await db.prepare('SELECT id FROM staff UNION ALL SELECT member AS id FROM shopOwners LIMIT 1').first())
      fail('Cửa hàng đã có quản trị viên.', 409);
    const id = uid(),
      name = required(body.name, 'họ tên'),
      hash = await hashPassword(pass);
    const res = await sql(
      db,
      "INSERT INTO staff (id,email,name,role,password,active) SELECT ?,?,?,'admin',?,1 WHERE NOT EXISTS (SELECT 1 FROM staff) AND NOT EXISTS (SELECT 1 FROM shopOwners)",
      id,
      email,
      name,
      hash,
    ).run();
    if (!res.meta.changes) fail('Cửa hàng đã có quản trị viên.', 409);
    user = { id, email, name, role: 'admin' };
  } else {
    const attemptKey = 'staff:' + await digest(email + ':' + (req.headers.get('cf-connecting-ip') || 'local'));
    const now = Date.now();
    const quota = await sql(db, 'INSERT INTO loginAttempts(username,attempts,untilTime) VALUES(?,1,?) ON CONFLICT(username) DO UPDATE SET attempts=CASE WHEN untilTime<=? THEN 1 ELSE attempts+1 END, untilTime=CASE WHEN untilTime<=? THEN excluded.untilTime ELSE untilTime END WHERE attempts<8 OR untilTime<=?', attemptKey, now+300000, now, now, now).run();
    if (!quota.meta.changes) fail('Bạn đã thử nhiều lần. Vui lòng thử lại sau 5 phút.',429);
    user = await sql(db, 'SELECT * FROM staff WHERE email=? AND active=1', email).first();
    if (
      !user?.password || (mode === 'hosted' && user.role === 'admin') ||
      typeof pass !== 'string' ||
      pass.length < 10 ||
      pass.length > 200 ||
      (await hashPassword(pass, user.password.split('.')[0])) !== user.password
    )
      fail('Email hoặc mật khẩu không đúng.', 401);
    await sql(db,'DELETE FROM loginAttempts WHERE username=?',attemptKey).run();
  }
  const token = uid() + uid(),
    key = await digest(token);
  await db.batch([
    sql(db, 'DELETE FROM sessions WHERE expires<=?', Date.now()),
    sql(
      db,
      'INSERT INTO sessions (id,staffId,expires) VALUES (?,?,?)',
      key,
      user.id,
      Date.now() + 8 * 3600000,
    ),
  ]);
  return {
    actor: account(user, mode),
    cookie:
      'ktp_session=' +
      token +
      '; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800' +
      (new URL(req.url).protocol === 'https:' ? '; Secure' : ''),
  };
}
export async function signOut(db, req) {
  const value = (req.headers.get('cookie') || '').match(
    /(?:^|;\s*)ktp_session=([0-9a-f-]{36,80})(?:;|$)/,
  )?.[1];
  if (value) await sql(db, 'DELETE FROM sessions WHERE id=?', await digest(value)).run();
}
export async function staffList(db, actor) {
  ensureRole(actor, ['admin']);
  return (await db.prepare('SELECT id,email,name,role,active FROM staff ORDER BY name').all()).results;
}
export async function saveStaff(db, actor, b) {
  ensureRole(actor, ['admin']);
  if (actor.mode === 'demo') fail('Hãy thiết lập tài khoản quản trị cho cửa hàng trước.', 409);
  const email = emailOf(b.email),
    name = required(b.name, 'họ tên'),
    role = b.role;
  if (!Object.hasOwn(roles, role)) fail('Vai trò không hợp lệ.');
  const old = b.id ? await sql(db, 'SELECT * FROM staff WHERE id=?', b.id).first() : null;
  if (b.id && !old) fail('Tài khoản không tồn tại.', 404);
  const active = b.active === false ? 0 : 1;
  if (old?.id === actor.id && (!active || role !== 'admin' || email !== old.email))
    fail('Hãy duy trì quyền quản trị và email của tài khoản đang dùng.');
  if (await sql(db, 'SELECT id FROM staff WHERE email=? AND id<>?', email, old?.id || '').first())
    fail('Email đã được sử dụng.', 409);
  if (actor.mode === 'hosted' && role === 'admin') fail('Quản trị viên chính được thiết lập riêng trên máy chủ.');
  const hash = b.password ? await hashPassword(b.password) : old?.password;
  if (!hash && active) fail('Cần đặt mật khẩu cho tài khoản đang hoạt động.');
  const id = old?.id || uid();
  const actions = [
    sql(
      db,
      'INSERT INTO staff (id,email,name,role,password,active) VALUES (?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET email=excluded.email,name=excluded.name,role=excluded.role,password=excluded.password,active=excluded.active',
      id,
      email,
      name,
      role,
      hash || '',
      active,
    ),
    sql(
      db,
      'INSERT INTO audit (id,at,actor,action,target) VALUES (?,?,?,?,?)',
      uid(),
      new Date().toISOString(),
      actor.name,
      'staff',
      email,
    ),
  ];
  if (old && (b.password || !active || old.role !== role))
    actions.push(sql(db, 'DELETE FROM sessions WHERE staffId=?', id));
  await db.batch(actions);
  return { id };
}
