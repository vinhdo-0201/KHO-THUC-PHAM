import { env } from 'cloudflare:workers';
import { pagesRequest, serveShop } from '../../../core/pages-api.mjs';
export const dynamic = 'force-dynamic';
async function handle(request: Request) {
  const bindings = env as unknown as { DB: D1Database; KHO_THUC_PHAM_PREVIEW?: string; KTP_PRIVATE_CONFIG?: string; KTP_ADMIN_PROFILE?: string };
  const dispatch = new URL(request.url).pathname === '/api/pages' ? pagesRequest : serveShop;
  return dispatch(request, bindings.DB, bindings.KHO_THUC_PHAM_PREVIEW === '1' ? 'preview' : 'hosted', bindings.KTP_PRIVATE_CONFIG, bindings.KTP_ADMIN_PROFILE);
}
export { handle as GET, handle as POST, handle as OPTIONS };
