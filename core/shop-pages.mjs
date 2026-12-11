import { readStoreAddress } from './store-profile.mjs';
import { initialize } from './repository.mjs';
import { catalogPhoto } from './seed-catalog.mjs';

const brand = 'Thực phẩm sạch';
const esc = value => String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[ch]));
const pathOf = id => '/thuc-pham/' + encodeURIComponent(id);
const money = value => new Intl.NumberFormat('vi-VN', {style:'currency', currency:'VND'}).format(value);

function page(base, title, description, path, body, address, status = 200) {
  return new Response(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(description)}">${status === 200 ? '<link rel="canonical" href="' + esc(base + path) + '">' : '<meta name="robots" content="noindex">'}<link rel="stylesheet" href="/ui/style.css"><link rel="stylesheet" href="/ui/shop.css"></head><body class="shop-body"><header class="food-header"><div class="food-wrap food-nav"><a class="food-brand" href="/"><img src="/mark.svg" width="39" height="39" alt="">${brand}</a></div></header><main class="food-wrap catalog">${body}</main><footer class="food-footer"><div class="food-wrap"><a href="/">${brand}</a>${address ? '<address>Địa chỉ cửa hàng: ' + esc(address) + '</address>' : ''}</div></footer></body></html>`, {
    status, headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'public, max-age=0, must-revalidate'}
  });
}

export async function shopPage(req, db, samples = true) {
  const { origin: base, pathname } = new URL(req.url);
  const path = pathname.replace(/\/$/, '');
  if (path === '/robots.txt') {
    const rules = `User-agent: *
Allow: /
Disallow: /tai-ve/
Disallow: /api/member
Disallow: /api/admin/
Disallow: /api/bank/
Disallow: /api/state
Disallow: /api/shop/orders
Sitemap: ${base}/sitemap.xml
`;
    return new Response(rules, {headers:{'Content-Type':'text/plain; charset=utf-8'}});
  }
  await initialize(db, samples);
  if (path === '/sitemap.xml') {
    const {results} = await db.prepare('SELECT id FROM products WHERE active=1 ORDER BY id').all();
    const urls = ['/', '/thuc-pham', ...results.map(p => pathOf(p.id))];
    const xml = urls.map(p => '<url><loc>' + esc(base + p) + '</loc></url>').join('');
    return new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + xml + '</urlset>', {headers:{'Content-Type':'application/xml; charset=utf-8','Cache-Control':'public, max-age=0, must-revalidate'}});
  }
  const address = await readStoreAddress(db);
  if (path === '/thuc-pham') {
    const {results} = await db.prepare('SELECT id,name,unit,price,category FROM products WHERE active=1 ORDER BY category,name').all();
    const cards = results.map(p => `<article class="food-card"><div class="food-card-body"><span class="food-unit">${esc(p.category)} · ${esc(p.unit)}</span><h3><a href="${pathOf(p.id)}">${esc(p.name)}</a></h3><strong>${money(p.price)}</strong></div></article>`).join('');
    return page(base, 'Danh mục thực phẩm | ' + brand, 'Danh sách sản phẩm, quy cách và giá bán tại ' + brand + '.', path, '<h1>Danh mục thực phẩm</h1><div class="food-grid">' + cards + '</div>', address);
  }
  const p = await db.prepare('SELECT p.id,p.sku,p.name,p.unit,p.price,p.category,f.revision FROM products p LEFT JOIN productPhotos f ON f.product=p.id WHERE p.active=1 AND p.id=?').bind(decodeURIComponent(path.split('/').pop())).first();
  if (!p) return page(base, 'Không tìm thấy sản phẩm', '', path, '<h1>Không tìm thấy sản phẩm</h1><a href="/thuc-pham">Xem danh mục thực phẩm</a>', address, 404);
  const photo = catalogPhoto(p.sku, p.revision);
  const description = p.name + ', ' + p.unit + ', giá ' + money(p.price) + ' tại ' + brand + '.';
  return page(base, p.name + ' | ' + brand, description, pathOf(p.id), `<a href="/thuc-pham">Danh mục thực phẩm</a><h1>${esc(p.name)}</h1><section class="food-detail">${photo ? '<div class="food-detail-photo"><img src="' + esc(photo) + '" alt="' + esc(p.name) + '"></div>' : ''}<div><p>${esc(p.category)} · ${esc(p.unit)}</p><strong class="detail-price">${money(p.price)}</strong><p><a class="harvest-btn" href="/#san-pham=${encodeURIComponent(p.id)}">Xem trong cửa hàng</a></p></div></section>`, address);
}
