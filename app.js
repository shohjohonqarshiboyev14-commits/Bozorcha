const DB_URL = "https://firebaseio.com";
const PLACEHOLDER_IMG = "https://placeholder.com";

let currentUser = JSON.parse(localStorage.getItem('bozorcha_user')) || null;
let products = JSON.parse(localStorage.getItem('bozorcha_products_cache')) || {};
let cart = JSON.parse(localStorage.getItem('bozorcha_cart')) || {};
let orders = {};
let posCurrentCheck = [];
let offlineSales = JSON.parse(localStorage.getItem('bozorcha_offline_sales')) || [];

window.addEventListener('online', () => { document.getElementById('offlineBanner').style.display = 'none'; syncOfflineSales(); loadData(); });
window.addEventListener('offline', () => { document.getElementById('offlineBanner').style.display = 'block'; });
if (!navigator.onLine) document.getElementById('offlineBanner').style.display = 'block';

if (currentUser) initApp();

async function loginUser() {
  const btn = document.getElementById('loginBtn');
  const statusText = document.getElementById('authStatus');
  const name = document.getElementById('authName').value.trim();
  const rawPhone = document.getElementById('authPhone').value.trim();
  const phoneKey = rawPhone.replace(/[^0-9]/g, '');

  statusText.innerText = "";

  if (!name || phoneKey.length < 7) {
    statusText.innerText = "Iltimos, ism va kamida 7 xonali raqam kiriting!";
    return;
  }

  btn.disabled = true;
  btn.innerText = "Ulanmoqda...";

  try {
    const res = await fetch(`${DB_URL}/users/${phoneKey}.json`);
    if (!res.ok) throw new Error("Baza xatosi: " + res.status);
    let userData = await res.json();

    if (!userData) {
      userData = { ism: name, telefon: rawPhone, rol: "xaridor" };
      const putRes = await fetch(`${DB_URL}/users/${phoneKey}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(userData)
      });
      if (!putRes.ok) throw new Error("Saqlash xatosi: " + putRes.status);
    } else {
      userData.ism = name;
      await fetch(`${DB_URL}/users/${phoneKey}/ism.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(name)
      });
    }

    currentUser = { key: phoneKey, ...userData };
    localStorage.setItem('bozorcha_user', JSON.stringify(currentUser));
    initApp();
  } catch (e) {
    statusText.innerText = "Xatolik: " + e.message;
  } finally {
    btn.disabled = false;
    btn.innerText = "Kirish";
  }
}

function logout() {
  localStorage.removeItem('bozorcha_user');
  location.reload();
}

async function initApp() {
  document.getElementById('logoutBtn').style.display = 'inline-block';
  const badge = document.getElementById('userRoleBadge');
  badge.style.display = 'inline-block';

  if (navigator.onLine) {
    try {
      const res = await fetch(`${DB_URL}/users/${currentUser.key}/rol.json`);
      const freshRole = await res.json();
      if (freshRole) {
        currentUser.rol = freshRole;
        localStorage.setItem('bozorcha_user', JSON.stringify(currentUser));
      }
    } catch (e) {}
  }

  if (currentUser.rol === 'sotuvchi') {
    badge.innerText = "Sotuvchi";
    document.getElementById('nav-seller').style.display = 'flex';
    switchTab('seller-orders');
  } else {
    badge.innerText = currentUser.ism;
    document.getElementById('nav-buyer').style.display = 'flex';
    switchTab('catalog');
  }

  updateCartBadge();
  await loadData();
  setInterval(loadData, 10000);
}

function switchTab(tabName) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById(`screen-${tabName}`).classList.add('active');
  const tabBtn = document.getElementById(`tab-${tabName}`);
  if (tabBtn) tabBtn.classList.add('active');

  if (tabName === 'catalog') renderCatalog();
  if (tabName === 'cart') renderCart();
  if (tabName === 'myorders') renderMyOrders();
  if (tabName === 'seller-products') renderSellerProducts();
  if (tabName === 'seller-orders') renderSellerOrders();
  if (tabName === 'pos') renderPosScreen();
}

async function loadData() {
  if (!navigator.onLine) return;
  try {
    const [prodRes, ordRes] = await Promise.all([
      fetch(`${DB_URL}/products.json`),
      fetch(`${DB_URL}/orders.json`)
    ]);
    products = (await prodRes.json()) || {};
    orders = (await ordRes.json()) || {};
    localStorage.setItem('bozorcha_products_cache', JSON.stringify(products));

    if (document.getElementById('screen-catalog').classList.contains('active')) renderCatalog();
    if (document.getElementById('screen-myorders').classList.contains('active')) renderMyOrders();
    if (document.getElementById('screen-seller-products').classList.contains('active')) renderSellerProducts();
    if (document.getElementById('screen-seller-orders').classList.contains('active')) renderSellerOrders();
    if (document.getElementById('screen-pos').classList.contains('active')) updatePosSelect();
  } catch (e) {}
}

