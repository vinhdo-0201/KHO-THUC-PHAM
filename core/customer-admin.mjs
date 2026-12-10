import { digest } from './auth.mjs';
import { fail, uid } from './model.mjs';

export const adminMemberId = 'shop-owner-admin';
const legacyAdminId = 'configured-shop-admin';
const sql = (db, query, ...args) => db.prepare(query).bind(...args);

export async function provisionOwner(db, profile) {
  if (!profile) return;
  const { owner, verifier } = JSON.parse(profile);
  if (!/^[a-f0-9]{64}$/.test(owner) || !/^[a-f0-9]{36}\.[a-f0-9]{64}$/.test(verifier))
    throw new Error('Invalid owner account configuration');
  const current = await sql(db,'SELECT o.ownerDigest,m.password FROM shopOwners o JOIN members m ON m.id=o.member WHERE o.member=?',adminMemberId).first();
  if (current?.ownerDigest === owner && current?.password === verifier) return;
  await db.batch([
    sql(db, 'INSERT INTO members(id,username,name,password) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET password=excluded.password',adminMemberId,'@shop-admin','admin',verifier),
    sql(db, 'INSERT INTO shopOwners(member,ownerDigest) VALUES(?,?) ON CONFLICT(member) DO UPDATE SET ownerDigest=excluded.ownerDigest',adminMemberId,owner),
    sql(db, 'DELETE FROM memberSessions WHERE member IN (?,?)',adminMemberId,legacyAdminId),
  ]);
}
export async function ownerMatches(db, req, mode) {
  const owner = await sql(db,'SELECT ownerDigest FROM shopOwners WHERE member=?', adminMemberId).first();
  if (!owner) return false;
  if (mode !== 'hosted') return true;
  const email = req.headers.get('oai-authenticated-user-email')?.trim().toLowerCase();
  return Boolean(email && req.headers.get('oai-authenticated-user-id') && await digest(email) === owner.ownerDigest);
}
export async function customers(db) {
  return (await sql(db,`SELECT m.id,m.name,m.username,l.changedAt AS lockedAt,
    (SELECT COUNT(*) FROM memberOrders o WHERE o.member=m.id) AS orderCount,
    (SELECT COALESCE(SUM(w.total),0) FROM webOrders w JOIN memberOrders o ON o.orderId=w.id
      WHERE o.member=m.id AND w.status='completed') AS deliveredTotal
    FROM members m LEFT JOIN memberLocks l ON l.member=m.id
    WHERE m.id NOT IN (?,?) ORDER BY m.username`,adminMemberId,legacyAdminId).all()).results;
}
export async function customerOrders(db,id) {
  return (await sql(db,`SELECT w.id,w.code,w.status,w.createdAt,w.total FROM webOrders w
    JOIN memberOrders o ON o.orderId=w.id WHERE o.member=? ORDER BY w.createdAt DESC`,id).all()).results;
}
export async function setCustomerLock(db, actor, input) {
  const {id,locked} = input;
  if (typeof locked !== 'boolean') fail('Trạng thái tài khoản không hợp lệ.');
  const row = await sql(db,'SELECT username FROM members WHERE id=? AND id NOT IN (?,?)',id,adminMemberId,legacyAdminId).first();
  if (!row) fail('Không tìm thấy tài khoản khách hàng.',404);
  const at = new Date().toISOString();
  const ops = locked ? [
    sql(db,'INSERT OR IGNORE INTO memberLocks(member,changedAt,changedBy) VALUES(?,?,?)',id,at,actor.id),
    sql(db,'DELETE FROM memberSessions WHERE member=?',id),
  ] : [sql(db,'DELETE FROM memberLocks WHERE member=?',id)];
  ops.push(sql(db,'INSERT INTO audit(id,at,actor,action,target) VALUES(?,?,?,?,?)',uid(),at,actor.name,locked?'Khóa tài khoản':'Mở khóa tài khoản',row.username));
  await db.batch(ops);
}
