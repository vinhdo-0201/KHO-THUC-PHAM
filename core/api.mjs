import { shopCatalog, tracking } from './storefront.mjs';
import { initialize, loadState, runCommand } from './repository.mjs';
import { fail } from './model.mjs';
import { identify, localLogin, signOut, staffList, saveStaff } from './auth.mjs';
function json(value, status = 200, extra = {}) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extra,
    },
  });
}
function visible(state, a) {
  if (a.role === 'admin') return state;
  const sales = a.role === 'sales',
    allowed = sales ? ['sale', 'return'] : ['purchase', 'count', 'transfer'];
  const documents = state.documents.filter((d) => allowed.includes(d.kind)),
    ids = new Set(documents.map((d) => d.id));
  return {
    ...state,
    webOrders: sales ? state.webOrders : [],
    webItems: sales ? state.webItems : [],
    documents,
    lines: state.lines
      .filter((l) => ids.has(l.document))
      .map((l) => (sales ? { ...l, costValue: 0 } : l)),
    partners: state.partners.filter((p) => p.kind === (sales ? 'customer' : 'supplier')),
    payments: state.payments.filter((p) => ids.has(p.document)),
    products: state.products.map((p) => (sales ? { ...p, cost: 0 } : p)),
    movements: state.movements.map((m) => (sales ? { ...m, value: 0 } : m)),
    audit: [],
  };
}
export async function api(req, db, mode) {
  try {
    const url = new URL(req.url),
      path = url.pathname.replace(/^\/api\/?/, '');
    if (!['GET', 'POST'].includes(req.method)) return json({ error: 'Phương thức không hợp lệ.' }, 405);
    let b = {};
    if (req.method === 'POST') {
      const origin = req.headers.get('origin');
      if (
        origin &&
        origin !== url.origin &&
        !(mode === 'preview' && new URL(origin).host === new URL(req.url).host)
      )
        fail('Nguồn yêu cầu không hợp lệ.', 403);
      if (!/^application\/json(?:;|$)/i.test(req.headers.get('content-type') || ''))
        fail('Cần nội dung JSON.', 415);
      const raw = await req.text();
      if (raw.length > 120000) fail('Nội dung quá lớn.', 413);
      try {
        b = JSON.parse(raw);
      } catch {
        fail('Nội dung JSON không hợp lệ.');
      }
      if (!b || typeof b !== 'object' || Array.isArray(b)) fail('Dữ liệu không hợp lệ.');
    }
    await initialize(db, mode !== 'local-empty');
    if (req.method === 'GET' && path === 'shop') return json(shopCatalog(await loadState(db)));
    if (req.method === 'POST' && path === 'shop/orders')
      return json(
        await runCommand(
          db,
          {
            name: b.name,
            phone: b.phone,
            address: b.address,
            note: b.note,
            items: b.items,
            requestId: b.requestId,
            action: 'online',
          },
          { id: 'khach-dat-hang', name: 'Cửa hàng trực tuyến', role: 'shop' },
        ),
        201,
      );
    if (req.method === 'GET' && /^shop\/orders\/[a-f0-9-]{36}$/.test(path))
      return json(tracking(await loadState(db), path.split('/').at(-1)));
    if (req.method === 'POST' && ['bootstrap', 'login', 'logout'].includes(path)) {
      if (mode === 'hosted') fail('Trang này sử dụng tài khoản ChatGPT.', 403);
      if (path === 'logout') {
        await signOut(db, req);
        return json({ ok: true }, 200, {
          'Set-Cookie': 'ktp_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0',
        });
      }
      const { actor, cookie } = await localLogin(db, b, path === 'bootstrap', req);
      return json({ actor }, 200, { 'Set-Cookie': cookie });
    }
    const actor = await identify(db, req, mode === 'hosted' ? 'hosted' : 'local');
    if (mode === 'local-empty' && actor.mode === 'demo') actor.name = 'Cửa hàng mới';
    if (req.method === 'GET' && path === 'state')
      return json({ actor, ...visible(await loadState(db), actor) });
    if (req.method === 'GET' && path === 'staff') return json({ rows: await staffList(db, actor) });
    if (req.method === 'POST' && path === 'staff') return json(await saveStaff(db, actor, b));
    if (req.method === 'POST' && path === 'commands') return json(await runCommand(db, b, actor));
    fail('Không tìm thấy đường dẫn.', 404);
  } catch (e) {
    if (!e.status) console.error('Kho thực phẩm API', e.message);
    return json(
      { error: e.status ? e.message : 'Không thể xử lý yêu cầu. Vui lòng thử lại.' },
      e.status || 500,
    );
  }
}
