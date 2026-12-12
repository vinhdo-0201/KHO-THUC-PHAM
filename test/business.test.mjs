import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../local/sqlite.mjs';
import { initialize, runCommand, loadState } from '../core/repository.mjs';
import { stockOf, outstanding, paidFor } from '../core/model.mjs';
import { api } from '../core/api.mjs';

const admin = { id: 'test-manager', name: 'Kiểm thử', role: 'admin' };
async function setup(t) {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  await initialize(db);
  const cmd = (action, data, actor = admin) =>
    runCommand(db, { requestId: crypto.randomUUID(), action, ...data }, actor);
  const { id: pid } = await cmd('product', {
    sku: 'TEST-100',
    name: 'Gạo mẫu',
    category: 'Gạo & ngũ cốc',
    unit: 'gói',
    cost: 100,
    price: 180,
    minimum: 3,
  });
  const buy = (qty, price, paid) =>
    cmd('document', {
      kind: 'purchase',
      warehouse: 'wh-hn',
      partner: 'supplier0',
      items: [{ product: pid, qty, price }],
      paid,
    });
  const sell = (qty, paid, extra = {}) =>
    cmd('document', {
      kind: 'sale',
      warehouse: 'wh-hn',
      partner: 'customer0',
      items: [{ product: pid, qty, price: 180 }],
      paid,
      ...extra,
    });
  return { db, cmd, pid, buy, sell, state: () => loadState(db) };
}
test('Nhập → bán có chiết khấu → thu nợ → trả toàn bộ đơn', async (t) => {
  const { cmd, pid, buy, sell, state } = await setup(t);
  const receipt = await buy(10, 100, 600),
    sale = await sell(4, 200, { discount: 20 });
  let s = await state(),
    doc = s.documents.find((d) => d.id === sale.id);
  assert.equal(doc.total, 700);
  assert.equal(outstanding(s, doc), 500);
  assert.deepEqual(stockOf(s, pid, 'wh-hn'), { qty: 6, value: 600 });
  assert.equal(
    outstanding(
      s,
      s.documents.find((d) => d.id === receipt.id),
    ),
    400,
  );
  await cmd('payment', { id: sale.id, amount: 300, method: 'bank' });
  s = await state();
  assert.equal(outstanding(s, doc), 200);
  const ret = await cmd('return', { id: doc.id, note: 'Khách trả đủ', method: 'bank' });
  s = await state();
  assert.equal(paidFor(s, ret.id), -500);
  assert.equal(outstanding(s, doc), 0);
  assert.deepEqual(stockOf(s, pid, 'wh-hn'), { qty: 10, value: 1000 });
  await assert.rejects(cmd('return', { id: doc.id, note: 'Trả lần hai' }), /điều kiện/);
  await assert.rejects(cmd('payment', { id: doc.id, amount: 1, method: 'cash' }), /còn công nợ/);
});
test('Nháp không ghi kho, ghi sổ một lần, hủy nháp được', async (t) => {
  const { cmd, pid, buy, sell, state } = await setup(t);
  await buy(7, 100);
  const draft = await sell(3, 0, { draft: true });
  assert.equal(stockOf(await state(), pid, 'wh-hn').qty, 7);
  await cmd('post', { id: draft.id, paid: 540, method: 'cash' });
  assert.equal(stockOf(await state(), pid, 'wh-hn').qty, 4);
  await assert.rejects(cmd('post', { id: draft.id }), /nháp/);
  const other = await sell(2, 0, { draft: true });
  await cmd('cancel', { id: other.id });
  assert.equal(stockOf(await state(), pid, 'wh-hn').qty, 4);
});
test('Giá vốn bình quân, chuyển kho bảo toàn giá trị, kiểm kê phát hiện phiếu cũ', async (t) => {
  const { cmd, pid, buy, state } = await setup(t);
  await buy(5, 100);
  await buy(5, 200);
  await cmd('document', {
    kind: 'transfer',
    warehouse: 'wh-hn',
    destination: 'wh-store',
    items: [{ product: pid, qty: 4 }],
  });
  let s = await state();
  assert.deepEqual(stockOf(s, pid, 'wh-hn'), { qty: 6, value: 900 });
  assert.deepEqual(stockOf(s, pid, 'wh-store'), { qty: 4, value: 600 });
  const count = { kind: 'count', warehouse: 'wh-store', items: [{ product: pid, qty: 2, expected: 4 }] };
  await cmd('document', count);
  assert.deepEqual(stockOf(await state(), pid, 'wh-store'), { qty: 2, value: 300 });
  await assert.rejects(cmd('document', count), /thay đổi/);
});
test('Từ chối bán vượt tồn, dòng hàng trùng và khách lẻ nợ. Giao dịch lỗi không ghi dở', async (t) => {
  const { pid, buy, sell, state } = await setup(t);
  await buy(3, 100);
  const before = await state();
  await assert.rejects(sell(4, 0), /chỉ còn/);
  await assert.rejects(sell(1, 0, { partner: null }), /chọn khách hàng/);
  await assert.rejects(
    sell(1, 180, {
      items: [
        { product: pid, qty: 1, price: 180 },
        { product: pid, qty: 1, price: 180 },
      ],
    }),
    /trùng dòng/,
  );
  const after = await state();
  assert.equal(before.documents.length, after.documents.length);
  assert.equal(before.movements.length, after.movements.length);
  assert.equal(before.settings.version, after.settings.version);
});
test('Hai yêu cầu đồng thời chỉ bán lượng hàng còn có. Gửi lại cùng mã không nhân đôi chứng từ', async (t) => {
  const { db, pid, buy, state } = await setup(t);
  await buy(2, 100);
  const payload = {
    requestId: crypto.randomUUID(),
    action: 'document',
    kind: 'sale',
    warehouse: 'wh-hn',
    items: [{ product: pid, qty: 2, price: 180 }],
  };
  const rr = await Promise.allSettled([
    runCommand(db, payload, admin),
    runCommand(db, { ...payload, requestId: crypto.randomUUID() }, admin),
  ]);
  assert.equal(rr.filter((v) => v.status === 'fulfilled').length, 1);
  const winner = rr.find((v) => v.status === 'fulfilled').value;
  assert.deepEqual(await runCommand(db, payload, admin), winner);
  assert.equal(stockOf(await state(), pid).qty, 0);
});
test('Sửa mã trùng bị từ chối. Nhân viên bán hàng không thể tự nhập hàng', async (t) => {
  const { cmd } = await setup(t);
  await assert.rejects(cmd('product', { sku: 'TEST-100', name: 'Trùng' }), /tồn tại/);
  await assert.rejects(
    cmd('document', { kind: 'purchase' }, { id: 'nv', name: 'NV', role: 'sales' }),
    /quyền/,
  );
});
test('Phân quyền API, phiên đăng nhập, khóa nhân viên và tên người lập từ máy chủ', async (t) => {
  const { db } = await setup(t);
  const fetchApi = async (path, data, cookie = '') => {
    const r = await api(
      new Request('http://localhost/api/' + path, {
        method: data ? 'POST' : 'GET',
        headers: { 'content-type': 'application/json', cookie },
        body: data ? JSON.stringify(data) : undefined,
      }),
      db,
      'local',
    );
    return {
      status: r.status,
      json: await r.json(),
      cookie: r.headers.get('set-cookie')?.split(';')[0] || '',
    };
  };
  assert.equal((await fetchApi('state')).json.actor.mode, 'demo');
  const owner = await fetchApi('bootstrap', {
    email: 'admin@example.test',
    name: 'Chủ cửa hàng',
    password: 'sample-password-admin',
  });
  assert.equal(owner.status, 200);
  assert.equal((await fetchApi('state')).status, 401);
  const u = {
    email: 'sales@example.test',
    name: 'Bán hàng',
    role: 'sales',
    active: true,
    password: 'sample-password-sales',
  };
  const create = await fetchApi('staff', u, owner.cookie);
  assert.equal(create.status, 200);
  const login = await fetchApi('login', { email: u.email, password: u.password });
  assert.equal(login.status, 200);
  const snapshot = await fetchApi('state', null, login.cookie);
  assert.equal(snapshot.json.actor.role, 'sales');
  assert.ok(snapshot.json.documents.every((d) => ['sale', 'return'].includes(d.kind)));
  assert.ok(snapshot.json.products.every((p) => p.cost === 0));
  assert.equal((await fetchApi('staff', null, login.cookie)).status, 403);
  const bad = await fetchApi(
    'commands',
    { action: 'warehouse', name: 'Kho lạ', requestId: crypto.randomUUID() },
    login.cookie,
  );
  assert.equal(bad.status, 403);
  assert.equal(
    (await fetchApi('staff', { ...u, id: create.json.id, active: false }, owner.cookie)).status,
    200,
  );
  assert.equal((await fetchApi('state', null, login.cookie)).status, 401);
});
test('Máy chủ trực tuyến không cấp quyền chỉ dựa vào thông tin danh tính trong header', async (t) => {
  const { db } = await setup(t);
  const get = (email) =>
    api(
      new Request('https://example.test/api/state', {
        headers: email
          ? { 'oai-authenticated-user-id': email, 'oai-authenticated-user-email': email }
          : {},
      }),
      db,
      'hosted',
    );
  assert.equal((await get(null)).status, 401);
  assert.equal((await get('owner@example.test')).status, 401);
  db.prepare("INSERT INTO staff VALUES('staff-owner','owner@example.test','Chủ cửa hàng','admin','',1)").run();
  assert.equal((await get('owner@example.test')).status, 401);
  assert.equal((await get('other@example.test')).status, 401);
});

