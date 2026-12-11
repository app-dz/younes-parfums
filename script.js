(() => {
"use strict";

const PASSWORD = "2222";
const REFRESH = 5000;
const ONLINE = Boolean(CONFIG.databaseURL && CONFIG.apiKey);
const DB = CONFIG.databaseURL.replace(/\/+$/, "");

const CATS = { all: "✨ كل العطور", men: "🧔 عطور رجالية", women: "👩 عطور نسائية", unisex: "⚧ عطور للجنسين", packs: "🎁 باقات وهدايا", oud: "🪵 عود وبخور" };
const TYPES = { physical: "عطر", pack: "باقة" };
const ACTIONS = { contact: "يذهب مباشرة لرابط التواصل", form: "يرسل الطلب إلى لوحة التحكم", both: "لوحة التحكم ثم رابط التواصل" };
const STATUS = { new: "جديد", progress: "قيد المعالجة", done: "تم التسليم", cancel: "ملغى" };
const WILAYAS = ("أدرار,الشلف,الأغواط,أم البواقي,باتنة,بجاية,بسكرة,بشار,البليدة,البويرة,تمنراست,تبسة,تلمسان,تيارت,تيزي وزو,الجزائر,الجلفة,جيجل,سطيف,سعيدة,سكيكدة,سيدي بلعباس,عنابة,قالمة,قسنطينة,المدية,مستغانم,المسيلة,معسكر,ورقلة,وهران,البيض,إليزي,برج بوعريريج,بومرداس,الطارف,تندوف,تيسمسيلت,الوادي,خنشلة,سوق أهراس,تيبازة,ميلة,عين الدفلى,النعامة,عين تموشنت,غرداية,غليزان,تيميمون,برج باجي مختار,أولاد جلال,بني عباس,عين صالح,عين قزام,تقرت,جانت,المغير,المنيعة,أفلو,بريكة,القنطرة,بئر العاتر,العريشة,قصر الشلالة,عين وسارة,مسعد,قصر البخاري,بوسعادة,الأبيض سيدي الشيخ").split(",");

const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const safeImg = (u) => { const v = String(u || "").trim(); return /^(https?:\/\/|images\/)/i.test(v) && !v.includes("..") ? v : ""; };
const safeUrl = (u) => { const v = String(u || "").trim(); return /^https?:\/\//i.test(v) ? v : ""; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const options = (map, sel) => Object.entries(map).map(([k, v]) => `<option value="${k}"${k === sel ? " selected" : ""}>${v}</option>`).join("");

/* التخزين المحلي (وضع التجربة) */
const local = {
  get(k, fallback) { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }
};

/* Firebase */
let session = null; // { token, refresh, expires }

async function request(url, init) {
  const res = await fetch(url, { cache: "no-store", ...init });
  if (!res.ok) throw new Error("HTTP " + res.status);
  return res.json();
}
async function signIn(email, password) {
  const r = await request(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${CONFIG.apiKey}`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password, returnSecureToken: true }) });
  session = { token: r.idToken, refresh: r.refreshToken, expires: Date.now() + (r.expiresIn - 60) * 1000 };
}
async function db(path, method = "GET", body, auth = false) {
  let q = "";
  if (auth) {
    if (!session) throw new Error("no session");
    if (Date.now() > session.expires) {
      const r = await request(`https://securetoken.googleapis.com/v1/token?key=${CONFIG.apiKey}`,
        { method: "POST", body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: session.refresh }) });
      session = { token: r.id_token, refresh: r.refresh_token, expires: Date.now() + (r.expires_in - 60) * 1000 };
    }
    q = "?auth=" + encodeURIComponent(session.token);
  }
  return request(`${DB}/${path}.json${q}`, { method, body: body === undefined ? undefined : JSON.stringify(body) });
}

