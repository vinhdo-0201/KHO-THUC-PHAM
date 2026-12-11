import { phoneBinding, registrationError } from './member-phone.mjs';
import { readPhoto } from './product-photos.mjs';
import { provisionOwner, customers, customerOrders, setCustomerLock } from './customer-admin.mjs';
import { readStoreAddress, saveStoreAddress } from './store-profile.mjs';
import { readDisplay, publicDisplay, saveDisplay } from './shop-display.mjs';
import { shopCatalog, tracking } from './storefront.mjs';
import { initialize, loadState, runCommand } from './repository.mjs';
import { memberSession, memberLogin, managementLogin, memberLogout, walletInfo, requestTopup } from './members.mjs';
import { privateConfig, bankSettings, saveBank, reconcile } from './bank.mjs';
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
export async function api(req, db, mode, envConfig, ownerProfile) {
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
    if (req.method === 'GET' && /^shop\/photos\/[a-zA-Z0-9-]{12,80}$/.test(path))
      return await readPhoto(db, path.split('/').pop());
    await initialize(db, mode !== 'local-empty');
    await provisionOwner(db,ownerProfile);
    if (req.method === 'GET' && path === 'shop') {
      const [state, storeAddress, display] = await Promise.all([loadState(db), readStoreAddress(db), readDisplay(db)]);
      const catalog = shopCatalog(state);
      const published = publicDisplay(display, catalog.products);
      const rank = new Map(published.featured.map((id,index) => [id,index]));
      if (rank.size) catalog.products.sort((a,b) => (rank.get(a.id) ?? rank.size) - (rank.get(b.id) ?? rank.size));
      return json({ ...catalog, storeAddress, display: published });
    }
    const config = await privateConfig(db,envConfig);
    if (req.method === 'POST' && ['member/register','member/login','admin/login'].includes(path)) {
      const cookie = await memberLogin(db,req,mode,config,b,path==='member/register',path==='admin/login');
      return json({ok:true},200,{'Set-Cookie':cookie});
    }
    if (req.method === 'POST' && path==='member/logout')
      return json({ok:true},200,{'Set-Cookie':await memberLogout(db,req)});
    const member = await memberSession(db,req,mode,config);
    if (req.method === 'GET' && path==='member') return json({member});
    if (path.startsWith('member/')) {
      if (!member) fail('Vui lòng đăng nhập tài khoản cửa hàng.',401);
      if (req.method==='POST' && path==='member/phone') {
        if (member.role !== 'customer') fail('Chỉ dành cho tài khoản khách hàng.', 403);
        try { await phoneBinding(db, member.id, b.phone).run(); } catch (error) { registrationError(error); }
        return json({ok:true});
      }
      if (req.method==='POST' && path==='member/topup') return json(await requestTopup(db,member,b,await bankSettings(db,config)),201);
      if (req.method==='POST' && path==='member/reconcile') {
        await reconcile(db,config,member.id);
        return json({ok:true});
      }
      if (req.method==='GET' && path==='member/wallet')
        return json({...await walletInfo(db,member), bank:await bankSettings(db,config)});
      fail('Không tìm thấy đường dẫn.',404);
    }
    if (req.method === 'POST' && path === 'shop/orders') {
      if (!member) fail('Vui lòng đăng nhập để đặt hàng.',401);
      if (b.payment && !['wallet','cod'].includes(b.payment)) fail('Phương thức thanh toán không hợp lệ.');
      return json(
        await runCommand(
          db,
          {
            name: b.name,
            phone: b.phone,
            address: b.address,
            note: b.note,
            member: member.id, payment: b.payment,
            items: b.items,
            requestId: b.requestId,
            action: 'online',
          },
          { id: member.id, name: 'Cửa hàng trực tuyến', role: 'shop' },
        ),
        201,
      );
    }
    if (req.method === 'GET' && /^shop\/orders\/[a-f0-9-]{36}$/.test(path)) {
      const id = path.split('/').at(-1);
      const linked = await db.prepare('SELECT member FROM memberOrders WHERE orderId=?').bind(id).first();
      if (linked && linked.member !== member?.id) fail('Không tìm thấy đơn hàng.',404);
      return json(tracking(await loadState(db),id));
    }
    if (req.method === 'POST' && ['bootstrap', 'login', 'logout'].includes(path)) {
      if (path === 'bootstrap' && (mode === 'hosted' || config?.hash)) fail('Tài khoản quản trị được thiết lập riêng.', 403);
      if (path === 'logout') {
        await signOut(db, req);
        return json({ ok: true }, 200, {
          'Set-Cookie': 'ktp_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0',
        });
      }
      const sessionMode = mode === 'hosted' ? 'hosted' : 'local';
      const { cookie, ...result } = path === 'bootstrap'
        ? await localLogin(db, b, true, req, sessionMode)
        : await managementLogin(db, req, sessionMode, config, b);
      return json(result, 200, { 'Set-Cookie': cookie });
    }
    let actor;
    if (member?.role === 'admin') actor = {...member,email:member.email || '',mode:mode==='hosted'?'hosted':'local',memberAdmin:true};
    else {
      try { actor = await identify(db,req,mode==='hosted'?'hosted':'local',!member && !config?.hash); }
      catch (error) {
        if (member && error.status === 401) fail('Tài khoản khách hàng không có quyền quản trị.',403);
        throw error;
      }
    }
    if (path === 'admin/display') {
      if (actor.role !== 'admin' || actor.mode === 'demo') fail('Cần đăng nhập bằng tài khoản quản trị.', 403);
      if (req.method === 'GET') return json(await readDisplay(db));
      return json(await saveDisplay(db, actor, b));
    }
    if (path === 'admin/store-address' && req.method === 'POST')
      return json(await saveStoreAddress(db, actor, b.address));
    if (mode === 'local-empty' && actor.mode === 'demo') actor.name = 'Cửa hàng mới';
    if (path==='admin/customers' || path==='admin/customers/lock' || path.startsWith('admin/customers/orders/')) {
      if (actor.role!=='admin' || actor.mode==='demo') fail('Cần đăng nhập bằng tài khoản quản trị.',403);
      if (req.method==='GET' && path==='admin/customers') return json({rows:await customers(db)});
      if (req.method==='GET' && path.startsWith('admin/customers/orders/')) return json({rows:await customerOrders(db,path.split('/').at(-1))});
      if (req.method==='POST' && path==='admin/customers/lock') {await setCustomerLock(db,actor,b);return json({ok:true});}
      fail('Phương thức không hợp lệ.',405);
    }
    if (path==='bank/config' || path==='bank/topups') {
      if (actor.role!=='admin' || actor.mode==='demo') fail('Cần tài khoản quản trị đã đăng nhập.',403);
      if (path==='bank/config' && req.method==='POST') { await saveBank(db,config,b); return json({ok:true}); }
      if (path==='bank/topups' && req.method==='GET') return json({bank:await bankSettings(db,config),rows:(await db.prepare('SELECT t.code,t.amount,t.status,t.createdAt,m.username FROM topups t JOIN members m ON m.id=t.member ORDER BY t.createdAt DESC LIMIT 100').all()).results});
      fail('Không tìm thấy đường dẫn.',404);
    }
    if (req.method === 'GET' && path === 'state')
      return json({ actor, ...visible(await loadState(db), actor), storeAddress: await readStoreAddress(db) });
    if (req.method === 'GET' && path === 'staff') return json({ rows: await staffList(db, actor) });
    if (req.method === 'POST' && path === 'staff') return json(await saveStaff(db, actor, b));
    if (req.method === 'POST' && path === 'commands') return json(await runCommand(db, b, actor));
    fail('Không tìm thấy đường dẫn.', 404);
  } catch (e) {
    if (!e.status) console.error('Thực phẩm sạch API', e.message);
    return json(
      { error: e.status ? e.message : 'Không thể xử lý yêu cầu. Vui lòng thử lại.' },
      e.status || 500,
    );
  }
}