test('Trả từng phần cấn nợ trước, hoàn phần dư và phân bổ chính xác chiết khấu lẻ', async (t) => {
  const { cmd, pid, buy, sell, state } = await setup(t);
  await buy(3, 101);
  const sale = await sell(3, 300, { discount: 1 });
  const ret = (qty) =>
    cmd('return', {
      id: sale.id,
      note: 'Trả theo từng lần',
      items: [{ product: pid, qty }],
      method: 'bank',
    });
  const r1 = await ret(1);
  let s = await state(),
    doc = s.documents.find((d) => d.id === sale.id);
  assert.equal(outstanding(s, doc), 59);
  assert.equal(paidFor(s, r1.id), 0);
  const r2 = await ret(1);
  s = await state();
  assert.equal(outstanding(s, doc), 0);
  assert.equal(paidFor(s, r2.id), -121);
  await assert.rejects(ret(2), /Số lượng trả/);
  const r3 = await ret(1);
  s = await state();
  assert.equal(paidFor(s, r3.id), -179);
  const credits = s.documents.filter((d) => d.source === sale.id);
  assert.equal(
    credits.reduce((a, d) => a + d.total, 0),
    539,
  );
  assert.equal(
    credits.reduce((a, d) => a + d.discount, 0),
    1,
  );
  assert.deepEqual(stockOf(s, pid, 'wh-hn'), { qty: 3, value: 303 });
});
test('Sửa nháp thay dòng hàng, phát hiện bản cũ, ghi sổ đúng số đã sửa', async (t) => {
  const { cmd, pid, buy, sell, state } = await setup(t);
  await buy(8, 100);
  const draft = await sell(2, 0, { draft: true });
  const before = await state(),
    doc = before.documents.find((d) => d.id === draft.id);
  const mutation = {
    id: doc.id,
    version: doc.createdAt,
    kind: 'sale',
    warehouse: 'wh-hn',
    partner: 'customer0',
    draft: true,
    items: [{ product: 'food-1', qty: 1, price: 90000 }],
  };
  await cmd('editDraft', mutation);
  let s = await state();
  assert.equal(s.lines.filter((l) => l.document === doc.id).length, 1);
  assert.equal(s.lines.find((l) => l.document === doc.id).product, 'food-1');
  assert.equal(stockOf(s, pid, 'wh-hn').qty, 8);
  await assert.rejects(cmd('editDraft', mutation), /đã thay đổi/);
  await cmd('post', { id: doc.id, paid: 90000, method: 'bank' });
  s = await state();
  assert.equal(s.documents.find((d) => d.id === doc.id).total, 90000);
  assert.equal(stockOf(s, 'food-1', 'wh-hn').qty, 6);
});
test('Cửa hàng trống khởi tạo một kho làm việc và giữ nguyên dữ liệu sau lần mở tiếp theo', async (t) => {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  await initialize(db, false);
  let s = await loadState(db);
  assert.equal(s.documents.length, 0);
  assert.equal(s.products.length, 0);
  assert.equal(s.warehouses.length, 1);
  await initialize(db, true);
  s = await loadState(db);
  assert.equal(s.products.length, 0);
});

