// GitHub Pages has no server of its own. On Pages, never rely on cookies
// belonging to the API host. The local application still uses HttpOnly cookies.
export const pages = location.origin === 'https://vinhdo-0201.github.io';
const apiHost = pages ? 'https://thuc-pham-sach.kh-ng-gian-l-1704.chatgpt.site' : '';
const key = 'thuc-pham-sach:session:v1';
let active = '';
if (pages) {
  try { active = sessionStorage.getItem(key) || ''; } catch {}
}
function remember(session) {
  active = session;
  try {
    if (session) sessionStorage.setItem(key, session);
    else sessionStorage.removeItem(key);
  } catch { /* in-memory session remains usable in this document */ }
}
export function imageURL(path) {
  if (!pages || !path) return path;
  return path.startsWith('/api/shop/photos/') ? apiHost + path : '/thuc-pham-sach' + path;
}
export async function request(path, data) {
  const login = ['login','member/login','member/register','admin/login'].includes(path);
  const logout = ['logout','member/logout'].includes(path);
  const headers = data ? {'Content-Type':'application/json'} : {};
  const sent = active;
  const session = path === 'shop' ? undefined : sent || undefined;
  let response, body;
  try {
    response = pages
      ? await fetch(apiHost+'/api/pages', {
          method:'POST', credentials:'omit', cache:'no-store', redirect:'error',
          headers:{'Content-Type':'text/plain;charset=UTF-8'},
          body:JSON.stringify({path, data, session}),
        })
      : await fetch('/api/' + path, {
          method:data ? 'POST' : 'GET', cache:'no-store', redirect:'error',
          credentials:'same-origin', headers, body:data ? JSON.stringify(data) : undefined,
        });
    body = await response.json();
  } catch (error) {
    throw new Error(response ? 'Máy chủ trả về dữ liệu không hợp lệ (' + response.status + ').'
      : 'Không thể kết nối máy chủ cửa hàng. Hãy tải lại trang sau ít phút.');

  }
  if (!response.ok) {
    if (pages && !login && response.status === 401 && sent === active) remember('');
    throw Object.assign(new Error(body.error || 'Cửa hàng chưa thể xử lý yêu cầu.'),{status:response.status});
  }
  if (pages && login) {
    if (!/^(member|staff)\.[0-9a-f-]{72}$/.test(body.session || ''))
      throw new Error('Không nhận được phiên đăng nhập. Vui lòng tải lại trang.');
    remember(body.session);
    delete body.session;
  }
  if (pages && logout && sent === active) remember('');
  if (pages && path === 'member' && !body.member && sent.startsWith('member.') && active === sent) remember('');
  return body;
}
// Restore from Safari's back/forward cache only after verifying the session.
window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });

// During the changeover, old cached GitHub frames may still load from here.
if (location.hostname === 'thuc-pham-sach.kh-ng-gian-l-1704.chatgpt.site' && window.top === window) {
  const admin = document.getElementById('kho-thuc-pham');
  location.replace('https://vinhdo-0201.github.io/thuc-pham-sach/' + (admin ? 'quan-tri/' : '') + location.hash);
}