/* طبقة البيانات */
const normalize = (d) => ({
  settings: { ...DEFAULT_DATA.settings, ...(d && d.settings) },
  products: d ? Object.values(d.products || {}) : DEFAULT_DATA.products
});
const store = {
  async loadSite() { return normalize(ONLINE ? await db("site") : local.get("parfum_site", null)); },
  async saveSite(d) {
    if (ONLINE) await db("site", "PUT", d, true);
    else if (!local.set("parfum_site", d)) throw new Error("storage");
  },
  async addOrder(o) {
    if (ONLINE) await db("orders", "POST", o);
    else if (!local.set("parfum_orders", [...local.get("parfum_orders", []), { ...o, id: uid() }])) throw new Error("storage");
  },
  async orders() {
    if (!ONLINE) return local.get("parfum_orders", []);
    const r = await db("orders", "GET", undefined, true);
    return Object.entries(r || {}).map(([id, o]) => ({ ...o, id }));
  },
  async setStatus(id, status) {
    if (ONLINE) await db(`orders/${id}/status`, "PUT", status, true);
    else local.set("parfum_orders", local.get("parfum_orders", []).map((o) => (o.id === id ? { ...o, status } : o)));
  },
  async removeOrder(id) {
    if (ONLINE) await db(`orders/${id}`, "DELETE", undefined, true);
    else local.set("parfum_orders", local.get("parfum_orders", []).filter((o) => o.id !== id));
  }
};

let site = normalize(null);
let orders = [];
let category = "all";

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove("show"), 3500);
}

/* يحدّث العنصر فقط إذا تغيّر محتواه، لذلك لا يحدث أي وميض */
const cache = new WeakMap();
function paint(el, html) {
  if (cache.get(el) === html) return;
  cache.set(el, html);
  el.innerHTML = html;
}

/* رابط تلغرام الخاص بالمنتج أو الرابط العام، مع رسالة جاهزة */
function telegramUrl(p) {
  const base = safeUrl(p.link) || safeUrl(site.settings.contact);
  if (!base) return "";
  const url = new URL(base);
  url.searchParams.set("text", `السلام عليكم، أريد طلب: ${p.title} (${p.price} د.ج)`);
  return url.href.replace(/\+/g, "%20");
}

/* واجهة المتجر */
function renderSite() {
  $("#topbarText").textContent = site.settings.topbar;
  $("#brandName").textContent = site.settings.brand;
  $("#brandTag").textContent = site.settings.tagline;
  
  $("#heroBrand").textContent = site.settings.brand;
  $("#footBrand").textContent = site.settings.brand;
  document.title = site.settings.brand + " | عطور أصلية وتوصيل لـ 69 ولاية";
  const icons = { whatsapp: "whatsapp", telegram: "telegram", tiktok: "tiktok", facebook: "facebook-f", instagram: "instagram" };
  paint($("#socials"), Object.entries(icons).map(([k, i]) => {
    const u = safeUrl(site.settings[k]);
    return `<a ${u ? `href="${esc(u)}" target="_blank" rel="noopener"` : `href="#" data-nolink`} aria-label="${k}"><i class="fa-brands fa-${i} s-${k}"></i></a>`;
  }).join(""));
  paint($("#tabs"), Object.entries(CATS).map(([k, v]) => `<button type="button" data-cat="${k}" class="${k === category ? "active" : ""}">${v}</button>`).join(""));

  const q = $("#search").value.trim().toLowerCase();
  const list = site.products.filter((p) => (category === "all" || p.cat === category) && `${p.title} ${p.desc}`.toLowerCase().includes(q));
  paint($("#products"), list.map((p) => {
    const direct = p.action === "contact" && telegramUrl(p);
    const label = p.action === "contact" ? "اطلب الآن عبر التواصل 💬" : "اطلب الآن 🛒";
    return `<article class="card">
      <div class="thumb">${safeImg(p.image) ? `<img src="${esc(p.image)}" alt="${esc(p.title)}" loading="lazy">` : esc(p.icon || "✨")}</div>
      <div class="card-body">
        <span class="tag">${TYPES[p.type] || ""}</span>
        <h3>${esc(p.title)}</h3>
        <p>${esc(p.desc)}</p>
        <div class="price">${Number(p.price || 0).toLocaleString("fr-FR")} د.ج</div>
        ${direct ? `<a class="btn gold-btn" href="${esc(direct)}" target="_blank" rel="noopener">${label}</a>`
                 : `<button type="button" class="btn gold-btn" data-order="${esc(p.id)}">${label}</button>`}
      </div></article>`;
  }).join("") || `<p class="empty">لا توجد منتجات مطابقة.</p>`);
}

/* النوافذ */
const modal = $("#modal");
function openModal(html) { $("#modalBody").innerHTML = html; if (!modal.open) modal.showModal(); }

function onSubmit(handler) {
  const form = $("#modalBody form");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = form.querySelector("[type=submit]");
    btn.disabled = true;
    try { await handler(Object.fromEntries(new FormData(form)), form); }
    finally { btn.disabled = false; }
  });
}