test('Nâng cấp danh mục cũ giữ nguyên SKU đã có và chỉ ghi tồn mẫu một lần', async (t) => {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  await initialize(db, false);
  db.prepare('UPDATE settings SET seeded=2 WHERE id=1').run();
  await runCommand(db, { action: 'product', requestId: crypto.randomUUID(), sku: 'THAN-BO',
    name: 'Thăn bò của cửa hàng', category: 'Bò', unit: 'kg', cost: 200000,
    price: 250000, minimum: 2 }, admin);
  const catalog = async () => (await api(new Request('http://shop/api/shop'), db, 'local')).json();
  const first = await catalog();
  assert.equal(first.products.length, 21);
  assert.equal(first.products.find(p=>p.sku==='BO-HAM-DAU').available,0);
  assert.equal(first.products.find(p=>p.sku==='NAC-VAI-HEO').photo,'/food/nac-vai-heo.webp');
  assert.equal(first.products.find(p=>p.sku==='HEO-HOP').available,0);
  const beef = first.products.find((p) => p.sku === 'THAN-BO');
  assert.equal(beef.price, 250000);
  assert.equal(beef.available, 0);
  const squid = first.products.find((p) => p.sku === 'MUC-ONG');
  assert.equal(squid.available, 12);
  await runCommand(db, { action: 'online', requestId: crypto.randomUUID(), name: 'Khách mẫu',
    phone: '0900000000', address: 'Địa chỉ giao thử',
    items: [{product: squid.id, qty: 2, price: squid.price}] }, {id: 'shop', role: 'shop', name: 'Gian hàng'});
  await initialize(db);
  const next = await catalog();
  assert.equal(next.products.length, 21);
  assert.equal(next.products.find((p) => p.id === squid.id).available, 10);
  assert.equal((await loadState(db)).documents.length, 2);
});

test('Đăng ký, phân quyền, tự đối soát tiền vào, chi ví và hoàn ví nguyên tử', async t => {
  const {db} = await setup(t);
  const {hashPassword}=await import('../core/auth.mjs');
  const {saveBank,reconcile}=await import('../core/bank.mjs');
  const config={email:'owner@example.test',hash:await hashPassword('test-pin',undefined,1),key:'ab'.repeat(32)};
  const request=async(path,body,cookie='',email='member@example.test')=>{
    const headers={'oai-authenticated-user-id':'test:'+email,'oai-authenticated-user-email':email,cookie};
    if(body) headers['content-type']='application/json';
    const r=await api(new Request('https://shop.test/api/'+path,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined}),db,'hosted',JSON.stringify(config));
    return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};
  };
  const credentials={username:'freshuser',name:'Khách thử',password:'mat-khau-kiem-thu'};
  const signup=await request('member/register',{...credentials,role:'admin'});
  assert.equal(signup.status,200);
  const member=signup.cookie;
  assert.equal((await request('state',null,member)).status,403);
  assert.equal((await request('member/register',credentials)).status,409);
  assert.equal((await request('member/login',{...credentials,password:'sai'})).status,401);
  assert.equal((await request('admin/login',{username:'vinhdo0201',password:'test-pin'})).status,401);
  const owner=await request('admin/login',{email:'owner@example.test',password:'test-pin'});
  assert.equal(owner.status,200);
  assert.equal((await request('state',null,owner.cookie)).data.actor.role,'admin');
  const provider=(transactions)=>async()=>Response.json({status:'success',data:transactions});
  await saveBank(db,config,{bank:'ACB',account:'0012345',token:'isolated-test-token'},provider([{account_number:'0012345',bank_short_name:'ACB'}]));
  const deposit={amount:100000,requestId:crypto.randomUUID()};
  assert.equal((await request('member/topup',deposit,member)).status,201);
  await request('member/topup',deposit,member);
  const before=(await request('member/wallet',null,member)).data;
  assert.equal(before.balance,0);assert.equal(before.topups.length,1);
  const {id}= (await request('member',null,member)).data.member;
  const tx={id:'bank-record-1',account_number:'0012345',bank_brand_name:'ACB',transfer_type:'in',amount_in:100000,amount_out:0,transaction_content:before.topups[0].code};
  for(const invalid of [{amount_in:1},{account_number:'999'},{transfer_type:'out'},{transaction_content:'khong-khop'}]){
    db.prepare('DELETE FROM walletChecks').run();
    await reconcile(db,config,id,provider([{...tx,...invalid}]));
    assert.equal((await request('member/wallet',null,member)).data.balance,0);
  }
  db.prepare('DELETE FROM walletChecks').run();
  await reconcile(db,config,id,provider([tx]));await reconcile(db,config,id,provider([tx]));
  assert.equal((await request('member/wallet',null,member)).data.balance,100000);
  const food=(await request('shop')).data.products.find(p=>p.sku==='DAU-HU');
  const order={payment:'wallet',name:'Khách',phone:'0900000000',address:'Địa chỉ thử',requestId:crypto.randomUUID(),items:[{product:food.id,qty:8,price:food.price}]};
  assert.equal((await request('shop/orders',order,member)).status,409);
  assert.equal((await request('member/wallet',null,member)).data.orders.length,0);
  order.items[0].qty=2;
  const placed=await request('shop/orders',order,member);assert.equal(placed.status,201);
  await request('shop/orders',order,member);
  assert.equal((await request('member/wallet',null,member)).data.balance,72000);
  const step={action:'fulfill',id:placed.data.id,status:'cancelled',requestId:crypto.randomUUID()};
  assert.equal((await request('commands',step,owner.cookie,'owner@example.test')).status,200);
  await request('commands',step,owner.cookie,'owner@example.test');
  assert.equal((await request('member/wallet',null,member)).data.balance,100000);
  order.requestId=crypto.randomUUID();
  const another=await request('shop/orders',order,member);
  for (const status of ['confirmed','completed']) assert.equal((await request('commands',{...step,id:another.data.id,status,requestId:crypto.randomUUID()},owner.cookie,'owner@example.test')).status,200);
  assert.equal((await request('member/wallet',null,member)).data.balance,72000);
  assert.equal((await loadState(db)).payments.filter(p=>p.method==='wallet').length,1);
  await request('member/logout',{},member);
  assert.equal((await request('member/wallet',null,member)).status,401);
  assert.equal((await request('member/login',credentials)).status,200);
});

