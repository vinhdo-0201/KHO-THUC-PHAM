import { adminMemberId } from './customer-admin.mjs';
import { normalizedPhone, phoneBinding, registrationError } from './member-phone.mjs';
import { digest, hashPassword, localLogin, signOut } from './auth.mjs';
import { fail, int, required, uid } from './model.mjs';

const sql = (db, query, ...args) => db.prepare(query).bind(...args);
const balanceSQL = 'SELECT COALESCE(SUM(amount),0) FROM walletEntries WHERE member=?';
const secureRequest = req => new URL(req.url).protocol === 'https:';
const cookie = (req, value, age) => 'ktp_member_v2=' + value + '; HttpOnly; Path=/; Max-Age=' + age +
  (secureRequest(req) ? '; SameSite=None; Secure; Partitioned' : '; SameSite=Lax');
const tokensOf = req => [...(req.headers.get('cookie') || '').matchAll(/(?:^|;\s*)ktp_member(_v2)?=([a-f0-9-]{72})(?=;|$)/g)]
  .sort((a,b)=>Number(Boolean(b[1]))-Number(Boolean(a[1]))).map(match => match[2]);
const adminName = 'vinhdo0201';
const ownerId = 'configured-shop-admin';

async function primaryOwner(db) {
  return sql(db, 'SELECT m.id,m.username,m.name,m.password,o.ownerDigest FROM shopOwners o JOIN members m ON m.id=o.member WHERE o.member=?', adminMemberId).first();
}
async function adminQuota(db, key) {
  const now = Date.now();
  const quota = await sql(db, 'INSERT INTO loginAttempts(username,attempts,untilTime) VALUES(?,1,?) ON CONFLICT(username) DO UPDATE SET attempts=CASE WHEN untilTime<=? THEN 1 ELSE attempts+1 END, untilTime=CASE WHEN untilTime<=? THEN excluded.untilTime ELSE untilTime END WHERE attempts<8 OR untilTime<=?', key, now+300000, now, now, now).run();
  if (!quota.meta.changes) fail('Bạn đã thử nhiều lần. Vui lòng thử lại sau 5 phút.',429);
}
async function adminLogin(db, req, config, b) {
  const email = String(b.email || b.username || '').trim().toLowerCase();
  const password = b.password;
  if (email.length > 150 || !/^\S+@\S+\.\S+$/.test(email) || typeof password !== 'string' || !password || password.length > 200)
    fail('Email hoặc mật khẩu không đúng.',401);
  const key = '@admin-email:' + await digest(email + ':' + (req.headers.get('cf-connecting-ip') || 'local'));
  await adminQuota(db,key);
  const primary = await primaryOwner(db);
  let row = primary;
  let matches = primary ? await digest(email) === primary.ownerDigest : false;
  if (!primary && config?.hash && config?.email) {
    row = {id:ownerId, username:adminName, name:'Quản trị viên', password:config.hash};
    matches = email === config.email.trim().toLowerCase();
  }
  if (!matches || !row?.password || !/^[a-f0-9]{36}\.[a-f0-9]{64}$/.test(row.password) ||
      await hashPassword(password, row.password.split('.')[0], 1) !== row.password)
    fail('Email hoặc mật khẩu không đúng.',401);
  if (await sql(db,'SELECT member FROM memberLocks WHERE member=?',row.id).first())
    fail('Tài khoản đã bị khóa.',403);
  if (row.id === ownerId) await sql(db, "INSERT OR IGNORE INTO members(id,username,name,password) VALUES(?,?,?,'')", row.id, row.username, row.name).run();
  await signOut(db, req);
  await sql(db,'DELETE FROM loginAttempts WHERE username=?',key).run();
  return startSession(db, req, row);
}

