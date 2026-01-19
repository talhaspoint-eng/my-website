/* Aurora Unstitched — app.js (large version)
   Features:
   - Catalog: per-meter fabrics + fixed suits with variants
   - Cart: add/remove, meters and qty editing, persist (localStorage), merge per color
   - Wishlist and recently viewed
   - Coupons: percentage, fixed, fabric-only, suit-only, min subtotal
   - Shipping rules: free threshold, tiered, location scaffolding
   - Tax: configurable rate
   - Currency: PKR formatting and cross-locale fallback
   - i18n: en/ur skeleton, runtime language switch
   - Router: hash-based to handle home/products/cart/wishlist
   - Events bus: decoupled UI reactions
   - Animations: small drawer transition hooks
   - Accessibility helpers: focus traps and ARIA toggles
   - Analytics (mock): track key events
   - Validation: meters clamp, inventory check scaffolding
   - Data: mock stock, variants with color-specific pricing
*/

/* ===========================
   Global configuration
=========================== */
const CONFIG = {
  currency: "PKR",
  locale: "en-PK",
  taxRate: 0.05,               // 5% VAT demo
  freeShippingThreshold: 12000,
  shippingTiers: [
    { upto: 4999, price: 299 },
    { upto: 11999, price: 199 },
    { upto: Infinity, price: 0 }, // free over threshold handled separately
  ],
  meterStepDefault: 0.5,
  inventoryEnabled: true,
  animations: true,
  languages: ["en", "ur"],
  defaultLanguage: "en",
};

/* ===========================
   i18n strings (simplified)
=========================== */
const I18N = {
  en: {
    cartEmpty: "Your cart is empty",
    cartHint: "Add fabrics or suit sets.",
    checkoutDemo: "Checkout demo — add your payment gateway integration here.",
    meters: "Meters",
    quantity: "Quantity",
    color: "Color",
    remove: "Remove",
    subtotal: "Subtotal",
    shipping: "Shipping",
    tax: "Tax",
    total: "Total",
    coupon: "Coupon",
    apply: "Apply",
    invalidCoupon: "Invalid coupon.",
    appliedCoupon: "Coupon applied.",
    wishlist: "Wishlist",
    addToWishlist: "Add to wishlist",
    removeFromWishlist: "Remove from wishlist",
    addedToCart: "Added to cart",
    outOfStock: "Out of stock for selected variant",
    searchPlaceholder: "Search fabric or brand…",
    filterAll: "All",
    filterLawn: "Lawn",
    filterChiffon: "Chiffon",
    filterKhaddar: "Khaddar",
    filter2pc: "2-Piece Suit",
    filter3pc: "3-Piece Suit",
  },
  ur: {
    cartEmpty: "?? ?? ????? ???? ??",
    cartHint: "???? ?? ??? ??? ???? ?????",
    checkoutDemo: "??? ??? ???? — ???? ??????? ??? ?? ???? ?????",
    meters: "????",
    quantity: "?????",
    color: "???",
    remove: "??? ????",
    subtotal: "???? ??????",
    shipping: "??????",
    tax: "????",
    total: "??",
    coupon: "????",
    apply: "???? ????",
    invalidCoupon: "??? ?????",
    appliedCoupon: "???? ???? ?? ????",
    wishlist: "???????",
    addToWishlist: "??????? ??? ???? ????",
    removeFromWishlist: "??????? ?? ??????",
    addedToCart: "????? ??? ???? ??? ???",
    outOfStock: "????? ??????? ?? ??? ????? ?????? ????",
    searchPlaceholder: "???? ?? ????? ???? ????…",
    filterAll: "??",
    filterLawn: "???",
    filterChiffon: "?????",
    filterKhaddar: "????",
    filter2pc: "?? ??? ???",
    filter3pc: "??? ??? ???",
  },
};
let LANG = CONFIG.defaultLanguage;

/* ===========================
   Utilities
=========================== */
const fmtCurrency = (n) => `${CONFIG.currency} ${n.toLocaleString(CONFIG.locale)}`;
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const roundStep = (v, step) => Number((Math.round(v / step) * step).toFixed(2));
const uid = () => Math.random().toString(36).slice(2, 9);
const el = (sel) => document.querySelector(sel);
const els = (sel) => document.querySelectorAll(sel);
const t = (key) => (I18N[LANG] && I18N[LANG][key]) || I18N.en[key] || key;