test('Cả COD và ví yêu cầu phiên cửa hàng, khóa tài khoản thu hồi phiên và quản trị tra được đơn',async t=>{
  const {db}=await setup(t);
  const {digest,hashPassword}=await import('../core/auth.mjs');
  const owner='owner@example.test', pass='local-fixture-only';
  const profile=JSON.stringify({owner:await digest(owner),verifier:await hashPassword(pass)});
  async function send(path,body,cookie='',email='guest@example.test') {
    const res=await api(new Request('https://shop.test/api/'+path,{method:body?'POST':'GET',headers:{
      'content-type':'application/json',cookie,...(email?{'oai-authenticated-user-id':email,'oai-authenticated-user-email':email}:{})
    },body:body?JSON.stringify(body):undefined}),db,'hosted',undefined,profile);
    return {status:res.status,data:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
  }
  const food=(await send('shop')).data.products.find(p=>p.sku==='DAU-HU');
  const order={name:'Khách',phone:'0900000000',address:'Địa chỉ thử',items:[{product:food.id,qty:1,price:food.price}],requestId:crypto.randomUUID()};
  for(const payment of ['cod','wallet',undefined]) assert.equal((await send('shop/orders',{...order,payment,member:'forged'})).status,401);
  assert.equal((await loadState(db)).webOrders.length,0);
  const login={username:'test.customer',name:'Khách',password:pass};
  const signup=await send('member/register',login);
  assert.equal(signup.status,200);
  await send('member/logout',{},signup.cookie);
  assert.equal((await send('shop/orders',order,signup.cookie)).status,401);
  const user=(await send('member/login',login)).cookie;
  const placed=await send('shop/orders',order,user);
  assert.equal(placed.status,201);
  assert.equal((await send('shop/orders/'+placed.data.id)).status,404);
  assert.equal((await send('admin/customers',null,user)).status,403);
  assert.equal((await send('member/register',{...login,username:'admin'})).status,409);
  assert.equal((await send('admin/login',{username:'admin',password:pass})).status,401);
  assert.equal((await send('admin/login',{email:'wrong@example.test',password:pass},'',null)).status,401);
  assert.equal((await send('admin/login',{email:owner,password:'wrong-password'},'',null)).status,401);
  const adminLogin=await send('admin/login',{email:owner,password:pass},'',null);
  assert.equal(adminLogin.status,200);
  const admin=adminLogin.cookie;
  const actor=(await send('state',null,admin,null)).data.actor;
  assert.equal(actor.role,'admin'); assert.equal(actor.username,'admin');
  const records=(await send('admin/customers',null,admin,owner)).data.rows;
  assert.equal(records.length,1);assert.equal(records[0].orderCount,1);
  const id=records[0].id;
  assert.equal((await send('admin/customers/orders/'+id,null,admin,owner)).data.rows[0].id,placed.data.id);
  assert.equal((await send('admin/customers/lock',{id,locked:true},admin,owner)).status,200);
  assert.equal((await send('member/login',login)).status,403);
  assert.equal((await send('shop/orders',{...order,requestId:crypto.randomUUID()},user)).status,401);
  assert.equal((await send('admin/customers/lock',{id,locked:false},admin,owner)).status,200);
  assert.equal((await send('member/login',login)).status,200);
  await send('member/logout',{},admin,null);
  assert.equal((await send('state',null,admin,null)).status,401);
});

test('Sản phẩm có ảnh và giá hiện công khai, chỉnh sửa giữ ảnh và ngừng bán gỡ khỏi sitemap', async (t) => {
  const {shopPage} = await import('../core/shop-pages.mjs');
  const {db, cmd} = await setup(t);
  const input = {sku:'DAU-ANH',name:'Dâu có ảnh',unit:'hộp',category:'Trái cây',cost:20000,price:45000,minimum:0};
  const jpeg = '/9j/4AAQSkZJRgABAQEASABIAAD/2Q==';
  const {id} = await cmd('product', {...input,photoJpeg:jpeg});
  const request = path => new Request('https://shop.example' + path);
  const catalog = async () => (await (await api(request('/api/shop'),db,'hosted')).json()).products;
  const item = (await catalog()).find(p => p.id === id);
  assert.equal(item.price,45000);
  const image = await api(request(item.photo), db, 'hosted');
  assert.equal(image.headers.get('Content-Type'),'image/jpeg');
  assert.equal(Buffer.from(await image.arrayBuffer()).toString('base64'),jpeg);
  assert.match(await (await shopPage(request('/sitemap.xml'),db)).text(),new RegExp(id));
  const html = await (await shopPage(request('/thuc-pham/'+id),db)).text();
  assert.ok(html.includes(input.name) && html.includes(item.photo));
  await cmd('product', {...input,id,price:38000});
  const edited = (await catalog()).find(p=>p.id===id);
  assert.equal(edited.photo,item.photo);
  assert.equal(edited.price,38000);
  await assert.rejects(cmd('product',{...input,id,photoJpeg:'invalid'}));
  await cmd('product',{...input,id,active:false});
  assert.ok(!(await catalog()).some(p=>p.id===id));
  assert.equal((await api(request(item.photo),db,'hosted')).status,404);
  assert.equal((await shopPage(request('/thuc-pham/'+id),db)).status,404);
  assert.ok(!(await (await shopPage(request('/sitemap.xml'),db)).text()).includes(id));
});

test('Đăng nhập khách bằng tên hoặc số điện thoại, tách biệt đăng nhập quản trị', async t => {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  const password = 'kiem-thu-dang-nhap';
  const post = (path, body, cookie = '') => api(new Request('https://shop.example/api/' + path, {
    method:'POST', headers:{'content-type':'application/json',cookie}, body:JSON.stringify(body)
  }), db, 'hosted');
  const account = {name:'Khách thử',username:'khachhang',phone:'0931 234 567',password};
  const login = username => post('member/login', {username,password});
  assert.equal((await post('member/register',account)).status,200);
  for (const key of ['khachhang','0931234567','+84 931 234 567']) assert.equal((await login(key)).status,200);
  assert.equal((await post('admin/login',{username:account.username,password})).status,401);
  assert.equal((await login('admin')).status,401);
  assert.equal((await post('member/register',{...account,username:'trungso',phone:'+84931234567'})).status,409);
  assert.equal((await login('trungso')).status,401);
  assert.equal((await post('member/register',{...account,username:'sosai',phone:'abc'})).status,400);
  const first = await post('member/register',{...account,username:'khachcu',phone:''});
  assert.equal(first.status,200);
  const cookie = first.headers.get('set-cookie').split(';')[0];
  assert.equal((await post('member/phone',{phone:'0931234567'},cookie)).status,409);
  assert.equal((await post('member/phone',{phone:'0901123456'},cookie)).status,200);
  assert.equal((await login('0901123456')).status,200);
  const alias = await post('member/login',{username:'+84901123456',password:'khong-dung'});
  assert.equal(alias.status,401);
});

test('Quản trị trực tuyến dùng email/mật khẩu, không phụ thuộc header và nhân viên bị giới hạn quyền', async t => {
  const {db}=await setup(t);
  const {digest,hashPassword}=await import('../core/auth.mjs');
  const email='manager@example.test', password='demo2026';
  const profile=JSON.stringify({owner:await digest(email),verifier:await hashPassword(password,undefined,8)});
  async function send(path, body, cookie='', headers={}) {
    const r=await api(new Request('https://shop.test/api/'+path,{method:body?'POST':'GET',headers:{'content-type':'application/json',cookie,...headers},body:body?JSON.stringify(body):undefined}),db,'hosted',undefined,profile);
    return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]||''};
  }
  assert.equal((await send('state')).status,401);
  assert.equal((await send('state',null,'',{'oai-authenticated-user-id':'fixture','oai-authenticated-user-email':email})).status,401);
  assert.equal((await send('admin/login',{email,password:'incorrect'})).status,401);
  const login=await send('login',{email,password});
  assert.equal(login.status,200);
  assert.equal((await send('state',null,login.cookie)).data.actor.role,'admin');
  assert.equal((await send('admin/display')).status,401);
  assert.equal((await send('admin/display',null,login.cookie)).status,200);
  const staff={email:'sales@example.test',name:'Nhân viên thử',role:'sales',active:true,password:'staff-fixture-2026'};
  assert.equal((await send('staff',staff,login.cookie)).status,200);
  assert.equal((await send('staff',{...staff,email:'other@example.test',role:'admin'},login.cookie)).status,400);
  const employee=await send('login',{email:staff.email,password:staff.password});
  assert.equal(employee.status,200);
  assert.equal((await send('state',null,employee.cookie)).data.actor.role,'sales');
  assert.equal((await send('staff',null,employee.cookie)).status,403);
  assert.equal((await send('admin/display',null,employee.cookie)).status,403);
  assert.equal((await send('admin/display',{},employee.cookie)).status,403);
  await send('logout',{},employee.cookie);
  assert.equal((await send('state',null,employee.cookie)).status,401);
  const activeEmployee=await send('login',{email:staff.email,password:staff.password});
  const newOwner=await send('login',{email,password},activeEmployee.cookie);
  assert.equal((await send('state',null,activeEmployee.cookie)).status,401);
  assert.equal((await send('state',null,newOwner.cookie)).data.actor.role,'admin');
  const switched=await send('login',{email:staff.email,password:staff.password},newOwner.cookie);
  assert.equal((await send('state',null,newOwner.cookie)).status,401);
  assert.equal((await send('state',null,switched.cookie)).data.actor.role,'sales');
  await send('member/logout',{},login.cookie);
  assert.equal((await send('state',null,login.cookie)).status,401);
});