function renderCatalog() {
  const grid = document.getElementById('catalogGrid');
  const query = document.getElementById('searchInput').value.toLowerCase();
  grid.innerHTML = '';

  Object.entries(products).forEach(([id, p]) => {
    if (p.faol === false || p.faol === "false") return;
    if (query && !p.nomi.toLowerCase().includes(query)) return;
    const isAvailable = Number(p.qoldiq) > 0;
    grid.innerHTML += `
      <div class="prod-card">
        <img src="${p.rasmi || PLACEHOLDER_IMG}" class="prod-img" onclick="openDetail('${id}')" onerror="this.src='${PLACEHOLDER_IMG}'">
        <div class="prod-body">
          <div onclick="openDetail('${id}')">
            <div class="prod-title">${p.nomi}</div>
            <div class="prod-price">${Number(p.narxi).toLocaleString()} so'm</div>
            <div class="prod-stock ${isAvailable ? 'in-stock' : 'out-stock'}">${isAvailable ? `Mavjud (${p.qoldiq} ta)` : 'Tugagan'}</div>
          </div>
          <button class="btn btn-primary btn-sm" style="width:100%;" ${!isAvailable ? 'disabled' : ''} onclick="addToCart('${id}')">${isAvailable ? '+ Savatga' : 'Sotuvda yo\'q'}</button>
        </div>
      </div>`;
  });
}

function openDetail(id) {
  const p = products[id];
  if (!p) return;
  const isAvailable = Number(p.qoldiq) > 0;
  document.getElementById('detailContent').innerHTML = `
    <img src="${p.rasmi || PLACEHOLDER_IMG}" class="detail-img" onerror="this.src='${PLACEHOLDER_IMG}'">
    <h2>${p.nomi}</h2>
    <div class="prod-price" style="font-size:20px; margin: 8px 0;">${Number(p.narxi).toLocaleString()} so'm</div>
    <div class="prod-stock ${isAvailable ? 'in-stock' : 'out-stock'}" style="font-size:14px;">${isAvailable ? `✅ Sotuvda bor: ${p.qoldiq} dona` : '❌ Hozirda tugagan'}</div>
    <p style="color:var(--muted); margin: 12px 0; line-height:1.5;">${p.tavsifi || 'Tavsif kiritilmagan.'}</p>
    <button class="btn btn-primary" ${!isAvailable ? 'disabled' : ''} onclick="addToCart('${id}'); switchTab('cart');">Savatga qo'shish</button>`;
  switchTab('detail');
}

function addToCart(id) {
  const p = products[id];
  if (!p || Number(p.qoldiq) <= 0) return;
  const currentQty = cart[id] || 0;
  if (currentQty + 1 > Number(p.qoldiq)) { alert(`Omborda faqat ${p.qoldiq} ta qolgan!`); return; }
  cart[id] = currentQty + 1;
  localStorage.setItem('bozorcha_cart', JSON.stringify(cart));
  updateCartBadge();
}

function updateCartBadge() {
  const count = Object.values(cart).reduce((a, b) => a + b, 0);
  const badge = document.getElementById('cartBadge');
  badge.innerText = count;
  badge.style.display = count > 0 ? 'inline-block' : 'none';
}

function renderCart() {
  const container = document.getElementById('cartItems');
  const checkoutBox = document.getElementById('checkoutBox');
  container.innerHTML = '';
  let total = 0, hasItems = false;

  Object.entries(cart).forEach(([id, qty]) => {
    const p = products[id];
    if (!p) return;
    hasItems = true;
    const sum = Number(p.narxi) * qty;
    total += sum;
    container.innerHTML += `
      <div class="card row-between">
        <div><div style="font-weight:600;">${p.nomi}</div><div style="font-size:13px; color:var(--muted);">${Number(p.narxi).toLocaleString()} x ${qty} = <b>${sum.toLocaleString()} so'm</b></div></div>
        <div style="display:flex; align-items:center; gap:8px;">
          <button class="btn btn-outline btn-sm" onclick="changeCartQty('${id}', -1)">-</button><b>${qty}</b><button class="btn btn-outline btn-sm" onclick="changeCartQty('${id}', 1)">+</button>
        </div>
      </div>`;
  });

  if (!hasItems) {
    container.innerHTML = `<div class="card" style="text-align:center; color:var(--muted);">Savatingiz bo'sh</div>`;
    checkoutBox.style.display = 'none';
  } else {
    document.getElementById('cartTotal').innerText = `${total.toLocaleString()} so'm`;
    checkoutBox.style.display = 'block';
  }
}

function changeCartQty(id, delta) {
  const p = products[id];
  const newQty = (cart[id] || 0) + delta;
  if (newQty <= 0) delete cart[id];
  else if (p && newQty <= Number(p.qoldiq)) cart[id] = newQty;
  else { alert("Ombordagi qoldiqdan ko'p tanlab bo'lmaydi!"); return; }
  localStorage.setItem('bozorcha_cart', JSON.stringify(cart));
  updateCartBadge();
  renderCart();
}

async function placeOrder() {
  const address = document.getElementById('orderAddress').value.trim();
  if (!address) { alert("Yetkazib berish manzilini kiriting!"); return; }
  let itemsList = [], total = 0;
  for (const [id, qty] of Object.entries(cart)) {
    const p = products[id];
    if (p) { itemsList.push({ id, nomi: p.nomi, narxi: Number(p.narxi), soni: qty }); total += Number(p.narxi) * qty; }
  }
  const orderData = { xaridor: { ism: currentUser.ism, telefon: currentUser.telefon, key: currentUser.key }, mahsulotlar: itemsList, jami_summa: total, manzil: address, holati: "yangi", vaqti: new Date().toLocaleString('uz-UZ') };
  
