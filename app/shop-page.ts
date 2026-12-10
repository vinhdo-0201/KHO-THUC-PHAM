import { env } from 'cloudflare:workers';
import { shopPage } from '../core/shop-pages.mjs';
export function GET(request: Request) {
  return shopPage(request, (env as unknown as { DB: D1Database }).DB);
}