test('Ví phân biệt ba trạng thái nạp và chỉ hiện hướng dẫn chuyển tiền cho yêu cầu đang chờ', async () => {
  const {walletMarkup} = await import('../public/ui/member.js');
  for (const [status, label] of [['pending','Chờ tiền vào'], ['approved','Đã cộng ví'], ['rejected','Đã từ chối']]) {
    const html = walletMarkup({name:'Khách thử',hasPhone:true}, {
      balance:0, entries:[], bank:null, topups:[{id:'fixture',code:'KTPTEST',amount:50000,status}],
    });
    assert.ok(html.includes(label));
    assert.equal(html.includes('Hướng dẫn chuyển khoản'),status === 'pending');
  }
});

test('Gà nguyên con hiển thị đúng giá, ảnh và chỉ bán khi có tồn kho', async t => {
  const {db} = await setup(t);
  await initialize(db);
  const catalog = await (await api(new Request('https://shop.test/api/shop'), db, 'local')).json();
  const matches = catalog.products.filter(p => p.sku === 'GA-LUOC-NGUYEN-CON');
  assert.equal(matches.length, 1);
  const [p] = matches;
  assert.deepEqual([p.name,p.unit,p.price,p.available,p.photo],
    ['Gà luộc nguyên con xé ăn','con',250000,0,'/food/ga-luoc-nguyen-con.webp']);
});

test('Địa chỉ quản trị được kiểm quyền, ghi nhật ký và hiển thị an toàn ngoài gian hàng', async t => {
  const {db} = await setup(t);
  const {saveStoreAddress} = await import('../core/store-profile.mjs');
  const {shopPage} = await import('../core/shop-pages.mjs');
  const catalog = async () => (await api(new Request('https://shop.test/api/shop'), db, 'local')).json();
  assert.equal((await catalog()).storeAddress, '');
  for (const actor of [{role:'sales'}, {role:'admin',mode:'demo'}])
    await assert.rejects(saveStoreAddress(db, actor, 'Địa chỉ mới'), e => e.status === 403);
  await assert.rejects(saveStoreAddress(db, admin, null));
  await saveStoreAddress(db, admin, ' 12 <A> ');
  await saveStoreAddress(db, admin, '12 <A>');
  assert.equal((await catalog()).storeAddress, '12 <A>');
  const html = await (await shopPage(new Request('https://shop.test/thuc-pham'), db)).text();
  assert.match(html, /12 &lt;A&gt;/);
  assert.equal((await loadState(db)).audit.filter(a => a.action === 'Cập nhật địa chỉ cửa hàng').length, 1);
  await saveStoreAddress(db, admin, '   ');
  assert.equal((await catalog()).storeAddress, '');
  assert.doesNotMatch(await (await shopPage(new Request('https://shop.test/thuc-pham'), db)).text(), /<address>/);
});

