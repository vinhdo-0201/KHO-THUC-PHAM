import { mkdir, writeFile, chmod } from 'node:fs/promises';
import { digest, hashPassword } from '../core/auth.mjs';
const email = String(process.env.KTP_ADMIN_EMAIL || '').trim().toLowerCase();
const password = process.env.KTP_ADMIN_PASSWORD;
if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 150 || typeof password !== 'string' || password.length < 8 || password.length > 200) {
  console.error('Đặt KTP_ADMIN_EMAIL và KTP_ADMIN_PASSWORD trong môi trường riêng (mật khẩu từ 8 ký tự; khuyến nghị 12 trở lên).');
  process.exit(1);
}
const profile = JSON.stringify({owner:await digest(email),verifier:await hashPassword(password,undefined,8)});
const dir = new URL('../.sites-runtime/',import.meta.url);
const file = new URL('shop-owner.json',dir);
await mkdir(dir,{recursive:true,mode:0o700});
await writeFile(file,profile,{mode:0o600});
await chmod(file,0o600);
console.log('Đã tạo cấu hình quản trị riêng. Không commit hoặc chia sẻ tệp này. Khởi động lại hoặc triển khai lại ứng dụng.');
