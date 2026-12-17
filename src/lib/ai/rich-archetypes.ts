import type { ProjectFile } from "@/lib/validation/project";

function esc(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/**
 * Food delivery / e-commerce storefront clone with vector dish/product artwork,
 * category tabs, live search, slide-over cart drawer, quantity controls, and animated checkout.
 */
export function buildStorefrontCloneFiles(title: string, isFood: boolean): ProjectFile[] {
  const brand = title.replace(/[-_]/g, " ").trim() || (isFood ? "Foodpanda Express" : "Storefront");
  const accent = isFood ? "#e11d74" : "#2563eb";
  const accentSoft = isFood ? "rgba(225,29,116,0.12)" : "rgba(37,99,235,0.12)";
  const catalogJson = JSON.stringify(
    isFood
      ? [
          { id: 1, name: "Crispy Truffle Burger", vendor: "Burger Lab · 20 min", cat: "Burgers", price: 11.5, rating: "4.9", hue: "#fb923c" },
          { id: 2, name: "Wood-Fired Margherita", vendor: "Napoli Oven · 25 min", cat: "Pizza", price: 14.0, rating: "4.8", hue: "#ef4444" },
          { id: 3, name: "Salmon Avocado Bowl", vendor: "Tokyo Fresh · 18 min", cat: "Asian", price: 15.5, rating: "4.9", hue: "#10b981" },
          { id: 4, name: "Double Crunch Tacos", vendor: "Calle Verde · 22 min", cat: "Fast Food", price: 9.75, rating: "4.7", hue: "#f59e0b" },
          { id: 5, name: "Brioche Caramel Donut", vendor: "Sugar & Crumb · 15 min", cat: "Desserts", price: 6.5, rating: "4.8", hue: "#ec4899" },
          { id: 6, name: "Chicken Karahi Platter", vendor: "Spice Kitchen · 28 min", cat: "Asian", price: 13.25, rating: "4.9", hue: "#8b5cf6" },
        ]
      : [
          { id: 1, name: "Studio Wireless ANC", vendor: "Audio Pro · In Stock", cat: "Audio", price: 149.0, rating: "4.9", hue: "#2563eb" },
          { id: 2, name: "Mechanical Keycap Pro", vendor: "DeskCraft · Fast Ship", cat: "Desk", price: 118.0, rating: "4.8", hue: "#7c3aed" },
          { id: 3, name: "Ultra-Wide Monitor Arm", vendor: "ErgoLab · In Stock", cat: "Desk", price: 89.0, rating: "4.7", hue: "#059669" },
          { id: 4, name: "Minimalist Chrono Watch", vendor: "Atelier · Limited", cat: "Wearables", price: 195.0, rating: "4.9", hue: "#d97706" },
          { id: 5, name: "USB-C GaN 100W Dock", vendor: "PowerCore · In Stock", cat: "Audio", price: 64.0, rating: "4.8", hue: "#0891b2" },
          { id: 6, name: "Ceramic Pour-Over Kit", vendor: "BrewHouse · New", cat: "Wearables", price: 54.0, rating: "4.9", hue: "#e11d48" },
        ],
  );
  const cats = isFood
    ? ["All", "Burgers", "Pizza", "Asian", "Fast Food", "Desserts"]
    : ["All", "Audio", "Desk", "Wearables"];

  return [
    {
      path: "index.html",
      language: "html",
      content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(brand)}</title>
</head>
<body>
  <header class="topbar">
    <div class="brand-row">
      <svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill="${accent}"/>
        <path d="M9 16.5C9 12.9 12.1 10 16 10s7 2.9 7 6.5V21H9v-4.5z" fill="#fff"/>
        <circle cx="16" cy="8.5" r="2" fill="#fff"/>
      </svg>
      <strong>${esc(brand)}</strong>
      <span class="loc-pill">${isFood ? "Delivering in 20 min" : "Free Express Shipping"}</span>
    </div>
    <div class="top-actions">
      <input id="store-search" type="search" placeholder="${isFood ? "Search dishes, restaurants..." : "Search products..."}" />
      <button id="cart-open-btn" class="cart-btn" type="button">Cart <span id="cart-count" class="cart-badge">0</span></button>
    </div>
  </header>

  <main class="container">
    <section class="hero">
      <div class="hero-text">
        <span class="deal-tag">${isFood ? "LIVE ORDERING • 25% OFF FIRST ORDER" : "CURATED DROP • WORKING CART & CHECKOUT"}</span>
        <h1>${esc(brand)}</h1>
        <p>${isFood ? "Browse trending restaurants, filter cuisines instantly, inspect item customization, and complete checkout in the live drawer." : "Explore featured gear, switch categories with smooth motion, and test the live interactive cart & checkout."}</p>
        <div class="hero-cta">
          <button id="promo-btn" class="btn-primary" type="button">${isFood ? "Browse Top Picks" : "Shop Featured"}</button>
          <span id="order-toast" class="toast" aria-live="polite"></span>
        </div>
      </div>
      <div class="hero-art" aria-hidden="true">
        <svg viewBox="0 0 340 210" fill="none">
          <rect x="8" y="8" width="324" height="194" rx="18" fill="#ffffff" stroke="#e2e8f0" stroke-width="2"/>
          <circle cx="110" cy="105" r="62" fill="${accentSoft}"/>
          <circle cx="110" cy="105" r="42" fill="${accent}"/>
          <path d="M92 105 L106 119 L132 92" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
          <rect x="192" y="54" width="112" height="16" rx="8" fill="#0f172a"/>
          <rect x="192" y="82" width="90" height="12" rx="6" fill="#94a3b8"/>
          <rect x="192" y="106" width="104" height="12" rx="6" fill="#cbd5e1"/>
          <rect x="192" y="136" width="84" height="28" rx="9" fill="${accent}"/>
        </svg>
      </div>
    </section>

    <div class="cats" role="tablist">
      ${cats.map((c, i) => `<button type="button" class="cat-chip${i === 0 ? " active" : ""}" data-cat="${c}">${c}</button>`).join("")}
    </div>

    <section id="catalog-grid" class="grid"></section>
  </main>

  <aside id="cart-drawer" class="drawer hidden" aria-label="Shopping cart">
    <div class="drawer-panel">
      <div class="drawer-head">
        <h2>Your Order</h2>
        <button id="cart-close-btn" class="icon-btn" type="button">Close</button>
      </div>
      <ul id="cart-items" class="cart-list"></ul>
      <div class="drawer-foot">
        <div class="total-row"><span>Total</span><strong id="cart-total">$0.00</strong></div>
        <button id="checkout-btn" class="btn-primary full" type="button">Place Order</button>
      </div>
    </div>
  </aside>
</body>
</html>`,
    },
    {
      path: "styles.css",
      language: "css",
      content: `@keyframes popIn {
  from { opacity: 0; transform: translateY(14px) scale(0.98); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes drawerSlide {
  from { transform: translateX(100%); }
  to { transform: translateX(0); }
}
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: system-ui, -apple-system, sans-serif; background: #f8fafc; color: #0f172a; line-height: 1.5; }
.topbar { position: sticky; top: 0; z-index: 20; background: #ffffff; border-bottom: 1px solid #e2e8f0; padding: 12px 24px; display: flex; justify-content: space-between; align-items: center; gap: 14px; flex-wrap: wrap; }
.brand-row { display: flex; align-items: center; gap: 10px; }
.loc-pill { font-size: 0.74rem; padding: 3px 10px; border-radius: 999px; background: ${accentSoft}; color: ${accent}; font-weight: 600; }
.top-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
#store-search { padding: 8px 12px; border: 1px solid #cbd5e1; border-radius: 10px; min-width: 210px; font-size: 0.85rem; }
.cart-btn { background: #0f172a; color: #fff; border: none; padding: 8px 14px; border-radius: 10px; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; }
.cart-badge { background: ${accent}; color: #fff; padding: 1px 7px; border-radius: 999px; font-size: 0.75rem; }
.container { max-width: 1120px; margin: 0 auto; padding: 24px; }
.hero { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 20px; padding: 26px; display: grid; grid-template-columns: 1.2fr 0.8fr; gap: 22px; align-items: center; margin-bottom: 22px; animation: popIn 0.45s ease both; }
.deal-tag { display: inline-block; font-size: 0.72rem; font-weight: 700; color: ${accent}; background: ${accentSoft}; padding: 4px 10px; border-radius: 999px; margin-bottom: 10px; }
.hero h1 { font-size: clamp(1.7rem, 3vw, 2.3rem); letter-spacing: -0.02em; margin-bottom: 8px; }
.hero p { color: #475569; font-size: 0.92rem; margin-bottom: 16px; }
.hero-cta { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.hero-art svg { width: 100%; height: auto; display: block; }
.btn-primary { background: ${accent}; color: #fff; border: none; padding: 10px 18px; border-radius: 10px; font-weight: 600; cursor: pointer; transition: transform 0.15s ease, opacity 0.15s ease; }
.btn-primary:hover { transform: translateY(-1px); opacity: 0.94; }
.btn-primary.full { width: 100%; margin-top: 10px; }
.toast { font-size: 0.82rem; font-weight: 600; color: #059669; }
.cats { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 18px; }
.cat-chip { background: #fff; border: 1px solid #cbd5e1; color: #334155; padding: 7px 14px; border-radius: 999px; font-size: 0.82rem; font-weight: 500; cursor: pointer; transition: all 0.15s ease; }
.cat-chip.active { background: ${accent}; border-color: ${accent}; color: #fff; }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; }
.card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; transition: transform 0.2s ease, box-shadow 0.2s ease; animation: popIn 0.45s ease both; }
.card:hover { transform: translateY(-4px); box-shadow: 0 14px 28px rgba(15,23,42,0.08); }
.card-art { height: 132px; display: flex; align-items: center; justify-content: center; border-bottom: 1px solid #f1f5f9; }
.card-body { padding: 16px; }
.card-meta { display: flex; justify-content: space-between; font-size: 0.75rem; color: #64748b; margin-bottom: 6px; }
.card h3 { font-size: 1rem; margin-bottom: 10px; }
.card-foot { display: flex; justify-content: space-between; align-items: center; }
.price { font-size: 1.05rem; font-weight: 700; }
.add-btn { background: #0f172a; color: #fff; border: none; padding: 7px 13px; border-radius: 8px; font-size: 0.8rem; font-weight: 600; cursor: pointer; }
.add-btn:hover { background: ${accent}; }
.drawer { position: fixed; inset: 0; background: rgba(15,23,42,0.5); display: flex; justify-content: flex-end; z-index: 40; }
.drawer.hidden { display: none; }
.drawer-panel { width: 100%; max-width: 360px; background: #fff; height: 100%; padding: 20px; display: flex; flex-direction: column; animation: drawerSlide 0.22s ease both; }
.drawer-head { display: flex; justify-content: space-between; align-items: center; padding-bottom: 14px; border-bottom: 1px solid #e2e8f0; }
.icon-btn { border: 1px solid #cbd5e1; background: #fff; padding: 5px 10px; border-radius: 8px; cursor: pointer; }
.cart-list { list-style: none; flex: 1; overflow-y: auto; padding: 14px 0; display: flex; flex-direction: column; gap: 10px; }
.cart-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 10px; border: 1px solid #e2e8f0; border-radius: 10px; font-size: 0.86rem; }
.qty-box { display: flex; align-items: center; gap: 6px; }
.qty-box button { width: 24px; height: 24px; border-radius: 6px; border: 1px solid #cbd5e1; background: #f8fafc; cursor: pointer; font-weight: 700; }
.drawer-foot { border-top: 1px solid #e2e8f0; padding-top: 14px; }
.total-row { display: flex; justify-content: space-between; font-size: 1rem; }
@media (max-width: 780px) { .hero { grid-template-columns: 1fr; } }`,
    },
    {
      path: "app.js",
      language: "ts",
      content: `const catalog = ${catalogJson};
let activeCat = "All";
let search = "";
let cart = [];

const grid = document.getElementById("catalog-grid");
const cartCount = document.getElementById("cart-count");
const cartTotal = document.getElementById("cart-total");
const cartItemsEl = document.getElementById("cart-items");
const drawer = document.getElementById("cart-drawer");
const toast = document.getElementById("order-toast");

function showToast(msg) {
  if (toast) toast.textContent = msg;
}

function makeArtworkSvg(item) {
  return '<svg width="112" height="84" viewBox="0 0 112 84" fill="none">' +
    '<rect x="6" y="6" width="100" height="72" rx="14" fill="' + item.hue + '" fill-opacity="0.16"/>' +
    '<circle cx="56" cy="42" r="24" fill="' + item.hue + '"/>' +
    '<circle cx="56" cy="42" r="10" fill="#ffffff" fill-opacity="0.88"/>' +
    '</svg>';
}

function renderCatalog() {
  if (!grid) return;
  const items = catalog.filter((item) => {
    const catOk = activeCat === "All" || item.cat === activeCat;
    const qOk = !search || item.name.toLowerCase().includes(search) || item.vendor.toLowerCase().includes(search);
    return catOk && qOk;
  });
  grid.innerHTML = "";
  items.forEach((item) => {
    const card = document.createElement("article");
    card.className = "card";
    card.innerHTML = '<div class="card-art">' + makeArtworkSvg(item) + '</div>' +
      '<div class="card-body">' +
      '<div class="card-meta"><span>' + item.vendor + '</span><span>★ ' + item.rating + '</span></div>' +
      '<h3>' + item.name + '</h3>' +
      '<div class="card-foot"><span class="price">$' + item.price.toFixed(2) + '</span><button type="button" class="add-btn">+ Add to Cart</button></div>' +
      '</div>';
    card.querySelector(".add-btn").addEventListener("click", () => {
      const existing = cart.find((c) => c.id === item.id);
      if (existing) existing.qty += 1;
      else cart.push({ id: item.id, name: item.name, price: item.price, qty: 1 });
      renderCart();
      showToast("Added " + item.name + " to cart");
    });
    grid.appendChild(card);
  });
}

function renderCart() {
  const totalQty = cart.reduce((sum, c) => sum + c.qty, 0);
  const totalAmt = cart.reduce((sum, c) => sum + c.qty * c.price, 0);
  if (cartCount) cartCount.textContent = String(totalQty);
  if (cartTotal) cartTotal.textContent = "$" + totalAmt.toFixed(2);
  if (!cartItemsEl) return;
  cartItemsEl.innerHTML = "";
  if (cart.length === 0) {
    cartItemsEl.innerHTML = '<li class="cart-row"><span>Your cart is empty — add items to test live checkout.</span></li>';
    return;
  }
  cart.forEach((entry) => {
    const li = document.createElement("li");
    li.className = "cart-row";
    li.innerHTML = '<div><strong>' + entry.name + '</strong><div>$' + (entry.price * entry.qty).toFixed(2) + '</div></div>' +
      '<div class="qty-box"><button type="button" data-d="-1">-</button><span>' + entry.qty + '</span><button type="button" data-d="1">+</button></div>';
    li.querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => {
        entry.qty += Number(btn.getAttribute("data-d"));
        cart = cart.filter((c) => c.qty > 0);
        renderCart();
      });
    });
    cartItemsEl.appendChild(li);
  });
}

document.querySelectorAll(".cat-chip").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".cat-chip").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    activeCat = btn.getAttribute("data-cat") || "All";
    renderCatalog();
  });
});

document.getElementById("store-search")?.addEventListener("input", (e) => {
  search = e.target.value.trim().toLowerCase();
  renderCatalog();
});

document.getElementById("cart-open-btn")?.addEventListener("click", () => drawer?.classList.remove("hidden"));
document.getElementById("cart-close-btn")?.addEventListener("click", () => drawer?.classList.add("hidden"));
document.getElementById("promo-btn")?.addEventListener("click", () => {
  document.getElementById("catalog-grid")?.scrollIntoView({ behavior: "smooth" });
});
document.getElementById("checkout-btn")?.addEventListener("click", () => {
  if (cart.length === 0) { showToast("Add at least 1 item first."); return; }
  cart = [];
  renderCart();
  drawer?.classList.add("hidden");
  showToast("Order confirmed! Tracking live dispatch.");
});

renderCatalog();
renderCart();`,
    },
  ];
}

/**
 * Interactive music / streaming media player clone with geometric album cover SVGs,
 * live playlist filter, animated equalizer bars, Web Audio synth playback, and scrubber.
 */
export function buildMediaPlayerCloneFiles(title: string): ProjectFile[] {
  const brand = title.trim() || "Spotify Web Player";
  return [
    {
      path: "index.html",
      language: "html",
      content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(brand)}</title>
</head>
<body>
  <div class="layout">
    <aside class="sidebar">
      <div class="logo-row">
        <svg width="26" height="26" viewBox="0 0 28 28" fill="none">
          <circle cx="14" cy="14" r="14" fill="#1db954"/>
          <path d="M8 11c4-1 9-.6 12 1.2M9 15c3.5-.8 7.5-.4 10 1M10 18.8c2.6-.5 5.6-.3 7.5.8" stroke="#09090b" stroke-width="2" stroke-linecap="round"/>
        </svg>
        <strong>${esc(brand)}</strong>
      </div>
      <nav class="nav">
        <button type="button" class="nav-btn active" data-view="all">All Releases</button>
        <button type="button" class="nav-btn" data-view="liked">Liked Songs</button>
      </nav>
      <div class="eq-card">
        <span class="eq-label">Live Visualizer</span>
        <div id="eq-bars" class="eq-bars"><span></span><span></span><span></span><span></span><span></span></div>
      </div>
    </aside>
    <main class="main">
      <header class="head">
        <h1>Now Trending</h1>
        <input id="track-search" type="search" placeholder="Search tracks or artists..." />
      </header>
      <section id="track-list" class="tracks"></section>
    </main>
  </div>
  <footer class="player">
    <div class="now-info">
      <div id="now-art" class="mini-art"></div>
      <div><strong id="now-title">Midnight Horizon</strong><div id="now-artist" class="muted">Nova Pulse</div></div>
    </div>
    <div class="controls">
      <div class="ctrl-btns">
        <button id="prev-btn" type="button">Prev</button>
        <button id="play-btn" class="play" type="button">Play</button>
        <button id="next-btn" type="button">Next</button>
      </div>
      <input id="scrubber" type="range" min="0" max="100" value="18" aria-label="Track progress" />
    </div>
    <div class="vol-wrap">Vol <input id="vol" type="range" min="0" max="100" value="70" aria-label="Volume" /></div>
  </footer>
</body>
</html>`,
    },
    {
      path: "styles.css",
      language: "css",
      content: `@keyframes eqDance {
  0%, 100% { height: 22%; }
  50% { height: 95%; }
}
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: system-ui, -apple-system, sans-serif; background: #09090b; color: #f4f4f5; min-height: 100vh; display: flex; flex-direction: column; }
.layout { flex: 1; display: grid; grid-template-columns: 230px 1fr; padding-bottom: 84px; }
.sidebar { background: #111114; border-right: 1px solid #27272a; padding: 20px; display: flex; flex-direction: column; gap: 18px; }
.logo-row { display: flex; align-items: center; gap: 10px; font-size: 0.95rem; }
.nav { display: flex; flex-direction: column; gap: 6px; }
.nav-btn { text-align: left; background: transparent; border: 1px solid transparent; color: #a1a1aa; padding: 9px 12px; border-radius: 10px; cursor: pointer; font-weight: 500; }
.nav-btn.active { background: #18181b; border-color: #27272a; color: #fff; }
.eq-card { margin-top: auto; background: #18181b; border: 1px solid #27272a; border-radius: 12px; padding: 12px; }
.eq-label { display: block; font-size: 0.72rem; color: #a1a1aa; margin-bottom: 10px; }
.eq-bars { display: flex; align-items: flex-end; gap: 5px; height: 34px; }
.eq-bars span { flex: 1; background: #1db954; border-radius: 4px; height: 25%; transition: height 0.2s ease; }
.eq-bars.playing span { animation: eqDance 0.75s ease-in-out infinite; }
.eq-bars.playing span:nth-child(2) { animation-delay: 0.12s; }
.eq-bars.playing span:nth-child(3) { animation-delay: 0.24s; }
.eq-bars.playing span:nth-child(4) { animation-delay: 0.08s; }
.eq-bars.playing span:nth-child(5) { animation-delay: 0.3s; }
.main { padding: 24px; }
.head { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 20px; flex-wrap: wrap; }
#track-search { background: #18181b; border: 1px solid #27272a; color: #fff; padding: 8px 12px; border-radius: 999px; min-width: 220px; }
.tracks { display: flex; flex-direction: column; gap: 10px; }
.track { display: grid; grid-template-columns: auto 1fr auto auto; align-items: center; gap: 14px; background: #18181b; border: 1px solid #27272a; padding: 12px 14px; border-radius: 14px; cursor: pointer; transition: transform 0.15s ease, border-color 0.15s ease; }
.track:hover { transform: translateX(3px); border-color: #1db954; }
.track.active { border-color: #1db954; background: #13221a; }
.art svg { width: 46px; height: 46px; border-radius: 10px; display: block; }
.muted { font-size: 0.8rem; color: #a1a1aa; }
.like-btn { background: transparent; border: 1px solid #27272a; color: #a1a1aa; padding: 5px 10px; border-radius: 8px; cursor: pointer; font-size: 0.78rem; }
.like-btn.liked { color: #1db954; border-color: #1db954; }
.player { position: fixed; bottom: 0; left: 0; right: 0; background: #141417; border-top: 1px solid #27272a; padding: 12px 20px; display: grid; grid-template-columns: 1fr 1.4fr 0.7fr; align-items: center; gap: 14px; }
.now-info { display: flex; align-items: center; gap: 10px; }
.mini-art svg { width: 40px; height: 40px; border-radius: 8px; }
.controls { display: flex; flex-direction: column; align-items: center; gap: 6px; }
.ctrl-btns { display: flex; gap: 8px; }
.ctrl-btns button { background: #27272a; border: none; color: #fff; padding: 6px 12px; border-radius: 999px; cursor: pointer; font-size: 0.78rem; font-weight: 600; }
.ctrl-btns .play { background: #1db954; color: #09090b; }
#scrubber { width: 100%; accent-color: #1db954; }
.vol-wrap { display: flex; align-items: center; justify-content: flex-end; gap: 8px; font-size: 0.78rem; color: #a1a1aa; }
.vol-wrap input { width: 90px; accent-color: #1db954; }
@media (max-width: 720px) { .layout { grid-template-columns: 1fr; } .player { grid-template-columns: 1fr; position: static; } }`,
    },
    {
      path: "app.js",
      language: "ts",
      content: `const tracks = [
  { id: 1, title: "Midnight Horizon", artist: "Nova Pulse", dur: "3:42", hue: "#1db954", freq: 261.6, liked: true },
  { id: 2, title: "Neon Skyline", artist: "Cassette Club", dur: "4:08", hue: "#3b82f6", freq: 293.7, liked: false },
  { id: 3, title: "Solar Drift", artist: "Kairo Beats", dur: "3:19", hue: "#f59e0b", freq: 329.6, liked: true },
  { id: 4, title: "Velvet Echoes", artist: "Mira Lane", dur: "3:55", hue: "#ec4899", freq: 392.0, liked: false },
];
let currentIdx = 0;
let playing = false;
let view = "all";
let query = "";
let progress = 18;
let tickTimer = null;

function coverSvg(hue) {
  return '<svg viewBox="0 0 48 48" fill="none"><rect width="48" height="48" rx="10" fill="#27272a"/><circle cx="24" cy="24" r="14" fill="' + hue + '"/><circle cx="24" cy="24" r="5" fill="#09090b"/></svg>';
}

function playSynthTone(freq) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.value = freq;
    gain.gain.value = (Number(document.getElementById("vol")?.value || 70) / 100) * 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
    osc.stop(ctx.currentTime + 0.36);
  } catch {}
}

function render() {
  const list = document.getElementById("track-list");
  if (!list) return;
  const visible = tracks.filter((t) => {
    const viewOk = view === "all" || t.liked;
    const qOk = !query || t.title.toLowerCase().includes(query) || t.artist.toLowerCase().includes(query);
    return viewOk && qOk;
  });
  list.innerHTML = "";
  visible.forEach((t) => {
    const idx = tracks.indexOf(t);
    const row = document.createElement("div");
    row.className = "track" + (idx === currentIdx ? " active" : "");
    row.innerHTML = '<div class="art">' + coverSvg(t.hue) + '</div>' +
      '<div><strong>' + t.title + '</strong><div class="muted">' + t.artist + '</div></div>' +
      '<button type="button" class="like-btn' + (t.liked ? " liked" : "") + '">' + (t.liked ? "♥ Liked" : "♡ Like") + '</button>' +
      '<span class="muted">' + t.dur + '</span>';
    row.querySelector(".like-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      t.liked = !t.liked;
      render();
    });
    row.addEventListener("click", () => {
      currentIdx = idx;
      progress = 0;
      setPlaying(true);
      playSynthTone(t.freq);
      render();
    });
    list.appendChild(row);
  });

  const cur = tracks[currentIdx] || tracks[0];
  document.getElementById("now-title").textContent = cur.title;
  document.getElementById("now-artist").textContent = cur.artist;
  document.getElementById("now-art").innerHTML = coverSvg(cur.hue);
}

function setPlaying(next) {
  playing = next;
  const btn = document.getElementById("play-btn");
  const eq = document.getElementById("eq-bars");
  if (btn) btn.textContent = playing ? "Pause" : "Play";
  if (eq) eq.classList.toggle("playing", playing);
  if (tickTimer) { clearInterval(tickTimer); tickTimer = null; }
  if (playing) {
    tickTimer = setInterval(() => {
      progress = (progress + 2) % 100;
      const scr = document.getElementById("scrubber");
      if (scr) scr.value = String(progress);
    }, 500);
  }
}

document.getElementById("play-btn")?.addEventListener("click", () => {
  setPlaying(!playing);
  if (playing) playSynthTone(tracks[currentIdx].freq);
});
document.getElementById("prev-btn")?.addEventListener("click", () => {
  currentIdx = (currentIdx - 1 + tracks.length) % tracks.length;
  progress = 0;
  setPlaying(true);
  render();
});
document.getElementById("next-btn")?.addEventListener("click", () => {
  currentIdx = (currentIdx + 1) % tracks.length;
  progress = 0;
  setPlaying(true);
  render();
});
document.getElementById("track-search")?.addEventListener("input", (e) => {
  query = e.target.value.trim().toLowerCase();
  render();
});
document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    view = btn.getAttribute("data-view") || "all";
    render();
  });
});

render();`,
    },
  ];
}

/**
 * Interactive analytics / SaaS CRM dashboard clone with SVG bar chart, KPI motion,
 * period switching, search/status filtering, slide-over drawer, and create modal.
 */
export function buildAnalyticsDashboardCloneFiles(title: string): ProjectFile[] {
  const brand = title.trim() || "Stripe Billing & CRM";
  return [
    {
      path: "index.html",
      language: "html",
      content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(brand)}</title>
</head>
<body>
  <div class="shell">
    <header class="topbar">
      <div><span class="tag">LIVE REVENUE &amp; CRM</span><h1>${esc(brand)}</h1></div>
      <div class="actions">
        <button id="period-btn" class="btn-ghost" type="button">Last 6 Months</button>
        <button id="new-inv-btn" class="btn-primary" type="button">+ New Invoice</button>
      </div>
    </header>
    <section class="kpis">
      <article class="kpi"><span>Monthly Recurring</span><strong id="kpi-mrr">$48,920</strong></article>
      <article class="kpi"><span>Paid Invoices</span><strong id="kpi-paid">3</strong></article>
      <article class="kpi"><span>Net Retention</span><strong>108.4%</strong></article>
    </section>
    <section class="chart-card">
      <div class="chart-head"><h2>Revenue Growth</h2><span class="muted">Interactive SVG Telemetry</span></div>
      <svg id="rev-chart" viewBox="0 0 600 170" class="chart-svg"></svg>
    </section>
    <section class="table-card">
      <div class="table-head">
        <input id="cust-search" type="search" placeholder="Filter customers..." />
        <div class="tabs">
          <button type="button" class="tab active" data-st="All">All</button>
          <button type="button" class="tab" data-st="Paid">Paid</button>
          <button type="button" class="tab" data-st="Pending">Pending</button>
        </div>
      </div>
      <div id="inv-rows" class="rows"></div>
    </section>
  </div>
  <div id="inv-modal" class="modal hidden">
    <form id="inv-form" class="modal-card">
      <h3>Create Invoice</h3>
      <input id="inv-cust" type="text" required placeholder="Customer name" />
      <input id="inv-amt" type="number" min="10" required placeholder="Amount ($)" />
      <div class="actions"><button id="inv-cancel" type="button" class="btn-ghost">Cancel</button><button type="submit" class="btn-primary">Issue Invoice</button></div>
    </form>
  </div>
</body>
</html>`,
    },
    {
      path: "styles.css",
      language: "css",
      content: `@keyframes riseBar { from { transform: scaleY(0); } to { transform: scaleY(1); } }
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: system-ui, -apple-system, sans-serif; background: #f8fafc; color: #0f172a; padding: 24px; }
.shell { max-width: 1040px; margin: 0 auto; display: flex; flex-direction: column; gap: 18px; }
.topbar { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; }
.tag { font-size: 0.7rem; font-weight: 700; color: #2563eb; background: #dbeafe; padding: 3px 10px; border-radius: 999px; display: inline-block; margin-bottom: 4px; }
.actions { display: flex; gap: 8px; }
.btn-primary { background: #2563eb; color: #fff; border: none; padding: 9px 14px; border-radius: 10px; font-weight: 600; cursor: pointer; }
.btn-ghost { background: #fff; color: #0f172a; border: 1px solid #cbd5e1; padding: 9px 14px; border-radius: 10px; font-weight: 500; cursor: pointer; }
.kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 14px; }
.kpi { background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 18px; }
.kpi span { display: block; font-size: 0.78rem; color: #64748b; }
.kpi strong { font-size: 1.65rem; margin-top: 4px; display: block; }
.chart-card, .table-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 18px; }
.chart-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
.muted { font-size: 0.8rem; color: #64748b; }
.chart-svg { width: 100%; height: 170px; display: block; }
.chart-svg rect { transform-origin: bottom; animation: riseBar 0.45s ease both; }
.table-head { display: flex; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }
#cust-search { padding: 8px 12px; border: 1px solid #cbd5e1; border-radius: 9px; min-width: 210px; }
.tabs { display: flex; gap: 6px; }
.tab { background: #f8fafc; border: 1px solid #cbd5e1; padding: 6px 12px; border-radius: 8px; cursor: pointer; font-size: 0.8rem; }
.tab.active { background: #0f172a; border-color: #0f172a; color: #fff; }
.rows { display: flex; flex-direction: column; gap: 8px; }
.row { display: flex; justify-content: space-between; align-items: center; padding: 12px; border: 1px solid #e2e8f0; border-radius: 10px; font-size: 0.88rem; }
.badge { padding: 3px 9px; border-radius: 999px; font-size: 0.74rem; font-weight: 600; cursor: pointer; }
.badge.Paid { background: #d1fae5; color: #065f46; }
.badge.Pending { background: #fef3c7; color: #92400e; }
.modal { position: fixed; inset: 0; background: rgba(15,23,42,0.55); display: flex; align-items: center; justify-content: center; z-index: 40; }
.modal.hidden { display: none; }
.modal-card { background: #fff; padding: 20px; border-radius: 14px; width: 100%; max-width: 360px; display: flex; flex-direction: column; gap: 10px; }
.modal-card input { padding: 9px 11px; border: 1px solid #cbd5e1; border-radius: 8px; }`,
    },
    {
      path: "app.js",
      language: "ts",
      content: `const invoices = [
  { id: "INV-104", customer: "Acme Robotics", amount: 1250, status: "Paid" },
  { id: "INV-105", customer: "Northwind Cloud", amount: 2400, status: "Paid" },
  { id: "INV-106", customer: "Lumina Studio", amount: 890, status: "Pending" },
  { id: "INV-107", customer: "Vertex Labs", amount: 1750, status: "Paid" },
];
let statusFilter = "All";
let query = "";
let longRange = false;

function drawChart() {
  const svg = document.getElementById("rev-chart");
  if (!svg) return;
  const bars = longRange ? [34, 48, 56, 62, 74, 88] : [52, 60, 58, 72, 81, 94];
  const labels = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  svg.innerHTML = bars.map((val, i) => {
    const h = Math.round((val / 100) * 124);
    const x = 35 + i * 92;
    const y = 140 - h;
    return '<rect x="' + x + '" y="' + y + '" width="48" height="' + h + '" rx="8" fill="#2563eb"/>' +
      '<text x="' + (x + 24) + '" y="160" text-anchor="middle" font-size="12" fill="#64748b">' + labels[i] + '</text>';
  }).join("");
}

function render() {
  const rows = document.getElementById("inv-rows");
  if (!rows) return;
  const list = invoices.filter((inv) => {
    const stOk = statusFilter === "All" || inv.status === statusFilter;
    const qOk = !query || inv.customer.toLowerCase().includes(query) || inv.id.toLowerCase().includes(query);
    return stOk && qOk;
  });
  rows.innerHTML = "";
  list.forEach((inv) => {
    const el = document.createElement("div");
    el.className = "row";
    el.innerHTML = '<div><strong>' + inv.customer + '</strong> <span class="muted">· ' + inv.id + '</span></div>' +
      '<div class="actions"><span class="badge ' + inv.status + '">' + inv.status + '</span><strong>$' + inv.amount.toLocaleString() + '</strong></div>';
    el.querySelector(".badge").addEventListener("click", () => {
      inv.status = inv.status === "Paid" ? "Pending" : "Paid";
      render();
    });
    rows.appendChild(el);
  });
  document.getElementById("kpi-paid").textContent = String(invoices.filter((i) => i.status === "Paid").length);
  const sum = invoices.reduce((acc, i) => acc + i.amount, 0) + 42630;
  document.getElementById("kpi-mrr").textContent = "$" + sum.toLocaleString();
}

document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    statusFilter = btn.getAttribute("data-st") || "All";
    render();
  });
});

document.getElementById("cust-search")?.addEventListener("input", (e) => {
  query = e.target.value.trim().toLowerCase();
  render();
});
document.getElementById("period-btn")?.addEventListener("click", (e) => {
  longRange = !longRange;
  e.target.textContent = longRange ? "Last 12 Months" : "Last 6 Months";
  drawChart();
});
document.getElementById("new-inv-btn")?.addEventListener("click", () => document.getElementById("inv-modal")?.classList.remove("hidden"));
document.getElementById("inv-cancel")?.addEventListener("click", () => document.getElementById("inv-modal")?.classList.add("hidden"));
document.getElementById("inv-form")?.addEventListener("submit", (e) => {
  e.preventDefault();
  const cust = document.getElementById("inv-cust").value.trim();
  const amt = Number(document.getElementById("inv-amt").value);
  if (!cust || !amt) return;
  invoices.unshift({ id: "INV-" + (108 + invoices.length), customer: cust, amount: amt, status: "Pending" });
  e.target.reset();
  document.getElementById("inv-modal")?.classList.add("hidden");
  render();
});

drawChart();
render();`,
    },
  ];
}