test('Trưng bày giữ thứ tự, kiểm lịch, chống ghi đè và chỉ hiện sản phẩm đang bán', async t => {
  const { db, pid } = await setup(t);
  const { readDisplay, saveDisplay, publicDisplay } = await import('../core/shop-display.mjs');
  const defaults = await readDisplay(db);
  const id2 = db.prepare('SELECT id FROM products WHERE active=1 AND id<>? LIMIT 1').bind(pid).first().id;
  const input = { ...defaults, featured:[id2,pid], enabled:true, notice:'Thông báo thử', startsOn:'2026-12-10', endsOn:'2026-12-12' };
  const update = await saveDisplay(db,admin,input);
  assert.equal(update.revision,1);
  assert.deepEqual(await readDisplay(db),update);
  assert.equal((await saveDisplay(db,admin,input)).revision,1);
  await assert.rejects(saveDisplay(db,admin,{...input,notice:'Ghi đè'}),{status:409});
  await assert.rejects(saveDisplay(db,admin,{...update,endsOn:'2026-02-30'}),{status:400});
  await assert.rejects(saveDisplay(db,admin,{...update,featured:[pid,pid]}),{status:400});
  await assert.rejects(saveDisplay(db,admin,{...update,featured:['mat-hang-khong-ton-tai']}),{status:409});
  for (const day of ['2026-12-10','2026-12-11','2026-12-12'])
    assert.deepEqual(publicDisplay(update,[{id:pid}],day),{notice:input.notice,featured:[pid]});
  assert.equal(publicDisplay(update,[],'2026-12-13').notice,'');
  assert.equal(publicDisplay(update,[],'2026-12-09').notice,'');
  const results = await Promise.allSettled(['Mới A','Mới B'].map(notice=>saveDisplay(db,admin,{...update,notice})));
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit WHERE action='Cập nhật trưng bày'").first().n,2);
  db.prepare('UPDATE products SET active=0 WHERE id=?').bind(id2).run();
  const catalog = await (await api(new Request('https://shop.test/api/shop'),db,'local')).json();
  assert.deepEqual(catalog.display.featured,[pid]);
  assert.equal(catalog.products[0].id,pid);
  assert.equal('revision' in catalog.display,false);
});

test('Nâng cấp xóa địa chỉ cũ đã lưu một lần, bảo toàn địa chỉ khác', async t => {
  const { db } = await setup(t);
  for (const [saved,expected] of [['66b Nguyễn Sỹ Sách',''],['Địa chỉ mới','Địa chỉ mới']]) {
    db.prepare('INSERT OR REPLACE INTO storeProfile(id,address) VALUES(1,?)').bind(saved).run();
    db.prepare('UPDATE settings SET seeded=7 WHERE id=1').run();
    await initialize(db);
    assert.equal(db.prepare('SELECT address FROM storeProfile WHERE id=1').first().address,expected);
  }
});

test('Đề xuất nhập tính đơn giữ hàng theo kho và bỏ đơn đã hủy', async () => {
  const { S } = await import('../public/ui/kit.js');
  const { replenishmentRows } = await import('../public/ui/operations-admin.js');
  const old = {data:S.data,warehouse:S.warehouse,q:S.q};
  try {
    S.data={products:[{id:'p',active:1,sku:'RAU',name:'Rau',unit:'bó',minimum:8}],movements:[
      {product:'p',warehouse:'a',qty:7},{product:'p',warehouse:'b',qty:9}],
      webOrders:[{id:'one',warehouse:'a',status:'pending'},{id:'two',warehouse:'a',status:'cancelled'}],
      webItems:[{webOrder:'one',product:'p',qty:4},{webOrder:'two',product:'p',qty:100}]};
    S.q=''; S.warehouse='a';
    assert.deepEqual(replenishmentRows(),[['RAU','Rau','bó',7,4,3,8,5]]);
    S.q='không tồn tại'; assert.deepEqual(replenishmentRows(),[]);
    S.q=''; S.warehouse=''; assert.deepEqual(replenishmentRows(),[]);
  } finally { Object.assign(S,old); }
});

test('Tên miền của danh mục, sitemap và robots đi theo địa chỉ đang chạy', async t => {
  const { db } = await setup(t);
  const { shopPage } = await import('../core/shop-pages.mjs');
  for (const origin of ['https://cuahang.example','http://localhost:3000']) {
    const read = async path => (await shopPage(new Request(origin+path),db)).text();
    assert.ok((await read('/robots.txt')).includes('Sitemap: '+origin+'/sitemap.xml'));
    assert.ok((await read('/sitemap.xml')).includes('<loc>'+origin+'/thuc-pham</loc>'));
    assert.ok((await read('/thuc-pham')).includes('rel="canonical" href="'+origin+'/thuc-pham"'));
  }
});

async function pagesFixture(t) {
  const {db}=await setup(t);
  const {digest,hashPassword}=await import('../core/auth.mjs');
  const {serveShop,pagesOrigin}=await import('../core/pages-api.mjs');
  const account={email:'chucuahang@example.test',password:crypto.randomUUID().slice(0,8)};
  const profile=JSON.stringify({owner:await digest(account.email),verifier:await hashPassword(account.password,undefined,8)});
  async function send(path, data, session, extras={}, method=data?'POST':'GET') {
    const headers={origin:pagesOrigin,...(data?{'content-type':'application/json'}:{}),
      ...(session?{'X-Shop-Session':session}:{}), ...extras};
    const res=await serveShop(new Request('https://service.test/api/'+path,{
      method,headers,body:data?JSON.stringify(data):undefined
    }),db,'hosted',undefined,profile);
    if (headers.origin===pagesOrigin) {
      assert.equal(res.headers.get('access-control-allow-origin'),pagesOrigin);
      assert.equal(res.headers.has('set-cookie'),false);
    }
    return {status:res.status,headers:res.headers,body:res.headers.get('content-type')?.includes('json')?await res.json():null};
  }
  return {send,db,account};
}

