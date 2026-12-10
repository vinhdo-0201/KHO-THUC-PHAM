import { fail } from './model.mjs';

export function photoChange(db, input, product) {
  if (input.action !== 'product' || input.photoJpeg === undefined) return [];
  const jpeg = input.photoJpeg;
  if (typeof jpeg !== 'string' || jpeg.length > 104000 || jpeg.length < 24 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(jpeg) || jpeg.length % 4) fail('Ảnh sản phẩm không hợp lệ.');
  const bytes = atob(jpeg);
  if (!bytes.startsWith('\xff\xd8\xff') || !bytes.endsWith('\xff\xd9')) fail('Cần ảnh JPEG hợp lệ.');
  return [db.prepare('INSERT INTO productPhotos(product,revision,jpeg) VALUES(?,?,?) ON CONFLICT(product) DO UPDATE SET revision=excluded.revision,jpeg=excluded.jpeg')
    .bind(product, input.requestId, jpeg)];
}

export async function readPhoto(db, revision) {
  const row = await db.prepare('SELECT jpeg FROM productPhotos JOIN products ON products.id=productPhotos.product WHERE revision=? AND products.active=1').bind(revision).first();
  if (!row) fail('Không tìm thấy ảnh.', 404);
  return new Response(Uint8Array.from(atob(row.jpeg), ch => ch.charCodeAt(0)), {
    headers: {'Content-Type':'image/jpeg', 'X-Content-Type-Options':'nosniff', 'Cache-Control':'public, max-age=300'}
  });
}