function orderForm(p) {
  if (p.action === "contact") return toast("رابط التواصل لم يُضبط بعد.");
  const physical = true;
  openModal(`<h3>طلب: ${esc(p.title)}</h3>
    <form class="form">
      <label>الاسم الكامل<input name="name" required maxlength="80" autocomplete="name"></label>
      <label>رقم الهاتف<input name="phone" required type="tel" dir="ltr" pattern="0[0-9]{8,9}" maxlength="10" placeholder="0550000000" autocomplete="tel"><small>أرقام فقط تبدأ بـ 0</small></label>
      <label>الولاية<select name="wilaya" ${physical ? "required" : ""}><option value="">اختر الولاية</option>${WILAYAS.map((w, i) => `<option value="${i + 1} - ${w}">${i + 1} - ${w}</option>`).join("")}</select></label>
      ${physical ? `<label>عنوان التوصيل<input name="address" required maxlength="200"></label>
      <label>الكمية<input name="qty" type="number" min="1" max="99" value="1" required></label>` : ""}
      <label>ملاحظة (اختياري)<textarea name="note" rows="2" maxlength="500"></textarea></label>
      <p class="error" id="formError"></p>
      <button type="submit" class="btn gold-btn">تأكيد الطلب</button>
    </form>`);
  onSubmit(async (f) => {
    const order = { ...f, qty: Number(f.qty || 1), product: p.title, price: Number(p.price || 0), type: p.type, status: "new", date: Date.now() };
    try { await store.addOrder(order); }
    catch { $("#formError").textContent = "تعذر إرسال الطلب. تحقق من الاتصال وحاول مرة أخرى."; return; }
    const tg = p.action === "both" && telegramUrl(p);
    openModal(`<div class="success"><b>✅</b><h3>وصلنا طلبك</h3><p>سنتواصل معك قريبا لتأكيده.</p>
      ${tg ? `<a class="btn gold-btn" href="${esc(tg)}" target="_blank" rel="noopener">أكمل عبر التواصل 💬</a>` : ""}</div>`);
  });
}

/* الدخول إلى لوحة التحكم */
function login() {
  openModal(`<h3>لوحة التحكم</h3>
    <form class="form">
      <label>كلمة السر<input name="pin" type="password" inputmode="numeric" required autocomplete="off"></label>
      ${ONLINE ? `<label>بريد المدير (Firebase)<input name="email" type="email" dir="ltr" required></label>
      <label>كلمة سر Firebase<input name="password" type="password" dir="ltr" required></label>` : ""}
      <p class="error" id="formError"></p>
      <button type="submit" class="btn gold-btn">دخول</button>
    </form>`);
  onSubmit(async (f) => {
    if (f.pin !== PASSWORD) { $("#formError").textContent = "كلمة السر غير صحيحة."; return; }
    if (ONLINE) {
      try { await signIn(f.email, f.password); await store.orders(); }
      catch { session = null; $("#formError").textContent = "فشل الدخول إلى Firebase. تحقق من البريد وكلمة السر والقواعد."; return; }
    }
    modal.close();
    openPanel();
  });
}

async function openPanel() {
  $("#panel").hidden = false;
  document.body.classList.add("locked");
  try { site = await store.loadSite(); } catch { toast("تعذر تحميل المنتجات."); }
  renderAdminProducts();
  renderLinks();
  refreshOrders();
}

function renderOrders() {
  const filter = $("#orderFilter").value;
  const fresh = orders.filter((o) => o.status === "new").length;
  $("#newCount").textContent = fresh;
  $("#newCount").hidden = !fresh;
  const list = orders.filter((o) => filter === "all" || o.type === filter).sort((a, b) => b.date - a.date);
  paint($("#orders"), list.map((o) => {
    const phone = String(o.phone || "").replace(/\D/g, "");
    return `<div class="order ${o.status === "new" ? "new" : ""}">
      <div class="order-info">
        <b>${esc(o.product)}</b> <span class="tag">${TYPES[o.type] || ""}</span><br>
        👤 ${esc(o.name)} — 📞 <a href="tel:${phone}" dir="ltr">${esc(o.phone)}</a> — <a href="https://wa.me/213${phone.replace(/^0/, "")}" target="_blank" rel="noopener">واتساب</a><br>
        ${o.wilaya ? `📍 ${esc(o.wilaya)} ${esc(o.address || "")}<br>` : ""}
        💰 ${Number(o.price) * Number(o.qty || 1)} د.ج (الكمية: ${Number(o.qty || 1)})<br>
        ${o.note ? `📝 ${esc(o.note)}<br>` : ""}
        <small class="note">${new Date(o.date).toLocaleString("ar-DZ")}</small>
      </div>
      <div class="order-actions">
        <select data-status="${esc(o.id)}" aria-label="حالة الطلب">${options(STATUS, o.status)}</select>
        <button type="button" class="btn danger" data-del-order="${esc(o.id)}">حذف</button>
      </div></div>`;
  }).join("") || `<p class="empty">لا توجد طلبات بعد.</p>`);
}