/* ===========================
   Event bus (pub/sub)
=========================== */
const Bus = (() => {
  const map = new Map();
  return {
    on(evt, cb) {
      if (!map.has(evt)) map.set(evt, new Set());
      map.get(evt).add(cb);
    },
    off(evt, cb) {
      if (map.has(evt)) map.get(evt).delete(cb);
    },
    emit(evt, payload) {
      if (map.has(evt)) for (const cb of map.get(evt)) cb(payload);
    },
  };
})();

/* ===========================
   Analytics (mock)
=========================== */
const Analytics = {
  track(event, data = {}) {
    // In real use, send to GA/Segment/your backend
    console.debug("[analytics]", event, data);
  },
};

/* ===========================
   Catalog data with stock and variant pricing
=========================== */
// type: "fabric" (per-meter) or "set" (fixed 2pc/3pc)
// Some colors have premium per-meter pricing
const CATALOG = [
  {
    id: "lw-001",
    type: "fabric",
    name: "Printed Lawn",
    brand: "Aurora",
    category: "lawn",
    basePricePerMeter: 1599,
    colorPrices: { Rose: 1599, Teal: 1699, Mustard: 1599 },
    minMeters: 2.0,
    maxMeters: 10.0,
    step: 0.5,
    colors: ["Rose", "Teal", "Mustard"],
    image: "https://images.unsplash.com/photo-1542831371-29b0f74f9713?q=80&w=600",
    stockMeters: { Rose: 20, Teal: 12, Mustard: 18 },
  },
  {
    id: "cf-101",
    type: "fabric",
    name: "Soft Chiffon",
    brand: "Nova",
    category: "chiffon",
    basePricePerMeter: 2199,
    colorPrices: { Black: 2199, Emerald: 2299, Ivory: 2199 },
    minMeters: 2.5,
    maxMeters: 8.0,
    step: 0.5,
    colors: ["Black", "Emerald", "Ivory"],
    image: "https://images.unsplash.com/photo-1512436991641-6745cdb1723f?q=80&w=600",
    stockMeters: { Black: 8, Emerald: 5, Ivory: 10 },
  },
  {
    id: "kd-201",
    type: "fabric",
    name: "Winter Khaddar",
    brand: "Helix",
    category: "khaddar",
    basePricePerMeter: 2499,
    colorPrices: { Maroon: 2499, Charcoal: 2499, Navy: 2599 },
    minMeters: 2.0,
    maxMeters: 12.0,
    step: 0.5,
    colors: ["Maroon", "Charcoal", "Navy"],
    image: "https://images.unsplash.com/photo-1519362005912-95a2b31df44f?q=80&w=600",
    stockMeters: { Maroon: 22, Charcoal: 16, Navy: 9 },
  },
  {
    id: "s2-301",
    type: "set",
    name: "2-Piece Lawn Suit",
    brand: "Pulse",
    category: "suit-2pc",
    price: 4999,
    pieces: "Shirt + Dupatta",
    colors: ["Lavender", "Sea Green"],
    image: "https://images.unsplash.com/photo-1503341455253-b2e723bb3dbb?q=80&w=600",
    stock: { Lavender: 7, "Sea Green": 12 },
  },
  {
    id: "s3-302",
    type: "set",
    name: "3-Piece Chiffon Suit",
    brand: "Aurora",
    category: "suit-3pc",
    price: 7999,
    pieces: "Shirt + Trouser + Dupatta",
    colors: ["Ruby", "Sapphire"],
    image: "https://images.unsplash.com/photo-1544025162-d76694265947?q=80&w=600",
    stock: { Ruby: 5, Sapphire: 4 },
  },
];

/* ===========================
   Coupons and promotions
=========================== */
const COUPONS = [
  { code: "WELCOME10", type: "percent", value: 0.10, minSubtotal: 5000 },
  { code: "FABRIC200", type: "fixed", value: 200, appliesTo: "fabric", minSubtotal: 2000 },
  { code: "SUIT500", type: "fixed", value: 500, appliesTo: "set", minSubtotal: 6000 },
  { code: "FREESHIP", type: "shipping", value: "free", minSubtotal: 0 },
];

