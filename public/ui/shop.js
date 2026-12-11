import { accountForm, walletMarkup } from './member.js';
import { esc, ico, num, money, fuzzy, options, dateVN } from './kit.js';
const root = document.getElementById('food-shop');
document.body.classList.add('shop-body');
const key = 'ktp-cart-v1',
  ordersKey = 'ktp-orders-v1';
function stored(k, fallback) {
  try {
    const saved = JSON.parse(localStorage.getItem(k));
    return saved ?? fallback;
  } catch {
    return fallback;
  }
}
const persist = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {}
};
let member = null, wallet = null, checkingWallet = false;
let storeAddress = '', shopNotice = '';
let resumeCheckout = false;
let topupId = crypto.randomUUID();
let cart = stored(key, {}),
  orders = stored(ordersKey, []),
  products = [],
  scope = 'Tất cả',
  query = '',
  sort = 'featured',
  panel = '',
  lastFocus,
  busy = false,
  requestId = crypto.randomUUID();
const states = {
  pending: 'Chờ xác nhận',
  confirmed: 'Đang chuẩn bị',
  completed: 'Đã giao',
  cancelled: 'Đã hủy',
};
const $ = (s) => document.querySelector(s),
  pd = (id) => products.find((p) => p.id === id),
  count = () => Object.values(cart).reduce((a, q) => a + Number(q || 0), 0);
const productImg = (p, klass = '') =>
  p.photo
    ? `<img class="${klass}" src="${esc(p.photo)}" alt="${esc(p.name)}" loading="lazy">`
    : `<span class="food-fallback food-placeholder ${p.category === 'Thịt tươi' ? 'meat' : p.category === 'Thịt hộp & chế biến' ? 'canned' : ''}">${ico(catIcon(p.category), 42)}<small>Ảnh minh họa</small></span>`;
const field = (label, name, attrs) =>
  `<label class="field"><span>${label}</span><input name="${name}" ${attrs}></label>`;