test('Pages chỉ chấp nhận đúng nguồn, không nhận cookie có sẵn',async t=>{
  const {send,account}=await pagesFixture(t);
  const pre=await send('login',null,null,{'access-control-request-method':'POST'},'OPTIONS');
  assert.equal(pre.status,204);
  assert.match(pre.headers.get('access-control-allow-headers'),/X-Shop-Session/i);
  const wrong={origin:'https://other.example.test'};
  assert.equal((await send('login',null,null,wrong,'OPTIONS')).status,403);
  assert.equal((await send('login',account,null,wrong)).status,403);
  const {session}=(await send('login',account)).body;
  assert.equal((await send('state',null,null,{cookie:'ktp_member_v2='+session.split('.')[1]})).status,401);
  assert.equal((await send('state',null,session,wrong)).status,403);
});

test('Pages không có cookie vẫn mở được mọi mục quản trị, hết phiên khi đăng xuất',async t=>{
  const {send,account}=await pagesFixture(t);
  assert.equal((await send('state')).status,401);
  assert.equal((await send('login',{...account,password:'sai'})).status,401);
  const {session}=(await send('login',account)).body;
  assert.match(session,/^member\./);
  for (const path of ['state','staff','admin/customers','admin/display','member','bank/topups','member/wallet','shop'])
    assert.equal((await send(path,null,session)).status,200,path);
  assert.equal((await send('state',null,session)).body.actor.role,'admin');
  assert.equal((await send('admin/store-address',{address:'Kho thử'},session)).status,200);
  assert.equal((await send('shop')).body.storeAddress,'Kho thử');
  assert.equal((await send('member/logout',{},session)).status,200);
  assert.equal((await send('state',null,session)).status,401);
});

test('Pages tách phiên nhân viên, kiểm tra quyền và thu hồi phiên quá hạn',async t=>{
  const {send,account,db}=await pagesFixture(t);
  const adminSession=(await send('login',account)).body.session;
  const staff={email:'kho@example.test',password:crypto.randomUUID(),role:'stock',name:'Kho',active:true};
  assert.equal((await send('staff',staff,adminSession)).status,200);
  const {session}=(await send('login',staff,adminSession)).body;
  assert.match(session,/^staff\./);
  assert.equal((await send('state',null,adminSession)).status,401);
  assert.equal((await send('state',null,session)).body.actor.role,'stock');
  assert.equal((await send('bank/topups',null,session)).status,403);
  assert.equal((await send('admin/display',null,session)).status,403);
  assert.equal((await send('logout',{},session)).status,200);
  assert.equal((await send('state',null,session)).status,401);
  const next=(await send('login',account)).body.session;
  db.prepare('UPDATE memberSessions SET expires=0').run();
  assert.equal((await send('state',null,next)).status,401);
});

test('Pages hỗ trợ khách đăng ký, mở ví, đặt COD, theo dõi đơn và đăng nhập bằng số điện thoại',async t=>{
  const {send,account}=await pagesFixture(t);
  const customer={name:'Khách thử',username:'trangtest',phone:'0900000111',password:crypto.randomUUID()};
  const {session}=(await send('member/register',customer)).body;
  assert.equal((await send('member',null,session)).body.member.role,'customer');
  assert.equal((await send('state',null,session)).status,403);
  const p=(await send('shop')).body.products.find(p=>p.available>0);
  const order={name:customer.name,phone:customer.phone,address:'Địa chỉ thử nghiệm',payment:'cod',
    requestId:crypto.randomUUID(),items:[{product:p.id,price:p.price,qty:1}]};
  const placed=await send('shop/orders',order,session);
  assert.equal(placed.status,201);
  const id=placed.body.id;
  assert.equal((await send('shop/orders/'+id,null,session)).body.status,'pending');
  assert.equal((await send('member/wallet',null,session)).body.orders.length,1);
  assert.equal((await send('member/logout',{},session)).status,200);
  assert.equal((await send('member/wallet',null,session)).status,401);
  const again=(await send('member/login',{username:customer.phone,password:customer.password})).body.session;
  const manager=(await send('login',account)).body.session;
  const rows=(await send('admin/customers',null,manager)).body.rows;
  const user=rows.find(u=>u.username===customer.username);
  assert.equal((await send('admin/customers/orders/'+user.id,null,manager)).body.rows[0].id,id);
  assert.equal((await send('admin/customers/lock',{id:user.id,locked:true},manager)).status,200);
  assert.equal((await send('member',null,again)).body.member,null);
});

test('Phiên Pages qua POST không dùng cookie, không phụ thuộc yêu cầu OPTIONS', async t=>{
  const {account,db}=await pagesFixture(t);
  const {pagesRequest,pagesOrigin}=await import('../core/pages-api.mjs');
  const {hashPassword,digest}=await import('../core/auth.mjs');
  const profile=JSON.stringify({owner:await digest(account.email),verifier:await hashPassword(account.password,undefined,8)});
  const send=async (path,data,session,origin=pagesOrigin)=>{
    const r=await pagesRequest(new Request('https://shop.test/api/pages',{
      method:'POST',headers:{origin},body:JSON.stringify({path,data,session})}),db,'hosted',undefined,profile);
    assert.equal(r.headers.get('access-control-allow-origin'),pagesOrigin);
    assert.equal(r.headers.has('set-cookie'),false);
    return {status:r.status,...await r.json()};
  };
  assert.equal((await send('login',account,null,'https://other.example.test')).status,403);
  assert.ok((await send('shop')).products.length>0);
  const {session}=await send('login',account);
  assert.equal((await send('state',null,session)).status,400);
  assert.equal((await send('state',undefined,session)).actor.role,'admin');
  assert.equal((await send('member/logout',{},session)).status,200);
  assert.equal((await send('state',undefined,session)).status,401);
});