let ordersLoaded = false;
async function refreshOrders() {
  if (document.activeElement?.matches("[data-status]")) return; // لا نغلق قائمة مفتوحة
  try {
    const next = await store.orders();
    const known = new Set(orders.map((o) => o.id));
    if (ordersLoaded && next.some((o) => !known.has(o.id))) toast("🔔 وصلك طلب جديد");
    orders = next;
    ordersLoaded = true;
    renderOrders();
    $("#syncState").textContent = (ONLINE ? "● متصل" : "● وضع التجربة") + " — آخر تحديث " + new Date().toLocaleTimeString("fr-FR");
  } catch {
    $("#syncState").textContent = "⚠ تعذر التحديث، ستُعاد المحاولة";
  }
}

function renderAdminProducts() {
  paint($("#adminProducts"), site.products.map((p) => `<div class="row">
    <div class="order-info"><b>${esc(p.icon)} ${esc(p.title)}</b><br><span class="note">${Number(p.price)} د.ج — ${TYPES[p.type]} — ${ACTIONS[p.action]}</span></div>
    <div class="order-actions"><button type="button" class="btn ghost" data-edit="${esc(p.id)}">تعديل</button>
    <button type="button" class="btn danger" data-del-product="${esc(p.id)}">حذف</button></div></div>`).join("") || `<p class="empty">لا توجد منتجات.</p>`);
}

async function saveSite(next) {
  try {
    await store.saveSite(next);
    site = next;
    renderSite();
    renderAdminProducts();
    toast("✅ تم الحفظ");
    return true;
  } catch { toast("⚠ تعذر الحفظ"); return false; }
}

function productForm(p = { id: uid(), cat: "books", type: "physical", action: "form", icon: "🧴", image: "", link: "", price: 0, title: "", desc: "" }) {
  const cats = Object.fromEntries(Object.entries(CATS).filter(([k]) => k !== "all"));
  openModal(`<h3>بيانات المنتج</h3>
    <form class="form">
      <label>الاسم<input name="title" required maxlength="100" value="${esc(p.title)}"></label>
      <label>الوصف<textarea name="desc" rows="2" maxlength="300">${esc(p.desc)}</textarea></label>
      <label>السعر (د.ج)<input name="price" type="number" min="0" required value="${Number(p.price)}"></label>
      <label>التصنيف<select name="cat">${options(cats, p.cat)}</select></label>
      <label>النوع<select name="type">${options(TYPES, p.type)}</select></label>
      <label>عند الضغط على «طلب»<select name="action">${options(ACTIONS, p.action)}</select></label>
      <label>رابط تواصل خاص بهذا المنتج<input name="link" type="url" dir="ltr" value="${esc(p.link)}"><small>اتركه فارغا لاستعمال الرابط العام</small></label>
      <label>رمز (إيموجي)<input name="icon" maxlength="8" value="${esc(p.icon)}"></label>
      <label>صورة المنتج (رابط https أو مسار مثل images/p1.jpg)<input name="image" dir="ltr" value="${esc(p.image)}"></label>
      <button type="submit" class="btn gold-btn">حفظ</button>
    </form>`);
  onSubmit(async (f) => {
    const item = { ...p, ...f, price: Number(f.price) };
    const exists = site.products.some((x) => x.id === p.id);
    const products = exists ? site.products.map((x) => (x.id === p.id ? item : x)) : [...site.products, item];
    if (await saveSite({ ...site, products })) modal.close();
  });
}