export async function managementLogin(db, req, mode, config, body) {
  const email = String(body.email || '').trim().toLowerCase();
  const owner = await primaryOwner(db);
  const isOwner = owner ? await digest(email) === owner.ownerDigest
    : config?.hash && email === config.email?.trim().toLowerCase();
  if (isOwner) return {ok: true, cookie: await adminLogin(db, req, config, body)};
  const result = await localLogin(db, body, false, req, mode);
  await memberLogout(db, req);
  return result;
}
export async function memberSession(db, req, mode, config) {
  const [token] = tokensOf(req);
  if (!token) return null;
  const row = await sql(db, 'SELECT m.id,m.name,m.username, EXISTS(SELECT 1 FROM memberPhones p WHERE p.member=m.id) AS hasPhone FROM members m JOIN memberSessions s ON s.member=m.id WHERE s.id=? AND s.expires>? AND NOT EXISTS(SELECT 1 FROM memberLocks l WHERE l.member=m.id)', await digest(token), Date.now()).first();
  if (!row) return null;
  if (row.id === adminMemberId) return await primaryOwner(db) ? {...row,username:'admin',role:'admin'} : null;
  if (row.id === ownerId) return config?.hash && config?.email && !(await primaryOwner(db)) ? {...row,email:config.email,role:'admin'} : null;
  return {...row,role:'customer'};
}
export async function memberLogin(db, req, mode, config, b, register, staffLogin = false) {
  if (staffLogin) return adminLogin(db,req,config,b);
  let username = String(b.username || '').trim().toLowerCase();
  const phone = normalizedPhone(username);
  if (username.length > 40 || (!/^[a-z0-9_.-]{3,40}$/.test(username) && (register || !phone)))
    fail(register ? 'Tên đăng nhập cần 3–40 ký tự, gồm chữ không dấu, số, dấu chấm, gạch ngang hoặc gạch dưới.' : 'Tên đăng nhập hoặc số điện thoại không hợp lệ.');
  if (typeof b.password !== 'string' || !b.password || b.password.length > 200) fail('Mật khẩu không hợp lệ.');
  let row;
  if (register) {
    if (username === adminName || username === 'admin') fail('Tên đăng nhập đã được sử dụng.', 409);
    const name = required(b.name, 'họ tên', 100);
    const password = await hashPassword(b.password);
    row = {id: uid(), name, username};
    if (phone) fail('Hãy chọn tên đăng nhập khác số điện thoại và nhập số vào ô riêng.');
    const ops = [sql(db, 'INSERT INTO members(id,username,name,password) VALUES(?,?,?,?)', row.id, username, name, password)];
    if (b.phone) ops.push(phoneBinding(db, row.id, b.phone));
    try { await db.batch(ops); } catch (error) { registrationError(error); }
  } else {
    if (username === 'admin' || username === adminName) fail('Tên đăng nhập, số điện thoại hoặc mật khẩu chưa đúng.', 401);
    if (phone) {
      const exact = await sql(db, 'SELECT username FROM members WHERE username=?', username).first();
      if (!exact) {
        const linked = await sql(db, 'SELECT m.username FROM memberPhones p JOIN members m ON m.id=p.member WHERE p.phone=?', phone).first();
        username = linked?.username || phone;
      }
    }
    const now = Date.now();
    const quota = await sql(db, 'INSERT INTO loginAttempts(username,attempts,untilTime) VALUES(?,1,?) ON CONFLICT(username) DO UPDATE SET attempts=CASE WHEN untilTime<=? THEN 1 ELSE attempts+1 END, untilTime=CASE WHEN untilTime<=? THEN excluded.untilTime ELSE untilTime END WHERE attempts<8 OR untilTime<=?', username, now+300000, now, now, now).run();
    if (!quota.meta.changes) fail('Bạn đã thử nhiều lần. Vui lòng thử lại sau 5 phút.',429);
    row = await sql(db, 'SELECT * FROM members WHERE username=?', username).first();
    if (!row?.password || [adminMemberId,ownerId].includes(row.id) || await hashPassword(b.password, row.password.split('.')[0], 1) !== row.password)
      fail('Tên đăng nhập hoặc mật khẩu không đúng.',401);
    if (await sql(db,'SELECT member FROM memberLocks WHERE member=?',row.id).first())
      fail('Tài khoản đã bị khóa. Vui lòng liên hệ cửa hàng.',403);
    await sql(db, 'DELETE FROM loginAttempts WHERE username=?', username).run();
  }
  return startSession(db,req,row);
}
async function startSession(db, req, row) {
  const token = uid()+uid();
  const previous = tokensOf(req);
  const ops = [sql(db, 'DELETE FROM memberSessions WHERE expires<=?', Date.now())];
  for (const old of previous) ops.push(sql(db, 'DELETE FROM memberSessions WHERE id=?', await digest(old)));
  ops.push(sql(db, 'INSERT INTO memberSessions(id,member,expires) VALUES(?,?,?)', await digest(token), row.id, Date.now()+28800000));
  await db.batch(ops);
  return cookie(req, token, 28800);
}
export async function memberLogout(db, req) {
  for (const token of tokensOf(req)) await sql(db,'DELETE FROM memberSessions WHERE id=?', await digest(token)).run();
  return cookie(req,'',0);
}
export async function walletInfo(db, m) {
  const [balance,entries,topups,orders] = await db.batch([
    sql(db,'SELECT ('+balanceSQL+') AS balance',m.id),
    sql(db,'SELECT label,amount,createdAt FROM walletEntries WHERE member=? ORDER BY createdAt DESC LIMIT 50',m.id),
    sql(db,'SELECT id,code,bank,account,amount,status,createdAt FROM topups WHERE member=? ORDER BY createdAt DESC LIMIT 50',m.id),
    sql(db,'SELECT w.id,w.code FROM memberOrders m JOIN webOrders w ON w.id=m.orderId WHERE m.member=? ORDER BY w.createdAt DESC LIMIT 50',m.id),
  ]);
  return {balance:balance.results[0].balance, entries:entries.results, topups:topups.results, orders:orders.results};
}
export async function requestTopup(db,m,b,bank) {
  const amount = int(b.amount,'Số tiền nạp',5000000,10000);
  const id = b.requestId;
  if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id)) fail('Mã yêu cầu không hợp lệ.');
  if (!bank?.account) fail('Cửa hàng chưa kết nối tài khoản nhận tiền.',503);
  const code = 'KTP'+uid().replaceAll('-','').slice(0,16).toUpperCase();
  await sql(db,"INSERT OR IGNORE INTO topups(id,member,amount,code,bank,account,status,createdAt) SELECT ?,?,?,?,?,?,'pending',? WHERE (SELECT COUNT(*) FROM topups WHERE member=? AND status='pending')<8",id,m.id,amount,code,bank.bank,bank.account,new Date().toISOString(),m.id).run();
  const row = await sql(db,'SELECT member,amount FROM topups WHERE id=?',id).first();
  if (!row) fail('Bạn đang có 8 yêu cầu chờ. Hãy dùng một mã nạp đang có.',409);
  if (row.member!==m.id || row.amount!==amount) fail('Mã yêu cầu đã được dùng.',409);
  return {id};
}
export function walletOrderChanges(db,input,actor,state,result) {
  const ops=[];
  if (input.action==='online' && input.member && actor.role==='shop' && actor.id===input.member) {
    const order=state.webOrders.find(o=>o.id===result.id);
    const method=input.payment==='wallet'?'wallet':'cod';
    ops.push(sql(db,'INSERT INTO memberOrders(orderId,member,method) VALUES(?,?,?)',order.id,actor.id,method));
    if (method==='wallet') ops.push(sql(db,'INSERT INTO walletEntries(reference,member,amount,label,createdAt) VALUES(?,?,CASE WHEN ('+balanceSQL+')>=? THEN ? ELSE NULL END,?,?)','chi-'+order.id,actor.id,actor.id,order.total,-order.total,'Thanh toán '+order.code,order.createdAt));
  }
  if (input.action==='fulfill' && input.status==='cancelled') ops.push(sql(db,"INSERT INTO walletEntries(reference,member,amount,label,createdAt) SELECT ?,member,-amount,?,? FROM walletEntries WHERE reference=?", 'hoan-'+input.id,'Hoàn đơn '+result.code,new Date().toISOString(),'chi-'+input.id));
  return ops;
}