/* ===========================
   Persistence layer
=========================== */
const Storage = {
  keys: {
    cart: "aurora_unstitched_cart_v2",
    wishlist: "aurora_unstitched_wishlist",
    viewed: "aurora_unstitched_viewed",
    lang: "aurora_unstitched_lang",
    coupon: "aurora_unstitched_coupon",
  },
  read(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  },
  write(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {}
  },
};

/* ===========================
   Store state (single source)
=========================== */
const State = {
  cart: Storage.read(Storage.keys.cart, []),
  wishlist: Storage.read(Storage.keys.wishlist, []),
  viewed: Storage.read(Storage.keys.viewed, []),
  coupon: Storage.read(Storage.keys.coupon, null),
  language: Storage.read(Storage.keys.lang, CONFIG.defaultLanguage),
};

/* ===========================
   Router (hash based)
=========================== */
const Router = (() => {
  const routes = new Map();
  function mount() {
    window.addEventListener("hashchange", render);
    render();
  }
  function path() {
    return location.hash.replace(/^#/, "") || "/";
  }
  function add(route, handler) {
    routes.set(route, handler);
  }
  function render() {
    const p = path();
    const handler = routes.get(p) || routes.get("/") || (() => {});
    handler();
    Bus.emit("route:change", p);
  }
  return { add, mount, path };
})();

/* ===========================
   Inventory helpers
=========================== */
const Inventory = {
  fabricPrice(p, color) {
    return (p.colorPrices && p.colorPrices[color]) || p.basePricePerMeter;
  },
  fabricAvailableMeters(p, color) {
    const stock = p.stockMeters?.[color] ?? Infinity;
    // Reserve meters already in cart for same color
    const reserved = State.cart
      .filter((i) => i.type === "fabric" && i.id === p.id && i.color === color)
      .reduce((s, i) => s + i.meters, 0);
    return Math.max(0, stock - reserved);
  },
  setAvailableQty(p, color) {
    const stock = p.stock?.[color] ?? Infinity;
    const reserved = State.cart
      .filter((i) => i.type === "set" && i.id === p.id && i.color === color)
      .reduce((s, i) => s + i.qty, 0);
    return Math.max(0, stock - reserved);
  },
};

/* ===========================
   Cart API
=========================== */
const CartAPI = {
  addFabric(p, color, meters) {
    // Validation with inventory
    const step = p.step ?? CONFIG.meterStepDefault;
    meters = roundStep(meters, step);
    const available = Inventory.fabricAvailableMeters(p, color);
    if (CONFIG.inventoryEnabled && meters > available) {
      alert(t("outOfStock"));
      return false;
    }
    const key = `${p.id}:${color}`;
    const idx = State.cart.findIndex((i) => i.key === key);
    if (idx > -1) {
      State.cart[idx].meters = roundStep(State.cart[idx].meters + meters, step);
    } else {
      State.cart.push({
        key,
        type: "fabric",
        id: p.id,
        name: p.name,
        brand: p.brand,
        color,
        pricePerMeter: Inventory.fabricPrice(p, color),
        meters,
        image: p.image,
        step,
      });
    }
    Storage.write(Storage.keys.cart, State.cart);
    Analytics.track("cart_add_fabric", { id: p.id, color, meters });
    Bus.emit("cart:updated");
    return true;
  },
  addSet(p, color, qty) {
    qty = Math.max(1, Math.floor(qty || 1));
    const available = Inventory.setAvailableQty(p, color);
    if (CONFIG.inventoryEnabled && qty > available) {
      alert(t("outOfStock"));
      return false;
    }
    const key = `${p.id}:${color}`;
    const idx = State.cart.findIndex((i) => i.key === key);
    if (idx > -1) {
      State.cart[idx].qty += qty;
    } else {
      State.cart.push({
        key,
        type: "set",
        id: p.id,
        name: p.name,
        brand: p.brand,
        color,
        price: p.price,
        qty,
        pieces: p.pieces,
        image: p.image,
      });
    }
    Storage.write(Storage.keys.cart, State.cart);
    Analytics.track("cart_add_set", { id: p.id, color, qty });
    Bus.emit("cart:updated");
    return true;
  },
  remove(key) {
    State.cart = State.cart.filter((i) => i.key !== key);
    Storage.write(Storage.keys.cart, State.cart);
    Analytics.track("cart_remove", { key });
    Bus.emit("cart:updated");
  },
  changeMeters(key, delta) {
    const item = State.cart.find((i) => i.key === key && i.type === "fabric");
    if (!item) return;
    const next = roundStep(item.meters + delta, item.step || CONFIG.meterStepDefault);
    if (next <= 0) return CartAPI.remove(key);
    // Inventory check
    const p = CATALOG.find((x) => x.id === item.id);
    const available = Inventory.fabricAvailableMeters(p, item.color) + item.meters; // add current meters back
    if (CONFIG.inventoryEnabled && next > available) return alert(t("outOfStock"));
    item.meters = next;
    Storage.write(Storage.keys.cart, State.cart);
    Analytics.track("cart_change_meters", { key, meters: next });
    Bus.emit("cart:updated");
  },
  changeQty(key, delta) {
    const item = State.cart.find((i) => i.key === key && i.type === "set");
    if (!item) return;
    const next = Math.max(0, item.qty + delta);
    if (next === 0) return CartAPI.remove(key);
    const p = CATALOG.find((x) => x.id === item.id);
    const available = Inventory.setAvailableQty(p, item.color) + item.qty;
    if (CONFIG.inventoryEnabled && next > available) return alert(t("outOfStock"));
    item.qty = next;
    Storage.write(Storage.keys.cart, State.cart);
    Analytics.track("cart_change_qty", { key, qty: next });
    Bus.emit("cart:updated");
  },
  clear() {
    State.cart = [];
    Storage.write(Storage.keys.cart, State.cart);
    Analytics.track("cart_cleared");
    Bus.emit("cart:updated");
  },
  countReadable() {
    let meters = 0,
      sets = 0;
    for (const i of State.cart) {
      if (i.type === "fabric") meters += i.meters;
      else sets += i.qty;
    }
    const parts = [];
    if (meters > 0) parts.push(`${meters.toFixed(1)}m`);
    if (sets > 0) parts.push(`${sets} set${sets > 1 ? "s" : ""}`);
    return parts.join(" + ") || "0";
  },
};

/* ===========================
   Wishlist API
=========================== */
const WishlistAPI = {
  toggle(productId) {
    const idx = State.wishlist.indexOf(productId);
    if (idx > -1) State.wishlist.splice(idx, 1);
    else State.wishlist.push(productId);
    Storage.write(Storage.keys.wishlist, State.wishlist);
    Bus.emit("wishlist:updated");
  },
  has(productId) {
    return State.wishlist.includes(productId);
  },
};

/* ===========================
   Coupon logic
=========================== */
function setCoupon(code) {
  State.coupon = code ? code.trim().toUpperCase() : null;
  Storage.write(Storage.keys.coupon, State.coupon);
  Bus.emit("coupon:updated");
}
function getActiveCoupon() {
  if (!State.coupon) return null;
  return COUPONS.find((c) => c.code === State.coupon) || null;
}
function computeDiscount(subtotal, breakdown) {
  const c = getActiveCoupon();
  if (!c) return 0;
  if (subtotal < (c.minSubtotal || 0)) return 0;
  if (c.appliesTo && breakdown[c.appliesTo] === 0) return 0;
  switch (c.type) {
    case "percent":
      return Math.round(subtotal * c.value);
    case "fixed":
      if (c.appliesTo) {
        return Math.min(breakdown[c.appliesTo], c.value);
      }
      return Math.min(subtotal, c.value);
    case "shipping":
      // handled in shipping calc (returns 0 discount here)
      return 0;
    default:
      return 0;
  }
}

/* ===========================
   Totals calculation
=========================== */
function calcTotals() {
  const parts = {
    fabric: State.cart
      .filter((i) => i.type === "fabric")
      .reduce((s, i) => s + i.pricePerMeter * i.meters, 0),
    set: State.cart
      .filter((i) => i.type === "set")
      .reduce((s, i) => s + i.price * i.qty, 0),
  };
  const subtotal = parts.fabric + parts.set;

  // shipping
  let shipping = 0;
  const coupon = getActiveCoupon();
  const freeByThreshold = subtotal >= CONFIG.freeShippingThreshold;
  const freeByCoupon = coupon && coupon.type === "shipping" && coupon.value === "free";
  if (freeByThreshold || freeByCoupon) {
    shipping = 0;
  } else {
    // tiered shipping
    const tier = CONFIG.shippingTiers.find((t) => subtotal <= t.upto) || CONFIG.shippingTiers[0];
    shipping = tier.price;
  }

  const discount = computeDiscount(subtotal, parts);
  const taxedBase = Math.max(0, subtotal - discount);
  const tax = Math.round(taxedBase * CONFIG.taxRate);
  const total = taxedBase + tax + shipping;
  return { parts, subtotal, discount, shipping, tax, total };
}

/* ===========================
   UI: DOM references
=========================== */
const DOM = {
  grid: el("#productGrid"),
  cartBtn: el("#cartButton"),
  drawer: el("#cartDrawer"),
  closeCart: el("#closeCart"),
  overlay: el("#overlay"),
  cartItems: el("#cartItems"),
  subtotal: el("#subtotal"),
  shipping: el("#shipping"),
  total: el("#total"),
  clearCartBtn: el("#clearCartBtn"),
  checkoutBtn: el("#checkoutBtn"),
  searchInput: el("#searchInput"),
  categoryFilter: el("#categoryFilter"),
  couponInput: null, // will be created dynamically
  taxLine: null,     // will be created dynamically
};

/* ===========================
   UI helpers: drawer, focus trap
=========================== */
const UI = {
  openDrawer() {
    DOM.drawer.classList.add("open");
    DOM.drawer.setAttribute("aria-hidden", "false");
    DOM.cartBtn.setAttribute("aria-expanded", "true");
    DOM.overlay.hidden = false;
    if (CONFIG.animations) DOM.drawer.style.transition = "transform 280ms ease";
    FocusTrap.enable(DOM.drawer);
  },
  closeDrawer() {
    DOM.drawer.classList.remove("open");
    DOM.drawer.setAttribute("aria-hidden", "true");
    DOM.cartBtn.setAttribute("aria-expanded", "false");
    DOM.overlay.hidden = true;
    FocusTrap.disable();
  },
  notify(msg) {
    // lightweight toast
    let box = document.getElementById("toast");
    if (!box) {
      box = document.createElement("div");
      box.id = "toast";
      box.style.position = "fixed";
      box.style.bottom = "16px";
      box.style.left = "50%";
      box.style.transform = "translateX(-50%)";
      box.style.background = "#111827";
      box.style.border = "1px solid #1f2937";
      box.style.color = "#e5e7eb";
      box.style.padding = "8px 12px";
      box.style.borderRadius = "8px";
      box.style.zIndex = "100";
      document.body.appendChild(box);
    }
    box.textContent = msg;
    box.style.opacity = "1";
    setTimeout(() => (box.style.opacity = "0"), 1800);
  },
};

/* ===========================
   Focus trap for drawer
=========================== */
const FocusTrap = (() => {
  let prev = null;
  let root = null;
  function enable(node) {
    prev = document.activeElement;
    root = node;
    node.addEventListener("keydown", loop);
    // move focus to close button
    DOM.closeCart?.focus();
  }
  function disable() {
    if (!root) return;
    root.removeEventListener("keydown", loop);
    prev?.focus();
    root = null;
  }
  function loop(e) {
    if (e.key !== "Tab") return;
    const focusable = root.querySelectorAll("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])");
    const arr = Array.from(focusable).filter((el) => !el.hasAttribute("disabled"));
    if (!arr.length) return;
    const first = arr[0];
    const last = arr[arr.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      last.focus();
      e.preventDefault();
    } else if (!e.shiftKey && document.activeElement === last) {
      first.focus();
      e.preventDefault();
    }
  }
  return { enable, disable };
})();

/* ===========================
   Rendering: products grid
=========================== */
let filtered = CATALOG.slice();
function renderGrid() {
  DOM.grid.innerHTML = "";
  if (!filtered.length) {
    DOM.grid.innerHTML = `<div class="card" style="grid-column: 1 / -1;">
      <div class="content">
        <strong>No fabrics found</strong>
        <span class="brand">Try clearing filters or search.</span>
      </div>
    </div>`;
    return;
  }
  for (const p of filtered) {
    const card = document.createElement("article");
    card.className = "card";
    const priceText =
      p.type === "fabric"
        ? `${fmtCurrency(p.basePricePerMeter)}/m`
        : fmtCurrency(p.price);

    card.innerHTML = `
      <img src="${p.image}" alt="${p.name}" />
      <div class="content">
        <div class="row">
          <strong>${p.name}</strong>
          <span class="price">${priceText}</span>
        </div>
        <span class="brand">${p.brand} · ${labelCategory(p.category)}</span>
        <div class="controls">
          <div class="line">
            <label class="brand">${t("color")}</label>
            <select class="select color">${p.colors.map((c) => `<option value="${c}">${c}</option>`).join("")}</select>
          </div>
          ${
            p.type === "fabric"
              ? `<div class="line">
                  <label class="brand">${t("meters")}</label>
                  <input class="input meters" type="number" min="${p.minMeters}" max="${p.maxMeters}" step="${p.step}" value="${p.minMeters}">
                </div>
                 <div class="line brand" data-stock></div>`
              : `<div class="line">
                  <label class="brand">${t("quantity")}</label>
                  <input class="input qty" type="number" min="1" step="1" value="1">
                </div>
                 <div class="line brand" data-stock></div>`
          }
          <div class="line">
            <button class="add-btn">Add to cart</button>
            <button class="icon-btn wishlist-btn">${WishlistAPI.has(p.id) ? t("removeFromWishlist") : t("addToWishlist")}</button>
          </div>
        </div>
      </div>
    `;

    // DOM hooks
    const colorEl = card.querySelector(".color");
    const metersEl = card.querySelector(".meters");
    const qtyEl = card.querySelector(".qty");
    const stockLine = card.querySelector("[data-stock]");
    const addBtn = card.querySelector(".add-btn");
    const wishBtn = card.querySelector(".wishlist-btn");

    function updateStockLine() {
      const color = colorEl.value;
      if (p.type === "fabric") {
        const avail = Inventory.fabricAvailableMeters(p, color);
        const price = Inventory.fabricPrice(p, color);
        stockLine.textContent = `Available: ${avail.toFixed(1)}m · ${fmtCurrency(price)}/m`;
      } else {
        const avail = Inventory.setAvailableQty(p, color);
        stockLine.textContent = `Available: ${avail} · ${p.pieces}`;
      }
    }
    updateStockLine();
    colorEl.addEventListener("change", updateStockLine);

    addBtn.addEventListener("click", () => {
      if (p.type === "fabric") {
        const meters = roundStep(parseFloat(metersEl.value), p.step);
        if (meters < p.minMeters) metersEl.value = p.minMeters;
        const ok = CartAPI.addFabric(p, colorEl.value, meters);
        if (ok) UI.openDrawer(), UI.notify(t("addedToCart"));
      } else {
        const qty = Math.max(1, Math.floor(Number(qtyEl.value) || 1));
        const ok = CartAPI.addSet(p, colorEl.value, qty);
        if (ok) UI.openDrawer(), UI.notify(t("addedToCart"));
      }
    });

    wishBtn.addEventListener("click", () => {
      WishlistAPI.toggle(p.id);
      wishBtn.textContent = WishlistAPI.has(p.id) ? t("removeFromWishlist") : t("addToWishlist");
    });

    // Recently viewed track
    trackViewed(p.id);

    DOM.grid.appendChild(card);
  }
}

/* ===========================
   Recently viewed
=========================== */
function trackViewed(productId) {
  const list = State.viewed.filter((id) => id !== productId);
  list.unshift(productId);
  State.viewed = list.slice(0, 12);
  Storage.write(Storage.keys.viewed, State.viewed);
}

/* ===========================
   Rendering: cart drawer
=========================== */
function ensureCartExtras() {
  // Add coupon input and tax line if not present
  const footer = DOM.drawer.querySelector(".cart-footer");
  if (!DOM.couponInput) {
    const wrap = document.createElement("div");
    wrap.className = "summary-row";
    wrap.innerHTML = `<span>${t("coupon")}</span>
      <span>
        <input id="couponInput" class="input" placeholder="Enter code" style="width:150px" />
        <button id="applyCoupon" class="icon-btn">${t("apply")}</button>
      </span>`;
    footer.insertBefore(wrap, footer.firstChild);
    DOM.couponInput = wrap.querySelector("#couponInput");
    wrap.querySelector("#applyCoupon").addEventListener("click", () => {
      const code = DOM.couponInput.value.trim();
      if (!code) return setCoupon(null);
      const exists = COUPONS.some((c) => c.code === code.toUpperCase());
      if (!exists) return UI.notify(t("invalidCoupon"));
      setCoupon(code);
      UI.notify(t("appliedCoupon"));
      renderCart();
    });
    if (State.coupon) DOM.couponInput.value = State.coupon;
  }
  if (!DOM.taxLine) {
    const taxRow = document.createElement("div");
    taxRow.className = "summary-row small";
    taxRow.innerHTML = `<span>${t("tax")}</span><span id="taxAmount">${fmtCurrency(0)}</span>`;
    footer.insertBefore(taxRow, footer.querySelector(".summary-row.total"));
    DOM.taxLine = taxRow.querySelector("#taxAmount");
  }
}
function renderCart() {
  ensureCartExtras();
  DOM.cartItems.innerHTML = "";
  if (!State.cart.length) {
    DOM.cartItems.innerHTML = `<div class="cart-item"><div class="meta"><strong>${t("cartEmpty")}</strong><span class="brand">${t("cartHint")}</span></div></div>`;
  } else {
    for (const i of State.cart) {
      const node = document.createElement("div");
      node.className = "cart-item";
      const isFabric = i.type === "fabric";
      const priceLine = isFabric
        ? `${fmtCurrency(i.pricePerMeter)}/m · ${i.color}`
        : `${fmtCurrency(i.price)} · ${i.color}`;
      const lineTotal = isFabric ? fmtCurrency(i.pricePerMeter * i.meters) : fmtCurrency(i.price * i.qty);

      node.innerHTML = `
        <img src="${i.image}" alt="${i.name}">
        <div class="meta">
          <strong>${i.name}</strong>
          <span class="brand">${priceLine}</span>
          <div class="qty-controls">
            ${
              isFabric
                ? `<button class="qty-btn" aria-label="Decrease meters">-</button>
                   <span class="qty">${i.meters.toFixed(1)} m</span>
                   <button class="qty-btn" aria-label="Increase meters">+</button>`
                : `<button class="qty-btn" aria-label="Decrease quantity">-</button>
                   <span class="qty">${i.qty}</span>
                   <button class="qty-btn" aria-label="Increase quantity">+</button>`
            }
            <span class="remove-btn">${t("remove")}</span>
          </div>
        </div>
        <div><strong>${lineTotal}</strong></div>
      `;

      const [decBtn, , incBtn] = node.querySelectorAll(".qty-btn");
      const removeEl = node.querySelector(".remove-btn");
      if (isFabric) {
        decBtn.addEventListener("click", () => CartAPI.changeMeters(i.key, -0.5));
        incBtn.addEventListener("click", () => CartAPI.changeMeters(i.key, 0.5));
      } else {
        decBtn.addEventListener("click", () => CartAPI.changeQty(i.key, -1));
        incBtn.addEventListener("click", () => CartAPI.changeQty(i.key, 1));
      }
      removeEl.addEventListener("click", () => CartAPI.remove(i.key));
      DOM.cartItems.appendChild(node);
    }
  }

  const totals = calcTotals();
  DOM.subtotal.textContent = fmtCurrency(totals.subtotal);
  // tax
  DOM.taxLine.textContent = fmtCurrency(totals.tax);
  // shipping
  DOM.shipping.textContent = fmtCurrency(totals.shipping);
  // total
  DOM.total.textContent = fmtCurrency(totals.total);

  DOM.cartBtn.textContent = `Cart (${CartAPI.countReadable()})`;
}

/* ===========================
   Filtering and search
=========================== */
function applyFilters() {
  const q = DOM.searchInput.value.trim().toLowerCase();
  const cat = DOM.categoryFilter.value;
  filtered = CATALOG.filter((p) => {
    const matchText = (p.name + " " + p.brand).toLowerCase().includes(q);
    const matchCat = cat === "all" ? true : p.category === cat;
    return matchText && matchCat;
  });
  renderGrid();
}

/* ===========================
   Category labels
=========================== */
function labelCategory(c) {
  switch (c) {
    case "lawn":
      return `${t("filterLawn")} (per meter)`;
    case "chiffon":
      return `${t("filterChiffon")} (per meter)`;
    case "khaddar":
      return `${t("filterKhaddar")} (per meter)`;
    case "suit-2pc":
      return t("filter2pc");
    case "suit-3pc":
      return t("filter3pc");
    default:
      return c;
  }
}

/* ===========================
   Language switching
=========================== */
function setLanguage(lang) {
  if (!CONFIG.languages.includes(lang)) return;
  LANG = lang;
  State.language = lang;
  Storage.write(Storage.keys.lang, lang);
  // Update placeholders and static text
  DOM.searchInput.placeholder = t("searchPlaceholder");
  // Re-render UI that depends on labels
  renderGrid();
  renderCart();
}

/* ===========================
   Event bindings
=========================== */
function attachEvents() {
  DOM.cartBtn.addEventListener("click", UI.openDrawer);
  DOM.closeCart.addEventListener("click", UI.closeDrawer);
  DOM.overlay.addEventListener("click", UI.closeDrawer);
  DOM.clearCartBtn.addEventListener("click", () => CartAPI.clear());
  DOM.checkoutBtn.addEventListener("click", () => {
    if (!State.cart.length) return alert(t("cartEmpty"));
    alert(t("checkoutDemo"));
    Analytics.track("checkout_click", { items: State.cart.length, totals: calcTotals() });
  });
  DOM.searchInput.addEventListener("input", applyFilters);
  DOM.categoryFilter.addEventListener("change", applyFilters);
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") UI.closeDrawer();
  });

  // Listen for state changes
  Bus.on("cart:updated", renderCart);
  Bus.on("coupon:updated", renderCart);
  Bus.on("wishlist:updated", renderGrid);

  // Language toggle (optional button if you add it in header)
  // Example:
  // document.getElementById("langToggle").addEventListener("click", () => {
  //   setLanguage(LANG === "en" ? "ur" : "en");
  // });
}