test('Kho và đối tác mới, lọc theo kho, nhập và trả công nợ nhà cung cấp', async t=>{
  const {cmd,pid,state}=await setup(t);
  const wh=await cmd('warehouse',{name:'Kho QA',address:'Địa chỉ thử'});
  const sup=await cmd('partner',{name:'Đối tác thử',kind:'supplier',phone:'0123456789'});
  const customer=await cmd('partner',{name:'Khách thử',kind:'customer'});
  await cmd('partner',{id:customer.id,name:'Khách đã sửa',active:false});
  await cmd('warehouse',{id:wh.id,name:'Kho mới'});
  const receipt=await cmd('document',{kind:'purchase',warehouse:wh.id,partner:sup.id,paid:0,
    items:[{product:pid,price:100,qty:10}]});
  await cmd('payment',{id:receipt.id,amount:1000,method:'cash'});
  const s=await state();
  assert.equal(s.partners.find(p=>p.id===customer.id).active,0);
  assert.equal(s.warehouses.find(w=>w.id===wh.id).name,'Kho mới');
  assert.equal(outstanding(s,s.documents.find(d=>d.id===receipt.id)),0);
  assert.equal(stockOf(s,pid,wh.id).qty,10);
  assert.equal(stockOf(s,pid,'wh-hn').qty,0);
});

test('Hiển thị 14 mục quản trị, báo cáo và xuất CSV từ dữ liệu riêng',async t=>{
  const {send,account}=await pagesFixture(t);
  const {session}=(await send('login',account)).body;
  const {S,nav}=await import('../public/ui/kit.js');
  const {dashboard}=await import('../public/ui/dashboard.js');
  const {displayView}=await import('../public/ui/merch-admin.js');
  const {operationsView,exportOperations}=await import('../public/ui/operations-admin.js');
  const {onlineView}=await import('../public/ui/online.js');
  const {customersView}=await import('../public/ui/customers.js');
  const {bankView}=await import('../public/ui/bank.js');
  const v=await import('../public/ui/views.js');
  const render={overview:dashboard,display:displayView,activity:operationsView,replenish:operationsView,
    online:onlineView,customers:customersView,wallet:bankView,sales:v.documentsView,purchases:v.documentsView,
    stock:v.stockView,products:v.productsView,partners:v.partnersView,reports:v.reportsView,settings:v.settingsView};
  const read=async path=>(await send(path,null,session)).body;
  Object.assign(S,{data:await read('state'),staff:(await read('staff')).rows,customerAccounts:(await read('admin/customers')).rows,
    bankData:await read('bank/topups'),shopDisplay:await read('admin/display')});
  for (const [key] of nav) {
    S.page=key;
    const html=render[key]();
    assert.match(html,/<h1/,key);
    assert.doesNotMatch(html,/\bNaN\b|\[object Object\]/,key);
  }
  assert.equal(nav.length,14);
  const blobs=[];
  t.mock.method(URL,'createObjectURL',blob=>{blobs.push(blob);return 'blob:csv-test';});
  const old=globalThis.document;
  try {
    globalThis.document={createElement:()=>({click(){assert.match(this.download,/\.csv$/)}})};
    for (const page of ['sales','purchases','products','reports','stock','activity','replenish']) {
      S.page=page;
      if (['activity','replenish'].includes(page)) exportOperations(); else v.exportCurrent();
    }
    S.page='stock';S.stockTab='ledger';v.exportCurrent();
    S.stockTab='documents';v.exportCurrent();
    assert.equal(blobs.length,9);
    for(const b of blobs)assert.match(await b.text(),/^"[^"]+","/);
  } finally {
    if (old===undefined) delete globalThis.document;
    else globalThis.document=old;
  }
});

test('Mã JS thực tế của GitHub Pages giữ phiên qua tải lại và xử lý từ chối lưu trữ', async t=>{
  const {db}=await setup(t);
  const {pagesRequest,pagesOrigin}=await import('../core/pages-api.mjs');
  const {digest,hashPassword}=await import('../core/auth.mjs');
  const user={email:'qa@example.test',password:crypto.randomUUID().slice(0,8)};
  const profile=JSON.stringify({owner:await digest(user.email),verifier:await hashPassword(user.password,undefined,8)});
  const memory=new Map();
  const globals=['window','location','sessionStorage','fetch'];
  const before=globals.map(k=>Object.getOwnPropertyDescriptor(globalThis,k));
  t.after(()=>globals.forEach((k,i)=>{
    if(before[i]) Object.defineProperty(globalThis,k,before[i]);
    else delete globalThis[k];
  }));
  const set=(name,value)=>Object.defineProperty(globalThis,name,{value,configurable:true});
  set('window',{addEventListener(){}});
  set('location',{origin:pagesOrigin});
  set('sessionStorage',{setItem:(k,v)=>memory.set(k,v),getItem:k=>memory.get(k),removeItem:k=>memory.delete(k)});
  set('fetch',async(url,init)=>{
    assert.equal(new URL(url).pathname,'/api/pages');
    assert.equal(init.method,'POST');
    assert.equal(init.credentials,'omit');
    assert.equal(init.redirect,'error');
    const request=new Request(url,init);
    request.headers.set('Origin',pagesOrigin);
    return pagesRequest(request,db,'hosted',undefined,profile);
  });
  const open=async()=> (await import('../docs/ui/session.js?test='+crypto.randomUUID())).request;
  let call=await open();
  await assert.rejects(call('state'),{status:401});
  await call('login',user);
  assert.equal((await call('state')).actor.role,'admin');
  assert.equal(memory.size,1);
  assert.ok(!JSON.stringify([...memory]).includes(user.password));
  call=await open();
  assert.equal((await call('state')).actor.role,'admin');
  await call('member/logout',{});
  assert.equal(memory.size,0);
  await assert.rejects((await open())('state'),{status:401});
  set('sessionStorage',null);
  call=await open();
  await call('login',user);
  assert.equal((await call('state')).actor.role,'admin');
  await call('member/logout',{});
  await assert.rejects(call('state'),{status:401});
  const guest={username:'guestqa',password:crypto.randomUUID(),name:'Khách thử'};
  await call('member/register',guest);
  const products=(await call('shop')).products;
  const p=products.find(p=>p.available>0);
  const order=await call('shop/orders',{name:guest.name,phone:'0901123456',address:'Địa chỉ mua thử',payment:'cod',
    requestId:crypto.randomUUID(),items:[{product:p.id,qty:1,price:p.price}]});
  assert.equal((await call('shop/orders/'+order.id)).status,'pending');
  await call('member/logout',{});
  await call('login',user);
  for(const status of ['confirmed','completed'])
    await call('commands',{action:'fulfill',id:order.id,status,requestId:crypto.randomUUID()});
  await call('member/logout',{});
  await call('member/login',guest);
  assert.equal((await call('shop/orders/'+order.id)).status,'completed');
  await call('member/logout',{});
});
