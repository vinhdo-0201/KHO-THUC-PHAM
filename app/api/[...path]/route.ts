import { env } from 'cloudflare:workers';
import { api } from '../../../core/api.mjs';
declare const __SHOP_OWNER_PROFILE__: string;
export const dynamic = 'force-dynamic';
async function handle(request: Request) {
  const bindings = env as unknown as { DB: D1Database; KHO_THUC_PHAM_PREVIEW?: string; KTP_PRIVATE_CONFIG?: string; KTP_ADMIN_PROFILE?: string };
  return api(request, bindings.DB, bindings.KHO_THUC_PHAM_PREVIEW === '1' ? 'preview' : 'hosted', bindings.KTP_PRIVATE_CONFIG, bindings.KTP_ADMIN_PROFILE || (typeof __SHOP_OWNER_PROFILE__ === 'string' ? __SHOP_OWNER_PROFILE__ : undefined));
}
export { handle as GET, handle as POST };