/* ===========================
   Router pages
=========================== */
Router.add("/", () => {
  // Home uses the same grid; could show featured/hero etc.
  applyFilters();
});
Router.add("/products", () => {
  applyFilters();
});
Router.add("/cart", () => {
  UI.openDrawer();
});
Router.add("/wishlist", () => {
  // Render only wishlist items into grid
  filtered = CATALOG.filter((p) => WishlistAPI.has(p.id));
  renderGrid();
});

/* ===========================
   Boot
=========================== */
function boot() {
  // Restore language
  setLanguage(State.language || CONFIG.defaultLanguage);
  // Initial render
  applyFilters();
  renderCart();
  attachEvents();
  Router.mount();

  // Optional: show recently viewed section if you add an element with id="recentlyViewed"
  const rv = el("#recentlyViewed");
  if (rv) {
    rv.innerHTML = "";
    const items = State.viewed.map((id) => CATALOG.find((p) => p.id === id)).filter(Boolean);
    for (const p of items) {
      const node = document.createElement("div");
      node.className = "card";
      node.innerHTML = `<img src="${p.image}" alt="${p.name}"><div class="content"><strong>${p.name}</strong><span class="brand">${p.brand}</span></div>`;
      rv.appendChild(node);
    }
  }
}
document.addEventListener("DOMContentLoaded", boot);
