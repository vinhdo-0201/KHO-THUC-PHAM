import { api } from './api.mjs';

// Only the GitHub Pages frontend uses a per-tab session. Never mix it with
// ambient cookies, including old sessions left in a cross-origin frame.
export const pagesOrigin = 'https://vinhdo-0201.github.io';
export const shopURL = pagesOrigin + '/thuc-pham-sach/';
const cors = {
  'Access-Control-Allow-Origin': pagesOrigin,
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Shop-Session',
  'Access-Control-Max-Age': '600',
  'Vary': 'Origin',
};
const sessionNames = { member: 'ktp_member_v2', staff: 'ktp_session' };
export async function serveShop(request, db, mode, config, profile) {
  const origin = request.headers.get('origin');
  if (mode !== 'hosted' || origin !== pagesOrigin) {
    if (request.method === 'OPTIONS' || request.headers.has('X-Shop-Session'))
      return new Response(null, {status:403});
    return api(request, db, mode, config, profile);
  }
  if (request.method === 'OPTIONS') return new Response(null,{status:204,headers:cors});
  const headers = new Headers(request.headers);
  const session = headers.get('X-Shop-Session');
  headers.delete('cookie');
  headers.delete('X-Shop-Session');
  if (session) {
    const parts = /^(member|staff)\.([a-f0-9-]{72})$/.exec(session);
    if (!parts) return Response.json({error:'Phiên đăng nhập không hợp lệ.'},{status:401,headers:cors});
    headers.set('cookie',sessionNames[parts[1]]+'='+parts[2]);
  }
  // The browser origin was checked above. The internal handler still checks
  // JSON, credentials, roles, expiry, lock status and server-side revocation.
  headers.set('origin',new URL(request.url).origin);
  const result = await api(new Request(request,{headers}),db,mode,config,profile);
  const out = new Headers(result.headers);
  for (const [name,value] of Object.entries(cors)) out.set(name,value);
  const cookie = out.get('set-cookie');
  out.delete('set-cookie');
  const match = /^(ktp_member_v2|ktp_session)=([a-f0-9-]{72});/.exec(cookie || '');
  if (match && result.ok) {
    const type = match[1] === sessionNames.staff ? 'staff' : 'member';
    const body = await result.json();
    return Response.json({...body, session: type + '.' + match[2]}, {status:result.status,headers:out});
  }
  return new Response(result.body, {status:result.status,headers:out});
}

// Single non-credentialed POST for hosts which do not forward OPTIONS.
// This endpoint never accepts an ambient cookie, even when the Origin field
// is absent. It uses only the explicitly supplied, server-issued session.
export async function pagesRequest(req, db, mode, config, profile) {
  const error = (status=400) => Response.json({error:'Yêu cầu không hợp lệ.'},{status,headers:cors});
  const origin = req.headers.get('origin');
  if (mode !== 'hosted' || (origin && origin !== pagesOrigin)) return error(403);
  if (req.method !== 'POST' || !/^text\/plain(?:;|$)/i.test(req.headers.get('content-type') || '')) return error(415);
  const raw = await req.text();
  if (raw.length > 123000) return error(413);
  let rpc;
  try {rpc=JSON.parse(raw);} catch {return error();}
  if (!rpc || typeof rpc.path!=='string' || !/^[a-z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(rpc.path)
      || rpc.path.length>200 || rpc.path==='pages' || rpc.path.startsWith('shop/photos/')) return error();
  if (rpc.session && (typeof rpc.session !== 'string' || !/^(member|staff)\.[a-f0-9-]{72}$/.test(rpc.session))) return error(401);
  const headers = new Headers({'content-type':'application/json', origin:pagesOrigin});
  if (rpc.session) headers.set('X-Shop-Session',rpc.session);
  if (req.headers.has('cf-connecting-ip')) headers.set('cf-connecting-ip',req.headers.get('cf-connecting-ip'));
  const action = new Request(new URL('/api/'+rpc.path,req.url), {
    headers, method:rpc.data===undefined?'GET':'POST',
    body:rpc.data===undefined?undefined:JSON.stringify(rpc.data),
  });
  return serveShop(action,db,mode,config,profile);
}