const rich = {
  'GA-LUOC-NGUYEN-CON': 'Gà luộc nguyên con, dùng tay xé từng miếng khi ăn. Giá bán tính theo con.',
  'BO-SAP': 'Bơ sáp có phần thịt mềm, béo. Dùng làm sinh tố, salad hoặc ăn cùng bánh mì.',
  'CA-CHUA': 'Quả đỏ mọng, nhiều thịt. Hợp với món salad, sốt mì và canh chua.',
  'CAI-THIA': 'Cải có bẹ sáng màu, lá xanh. Dùng xào tỏi, nấu canh hoặc ăn lẩu.',
  'TRUNG-GA': 'Trứng gà đóng hộp, tiện dùng cho bữa sáng, món kho hoặc làm bánh.',
  'GAO-ST25': 'Gạo thơm dùng nấu cơm trắng, cháo hoặc cơm trộn cho bữa cơm gia đình.',
  'CAM-SANH': 'Cam dùng ăn trực tiếp hoặc vắt nước, phù hợp cho bữa phụ.',
  'BONG-CAI': 'Bông cải xanh dùng cho món luộc, xào hoặc nấu súp.',
  'CA-ROT': 'Cà rốt có màu cam, dùng nấu súp, làm gỏi hoặc ép nước.',
  'CHUOI-TIEU': 'Chuối tiêu dùng ăn trực tiếp, làm bánh hoặc xay sinh tố.',
  'KHOAI-LANG': 'Khoai lang mật thích hợp để hấp, nướng hoặc nấu chè.',
  'DUA-LEO': 'Dưa leo có thể ăn kèm, làm gỏi hoặc muối chua.',
  'OT-CHUONG': 'Ớt chuông phối màu dùng để xào, nướng hoặc thêm vào salad.',
  'SUON-HEO': 'Sườn non dùng cho món kho, nướng hoặc nấu canh.',
  'THIT-HEO-XAY': 'Thịt heo xay thích hợp nấu canh, làm nhân hoặc sốt.',
  'DUI-GA': 'Đùi gà góc tư dùng để nướng, rim hoặc kho.',
  'HEO-HOP': 'Thịt heo đóng hộp, dùng theo hướng dẫn trên nhãn sản phẩm.',
  'BO-HOP': 'Thịt bò đóng hộp, dùng theo hướng dẫn trên nhãn sản phẩm.',
  'PATE-HEO': 'Pa tê gan heo dùng cùng bánh mì hoặc xôi nóng.',
  'NAC-VAI-HEO': 'Phần nạc vai có vân mỡ xen kẽ, hợp để thái lát xào sả hoặc rim mặn.',
  'CANH-GA': 'Cánh gà nguyên miếng, có thể chiên nước mắm hoặc ướp rồi nướng.',
  'BO-HAM-DAU': 'Thịt bò hầm cùng đậu và nước sốt. Dùng kèm bánh mì hoặc cơm nóng.',
  'THIT-NGUOI-HOP': 'Thịt nguội dạng khối có thể thái lát, áp chảo hoặc làm nhân bánh mì.',
};
async function api(path, data) {
  const r = await fetch('/api/' + path, {
    method: data ? 'POST' : 'GET',
    cache: 'no-store',
    headers: data ? { 'content-type': 'application/json' } : {},
    body: data ? JSON.stringify(data) : undefined,
  });
  const b = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(b.error || 'Cửa hàng chưa thể xử lý yêu cầu.'), { status: r.status });
  return b;
}
function brand() {
  return `<a class="food-brand" href="/" aria-label="Thực phẩm sạch, trang chủ"><img src="/mark.svg" width="39" height="39" alt=""><span>Thực phẩm sạch</span></a>`;
}
function catIcon(cat) {
  return (
    { 'Món chín': 'drumstick', 'Tất cả': 'grid', 'Thịt tươi': 'beef', 'Thịt hộp & chế biến': 'box', 'Hải sản tươi': 'fish', 'Rau củ': 'carrot', 'Trái cây': 'cherry', 'Trứng & ngũ cốc': 'wheat' }[cat] ||
    'leaf'
  );
}
function setCart() {
  persist(key, cart);
  requestId = crypto.randomUUID();
  const n = $('#basket-quantity');
  if (n) n.textContent = num(count());
}
function normalizeCart() {
  if (!cart || Array.isArray(cart) || typeof cart !== 'object') cart = {};
  for (const [id, q] of Object.entries(cart))
    if (!pd(id) || !Number.isInteger(q) || q < 1) delete cart[id];
  if (!Array.isArray(orders)) orders = [];
  persist(key, cart);
}
function template() {
  return `<a class="shop-skip" href="#catalog">Đến danh sách thực phẩm</a><header class="food-header"><div class="food-wrap food-nav">${brand()}<nav aria-label="Điều hướng cửa hàng"><a class="chosen" href="#catalog">Cửa hàng</a><button data-shop="history">Đơn của tôi</button></nav><div class="shop-tools">${member ? '' : '<button class="register-link" data-shop="register">Đăng ký</button>'}<button class="account-link" data-shop="account">${member ? 'Ví của tôi' : 'Đăng nhập'}</button><button class="food-search-link" data-shop="find" aria-label="Tìm thực phẩm">${ico('search', 19)}</button><button class="basket-link" data-shop="cart">${ico('basket', 19)}<span>Giỏ hàng</span><b id="basket-quantity">${num(count())}</b></button></div></div></header>
 ${shopNotice ? `<aside class="shop-notice"><div class="food-wrap">${ico('bell',16)}<span>${esc(shopNotice)}</span></div></aside>` : ''}
 <main class="food-wrap storefront">
   <section class="food-hero" aria-labelledby="market-heading">
     <img src="/food/gian-rau.webp" alt="Giỏ rau củ dưới nắng với cà chua, cà rốt và bơ" fetchpriority="high">
     <div class="hero-scrim"></div>
     <div class="hero-copy"><h1 id="market-heading">Đi chợ cho<br><em>bữa cơm nhà.</em></h1>
       <p>Từ rau củ theo mùa đến miếng thịt cho món kho. Chọn nguyên liệu, xem giá và đặt giao tận nơi.</p>
       <a class="harvest-btn" href="#catalog">${ico('basket',18)} Xem gian hàng</a>
     </div>
   </section>
   <section class="market-features" aria-label="Gợi ý đi chợ">
     ${marketFeature('Thịt tươi', 'Thịt tươi cho món chính', 'Nạc vai, sườn non và cánh gà theo khay.', 'Chọn thịt tươi', 'banner-thit-tuoi', 'butcher')}
     ${marketFeature('Thịt hộp & chế biến', 'Đồ hộp cho bữa nhanh', 'Bò hầm đậu, thịt nguội và pa tê ăn kèm bánh mì.', 'Chọn đồ hộp', 'banner-do-hop', 'pantry')}
   </section>
 <section id="catalog" class="catalog" aria-labelledby="catalog-heading"><div class="catalog-head"><div><h2 id="catalog-heading" tabindex="-1">Gian hàng thực phẩm</h2><p id="result-count" role="status"></p></div><label class="food-sort"><span>Sắp xếp</span><select id="sort-food" aria-label="Sắp xếp thực phẩm">${options(
   [
     ['featured', 'Nổi bật'],
     ['asc', 'Giá tăng dần'],
     ['desc', 'Giá giảm dần'],
     ['name', 'Tên A–Z'],
   ],
   sort,
 )}</select>${ico('chevron', 14)}</label></div><div class="catalog-controls"><div id="food-categories" class="categories"></div><label class="food-search">${ico('search', 16)}<input id="search-food" value="${esc(query)}" placeholder="Tìm thực phẩm…" aria-label="Tìm trong gian hàng" type="search"></label></div><div id="product-grid" class="food-grid"></div></section></main>
 <footer class="food-footer"><div class="food-wrap footer-inner"><div class="food-contact">${brand()}${storeAddress ? '<address>Địa chỉ cửa hàng: ' + esc(storeAddress) + '</address>' : ''}</div><div><a href="/thuc-pham">Danh mục và giá bán</a><button data-shop="history">Theo dõi đơn hàng</button><a href="/quan-tri">${ico('store', 15)}Quản trị trang web</a></div></div></footer><dialog id="shopping-dialog" aria-labelledby="shopping-title"></dialog><div id="shopping-toast" role="status" hidden></div>`;
}
function marketFeature(category, title, description, action, image, tone) {
  return `<article class="market-feature ${tone}">
    <img src="/food/${image}.webp" alt="" loading="lazy">
    <div class="feature-copy"><h2>${title}</h2><p>${description}</p>
      <button type="button" data-shop="category" data-name="${esc(category)}">${action}</button>
    </div></article>`;
}
function filterProducts() {
  const categories = ['Tất cả', ...new Set(products.map((p) => p.category))];
  if (!categories.includes(scope)) scope = 'Tất cả';
  $('#food-categories').innerHTML = categories
    .map(
      (c) =>
        `<button data-shop="category" data-name="${esc(c)}" class="${scope === c ? 'selected' : ''}" aria-pressed="${scope === c}">${ico(catIcon(c), 15)}${esc(c)}</button>`,
    )
    .join('');
  const terms = fuzzy(query).split(/[\s\p{P}\p{S}]+/u).filter(Boolean);
  const list = products.filter(p => {
    if (scope !== 'Tất cả' && p.category !== scope) return false;
    const description = fuzzy([p.name, p.category, p.sku].join(' '));
    return terms.every(term => description.includes(term));
  });
  if (sort === 'asc') list.sort((a, b) => a.price - b.price);
  if (sort === 'desc') list.sort((a, b) => b.price - a.price);
  if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  $('#result-count').textContent =
    num(list.length) + ' sản phẩm' + (scope === 'Tất cả' ? '' : ' · ' + scope);
  $('#product-grid').innerHTML = list.length
    ? list
        .map(
          (p) =>
            `<article class="food-card"><button class="food-image" data-shop="product" data-id="${p.id}" aria-label="Xem ${esc(p.name)}">${productImg(p)}</button><div class="food-card-body"><div class="food-meta"><span class="food-unit">${esc(p.unit)}</span><span class="food-availability ${p.available ? 'in-stock' : 'out-stock'}">${p.available ? 'Còn hàng' : p.sku === 'GA-LUOC-NGUYEN-CON' ? 'Liên hệ đặt món' : 'Hết hàng'}</span></div><h3><button data-shop="product" data-id="${p.id}">${esc(p.name)}</button></h3><div class="food-buy"><strong>${money(p.price)}</strong><button data-shop="add" data-id="${p.id}" class="add-food" aria-label="Thêm ${esc(p.name)} vào giỏ" ${p.available ? '' : 'disabled'}>${ico('plus', 17)}<span>Thêm</span></button></div></div></article>`,
        )
        .join('')
    : `<div class="food-empty">${ico('search', 30)}<b>Chưa tìm thấy thực phẩm phù hợp</b><button data-shop="reset" class="btn secondary">Xem tất cả</button></div>`;
}
async function start() {
  try {
    const [b,session] = await Promise.all([api('shop'),api('member').catch(()=>({member:null}))]);
    member=session.member;
    wallet=member ? await api('member/wallet').catch(()=>null) : null;
    storeAddress = b.storeAddress || '';
    shopNotice = b.display?.notice || '';
    products = b.products;
    normalizeCart();
    root.innerHTML = template();
    filterProducts();
    if (location.hash.startsWith('#kich-hoat=')) return location.replace('/quan-tri');
    if (location.hash.startsWith('#san-pham=')) { try { productDetail(decodeURIComponent(location.hash.slice('#san-pham='.length))); } catch {} }
    if (location.hash === '#catalog') $('#catalog').scrollIntoView();
  } catch (e) {
    root.innerHTML = `<div class="boot">${brand()}<p>${esc(e.message)}</p><button class="btn primary" data-shop="retry">Mở lại cửa hàng</button></div>`;
  }
}
let toastTimer;
function toast(s) {
  const n = $('#shopping-toast');
  if (!n) return;
  n.hidden = false;
  n.textContent = s;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (n.hidden = true), 3000);
}
function close() {
  const d = $('#shopping-dialog');
  if (d?.open) d.close();
  panel = '';
  lastFocus?.focus?.();
}
function dialog(kind, title, body, drawer = false) {
  const d = $('#shopping-dialog');
  if (!d.open) lastFocus = document.activeElement;
  panel = kind;
  d.className = 'shop-dialog' + (drawer ? ' drawer' : '');
  d.innerHTML = `<div class="shop-dialog-head"><h2 id="shopping-title">${esc(title)}</h2><button data-shop="close" class="icon-btn" aria-label="Đóng">${ico('close', 20)}</button></div>${body}`;
  if (!d.open) d.showModal();
}
function productDetail(id) {
  const p = pd(id);
  if (!p) return;
  dialog(
    'detail',
    p.name,
    `<div class="food-detail"><div class="food-detail-photo">${productImg(p)}</div><div><span class="food-unit">${esc(p.category)} · ${esc(p.unit)}</span><h3>${esc(p.name)}</h3><strong class="detail-price">${money(p.price)}</strong><p>${esc(rich[p.sku] || 'Sản phẩm được bán theo đơn vị niêm yết tại cửa hàng.')}</p><p class="shop-stock">${ico('box', 16)}${p.available ? 'Còn ' + num(p.available) + ' ' + esc(p.unit) : p.sku === 'GA-LUOC-NGUYEN-CON' ? (storeAddress ? 'Liên hệ đặt món tại ' + esc(storeAddress) : 'Liên hệ cửa hàng để đặt món') : 'Tạm hết hàng'}</p><button class="shop-primary" data-shop="add-go" data-id="${p.id}" ${p.available ? '' : 'disabled'}>${ico('basket', 17)}Thêm vào giỏ</button></div></div>`,
  );
}
function change(id, delta) {
  const p = pd(id);
  if (!p) return false;
  const n = (cart[id] || 0) + delta;
  if (delta > 0 && n > Math.min(999, p.available)) {
    toast('Chỉ còn ' + num(p.available) + ' ' + p.unit + ' có thể đặt.');
    const err = $('#cart-error');
    if (err) {
      err.hidden = false;
      err.textContent = 'Đã đạt số lượng hiện có.';
    }
    return false;
  }
  if (n <= 0) delete cart[id];
  else cart[id] = n;
  setCart();
  return true;
}
function cartInfo() {
  return Object.entries(cart)
    .map(([id, q]) => ({ p: pd(id), q }))
    .filter((l) => l.p);
}
const sum = () => cartInfo().reduce((x, { p, q }) => x + p.price * q, 0);
function cartView() {
  const lines = cartInfo();
  dialog(
    'cart',
    'Giỏ hàng của bạn',
    lines.length
      ? `<div class="cart-body">${lines.map(({ p, q }) => `<div class="cart-line"><div class="cart-pic">${productImg(p)}</div><div><b>${esc(p.name)}</b><small>${esc(p.unit)} · ${money(p.price)}</small><div class="qty-control"><button data-shop="minus" data-id="${p.id}" aria-label="Giảm ${esc(p.name)}">${ico('minus', 14)}</button><strong>${q}</strong><button data-shop="plus" data-id="${p.id}" aria-label="Tăng ${esc(p.name)}">${ico('plus', 14)}</button></div></div><div class="cart-end"><strong>${money(p.price * q)}</strong><button class="icon-btn" data-shop="remove" data-id="${p.id}" aria-label="Xóa ${esc(p.name)}">${ico('trash', 15)}</button></div></div>`).join('')}<p class="form-error" id="cart-error" hidden></p></div><div class="cart-foot"><div><span>Tổng tiền hàng</span><b>${money(sum())}</b></div><button class="shop-primary" data-shop="checkout">${ico('basket', 17)}Tiến hành đặt hàng</button></div>`
      : `<div class="food-empty">${ico('basket', 37)}<b>Giỏ hàng đang trống</b><button class="shop-primary" data-shop="browse">Chọn thực phẩm</button></div>`,
    true,
  );
}
function checkout() {
  if (!member) {
    resumeCheckout = true;
    showAccount(false);
    return;
  }
  if (!cartInfo().length) return cartView();
  const invalid = cartInfo().find(({ p, q }) => q > p.available);
  if (invalid) {
    cartView();
    const err = $('#cart-error');
    err.hidden = false;
    err.textContent =
      invalid.p.name +
      ' chỉ còn ' +
      invalid.p.available +
      ' ' +
      invalid.p.unit +
      '. Hãy điều chỉnh số lượng.';
    return;
  }
  dialog(
    'checkout',
    'Thông tin giao hàng',
    `<form id="checkout-food"><div class="cart-body">${field('Họ tên người nhận', 'name', 'required maxlength="100" autocomplete="name"')}${field('Số điện thoại', 'phone', 'type="tel" required maxlength="22" autocomplete="tel"')}${field('Địa chỉ giao hàng', 'address', 'required minlength="6" maxlength="240" autocomplete="street-address" placeholder="Số nhà, đường, phường/xã, tỉnh/thành"')}<label class="field"><span>Ghi chú giao hàng</span><textarea name="note" maxlength="300" rows="2"></textarea></label><label class="field"><span>Hình thức thanh toán</span><select name="payment"><option value="cod">Thanh toán khi nhận hàng (COD)</option>${member && wallet?`<option value="wallet"${wallet.balance<sum()?' disabled':''}>Ví cửa hàng · ${money(wallet.balance)}${wallet.balance<sum()?' (không đủ số dư)':''}</option>`:''}</select></label><div class="review-items">${cartInfo()
      .map(({ p, q }) => `<div><span>${q} × ${esc(p.name)}</span><b>${money(p.price * q)}</b></div>`)
      .join(
        '',
      )}</div><p class="form-error" id="checkout-error" role="alert" hidden></p></div><div class="cart-foot"><div><span>Tổng thanh toán</span><b>${money(sum())}</b></div><button class="shop-primary" type="submit">Xác nhận đặt hàng</button><button class="quiet" type="button" data-shop="cart">Quay lại giỏ hàng</button></div></form>`,
    true,
  );
}
async function submit(f) {
  if (busy) return;
  busy = true;
  const btn = f.querySelector('[type=submit]');
  btn.disabled = true;
  try {
    const info = Object.fromEntries(new FormData(f));
    const r = await api('shop/orders', {
      ...info,
      requestId,
      items: cartInfo().map(({ p, q }) => ({ product: p.id, qty: q, price: p.price })),
    });
    cart = {};
    setCart();
    if(member) wallet=await api('member/wallet').catch(()=>null);
    try { const rows = await api('shop'); products = rows.products; filterProducts(); } catch {}
    dialog(
      'placed',
      'Đã nhận đơn hàng',
      `<div class="received"><span>${ico('packageCheck', 32)}</span><h3>${esc(r.code)}</h3><p>Đơn đang chờ cửa hàng xác nhận. Bạn có thể xem tiến độ trong <b>Đơn của tôi</b> trên thiết bị này.</p><button class="shop-primary" data-shop="track" data-id="${r.id}">Xem đơn hàng</button><button class="quiet" data-shop="browse">Tiếp tục mua sắm</button></div>`,
    );
  } catch (e) {
    if (e.status === 401) {
      member = null; wallet = null; resumeCheckout = true;
      showAccount(false); toast('Phiên đã hết hạn. Đăng nhập lại để tiếp tục với giỏ hàng này.');
      return;
    }
    const err = $('#checkout-error');
    if (err) {
      err.hidden = false;
      err.textContent = e.message;
    }
    try {
      const r = await api('shop');
      products = r.products;
      filterProducts();
    } catch {}
  } finally {
    busy = false;
    btn.disabled = false;
  }
}
async function history() {
  const list=member?(await api('member/wallet')).orders:orders;
  if (!list.length) {
    dialog(
      'history',
      'Đơn của tôi',
      `<div class="food-empty">${ico('orders', 30)}<b>Bạn chưa có đơn hàng</b><button class="shop-primary" data-shop="browse">Khám phá gian hàng</button></div>`,
    );
    return;
  }
  dialog(
    'history',
    'Đơn của tôi',
    `<div class="cart-body">${list.map((o) => `<button class="history-row" data-shop="track" data-id="${esc(o.id)}">${ico('receipt', 18)}<b>${esc(o.code)}</b><span>Xem tiến độ</span>${ico('right', 16)}</button>`).join('')}</div>`,
  );
}
async function track(id) {
  const order = await api('shop/orders/' + encodeURIComponent(id));
  dialog(
    'track',
    'Theo dõi đơn hàng',
    `<div class="cart-body"><div class="track-summary"><span>${ico('truck', 23)}</span><div><b>${esc(order.code)}</b><small>${dateVN(order.createdAt.slice(0, 10))}</small></div><em>${esc(states[order.status])}</em></div><div class="review-items">${order.items.map((i) => `<div><span>${num(i.qty)} × ${esc(i.label)}</span><b>${money(i.price * i.qty)}</b></div>`).join('')}</div><div class="track-total"><span>Tổng thanh toán</span><b>${money(order.total)}</b></div></div>`,
  );
}
function showAccount(register) {
  dialog(register?'register':'login',register?'Đăng ký tài khoản':'Đăng nhập khách hàng',accountForm(register));
}
async function showWallet() {
  wallet=await api('member/wallet');
  dialog('wallet','Ví của tôi',walletMarkup(member,wallet),true);
}
async function checkWallet(manual=false) {
  if(checkingWallet || !member || (!manual && !wallet?.topups.some(t=>t.status==='pending'))) return;
  checkingWallet=true;
  try {
    await api('member/reconcile',{});
    const fresh=await api('member/wallet');
    const changed=JSON.stringify(fresh)!==JSON.stringify(wallet);
    wallet=fresh;
    if(panel==='wallet' && changed) dialog('wallet','Ví của tôi',walletMarkup(member,wallet),true);
    if(manual && $('#wallet-check-status')) $('#wallet-check-status').textContent='Đã cập nhật số dư.';
  } catch(e) { if($('#wallet-check-status')) $('#wallet-check-status').textContent=e.message; }
  finally { checkingWallet=false; }
}
setInterval(()=>{if(!document.hidden) checkWallet()},20000);
async function memberSubmit(f) {
  if(busy) return;
  busy=true;
  const btn=f.querySelector('[type=submit]');
  btn.disabled=true;
  try {
    const action=f.dataset.memberForm, data=Object.fromEntries(new FormData(f));
    if(action==='register' && data.password!==data.repeat) throw new Error('Hai mật khẩu chưa khớp.');
    if(action==='phone') {
      await api('member/phone',{phone:data.phone});
      member=(await api('member')).member;
      await showWallet();
      toast('Đã lưu số điện thoại để đăng nhập.');
    } else if(action==='topup') {
      await api('member/topup',{amount:Number(data.amount),requestId:topupId});
      topupId=crypto.randomUUID(); await showWallet();
    } else {
      await api('member/'+action,{name:data.name,username:data.username,phone:data.phone,password:data.password});
      const goToCheckout = resumeCheckout;
      resumeCheckout = false;
      close(); await start();
      if (!member) throw new Error('Chưa lưu được phiên đăng nhập. Hãy mở cửa hàng trong tab riêng rồi thử lại.');
      if (goToCheckout) checkout();
      else await showWallet();
    }
  } catch(e) {
    if (f.isConnected) {const msg=f.querySelector('[role=alert]'); msg.hidden=false; msg.textContent=e.message;}
    else toast(e.message);
  }
  finally { busy=false;btn.disabled=false; }
}
document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-shop]');
  if (!b) return;
  try {
    const a = b.dataset.shop,
      id = b.dataset.id;
    switch (a) {
      case 'account': resumeCheckout=false; if(member) {await showWallet();await checkWallet();} else showAccount(false); break;
      case 'login': showAccount(false); break;
      case 'register': showAccount(true); break;
      case 'wallet-refresh': await checkWallet(true); break;
      case 'logout': await api('member/logout',{}); close(); await start(); break;
      case 'category':
        scope = b.dataset.name;
        if (b.closest('.market-features')) {
          query = '';
          $('#search-food').value = '';
        }
        filterProducts();
        if (b.closest('.market-features')) {
          $('#catalog-heading').focus({preventScroll:true});
          $('#catalog').scrollIntoView();
        } else {
          $('#food-categories [aria-pressed="true"]')?.focus({preventScroll:true});
        }
        break;
      case 'find':
        $('#catalog').scrollIntoView();
        $('#search-food').focus({ preventScroll: true });
        break;
      case 'reset':
        query = '';
        scope = 'Tất cả';
        $('#search-food').value = '';
        filterProducts();
        break;
      case 'product':
        productDetail(id);
        break;
      case 'add':
        if (change(id, 1)) toast('Đã thêm ' + pd(id).name + ' vào giỏ.');
        break;
      case 'add-go':
        if (change(id, 1)) cartView();
        break;
      case 'cart':
        cartView();
        break;
      case 'checkout':
        checkout();
        break;
      case 'minus':
      case 'plus':
        if (change(id, a === 'minus' ? -1 : 1)) cartView();
        break;
      case 'remove':
        delete cart[id];
        setCart();
        cartView();
        break;
      case 'close':
        resumeCheckout=false; close();
        break;
      case 'browse':
        close();
        $('#catalog').scrollIntoView();
        break;
      case 'history':
        await history();
        break;
      case 'track':
        await track(id);
        break;
      case 'retry':
        await start();
        break;
    }
  } catch (e) {
    toast(e.message);
  }
});
document.addEventListener('submit', (ev) => {
  if(ev.target.dataset.memberForm) {ev.preventDefault();memberSubmit(ev.target);return;}
  if (ev.target.id === 'checkout-food') {
    ev.preventDefault();
    submit(ev.target);
  }
});
document.addEventListener('input', (ev) => {
  if (ev.target.id === 'search-food') {
    query = ev.target.value;
    filterProducts();
  }
});
document.addEventListener('change', (ev) => {
  if (ev.target.id === 'sort-food') {
    sort = ev.target.value;
    filterProducts();
  }
});
start();