function renderLinks() {
  const labels = { contact: "رابط استقبال الطلبات (مثال: https://wa.me/213550000000 أو https://t.me/اسمك)", telegram: "تلغرام", whatsapp: "واتساب", tiktok: "تيك توك", facebook: "فيسبوك", instagram: "إنستغرام" };
  $("#linksForm").innerHTML = `<label>اسم المتجر<input name="brand" value="${esc(site.settings.brand)}"></label>
    <label>الشعار الفرعي<input name="tagline" value="${esc(site.settings.tagline)}"></label>
    <label>نص الشريط العلوي<input name="topbar" value="${esc(site.settings.topbar)}"></label>
    ${Object.entries(labels).map(([k, l]) => `<label>${l}<input name="${k}" type="url" dir="ltr" placeholder="https://" value="${esc(site.settings[k])}"></label>`).join("")}
    <button type="submit" class="btn gold-btn">حفظ الروابط</button>`;
}

function download(name, content, mime) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type: mime }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* تأكيد الحذف بضغطة ثانية */
function confirmed(btn) {
  if (btn.dataset.sure) return true;
  btn.dataset.sure = "1";
  btn.textContent = "اضغط للتأكيد";
  setTimeout(() => { delete btn.dataset.sure; btn.textContent = "حذف"; }, 4000);
  return false;
}

/* الأحداث */
document.addEventListener("click", async (e) => {
  const t = e.target.closest("button, a");
  if (!t) return;
  const d = t.dataset;
  if ("nolink" in d) { e.preventDefault(); toast("أضف هذا الرابط من لوحة التحكم."); }
  else if ("close" in d) modal.close();
  else if (d.cat) { category = d.cat; renderSite(); }
  else if (d.order) { const p = site.products.find((x) => x.id === d.order); if (p) orderForm(p); }
  else if (d.edit) productForm(site.products.find((x) => x.id === d.edit));
  else if (d.delProduct) { if (confirmed(t)) saveSite({ ...site, products: site.products.filter((x) => x.id !== d.delProduct) }); }
  else if (d.delOrder) {
    if (!confirmed(t)) return;
    try { await store.removeOrder(d.delOrder); await refreshOrders(); } catch { toast("⚠ تعذر الحذف"); }
  }
  else if (d.view) {
    document.querySelectorAll("[data-view]").forEach((b) => b.classList.toggle("active", b === t));
    document.querySelectorAll(".view").forEach((v) => { v.hidden = v.id !== "view-" + d.view; });
  }
});

document.addEventListener("change", async (e) => {
  const id = e.target.dataset.status;
  if (!id) return;
  const value = e.target.value;
  e.target.blur();
  try { await store.setStatus(id, value); await refreshOrders(); } catch { toast("⚠ تعذر تغيير الحالة"); }
});

$("#search").addEventListener("input", renderSite);
$("#adminLink").addEventListener("click", login);
$("#addProduct").addEventListener("click", () => productForm());
$("#orderFilter").addEventListener("change", renderOrders);
$("#panelClose").addEventListener("click", () => {
  $("#panel").hidden = true;
  document.body.classList.remove("locked");
  session = null; orders = []; ordersLoaded = false;
});
$("#linksForm").addEventListener("submit", (e) => {
  e.preventDefault();
  saveSite({ ...site, settings: { ...site.settings, ...Object.fromEntries(new FormData(e.target)) } });
});
$("#exportData").addEventListener("click", () =>
  download("data.js", `const DEFAULT_DATA = ${JSON.stringify(site, null, 2)};\n`, "text/javascript"));
$("#exportCsv").addEventListener("click", () => {
  // الفاصلة العلوية تمنع Excel من تنفيذ ما يكتبه الزبون كصيغة
  const cell = (v) => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
  const head = ["التاريخ", "المنتج", "النوع", "الاسم", "الهاتف", "الولاية", "العنوان", "الكمية", "السعر", "الحالة", "ملاحظة"];
  const rows = orders.map((o) => [new Date(o.date).toLocaleString("fr-FR"), o.product, TYPES[o.type], o.name, o.phone, o.wilaya, o.address, o.qty, o.price, STATUS[o.status], o.note]);
  download("orders.csv", "﻿" + [head, ...rows].map((r) => r.map(cell).join(";")).join("\r\n"), "text/csv;charset=utf-8");
});

/* التحديث كل 5 ثوان دون إعادة تحميل الصفحة */
async function refreshSite() {
  try { site = await store.loadSite(); } catch { /* نبقي آخر نسخة */ }
  renderSite();
}
async function tick() {
  if (!document.hidden) {
    await refreshSite();
    if (!$("#panel").hidden) { renderAdminProducts(); await refreshOrders(); }
  }
  setTimeout(tick, REFRESH);
}

$("#year").textContent = new Date().getFullYear();
renderSite();
tick();
})();
