import { env } from 'cloudflare:workers';
import { shopPage } from '../core/shop-pages.mjs';
import { shopURL } from '../core/pages-api.mjs';
export function GET(request: Request) {
  const {pathname, hostname} = new URL(request.url);
  if (hostname === 'thuc-pham-sach.kh-ng-gian-l-1704.chatgpt.site') {
    if (pathname === '/sitemap.xml')
      return Response.redirect(shopURL+'sitemap.xml', 302);
    const id = pathname.match(/^\/thuc-pham\/([a-zA-Z0-9_-]+)\/?$/)?.[1];
    return Response.redirect(shopURL+(id ? '#san-pham='+id : '#catalog'), 302);
  }
  return shopPage(request, (env as unknown as { DB: D1Database }).DB);
}
