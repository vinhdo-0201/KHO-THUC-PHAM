import { env } from 'cloudflare:workers';
import { api } from '../../../core/api.mjs';
export const dynamic = 'force-dynamic';
async function handle(request: Request) {
  const bindings = env as unknown as { DB: D1Database; KHO_THUC_PHAM_PREVIEW?: string };
  return api(request, bindings.DB, bindings.KHO_THUC_PHAM_PREVIEW === '1' ? 'preview' : 'hosted');
}
export { handle as GET, handle as POST };
