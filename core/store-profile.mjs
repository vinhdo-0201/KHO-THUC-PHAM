import { fail } from './model.mjs';

export async function readStoreAddress(db) {
  const row = await db.prepare('SELECT address FROM storeProfile WHERE id=1').first();
  return row?.address ?? '66B Nguyễn Sỹ Sách';
}

export async function saveStoreAddress(db, actor, value) {
  if (actor.role !== 'admin' || actor.mode === 'demo') fail('Cần tài khoản quản trị đã đăng nhập.', 403);
  const address = typeof value === 'string' ? value.trim() : '';
  if (!address || address.length > 220) fail('Nhập địa chỉ cửa hàng từ 1 đến 220 ký tự.');
  await db.batch([
    db.prepare(`INSERT INTO audit(id,at,actor,action,target)
      SELECT ?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM storeProfile WHERE id=1 AND address=?)`)
      .bind(crypto.randomUUID(), new Date().toISOString(), actor.name, 'Cập nhật địa chỉ cửa hàng', address, address),
    db.prepare('INSERT INTO storeProfile(id,address) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET address=excluded.address').bind(address),
  ]);
  return { storeAddress: address };
}
