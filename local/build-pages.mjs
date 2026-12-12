// Run from the repository root. Rebuild the static Pages directory without
// copying the database, local configuration or the development source archive.
import { mkdir, readFile, writeFile, cp, readdir } from 'node:fs/promises';

const base = '/thuc-pham-sach/';
const home = 'https://vinhdo-0201.github.io' + base;
const service = 'https://thuc-pham-sach.kh-ng-gian-l-1704.chatgpt.site';
const read = path => readFile('public/'+path,'utf8');
const save = (path, text) => writeFile('docs/'+path, text);
const rules = [
  "default-src 'none'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
  "font-src 'self'", "img-src 'self' data: blob: https://vietqr.app "+service,
  'connect-src '+service, "base-uri 'none'", "object-src 'none'", "form-action 'none'",
].join('; ');
const revision = '20261212-2';
function urls(s) {
  return s.replace(/(src="[^"]+\.js|from '\.\/[^']+\.js)(["'])/g, '$1?v='+revision+'$2')
    .replaceAll('href="/quan-tri"', 'href="'+base+'quan-tri/"')
    .replaceAll('href="/thuc-pham"', 'href="'+base+'#catalog"')
    .replaceAll('href="/"','href="'+base+'"')
    .replaceAll("location.replace('/quan-tri')","location.replace('"+base+"quan-tri/')")
    .replaceAll('src="/api/shop/photos/', 'src="'+service+'/api/shop/photos/')
    .replace(/(src="|href="|url\(')\/(ui\/|food\/|mark\.svg)/g, '$1'+base+'$2')
    .replaceAll("from './accounting.mjs'", "from './accounting.js'");
}
for (const sub of ['ui','quan-tri']) await mkdir('docs/'+sub,{recursive:true});
for (const path of ['food','mark.svg','ui/fonts','ui/icons.svg','ui/LUCIDE-LICENSE.txt'])
  await cp('public/'+path,'docs/'+path,{recursive:true});
for (const name of await readdir('public/ui')) {
  if (/\.(m?js|css)$/.test(name))
    await save('ui/'+name.replace(/\.mjs$/,'.js'), urls(await read('ui/'+name)));
}
for (const [source,dest] of [['index.html','index.html'],['quan-tri.html','quan-tri/index.html']]) {
  const html=(await read(source))
    .replace('<link rel="canonical" href="/">','<link rel="canonical" href="'+home+'">')
    .replace('<meta charset="utf-8" />','<meta charset="utf-8" />\n    <meta http-equiv="Content-Security-Policy" content="'+rules+'">\n    <meta name="referrer" content="strict-origin-when-cross-origin">');
  await save(dest,urls(html));
}
await save('.nojekyll','\n');
await save('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>'+home+'</loc></url></urlset>\n');
