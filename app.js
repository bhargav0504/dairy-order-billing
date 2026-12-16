/* DoodhKhata — dairy orders & billing. Runs fully offline in the browser.
 * Data lives in localStorage (and optionally a linked JSON file on disk).
 */
(function () {
  'use strict';

  const APP_NAME = 'DoodhKhata';

  const STORE_KEY = 'dairyapp.data.v1';
  const UI_KEY = 'dairyapp.ui.v1';

  // ============================================================== helpers
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const money = (n, sign) => {
    const v = round2(n);
    const s = Math.abs(v).toLocaleString('en-IN', { maximumFractionDigits: 2 });
    return (v < 0 ? '−' : sign && v > 0 ? '+' : '') + '₹' + s;
  };
  const qty = (n) => (Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  const uid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => ymd(new Date());
  const parseDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parseDate(s); d.setDate(d.getDate() + n); return ymd(d); };
  const fmtDate = (s, opts) => parseDate(s).toLocaleDateString('en-IN', opts || { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const dayName = (s) => {
    const t = today();
    if (s === t) return 'Today';
    if (s === addDays(t, -1)) return 'Yesterday';
    if (s === addDays(t, 1)) return 'Tomorrow';
    return parseDate(s).toLocaleDateString('en-IN', { weekday: 'long' });
  };

  // "3c" = 3 crates, "2c+5" = 2 crates and 5 pieces, "40+20", "2*24"
  function parseQty(str, crate) {
    const s = String(str ?? '').trim().toLowerCase();
    if (s === '') return 0;
    if (!/^[0-9+\-*/. c()]+$/.test(s)) return NaN;
    const expr = s.replace(/(\d+(?:\.\d+)?)\s*c/g, `($1*${Number(crate) || 1})`).replace(/c/g, '');
    try {
      const v = Function('"use strict";return (' + expr + ')')();
      return Number.isFinite(v) ? round2(v) : NaN;
    } catch (e) { return NaN; }
  }

  const ICON = {
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
    orders: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 9v11M15 9v11"/>',
    crates: '<path d="M3 7l9-4 9 4-9 4-9-4z"/><path d="M3 7v10l9 4 9-4V7"/><path d="M12 11v10"/>',
    bill: '<path d="M6 2h12v20l-3-2-3 2-3-2-3 2z"/><path d="M9 7h6M9 11h6M9 15h4"/>',
    rates: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
    users: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6"/><path d="M16 4a4 4 0 0 1 0 8M22 21c0-3-2-5-5-5.6"/>',
    box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    left: '<path d="m15 18-6-6 6-6"/>',
    right: '<path d="m9 18 6-6-6-6"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
    print: '<path d="M6 9V2h12v7"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v8H6z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15"/>',
    up: '<path d="m18 15-6-6-6 6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
    upload: '<path d="M12 21V9M7 14l5-5 5 5M4 3h16"/>',
    excel: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="m8 8 8 8M16 8l-8 8"/>',
    wa: '<path d="M3 21l1.7-5A8.5 8.5 0 1 1 8 19.3z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8a4 4 0 0 1-2-2l.8-1-1-2z"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    ledger: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
  };
  const icon = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON[n] || ''}</svg>`;

  // ============================================================== state
  let state;
  let ui = { page: 'dashboard', date: today(), route: null, allCols: false, crateAll: false, billAll: false, rateAll: false, custRoute: 'all', search: '', orderMode: 'quick', qeCust: null, qeProd: null, qeRoute: 'all', qeFocus: null, payCust: null };
  let fileHandle = null;
  let fileStatus = 'none'; // none | ok | needs-permission | error
  let lastSaved = null;

  function load() {
    try { const raw = localStorage.getItem(STORE_KEY); if (raw) state = JSON.parse(raw); } catch (e) { console.error(e); }
    if (!state) {
      state = JSON.parse(JSON.stringify(window.SEED));
      state.createdAt = new Date().toISOString();
    }
    migrate();
    if (state.seedOrders) {
      const d = getDay(today(), true);
      Object.entries(state.seedOrders).forEach(([cid, lines]) => {
        Object.entries(lines).forEach(([pid, l]) => setQty(d, cid, pid, l.q));
      });
      delete state.seedOrders;
      persist();
    }
    try { Object.assign(ui, JSON.parse(localStorage.getItem(UI_KEY) || '{}')); } catch (e) { /* ignore */ }
    ui.date = today();
    if (!state.routes.find((r) => r.id === ui.route)) ui.route = state.routes[0]?.id || null;
  }

  function migrate() {
    state.settings = state.settings || {};
    // until the user types their own business name, always show the app name (replaces older default names)
    if (!state.settings.nameEdited) state.settings.businessName = APP_NAME;
    state.days = state.days || {};
    state.brands = state.brands || [];
    state.products.forEach((p) => { if (p.active === undefined) p.active = true; });
    state.customers.forEach((c) => { c.rates = c.rates || {}; if (c.active === undefined) c.active = true; });
    state.routes.forEach((r) => { r.productIds = r.productIds || []; });
  }

  let saveTimer = null;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persist, 250);
    setSaveStatus('saving');
  }
  function persist() {
    clearTimeout(saveTimer);
    try {
      state.updatedAt = new Date().toISOString();
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
      lastSaved = new Date();
      setSaveStatus('saved');
    } catch (e) {
      toast('Could not save: ' + e.message, 'err');
    }
    writeLinkedFile();
  }
  function saveUI() { localStorage.setItem(UI_KEY, JSON.stringify({ route: ui.route, allCols: ui.allCols, crateAll: ui.crateAll, billAll: ui.billAll, rateAll: ui.rateAll, custRoute: ui.custRoute, page: ui.page, orderMode: ui.orderMode, qeRoute: ui.qeRoute })); }

  // ---- linked JSON file (Chrome / Edge) — survives browser data clearing
  const idb = {
    db: null,
    open() {
      if (this.db) return Promise.resolve(this.db);
      return new Promise((res, rej) => {
        const r = indexedDB.open('dairyapp', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('kv');
        r.onsuccess = () => { this.db = r.result; res(this.db); };
        r.onerror = () => rej(r.error);
      });
    },
    async get(k) { const db = await this.open(); return new Promise((res) => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(null); }); },
    async set(k, v) { const db = await this.open(); return new Promise((res) => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = res; t.onerror = res; }); },
    async del(k) { const db = await this.open(); return new Promise((res) => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').delete(k); t.oncomplete = res; }); },
  };
  const fsSupported = 'showSaveFilePicker' in window;

  async function restoreFileHandle() {
    if (!fsSupported) return;
    try {
      fileHandle = await idb.get('fileHandle');
      if (fileHandle) {
        const p = await fileHandle.queryPermission({ mode: 'readwrite' });
        fileStatus = p === 'granted' ? 'ok' : 'needs-permission';
        renderSide();
      }
    } catch (e) { fileHandle = null; }
  }
  let writing = false, writeAgain = false;
  async function writeLinkedFile() {
    if (!fileHandle || fileStatus !== 'ok') return;
    if (writing) { writeAgain = true; return; }
    writing = true;
    try {
      const w = await fileHandle.createWritable();
      await w.write(JSON.stringify(state, null, 1));
      await w.close();
    } catch (e) { fileStatus = 'error'; renderSide(); }
    writing = false;
    if (writeAgain) { writeAgain = false; writeLinkedFile(); }
  }
  async function linkNewFile() {
    try {
      const h = await window.showSaveFilePicker({ suggestedName: 'dairy-data.json', types: [{ description: 'Dairy data', accept: { 'application/json': ['.json'] } }] });
      fileHandle = h; fileStatus = 'ok';
      await idb.set('fileHandle', h);
      await writeLinkedFile();
      toast('Auto-save file linked — every change is now saved to ' + h.name, 'ok');
      render();
    } catch (e) { if (e.name !== 'AbortError') toast(e.message, 'err'); }
  }
  async function openDataFile() {
    try {
      const [h] = await window.showOpenFilePicker({ types: [{ description: 'Dairy data', accept: { 'application/json': ['.json'] } }] });
      const data = JSON.parse(await (await h.getFile()).text());
      if (!data.products || !data.customers) throw new Error('This is not a dairy data file');
      if (!(await confirmBox('Open data file?', `This replaces the data in the app with <b>${esc(h.name)}</b>. Changes will then auto-save to that file.`, 'Open file'))) return;
      state = data; migrate();
      fileHandle = h;
      const p = await h.requestPermission({ mode: 'readwrite' });
      fileStatus = p === 'granted' ? 'ok' : 'needs-permission';
      await idb.set('fileHandle', h);
      persist();
      toast('Opened ' + h.name, 'ok');
      render();
    } catch (e) { if (e.name !== 'AbortError') toast(e.message, 'err'); }
  }
  async function reconnectFile() {
    if (!fileHandle) return;
    const p = await fileHandle.requestPermission({ mode: 'readwrite' });
    fileStatus = p === 'granted' ? 'ok' : 'needs-permission';
    if (fileStatus === 'ok') { await writeLinkedFile(); toast('Auto-save file reconnected', 'ok'); }
    render();
  }
  async function unlinkFile() {
    fileHandle = null; fileStatus = 'none';
    await idb.del('fileHandle');
    render();
  }

  // ============================================================== data access
  const P = (id) => state.products.find((p) => p.id === id);
  const C = (id) => state.customers.find((c) => c.id === id);
  const R = (id) => state.routes.find((r) => r.id === id);
  const B = (id) => state.brands.find((b) => b.id === id) || { id, name: id, color: '#64748b' };
  const productOrder = () => { const m = {}; state.products.forEach((p, i) => { m[p.id] = i; }); return m; };
  const routeCustomers = (rid, includeInactive) => state.customers.filter((c) => c.routeId === rid && (includeInactive || c.active));
  const rateOf = (cid, pid) => { const c = C(cid); const p = P(pid); if (!c || !p) return 0; return c.rates[pid] ?? p.rate ?? 0; };
  const isSpecial = (cid, pid) => { const c = C(cid); return !!(c && c.rates[pid] !== undefined); };

  function getDay(date, create) {
    let d = state.days[date];
    if (!d && create) d = state.days[date] = { orders: {}, pay: {}, final: {} };
    return d || { orders: {}, pay: {}, final: {} };
  }
  function cleanupDay(date) {
    const d = state.days[date];
    if (!d) return;
    Object.keys(d.orders).forEach((cid) => { if (!Object.keys(d.orders[cid]).length) delete d.orders[cid]; });
    if (!Object.keys(d.orders).length && !Object.keys(d.pay).length && !Object.keys(d.final || {}).length) delete state.days[date];
  }
  function setQty(day, cid, pid, q) {
    if (!q) {
      if (day.orders[cid]) delete day.orders[cid][pid];
      return;
    }
    const o = (day.orders[cid] = day.orders[cid] || {});
    if (o[pid]) o[pid].q = q;
    else o[pid] = { q, r: rateOf(cid, pid) };
  }
  // a line stores the rate at the time it was entered; a line entered with no rate (0) follows the rate card
  const lineRate = (cid, pid, l) => l.r || rateOf(cid, pid);
  const billOf = (day, cid) => { const o = day.orders[cid]; if (!o) return 0; let s = 0; for (const k in o) s += o[k].q * lineRate(cid, k, o[k]); return round2(s); };
  const payOf = (day, cid) => Number(day.pay[cid]) || 0;

  // balance of a customer just before `date` (opening + all earlier bills − payments)
  function balanceBefore(cid, date) {
    const c = C(cid);
    let bal = Number(c?.opening) || 0;
    for (const dt in state.days) {
      if (dt < date) { const d = state.days[dt]; bal += billOf(d, cid) - payOf(d, cid); }
    }
    return round2(bal);
  }
  function currentBalance(cid) {
    const c = C(cid);
    let bal = Number(c?.opening) || 0;
    for (const dt in state.days) { const d = state.days[dt]; bal += billOf(d, cid) - payOf(d, cid); }
    return round2(bal);
  }

  function dayStats(date) {
    const d = getDay(date);
    const st = { bill: 0, received: 0, customers: 0, byRoute: {}, byProduct: {} };
    for (const cid in d.orders) {
      const c = C(cid); if (!c) continue;
      const b = billOf(d, cid);
      st.bill += b; st.customers++;
      const r = (st.byRoute[c.routeId] = st.byRoute[c.routeId] || { bill: 0, customers: 0, received: 0 });
      r.bill += b; r.customers++;
      for (const pid in d.orders[cid]) {
        const x = (st.byProduct[pid] = st.byProduct[pid] || { q: 0, byRoute: {} });
        x.q += d.orders[cid][pid].q;
        x.byRoute[c.routeId] = (x.byRoute[c.routeId] || 0) + d.orders[cid][pid].q;
      }
    }
    for (const cid in d.pay) {
      const c = C(cid); if (!c) continue;
      st.received += payOf(d, cid);
      const r = (st.byRoute[c.routeId] = st.byRoute[c.routeId] || { bill: 0, customers: 0, received: 0 });
      r.received += payOf(d, cid);
    }
    st.bill = round2(st.bill);
    return st;
  }
  function crateInfo(q, crate) {
    crate = Number(crate) || 1;
    const full = Math.floor(q / crate + 1e-9);
    const loose = round2(q - full * crate);
    return { full, loose, need: Math.ceil(q / crate - 1e-9), exact: round2(q / crate) };
  }
  const crateText = (q, crate) => {
    if ((Number(crate) || 1) <= 1) return qty(q) + ' pcs';
    const ci = crateInfo(q, crate);
    return `${ci.full} cr${ci.loose ? ' + ' + qty(ci.loose) : ''}`;
  };

  // ============================================================== UI chrome
  const PAGES = [
    ['dashboard', 'Dashboard', 'home'],
    ['orders', 'Order Entry', 'orders'],
    ['crates', 'Supplier Order', 'crates'],
    ['billing', 'Billing & Payments', 'bill'],
    ['rates', 'Rate Card', 'rates'],
    ['customers', 'Customers', 'users'],
    ['products', 'Products', 'box'],
    ['settings', 'Backup & Settings', 'gear'],
  ];

  function renderSide() {
    const name = state.settings.businessName || APP_NAME;
    const words = name.trim().split(/\s+/);
    const initials = (words.length > 1 ? words.map((w) => w[0]).join('') : (name.match(/[A-Z]/g) || [name[0]]).join('')).slice(0, 2).toUpperCase();
    const lastBackup = state.settings.lastBackup ? Math.floor((Date.now() - new Date(state.settings.lastBackup)) / 864e5) : null;
    let fileLine;
    if (fileStatus === 'ok') fileLine = `<span class="dot"></span>Auto-saving to file`;
    else if (fileStatus === 'needs-permission') fileLine = `<span class="dot warn"></span><a href="#" data-action="reconnect-file" style="color:#fcd34d">Click to resume file auto-save</a>`;
    else fileLine = `<span class="dot"></span>Saved in this browser`;
    $('#side').innerHTML = `
      <div class="brand-mark"><div class="logo">${esc(initials)}</div><div><div class="t1">${esc(name)}</div><div class="t2">Orders · Crates · Billing</div></div></div>
      ${PAGES.map(([id, label, ic], i) => `<button class="nav-btn ${ui.page === id ? 'active' : ''}" data-nav="${id}">${icon(ic)}<span>${label}</span><span class="kbd">Alt ${i + 1}</span></button>`).join('')}
      <div class="spacer"></div>
      <div class="side-foot">
        <div id="save-status">${fileLine}</div>
        <div>${lastBackup === null ? '<span style="color:#fcd34d">No backup downloaded yet</span>' : `Last backup: ${lastBackup === 0 ? 'today' : lastBackup + ' day(s) ago'}`}</div>
      </div>`;
  }
  function setSaveStatus(s) {
    const el = $('#save-status');
    if (!el || fileStatus === 'needs-permission') return;
    const where = fileStatus === 'ok' ? 'file' : 'browser';
    el.innerHTML = s === 'saving' ? `<span class="dot warn"></span>Saving…` : `<span class="dot"></span>Saved to ${where} ${lastSaved ? lastSaved.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : ''}`;
  }

  function renderTop() {
    const page = PAGES.find((p) => p[0] === ui.page);
    const usesDate = ['dashboard', 'orders', 'crates', 'billing'].includes(ui.page);
    const d = state.days[ui.date];
    const n = d ? Object.keys(d.orders).length : 0;
    $('#topbar').innerHTML = `
      <div><h1>${page[1]}</h1><div class="sub">${usesDate ? `${fmtDate(ui.date)} · ${n ? n + ' customers ordered' : 'no orders yet'}` : esc(state.settings.businessName || '')}</div></div>
      ${usesDate ? `<div class="datebar">
        <button class="btn icon" data-action="date-prev" title="Previous day (Alt ←)">${icon('left')}</button>
        <span class="day-name">${dayName(ui.date)}</span>
        <input type="date" id="date-input" value="${ui.date}">
        <button class="btn icon" data-action="date-next" title="Next day (Alt →)">${icon('right')}</button>
        ${ui.date !== today() ? `<button class="btn sm" data-action="date-today">Today</button>` : ''}
      </div>` : ''}`;
  }

  function render() {
    removeComboLists();
    renderSide();
    renderTop();
    const fn = VIEWS[ui.page] || VIEWS.dashboard;
    const content = $('#content');
    const scroll = content.scrollTop;
    content.innerHTML = fn();
    content.scrollTop = scroll;
    if (AFTER[ui.page]) AFTER[ui.page]();
  }

  function go(page) {
    if (page !== ui.page) ui.search = '';
    ui.page = page; saveUI();
    $('#content').scrollTop = 0;
    render();
  }
  function setDate(d) { if (!d) return; ui.date = d; render(); }

  // ---- toast / modal
  function toast(msg, kind) {
    const el = document.createElement('div');
    el.className = 'toast ' + (kind || '');
    el.innerHTML = msg;
    const box = $('#toasts');
    box.appendChild(el);
    while (box.children.length > 2) box.firstElementChild.remove(); // keep at most 2 on screen
    setTimeout(() => el.remove(), 2600);
  }
  let modalOnClose = null;
  function modal({ title, body, foot, wide, onClose }) {
    $('#modal-root').innerHTML = `<div class="modal-back" data-modal-back><div class="modal ${wide ? 'wide' : ''}" role="dialog">
      <div class="modal-h"><h3>${title}</h3><button class="btn ghost icon x" data-action="modal-close">✕</button></div>
      <div class="modal-b">${body}</div>${foot ? `<div class="modal-f">${foot}</div>` : ''}</div></div>`;
    modalOnClose = onClose || null;
    const first = $('#modal-root input:not([type=checkbox]), #modal-root select');
    if (first) setTimeout(() => first.focus(), 30);
  }
  function closeModal() { $('#modal-root').innerHTML = ''; removeComboLists(); const f = modalOnClose; modalOnClose = null; if (f) f(); }
  function confirmBox(title, text, okLabel, danger) {
    return new Promise((res) => {
      modal({
        title, body: `<div>${text}</div>`,
        foot: `<button class="btn" data-action="modal-close">Cancel</button><button class="btn ${danger ? 'danger solid' : 'primary'}" id="confirm-ok">${okLabel || 'OK'}</button>`,
        onClose: () => res(false),
      });
      $('#confirm-ok').onclick = () => { modalOnClose = null; closeModal(); res(true); };
    });
  }
  function printHTML(html) {
    $('#print-area').innerHTML = html;
    setTimeout(() => window.print(), 50);
  }
  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); toast('Copied — paste it in WhatsApp', 'ok'); }
    catch (e) {
      const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select();
      document.execCommand('copy'); ta.remove(); toast('Copied', 'ok');
    }
  }
  function download(name, data, type) {
    const blob = data instanceof Blob ? data : new Blob([data], { type: type || 'application/octet-stream' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  function routeTabs(action, current, opts = {}) {
    const st = opts.stats;
    return `<div class="tabs">${opts.all ? `<button class="tab ${current === 'all' ? 'active' : ''}" data-action="${action}" data-id="all">All</button>` : ''}
      ${state.routes.map((r) => `<button class="tab ${current === r.id ? 'active' : ''}" data-action="${action}" data-id="${r.id}">${esc(r.name)}<span class="cnt">${st ? (st.byRoute[r.id]?.customers || 0) + '/' : ''}${routeCustomers(r.id).length}</span></button>`).join('')}</div>`;
  }

  // ============================================================== VIEWS
  const VIEWS = {};
  const AFTER = {};

  // ---------------------------------------------------------------- dashboard
  VIEWS.dashboard = () => {
    const st = dayStats(ui.date);
    let totalOut = 0; const outs = [];
    state.customers.forEach((c) => { const b = currentBalance(c.id); totalOut += b; if (b > 0.5) outs.push([c, b]); });
    outs.sort((a, b) => b[1] - a[1]);

    // crates per brand
    const brandCrates = {}, brandPcs = {};
    for (const pid in st.byProduct) {
      const p = P(pid); if (!p) continue;
      const fin = getDay(ui.date).final?.[pid];
      brandCrates[p.brand] = brandCrates[p.brand] || 0;
      if ((Number(p.crate) || 1) > 1) brandCrates[p.brand] += fin ?? crateInfo(st.byProduct[pid].q, p.crate).need;
      else brandPcs[p.brand] = (brandPcs[p.brand] || 0) + (fin ?? st.byProduct[pid].q);
    }
    const totalCrates = Object.values(brandCrates).reduce((a, b) => a + b, 0);

    // last 14 days
    const days = []; let max = 1;
    for (let i = 13; i >= 0; i--) { const dt = addDays(ui.date, -i); const b = state.days[dt] ? dayStats(dt).bill : 0; max = Math.max(max, b); days.push([dt, b]); }
    const hasOrders = st.customers > 0;

    return `
      <div class="grid kpis">
        <div class="card kpi"><div class="l">Sale on ${dayName(ui.date).toLowerCase() === 'today' ? 'today' : 'this day'}</div><div class="v">${money(st.bill)}</div><div class="s">${st.customers} customers billed</div></div>
        <div class="card kpi"><div class="l">Received</div><div class="v" style="color:var(--ok)">${money(st.received)}</div><div class="s">${Object.keys(getDay(ui.date).pay).length} payments entered</div></div>
        <div class="card kpi"><div class="l">Crates to order</div><div class="v">${totalCrates}</div><div class="s">${Object.keys(st.byProduct).length} products across ${Object.keys(brandCrates).length} brands</div></div>
        <div class="card kpi"><div class="l">Total outstanding</div><div class="v" style="color:${totalOut > 0 ? 'var(--warn)' : 'inherit'}">${money(totalOut)}</div><div class="s">${outs.length} customers owe money</div></div>
      </div>

      ${!hasOrders ? `<div class="card" style="margin-top:16px"><div class="card-b quick">
        <button class="q" data-action="copy-prev-all">${icon('copy')}<div><b>Repeat last order</b><span>Copy the previous day's order for all routes</span></div></button>
        <button class="q" data-nav="orders">${icon('orders')}<div><b>Enter orders</b><span>Start typing today's quantities</span></div></button>
        <button class="q" data-nav="billing">${icon('bill')}<div><b>Enter payments</b><span>Record cash received</span></div></button>
      </div></div>` : ''}

      <div class="grid two" style="margin-top:16px">
        <div class="card">
          <div class="card-h"><h3>Supplier crates</h3><span class="muted">${fmtDate(ui.date)}</span><span class="grow" style="flex:1"></span><button class="btn sm" data-nav="crates">Open supplier order →</button></div>
          <div class="card-b">${Object.keys(brandCrates).length ? `<div class="brand-mini">${Object.entries(brandCrates).map(([b, n]) => `<div class="m" style="--bc:${B(b).color}"><div class="n">${esc(B(b).name)}</div><div class="v">${n || !brandPcs[b] ? `${n} <small class="muted" style="font-size:12px;font-weight:500">crates</small>` : ''}${brandPcs[b] ? `${n ? ' + ' : ''}${qty(brandPcs[b])} <small class="muted" style="font-size:12px;font-weight:500">pcs</small>` : ''}</div></div>`).join('')}</div>` : `<div class="empty"><div class="big">📦</div>No orders for this day yet</div>`}</div>
        </div>
        <div class="card">
          <div class="card-h"><h3>Sales — last 14 days</h3></div>
          <div class="card-b"><div class="bars">${days.map(([dt, b]) => `<div class="b ${dt === ui.date ? 'cur' : ''}" data-action="goto-date" data-id="${dt}" title="${fmtDate(dt)}: ${money(b)}"><div class="bar" style="height:${Math.max(2, (b / max) * 100)}%"></div><div class="lbl">${parseDate(dt).getDate()}</div></div>`).join('')}</div></div>
        </div>
      </div>

      <div class="grid two" style="margin-top:16px">
        <div class="card">
          <div class="card-h"><h3>Routes</h3></div>
          <table class="tbl"><thead><tr><th>Route</th><th class="num">Customers</th><th class="num">Bill</th><th class="num">Received</th><th></th></tr></thead>
          <tbody>${state.routes.map((r) => { const x = st.byRoute[r.id] || { bill: 0, customers: 0, received: 0 }; return `<tr>
            <td><b>${esc(r.name)}</b></td><td class="num">${x.customers} / ${routeCustomers(r.id).length}</td><td class="num">${money(x.bill)}</td><td class="num">${money(x.received)}</td>
            <td class="num"><button class="btn sm" data-action="open-route-orders" data-id="${r.id}">Orders</button> <button class="btn sm" data-action="open-route-bills" data-id="${r.id}">Bills</button></td></tr>`; }).join('')}</tbody>
          <tfoot><tr><td>Total</td><td class="num">${st.customers}</td><td class="num">${money(st.bill)}</td><td class="num">${money(st.received)}</td><td></td></tr></tfoot></table>
        </div>
        <div class="card">
          <div class="card-h"><h3>Highest outstanding</h3></div>
          ${outs.length ? `<table class="tbl"><tbody>${outs.slice(0, 8).map(([c, b]) => `<tr><td><b>${esc(c.name)}</b> <span class="muted">· ${esc(R(c.routeId)?.name || '')}</span></td><td class="num" style="color:var(--warn);font-weight:700">${money(b)}</td><td class="num"><button class="btn sm ghost" data-action="ledger" data-id="${c.id}">${icon('ledger')}</button></td></tr>`).join('')}</tbody></table>` : `<div class="empty">Nobody owes anything 🎉</div>`}
        </div>
      </div>`;
  };

  // ---------------------------------------------------------------- orders grid
  function gridColumns(rid) {
    const route = R(rid);
    const d = getDay(ui.date);
    const set = new Set(route.productIds);
    routeCustomers(rid, true).forEach((c) => Object.keys(d.orders[c.id] || {}).forEach((pid) => set.add(pid)));
    if (ui.allCols) state.products.forEach((p) => { if (p.active) set.add(p.id); });
    const order = productOrder();
    return [...set].filter((id) => P(id)).sort((a, b) => order[a] - order[b]);
  }

  const modeSwitch = () => `<div class="tabs mode-tabs">
      <button class="tab ${ui.orderMode !== 'sheet' ? 'active' : ''}" data-action="order-mode" data-id="quick">${icon('list')} Quick entry</button>
      <button class="tab ${ui.orderMode === 'sheet' ? 'active' : ''}" data-action="order-mode" data-id="sheet">${icon('orders')} Sheet view</button></div>`;

  VIEWS.orders = () => (ui.orderMode === 'sheet' ? sheetView() : quickView());
  AFTER.orders = () => (ui.orderMode === 'sheet' ? applyGridSearch() : mountQuick());

  function sheetView() {
    if (!state.routes.length) return `<div class="card empty">No routes yet. Add one in Customers.</div>`;
    const rid = ui.route;
    const d = getDay(ui.date);
    const cols = gridColumns(rid);
    const custs = routeCustomers(rid);
    const st = dayStats(ui.date);
    const notInRoute = state.products.filter((p) => p.active && !cols.includes(p.id));
    const routeBill = custs.reduce((s, c) => s + billOf(d, c.id), 0);

    const head = cols.map((pid, ci) => { const p = P(pid); return `<th style="--bc:${B(p.brand).color};position:sticky" data-col="${ci}" title="${esc(B(p.brand).name)} · ${esc(p.name)} · ${p.crate > 1 ? p.crate + ' per crate' : 'pieces'} · default ₹${p.rate}">${esc(p.name)}<span class="crate">${p.crate > 1 ? p.crate + '/cr' : 'pcs'} · ${p.rate ? '₹' + qty(p.rate) : '<span style="color:var(--danger)">no rate</span>'}</span>${R(rid).productIds.includes(pid) ? `<button class="x" data-action="remove-col" data-id="${pid}" title="Hide this column for ${esc(R(rid).name)}">×</button>` : ''}</th>`; }).join('');

    const rows = custs.map((c, ri) => {
      const o = d.orders[c.id] || {};
      return `<tr data-cid="${c.id}"><td class="namecol" title="${esc(c.name)}">${esc(c.name)}${Object.keys(c.rates).length ? `<span class="cust-sub">${Object.keys(c.rates).length} special rates</span>` : ''}</td>
        ${cols.map((pid, ci) => { const l = o[pid]; return `<td class="${l ? 'has' : ''} ${isSpecial(c.id, pid) ? 'special' : ''}"><input data-r="${ri}" data-c="${ci}" data-cid="${c.id}" data-pid="${pid}" value="${l ? qty(l.q).replace(/,/g, '') : ''}" inputmode="decimal" autocomplete="off" title="${esc(c.name)} · ${esc(P(pid).name)} @ ₹${rateOf(c.id, pid)}${isSpecial(c.id, pid) ? ' (special rate)' : ''}"></td>`; }).join('')}
        <td class="amtcol" data-amt="${c.id}">${billOf(d, c.id) ? money(billOf(d, c.id)) : '<span class="faint">—</span>'}</td></tr>`;
    }).join('');

    const foot = cols.map((pid) => { const q = custs.reduce((s, c) => s + (d.orders[c.id]?.[pid]?.q || 0), 0); return `<td data-tot="${pid}">${q ? qty(q) + `<span class="cr">${crateText(q, P(pid).crate)}</span>` : '<span class="faint">·</span>'}</td>`; }).join('');

    return `
      <div class="toolbar">${modeSwitch()}</div>
      <div class="toolbar">
        ${routeTabs('set-route', rid, { stats: st })}
        <span class="grow"></span>
        <input class="search" id="grid-search" placeholder="Find customer…" value="${esc(ui.search)}">
      </div>
      <div class="toolbar">
        <button class="btn" data-action="copy-prev">${icon('copy')} Copy previous order</button>
        <label class="check"><input type="checkbox" data-action="toggle-allcols" ${ui.allCols ? 'checked' : ''}> Show all products</label>
        <select class="input" data-action="add-col" style="max-width:220px"><option value="">+ Add product column…</option>${notInRoute.map((p) => `<option value="${p.id}">${esc(B(p.brand).name)} · ${esc(p.name)}</option>`).join('')}</select>
        <button class="btn" data-action="add-customer" data-id="${rid}">${icon('plus')} Customer</button>
        <span class="grow"></span>
        <span class="pill accent" id="route-bill">Route total ${money(routeBill)}</span>
        <button class="btn ghost" data-action="clear-route">${icon('trash')} Clear</button>
      </div>
      ${custs.length ? `<div class="sheet-wrap" id="sheet-wrap"><table class="sheet" id="sheet">
        <thead><tr><th class="namecol">Customer</th>${head}<th class="amtcol">Amount</th></tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr><td class="namecol">Total</td>${foot}<td class="amtcol" id="grid-total">${money(routeBill)}</td></tr></tfoot>
      </table></div>` : `<div class="card empty"><div class="big">👥</div>No customers in this route yet.<br><br><button class="btn primary" data-action="add-customer" data-id="${rid}">Add customer</button></div>`}
      <div class="hint"><span><kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd> / <kbd>Enter</kbd> move</span><span>Type <kbd>3c</kbd> = 3 crates · <kbd>2c+5</kbd> = 2 crates + 5 · <kbd>40+20</kbd> adds</span><span><span class="bdot" style="background:var(--warn)"></span> orange numbers = customer has a special rate</span><span>Saved automatically</span></div>`;
  }

  // ---------------------------------------------------------------- dropdown that also accepts new values
  // options(): [{ value, label, sub (HTML), search }]. onAddNew(text) may return a new value to select.
  let openCombo = null;
  function removeComboLists() { $$('body > .combo-list').forEach((x) => x.remove()); openCombo = null; }
  function combobox({ value = null, options, placeholder = '', allowNew = false, addLabel = 'Add', onAddNew, onPick, id }) {
    const wrap = document.createElement('div');
    wrap.className = 'combo';
    wrap.innerHTML = `<input class="input" type="text" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="false" ${id ? `id="${id}"` : ''} placeholder="${esc(placeholder)}"><span class="combo-new hidden">NEW</span><button class="combo-toggle" type="button" tabindex="-1" aria-label="Show options">${icon('down')}</button>`;
    const inp = wrap.querySelector('input'), newTag = wrap.querySelector('.combo-new'), toggle = wrap.querySelector('.combo-toggle');
    const list = document.createElement('ul');
    list.className = 'combo-list hidden';
    list.setAttribute('role', 'listbox');
    let items = [], active = -1, open = false, selected = value;
    const opts = () => options() || [];
    const labelOf = (v) => opts().find((o) => o.value === v)?.label || '';
    const exact = (t) => opts().find((o) => o.label.toLowerCase() === t.trim().toLowerCase());
    inp.value = labelOf(selected);

    const updateNew = () => { const t = inp.value.trim(); newTag.classList.toggle('hidden', !allowNew || !t || !!exact(t) || t === labelOf(selected)); };
    function position() {
      const r = inp.getBoundingClientRect();
      const below = window.innerHeight - r.bottom;
      list.style.left = `${r.left}px`;
      list.style.width = `${Math.max(r.width, 240)}px`;
      if (below < 260 && r.top > below) { list.style.top = ''; list.style.bottom = `${window.innerHeight - r.top + 4}px`; list.style.maxHeight = `${Math.min(320, r.top - 12)}px`; }
      else { list.style.bottom = ''; list.style.top = `${r.bottom + 4}px`; list.style.maxHeight = `${Math.min(320, below - 12)}px`; }
    }
    const hl = (text, w) => {
      const t = esc(text);
      if (!w) return t;
      const i = text.toLowerCase().indexOf(w);
      return i < 0 ? t : esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + w.length)) + '</mark>' + esc(text.slice(i + w.length));
    };
    function fill(q) {
      q = (q || '').trim().toLowerCase();
      const words = q.split(/\s+/).filter(Boolean);
      const matches = opts().filter((o) => { const hay = `${o.label} ${o.search || ''}`.toLowerCase(); return words.every((w) => hay.includes(w)); }).slice(0, 100);
      items = matches.map((o) => ({ type: 'opt', ...o }));
      if (allowNew && q && !exact(q)) items.push({ type: 'add', label: inp.value.trim() });
      list.innerHTML = items.length
        ? items.map((it, i) => (it.type === 'add'
          ? `<li class="add" data-i="${i}">${icon('plus')} ${esc(addLabel)} “${esc(it.label)}”</li>`
          : `<li data-i="${i}" class="${it.value === selected ? 'sel' : ''}"><span class="cl">${hl(it.label, words[0])}</span>${it.sub ? `<span class="cs">${it.sub}</span>` : ''}</li>`)).join('')
        : `<li class="none">${q ? 'No matches' : 'Nothing here yet'}</li>`;
      active = q ? (items.length ? 0 : -1) : items.findIndex((it) => it.value === selected);
      paint();
    }
    function paint() {
      [...list.children].forEach((li, i) => li.classList.toggle('active', i === active));
      if (active >= 0) list.children[active]?.scrollIntoView({ block: 'nearest' });
    }
    function show(q) {
      if (openCombo && openCombo !== api) openCombo.hide();
      if (!list.isConnected) document.body.appendChild(list);
      fill(q);
      list.classList.remove('hidden');
      position();
      open = true; openCombo = api;
      inp.setAttribute('aria-expanded', 'true');
    }
    function hide() {
      list.classList.add('hidden');
      open = false;
      if (openCombo === api) openCombo = null;
      inp.setAttribute('aria-expanded', 'false');
    }
    function set(v) {
      selected = v;
      inp.value = labelOf(v);
      updateNew();
      if (onPick) onPick(v);
    }
    async function choose(i) {
      const it = items[i];
      if (!it) return;
      hide();
      if (it.type === 'add') { const v = onAddNew ? await onAddNew(it.label) : null; if (v) set(v); return; }
      set(it.value);
    }
    list.addEventListener('mousedown', (e) => { const li = e.target.closest('li[data-i]'); if (li) { e.preventDefault(); choose(+li.dataset.i); } });
    inp.addEventListener('focus', () => { inp.select(); show(''); });
    inp.addEventListener('click', () => { if (!open) show(''); });
    inp.addEventListener('input', () => { show(inp.value); updateNew(); });
    inp.addEventListener('blur', () => {
      hide();
      const m = exact(inp.value);
      if (m && m.value !== selected) set(m.value);
      else if (!m) { inp.value = labelOf(selected); updateNew(); }
    });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); if (!open) show(inp.value); else { active = Math.min(items.length - 1, active + 1); paint(); } }
      else if (e.key === 'ArrowUp') { e.preventDefault(); active = Math.max(0, active - 1); paint(); }
      else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (open && active >= 0) choose(active); }
      else if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); hide(); }
      else if (e.key === 'Tab' && open && active >= 0 && inp.value.trim() && items[active]?.type === 'opt') { const it = items[active]; hide(); set(it.value); }
    });
    toggle.addEventListener('mousedown', (e) => { e.preventDefault(); if (open) hide(); else { inp.focus(); show(''); } });
    const api = { el: wrap, input: inp, hide, reposition: () => open && position(), get value() { return selected; }, set value(v) { selected = v; inp.value = labelOf(v); updateNew(); }, focus: () => inp.focus() };
    return api;
  }
  window.addEventListener('resize', () => openCombo && openCombo.reposition());
  document.addEventListener('scroll', (e) => { if (openCombo && !(e.target.classList && e.target.classList.contains('combo-list'))) openCombo.reposition(); }, true);

  // ---------------------------------------------------------------- quick entry (dropdown based)
  function custOptions() {
    const d = getDay(ui.date);
    const rIndex = {}; state.routes.forEach((r, i) => { rIndex[r.id] = i; });
    return state.customers.filter((c) => c.active)
      .map((c, i) => ({ c, i })).sort((a, b) => (rIndex[a.c.routeId] - rIndex[b.c.routeId]) || a.i - b.i)
      .map(({ c }) => ({
        value: c.id, label: c.name, search: R(c.routeId)?.name || '',
        sub: `${esc(R(c.routeId)?.name || '')}${d.orders[c.id] ? ` · <b class="ok-t">${money(billOf(d, c.id))}</b>` : ''}`,
      }));
  }
  function productOptions(cid) {
    const c = C(cid);
    const inRoute = new Set(c ? R(c.routeId)?.productIds || [] : []);
    const o = c ? getDay(ui.date).orders[c.id] || {} : {};
    const order = productOrder();
    return state.products.filter((p) => p.active)
      .sort((a, b) => (inRoute.has(b.id) - inRoute.has(a.id)) || order[a.id] - order[b.id])
      .map((p) => {
        const r = c ? rateOf(c.id, p.id) : p.rate;
        return {
          value: p.id, label: p.name, search: B(p.brand).name,
          sub: `<span class="bdot" style="background:${B(p.brand).color}"></span> ${esc(B(p.brand).name)} · ${r ? '₹' + qty(r) : '<b class="danger-t">no rate</b>'}${c && isSpecial(c.id, p.id) ? ' <b class="warn-t">special</b>' : ''}${o[p.id] ? ` · <b class="ok-t">in order: ${qty(o[p.id].q)}</b>` : ''}`,
        };
      });
  }

  function quickView() {
    const d = getDay(ui.date);
    const c = C(ui.qeCust);
    let panel;
    if (!c) {
      panel = `<div class="card qe-panel"><div class="empty"><div class="big">🧾</div><b>Pick a customer to start</b><br><span class="muted">Their order and bill for ${fmtDate(ui.date, { day: 'numeric', month: 'short' })} will appear here.</span></div></div>`;
    } else {
      const o = d.orders[c.id] || {};
      const order = productOrder();
      const lines = Object.entries(o).sort((a, b) => order[a[0]] - order[b[0]]);
      const prev = balanceBefore(c.id, ui.date), bill = billOf(d, c.id), pay = payOf(d, c.id);
      panel = `<div class="card qe-panel">
        <div class="card-h"><div><h3>${esc(c.name)}</h3><div class="muted" style="font-size:12.5px">${esc(R(c.routeId)?.name || '')}${c.phone ? ' · ' + esc(c.phone) : ''}${Object.keys(c.rates).length ? ` · <span class="warn-t">${Object.keys(c.rates).length} special rates</span>` : ''}</div></div>
          <span class="grow" style="flex:1"></span>
          <button class="btn sm" data-action="qe-repeat">${icon('copy')} Repeat last order</button>
          ${lines.length ? `<button class="btn sm" data-action="view-bill" data-id="${c.id}">${icon('eye')} Bill</button>` : ''}</div>
        ${lines.length ? `<div class="tbl-wrap"><table class="tbl">
          <thead><tr><th>Product</th><th class="num" style="width:110px">Qty</th><th class="num">Rate</th><th class="num">Amount</th><th></th></tr></thead>
          <tbody>${lines.map(([pid, l]) => { const r = lineRate(c.id, pid, l); const p = P(pid); return `<tr>
            <td><span class="bdot" style="background:${B(p?.brand).color}"></span> <b>${esc(p?.name || pid)}</b>${p && p.crate > 1 ? `<div class="split">${crateText(l.q, p.crate)}</div>` : ''}</td>
            <td class="num"><input class="input num" style="width:90px;text-align:right" data-action="qe-line" data-id="${pid}" value="${qty(l.q).replace(/,/g, '')}" inputmode="decimal"></td>
            <td class="num ${isSpecial(c.id, pid) ? 'warn-t' : ''}">${r ? qty(r) : '<b class="danger-t">no rate</b>'}</td>
            <td class="num"><b>${money(l.q * r)}</b></td>
            <td class="num"><button class="btn ghost icon sm danger" data-action="qe-del" data-id="${pid}" title="Remove">${icon('trash')}</button></td></tr>`; }).join('')}</tbody>
          <tfoot><tr><td colspan="3">Today's bill</td><td class="num">${money(bill)}</td><td></td></tr></tfoot></table></div>
          <div class="qe-sum"><span>Previous balance <b>${money(prev)}</b></span><span>Received today <b>${money(pay)}</b></span><span>Balance after today <b class="${prev + bill - pay > 0.5 ? 'warn-t' : ''}">${money(prev + bill - pay)}</b></span></div>`
        : `<div class="empty">No items yet for ${fmtDate(ui.date, { day: 'numeric', month: 'short' })}.<br><span class="muted">Choose a product on the left, or press “Repeat last order”.</span><div style="margin-top:10px" class="muted">Previous balance: <b>${money(prev)}</b></div></div>`}
      </div>`;
    }

    const filter = ui.qeRoute;
    const ordered = state.customers.filter((x) => d.orders[x.id] && (filter === 'all' || x.routeId === filter));
    const totalBill = ordered.reduce((sum, x) => sum + billOf(d, x.id), 0);
    const order = productOrder();
    const list = ordered.map((x) => {
      const items = Object.entries(d.orders[x.id]).sort((a, b) => order[a[0]] - order[b[0]]);
      return `<tr class="${x.id === ui.qeCust ? 'cur-row' : ''}" data-action="qe-pick" data-id="${x.id}" style="cursor:pointer">
        <td><b>${esc(x.name)}</b><div class="split">${esc(R(x.routeId)?.name || '')}</div></td>
        <td><div class="items-cell">${items.map(([pid, l]) => `<span class="chip">${esc(P(pid)?.name || pid)} <b>${qty(l.q)}</b></span>`).join('')}</div></td>
        <td class="num"><b>${money(billOf(d, x.id))}</b></td>
        <td class="num"><button class="btn sm" data-action="qe-pick" data-id="${x.id}">${icon('edit')} Edit</button></td></tr>`;
    }).join('');

    return `<div class="toolbar">${modeSwitch()}<span class="grow"></span>
        <button class="btn" data-action="copy-prev-all">${icon('copy')} Repeat yesterday for everyone</button></div>
      <div class="grid qe">
        <div class="card qe-form-card">
          <div class="card-h"><h3>Add to order</h3><span class="muted">${fmtDate(ui.date, { weekday: 'short', day: 'numeric', month: 'short' })}</span></div>
          <div class="card-b qe-form">
            <div class="field"><label>1 · Customer</label><div id="qe-cust"></div></div>
            <div class="field"><label>2 · Product</label><div id="qe-prod"></div></div>
            <div class="qe-row">
              <div class="field"><label>3 · Quantity</label><input class="input qe-qty" id="qe-qty" inputmode="decimal" autocomplete="off" placeholder="e.g. 40 or 2c"></div>
              <div class="field"><label>Rate</label><div class="qe-val" id="qe-rate">—</div></div>
              <div class="field"><label>Amount</label><div class="qe-val" id="qe-amt">—</div></div>
            </div>
            <div class="qe-hint" id="qe-hint">Type to search. <kbd>Enter</kbd> picks and moves to the next box.</div>
            <div class="qe-actions">
              <button class="btn primary" data-action="qe-add">${icon('plus')} Add to order</button>
              <button class="btn" data-action="qe-next">Next customer →</button>
            </div>
          </div>
        </div>
        ${panel}
      </div>
      <div class="card" style="margin-top:16px">
        <div class="card-h"><h3>Orders on ${fmtDate(ui.date, { day: 'numeric', month: 'short' })}</h3><span class="pill accent">${ordered.length} customers · ${money(totalBill)}</span><span class="grow" style="flex:1"></span>${routeTabs('qe-route', filter, { all: true })}</div>
        ${ordered.length ? `<div class="tbl-wrap"><table class="tbl qe-list"><thead><tr><th>Customer</th><th>Items</th><th class="num">Amount</th><th></th></tr></thead><tbody>${list}</tbody></table></div>`
          : `<div class="empty">No orders yet${filter === 'all' ? '' : ' on ' + esc(R(filter)?.name || '')}. Pick a customer above to start.</div>`}
      </div>`;
  }

  let qeCombo = null, qpCombo = null;
  function mountQuick() {
    qeCombo = combobox({
      value: ui.qeCust, options: custOptions, placeholder: 'Search customer by name or route…', id: 'qe-cust-input',
      allowNew: true, addLabel: 'Add new customer',
      onAddNew: (name) => { customerForm(null, { name, onSaved: (c) => { ui.qeCust = c.id; ui.qeProd = null; ui.qeFocus = 'prod'; render(); } }); return null; },
      onPick: (id) => { if (id === ui.qeCust) { qpCombo.focus(); return; } ui.qeCust = id; ui.qeProd = null; ui.qeFocus = 'prod'; render(); },
    });
    $('#qe-cust').appendChild(qeCombo.el);
    qpCombo = combobox({
      value: ui.qeProd, options: () => productOptions(ui.qeCust), placeholder: 'Search product or brand…', id: 'qe-prod-input',
      allowNew: true, addLabel: 'Add new product',
      onAddNew: (name) => { openAddProduct({ name, onCreated: (p) => { ui.qeProd = p.id; ui.qeFocus = 'qty'; render(); } }); return null; },
      onPick: (id) => { ui.qeProd = id; updateQe(); const q = $('#qe-qty'); q.focus(); q.select(); },
    });
    $('#qe-prod').appendChild(qpCombo.el);
    updateQe();
    const f = ui.qeFocus; ui.qeFocus = null;
    if (f === 'prod') qpCombo.focus();
    else if (f === 'qty') $('#qe-qty').focus();
    else if (f === 'cust') qeCombo.focus();
  }
  function updateQe() {
    const c = C(ui.qeCust), p = P(ui.qeProd);
    const rateEl = $('#qe-rate'), amtEl = $('#qe-amt'), hint = $('#qe-hint');
    if (!rateEl) return;
    if (!c || !p) { rateEl.textContent = '—'; amtEl.textContent = '—'; return; }
    const r = rateOf(c.id, p.id);
    const q = parseQty($('#qe-qty').value, p.crate);
    rateEl.innerHTML = r ? `₹${qty(r)}${isSpecial(c.id, p.id) ? ' <span class="pill warn">special</span>' : ''}` : '<span class="danger-t">not set</span>';
    amtEl.textContent = Number.isNaN(q) ? '?' : money(q * r);
    const existing = getDay(ui.date).orders[c.id]?.[p.id];
    hint.innerHTML = [
      p.crate > 1 ? `1 crate = ${p.crate} · type <kbd>2c</kbd> for 2 crates` : 'Sold as loose pieces',
      existing ? `<b class="warn-t">Already in order: ${qty(existing.q)} — this will replace it</b>` : '',
      !Number.isNaN(q) && q && p.crate > 1 ? `= ${crateText(q, p.crate)}` : '',
    ].filter(Boolean).join(' · ');
  }
  function qeAdd() {
    const c = C(ui.qeCust), p = P(ui.qeProd);
    if (!c) { toast('Pick a customer first', 'err'); qeCombo?.focus(); return; }
    if (!p) { toast('Pick a product', 'err'); qpCombo?.focus(); return; }
    const v = parseQty($('#qe-qty').value, p.crate);
    if (Number.isNaN(v) || v <= 0) { toast('Enter a quantity, e.g. 40 or 2c', 'err'); $('#qe-qty').focus(); return; }
    const d = getDay(ui.date, true);
    const had = d.orders[c.id]?.[p.id];
    setQty(d, c.id, p.id, v);
    if (!R(c.routeId).productIds.includes(p.id)) R(c.routeId).productIds.push(p.id);
    save();
    toast(`${had ? 'Updated' : 'Added'} ${esc(p.name)} × ${qty(v)} for ${esc(c.name)}`, 'ok');
    ui.qeProd = null; ui.qeFocus = 'prod';
    render();
  }

  function applyGridSearch() {
    const q = ui.search.trim().toLowerCase();
    $$('#sheet tbody tr').forEach((tr) => { const c = C(tr.dataset.cid); tr.classList.toggle('hidden', !!q && !c.name.toLowerCase().includes(q)); });
  }

  function onGridInput(inp, commit) {
    const pid = inp.dataset.pid, cid = inp.dataset.cid;
    const p = P(pid);
    const v = parseQty(inp.value, p.crate);
    if (Number.isNaN(v)) { inp.style.color = 'var(--danger)'; return; }
    inp.style.color = '';
    if (!commit) return;
    const d = getDay(ui.date, true);
    setQty(d, cid, pid, v);
    cleanupDay(ui.date);
    inp.value = v ? String(v) : '';
    inp.parentElement.classList.toggle('has', !!v);
    // refresh row amount, column total, route total
    const dd = getDay(ui.date);
    const amt = billOf(dd, cid);
    const amtEl = $(`[data-amt="${cid}"]`);
    if (amtEl) amtEl.innerHTML = amt ? money(amt) : '<span class="faint">—</span>';
    const custs = routeCustomers(ui.route);
    const q = custs.reduce((s, c) => s + (dd.orders[c.id]?.[pid]?.q || 0), 0);
    const tot = $(`[data-tot="${pid}"]`);
    if (tot) tot.innerHTML = q ? qty(q) + `<span class="cr">${crateText(q, p.crate)}</span>` : '<span class="faint">·</span>';
    const rb = custs.reduce((s, c) => s + billOf(dd, c.id), 0);
    $('#grid-total').textContent = money(rb);
    $('#route-bill').textContent = 'Route total ' + money(rb);
    save();
    renderTop();
  }

  function gridKey(e) {
    const inp = e.target;
    if (!inp.matches('#sheet input')) return;
    const r = +inp.dataset.r, c = +inp.dataset.c;
    let nr = r, nc = c;
    const atStart = inp.selectionStart === 0 && inp.selectionEnd === 0;
    const atEnd = inp.selectionStart === inp.value.length && inp.selectionEnd === inp.value.length;
    const allSel = inp.selectionStart === 0 && inp.selectionEnd === inp.value.length;
    switch (e.key) {
      case 'ArrowUp': nr--; break;
      case 'ArrowDown': case 'Enter': nr += e.shiftKey && e.key === 'Enter' ? -1 : 1; break;
      case 'ArrowLeft': if (!(atStart || allSel)) return; nc--; break;
      case 'ArrowRight': if (!(atEnd || allSel)) return; nc++; break;
      case 'Escape': inp.blur(); return;
      default: return;
    }
    e.preventDefault();
    // skip hidden (filtered) rows
    const rows = $$('#sheet tbody tr:not(.hidden)');
    const visibleIdx = rows.map((tr) => +tr.querySelector('input')?.dataset.r);
    let pos = visibleIdx.indexOf(r);
    if (nr !== r) { pos += nr > r ? 1 : -1; if (pos < 0 || pos >= visibleIdx.length) return; nr = visibleIdx[pos]; }
    const next = $(`#sheet input[data-r="${nr}"][data-c="${nc}"]`);
    if (next) { next.focus(); }
  }

  function copyPrevious(rid) {
    const d = getDay(ui.date, true);
    const custs = rid ? routeCustomers(rid) : state.customers.filter((c) => c.active);
    const dates = Object.keys(state.days).filter((dt) => dt < ui.date).sort().reverse();
    const src = dates.find((dt) => custs.some((c) => state.days[dt].orders[c.id]));
    if (!src) { toast('No earlier order found to copy', 'err'); cleanupDay(ui.date); return; }
    const s = state.days[src];
    let n = 0;
    custs.forEach((c) => {
      if (!s.orders[c.id]) return;
      d.orders[c.id] = {};
      Object.entries(s.orders[c.id]).forEach(([pid, l]) => { d.orders[c.id][pid] = { q: l.q, r: rateOf(c.id, pid) }; });
      n++;
    });
    cleanupDay(ui.date);
    save(); render();
    toast(`Copied ${n} customers' orders from ${fmtDate(src)}`, 'ok');
  }

  // ---------------------------------------------------------------- crates
  VIEWS.crates = () => {
    const st = dayStats(ui.date);
    const d = getDay(ui.date);
    const order = productOrder();
    const brands = state.brands.filter((b) => ui.crateAll || state.products.some((p) => p.brand === b.id && st.byProduct[p.id]));
    if (!brands.length) return `<div class="card empty"><div class="big">📦</div>No orders entered for ${fmtDate(ui.date)}.<br><br><button class="btn primary" data-nav="orders">Enter orders</button> <button class="btn" data-action="copy-prev-all">Repeat last order</button></div>`;
    const cards = brands.map((b) => {
      const prods = state.products.filter((p) => p.brand === b.id && (st.byProduct[p.id] || (ui.crateAll && p.active))).sort((x, y) => order[x.id] - order[y.id]);
      let total = 0, pcs = 0;
      const rows = prods.map((p) => {
        const q = st.byProduct[p.id]?.q || 0;
        const ci = crateInfo(q, p.crate);
        const isPcs = (Number(p.crate) || 1) <= 1;
        const fin = d.final?.[p.id];
        const val = fin ?? (isPcs ? q : ci.need);
        if (isPcs) pcs += val; else total += val;
        const split = Object.entries(st.byProduct[p.id]?.byRoute || {}).map(([rid, n]) => `${esc(R(rid)?.name || rid)}: ${qty(n)}`).join(' · ');
        return `<tr><td><b>${esc(p.name)}</b>${split ? `<div class="split">${split}</div>` : ''}</td>
          <td class="num">${q ? qty(q) : '<span class="faint">0</span>'}</td>
          <td class="num muted">${isPcs ? 'pcs' : p.crate}</td>
          <td class="num">${isPcs ? '—' : q ? `${ci.full}${ci.loose ? ` <span class="muted">+ ${qty(ci.loose)}</span>` : ''}` : '—'}</td>
          <td class="num"><input class="input crate-input" data-action="final" data-id="${p.id}" value="${val || ''}" placeholder="0" style="${fin !== undefined ? 'background:var(--warn-soft)' : ''}" title="${fin !== undefined ? 'Edited by you — clear it to go back to the suggestion' : 'Suggested (rounded up)'}"></td></tr>`;
      }).join('');
      return `<div class="card brand-card" style="--bc:${b.color}">
        <div class="card-h"><span class="bdot" style="background:${b.color}"></span><h3>${esc(b.name)}</h3>
          <span class="big">${total} <small>crates</small>${pcs ? ` + ${qty(pcs)} <small>pcs</small>` : ''}</span></div>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Product</th><th class="num">Pieces</th><th class="num">Per crate</th><th class="num">Full + loose</th><th class="num">Order</th></tr></thead><tbody>${rows || `<tr><td colspan="5" class="muted">No products</td></tr>`}</tbody></table></div>
        <div class="card-b" style="display:flex;gap:8px;border-top:1px solid var(--line-2)">
          <button class="btn sm" data-action="copy-brand" data-id="${b.id}">${icon('wa')} Copy for WhatsApp</button>
          <button class="btn sm" data-action="print-brand" data-id="${b.id}">${icon('print')} Print</button>
        </div></div>`;
    }).join('');
    return `<div class="toolbar">
        <label class="check"><input type="checkbox" data-action="toggle-crateall" ${ui.crateAll ? 'checked' : ''}> Show all products</label>
        <span class="grow"></span>
        <button class="btn" data-action="reset-final">${icon('refresh')} Reset to suggested</button>
        <button class="btn" data-action="copy-brand" data-id="">${icon('wa')} Copy all brands</button>
        <button class="btn" data-action="print-brand" data-id="">${icon('print')} Print all</button>
        <button class="btn primary" data-action="export-day">${icon('excel')} Export day to Excel</button>
      </div>
      <div class="brand-grid">${cards}</div>
      <div class="hint"><span>Pieces from all routes are added up, then divided by the crate size and <b>rounded up</b>. Change the “Order” box to override it (shown in yellow).</span></div>`;
  };

  function brandOrderLines(bid) {
    const st = dayStats(ui.date);
    const d = getDay(ui.date);
    const order = productOrder();
    const brands = bid ? [B(bid)] : state.brands.filter((b) => state.products.some((p) => p.brand === b.id && st.byProduct[p.id]));
    return brands.map((b) => {
      const prods = state.products.filter((p) => p.brand === b.id && st.byProduct[p.id]).sort((x, y) => order[x.id] - order[y.id]);
      let total = 0;
      const lines = prods.map((p) => {
        const q = st.byProduct[p.id].q;
        const isPcs = (Number(p.crate) || 1) <= 1;
        const val = d.final?.[p.id] ?? (isPcs ? q : crateInfo(q, p.crate).need);
        if (!isPcs) total += val;
        return { p, q, val, isPcs };
      }).filter((l) => l.val);
      return { b, lines, total };
    }).filter((x) => x.lines.length);
  }

  // ---------------------------------------------------------------- billing
  VIEWS.billing = () => {
    const rid = ui.route;
    const d = getDay(ui.date);
    const st = dayStats(ui.date);
    let custs = routeCustomers(rid);
    const rows = custs.map((c) => {
      const prev = balanceBefore(c.id, ui.date);
      const bill = billOf(d, c.id);
      const pay = payOf(d, c.id);
      return { c, prev, bill, pay, bal: round2(prev + bill - pay), items: Object.keys(d.orders[c.id] || {}).length };
    }).filter((r) => ui.billAll || r.bill || r.pay || Math.abs(r.prev) > 0.5);
    const T = rows.reduce((t, r) => ({ prev: t.prev + r.prev, bill: t.bill + r.bill, pay: t.pay + r.pay, bal: t.bal + r.bal }), { prev: 0, bill: 0, pay: 0, bal: 0 });

    // stale rates: lines whose stored rate differs from the current rate card
    let stale = 0; const unpriced = new Set();
    custs.forEach((c) => Object.entries(d.orders[c.id] || {}).forEach(([pid, l]) => {
      if (!lineRate(c.id, pid, l)) unpriced.add(pid);
      else if (l.r && l.r !== rateOf(c.id, pid)) stale++;
    }));

    return `<div class="card pay-bar"><div class="card-b">
        <div class="field" style="flex:2;min-width:230px"><label>Record a payment — customer</label><div id="pay-cust"></div></div>
        <div class="field"><label>Amount received ₹</label><input class="input" id="pay-amt" inputmode="decimal" autocomplete="off" placeholder="0" style="width:160px;font-weight:700"></div>
        <button class="btn primary" data-action="pay-add">${icon('plus')} Add payment</button>
        <div class="muted" id="pay-due" style="align-self:center"></div>
      </div></div>
      <div class="toolbar">${routeTabs('set-route', rid, { stats: st })}<span class="grow"></span>
        <label class="check"><input type="checkbox" data-action="toggle-billall" ${ui.billAll ? 'checked' : ''}> Show every customer</label></div>
      <div class="toolbar">
        <button class="btn primary" data-action="print-bills">${icon('print')} Print all bills</button>
        <button class="btn" data-action="print-route-sheet">${icon('print')} Print route sheet</button>
        <button class="btn" data-action="export-day">${icon('excel')} Export to Excel</button>
        ${unpriced.size ? `<span class="pill danger" title="${esc([...unpriced].map((pid) => P(pid)?.name).join(', '))}">${unpriced.size} product(s) have no rate — bills are short</span><button class="btn sm" data-nav="products">Set rates</button>` : ''}
        ${stale ? `<span class="pill warn" title="The rate card was changed after these orders were entered">${stale} line(s) use old rates</span><button class="btn sm" data-action="refresh-rates">${icon('refresh')} Use current rates</button>` : ''}
      </div>
      <div class="card"><div class="tbl-wrap"><table class="tbl">
        <thead><tr><th>Customer</th><th class="num">Previous balance</th><th class="num">Today's bill</th><th class="num">Total due</th><th class="num" style="width:150px">Received</th><th class="num">Balance</th><th></th></tr></thead>
        <tbody>${rows.map((r) => `<tr>
          <td><b>${esc(r.c.name)}</b>${r.items ? ` <span class="muted">· ${r.items} item${r.items > 1 ? 's' : ''}</span>` : ''}</td>
          <td class="num ${r.prev > 0 ? '' : 'muted'}">${money(r.prev)}</td>
          <td class="num"><b>${r.bill ? money(r.bill) : '<span class="faint">—</span>'}</b></td>
          <td class="num">${money(r.prev + r.bill)}</td>
          <td class="num"><input class="input num" style="width:120px;text-align:right" data-action="pay" data-id="${r.c.id}" value="${r.pay || ''}" placeholder="0" inputmode="decimal"></td>
          <td class="num" data-bal="${r.c.id}" style="font-weight:700;color:${r.bal > 0.5 ? 'var(--warn)' : r.bal < -0.5 ? 'var(--ok)' : 'inherit'}">${money(r.bal)}</td>
          <td class="num" style="white-space:nowrap"><button class="btn sm" data-action="view-bill" data-id="${r.c.id}">${icon('eye')} Bill</button> <button class="btn sm ghost" data-action="pay-full" data-id="${r.c.id}" title="Mark the full amount as received">Paid full</button> <button class="btn sm ghost icon" data-action="ledger" data-id="${r.c.id}" title="Ledger">${icon('ledger')}</button></td>
        </tr>`).join('') || `<tr><td colspan="7" class="empty">No bills for this route on ${fmtDate(ui.date)}. Tick “Show every customer” to enter payments anyway.</td></tr>`}</tbody>
        <tfoot><tr><td>Total (${rows.length})</td><td class="num">${money(T.prev)}</td><td class="num">${money(T.bill)}</td><td class="num">${money(T.prev + T.bill)}</td><td class="num" id="pay-total">${money(T.pay)}</td><td class="num" id="bal-total">${money(T.bal)}</td><td></td></tr></tfoot>
      </table></div></div>
      <div class="hint"><span>Balance = previous balance + today's bill − received. It carries forward to the next day automatically.</span></div>`;
  };

  AFTER.billing = () => {
    const d = getDay(ui.date);
    const cb = combobox({
      value: ui.payCust, placeholder: 'Search customer…', id: 'pay-cust-input',
      options: () => state.customers.filter((c) => c.active).map((c) => {
        const due = round2(balanceBefore(c.id, ui.date) + billOf(d, c.id) - payOf(d, c.id));
        return { value: c.id, label: c.name, search: R(c.routeId)?.name, sub: `${esc(R(c.routeId)?.name || '')} · due <b class="${due > 0.5 ? 'warn-t' : ''}">${money(due)}</b>` };
      }),
      onPick: (id) => { ui.payCust = id; showPayDue(); const a = $('#pay-amt'); a.focus(); a.select(); },
    });
    $('#pay-cust').appendChild(cb.el);
    showPayDue();
  };
  function showPayDue() {
    const el = $('#pay-due'); if (!el) return;
    const c = C(ui.payCust);
    if (!c) { el.textContent = ''; return; }
    const d = getDay(ui.date);
    const due = round2(balanceBefore(c.id, ui.date) + billOf(d, c.id) - payOf(d, c.id));
    el.innerHTML = `${esc(c.name)} owes <b class="${due > 0.5 ? 'warn-t' : ''}">${money(due)}</b>${payOf(d, c.id) ? ` · already received ${money(payOf(d, c.id))} today` : ''} <button class="btn sm ghost" data-action="pay-fill">Fill full amount</button>`;
  }
  function payAdd() {
    const c = C(ui.payCust);
    if (!c) { toast('Pick a customer', 'err'); $('#pay-cust-input')?.focus(); return; }
    const v = parseQty($('#pay-amt').value, 1);
    if (Number.isNaN(v) || v <= 0) { toast('Enter the amount received', 'err'); $('#pay-amt').focus(); return; }
    const d = getDay(ui.date, true);
    d.pay[c.id] = round2(payOf(d, c.id) + v);
    save();
    ui.route = c.routeId; ui.payCust = null;
    toast(`Received ${money(v)} from ${esc(c.name)}`, 'ok');
    render();
    $('#pay-cust-input')?.focus();
  }

  function invoiceHTML(cid, date) {
    const c = C(cid); const d = getDay(date);
    const o = d.orders[cid] || {};
    const order = productOrder();
    const lines = Object.entries(o).sort((a, b) => order[a[0]] - order[b[0]]);
    const prev = balanceBefore(cid, date), bill = billOf(d, cid), pay = payOf(d, cid);
    const s = state.settings;
    return `<div class="invoice">
      <div class="ih"><div><div class="bn">${esc(s.businessName || '')}</div><div>${esc(s.address || '')}</div><div>${s.phone ? 'Ph: ' + esc(s.phone) : ''}</div></div>
        <div style="text-align:right"><div><b>${esc(c.name)}</b></div><div>${esc(R(c.routeId)?.name || '')}</div><div>${fmtDate(date)}</div></div></div>
      <table><thead><tr><th>Item</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Amount</th></tr></thead>
      <tbody>${lines.map(([pid, l]) => { const r = lineRate(cid, pid, l); return `<tr><td>${esc(P(pid)?.name || pid)}</td><td class="r">${qty(l.q)}</td><td class="r">${r ? qty(r) : '<b style="color:#b91c1c">no rate</b>'}</td><td class="r">${qty(round2(l.q * r))}</td></tr>`; }).join('') || '<tr><td colspan="4">No items</td></tr>'}</tbody>
      <tbody>
        <tr class="tot"><td colspan="3">Bill amount</td><td class="r">${money(bill)}</td></tr>
        <tr><td colspan="3">Previous balance</td><td class="r">${money(prev)}</td></tr>
        <tr class="tot"><td colspan="3">Total</td><td class="r">${money(prev + bill)}</td></tr>
        <tr><td colspan="3">Received</td><td class="r">${money(pay)}</td></tr>
        <tr class="grand"><td colspan="3">Balance due</td><td class="r">${money(prev + bill - pay)}</td></tr>
      </tbody></table></div>`;
  }
  function openAddProduct({ name = '', brand, onCreated } = {}) {
    let brandVal = brand || state.brands[0]?.id;
    modal({
      title: 'New product',
      body: `<div class="form-grid"><div class="field full"><label>Name</label><input class="input" id="np-name" placeholder="e.g. Vimal Gold (1L)" value="${esc(name)}"></div>
        <div class="field"><label>Brand</label><div id="np-brand-box"></div></div>
        <div class="field"><label>Pieces per crate (1 = loose)</label><input class="input" id="np-crate" value="1" inputmode="decimal"></div>
        <div class="field"><label>Default rate ₹</label><input class="input" id="np-rate" inputmode="decimal"></div>
        <div class="field"><label>Add to routes</label><div style="display:flex;flex-wrap:wrap;gap:10px">${state.routes.map((r) => `<label class="check"><input type="checkbox" class="np-route" value="${r.id}" checked> ${esc(r.name)}</label>`).join('')}</div></div></div>`,
      foot: `<button class="btn" data-action="modal-close">Cancel</button><button class="btn primary" id="np-save">Add product</button>`,
    });
    const colors = ['#0ea5e9', '#ea580c', '#16a34a', '#9333ea', '#e11d48', '#ca8a04'];
    const bc = combobox({
      value: brandVal, placeholder: 'Choose or type a brand', id: 'np-brand',
      options: () => state.brands.map((b) => ({ value: b.id, label: b.name, sub: `<span class="bdot" style="background:${b.color}"></span> ${state.products.filter((x) => x.brand === b.id).length} products` })),
      allowNew: true, addLabel: 'New brand',
      onAddNew: (n) => { const b = { id: uid('b'), name: n, color: colors[state.brands.length % colors.length] }; state.brands.push(b); save(); toast(`Brand “${esc(n)}” created`, 'ok'); return b.id; },
      onPick: (v) => { brandVal = v; },
    });
    $('#np-brand-box').appendChild(bc.el);
    if (name) setTimeout(() => $('#np-crate').focus(), 40);
    $('#np-save').onclick = () => {
      const nm = $('#np-name').value.trim(); if (!nm) { toast('Enter a name', 'err'); return; }
      if (!B(brandVal) || !state.brands.find((b) => b.id === brandVal)) { toast('Choose a brand', 'err'); return; }
      const p = { id: uid('p'), name: nm, brand: brandVal, crate: Math.max(1, parseQty($('#np-crate').value, 1) || 1), rate: parseQty($('#np-rate').value, 1) || 0, active: true };
      state.products.push(p);
      $$('.np-route:checked').forEach((cb) => R(cb.value).productIds.push(p.id));
      save(); closeModal(); toast('Product added', 'ok');
      if (onCreated) onCreated(p); else render();
    };
  }

  function invoiceText(cid, date) {
    const c = C(cid); const d = getDay(date);
    const order = productOrder();
    const lines = Object.entries(d.orders[cid] || {}).sort((a, b) => order[a[0]] - order[b[0]]);
    const prev = balanceBefore(cid, date), bill = billOf(d, cid), pay = payOf(d, cid);
    return [`*${state.settings.businessName || 'Bill'}*`, `${c.name} — ${fmtDate(date)}`, '',
      ...lines.map(([pid, l]) => { const r = lineRate(cid, pid, l); return `${P(pid)?.name}: ${qty(l.q)} × ${qty(r)} = ${money(l.q * r)}`; }), '',
      `Bill: ${money(bill)}`, `Previous: ${money(prev)}`, pay ? `Received: ${money(pay)}` : null, `*Balance: ${money(prev + bill - pay)}*`].filter((x) => x !== null).join('\n');
  }

  function showBill(cid) {
    const c = C(cid);
    modal({
      title: `Bill — ${esc(c.name)}`, body: invoiceHTML(cid, ui.date),
      foot: `${c.phone ? `<a class="btn" target="_blank" href="https://wa.me/${c.phone.replace(/\D/g, '').replace(/^(?=\d{10}$)/, '91')}?text=${encodeURIComponent(invoiceText(cid, ui.date))}">${icon('wa')} Send on WhatsApp</a>` : ''}
        <button class="btn" data-action="copy-bill" data-id="${cid}">${icon('copy')} Copy text</button>
        <button class="btn primary" data-action="print-bill" data-id="${cid}">${icon('print')} Print</button>`,
    });
  }

  // ---------------------------------------------------------------- rates
  VIEWS.rates = () => {
    const rid = ui.route;
    const custs = routeCustomers(rid);
    const order = productOrder();
    const set = new Set(R(rid).productIds);
    custs.forEach((c) => Object.keys(c.rates).forEach((pid) => set.add(pid)));
    if (ui.rateAll) state.products.forEach((p) => p.active && set.add(p.id));
    const prods = [...set].map(P).filter(Boolean).sort((a, b) => order[a.id] - order[b.id]);
    const q = ui.search.trim().toLowerCase();
    const specialCount = custs.reduce((s, c) => s + Object.keys(c.rates).length, 0);
    return `<div class="toolbar">${routeTabs('set-route', rid)}<span class="grow"></span>
        <input class="search" id="rate-search" placeholder="Find product…" value="${esc(ui.search)}">
        <label class="check"><input type="checkbox" data-action="toggle-rateall" ${ui.rateAll ? 'checked' : ''}> Show all products</label></div>
      <div class="toolbar"><span class="pill accent">Default rate</span><span class="muted">applies to everyone</span>
        <span class="pill warn">Special rate</span><span class="muted">only for that customer — clear the box to go back to default</span>
        <span class="grow"></span><span class="muted">${specialCount} special rates in ${esc(R(rid).name)}</span>
        <button class="btn" data-action="export-rates">${icon('excel')} Export rate card</button></div>
      <div class="card"><div class="tbl-wrap" style="max-height:calc(100vh - 250px)"><table class="tbl rates-tbl">
        <thead><tr><th>Product</th><th class="num">Default ₹</th>${custs.map((c) => `<th class="cust">${esc(c.name)}</th>`).join('')}</tr></thead>
        <tbody>${prods.map((p) => `<tr data-name="${esc(p.name.toLowerCase())}" class="${q && !p.name.toLowerCase().includes(q) ? 'hidden' : ''}">
          <td><span class="bdot" style="background:${B(p.brand).color}"></span> ${esc(p.name)}</td>
          <td class="num"><input class="rate-in default" data-action="default-rate" data-id="${p.id}" value="${p.rate || ''}" placeholder="set"></td>
          ${custs.map((c) => { const v = c.rates[p.id]; return `<td class="num"><input class="rate-in ${v !== undefined ? 'special' : ''}" data-action="cust-rate" data-cid="${c.id}" data-pid="${p.id}" value="${v ?? ''}" placeholder="${p.rate || ''}" title="${esc(c.name)} · ${esc(p.name)}"></td>`; }).join('')}
        </tr>`).join('')}</tbody></table></div></div>
      <div class="hint"><span>Changing a rate applies to new orders. For orders already entered, use “Use current rates” on the Billing page.</span></div>`;
  };

  // ---------------------------------------------------------------- customers
  VIEWS.customers = () => {
    const rf = ui.custRoute;
    const q = ui.search.trim().toLowerCase();
    const list = state.customers.filter((c) => (rf === 'all' || c.routeId === rf));
    return `<div class="toolbar">${routeTabs('cust-route', rf, { all: true })}<span class="grow"></span>
        <input class="search" id="cust-search" placeholder="Find customer…" value="${esc(ui.search)}">
        <button class="btn" data-action="add-route">${icon('plus')} Route</button>
        <button class="btn primary" data-action="add-customer" data-id="${rf === 'all' ? '' : rf}">${icon('plus')} Customer</button></div>
      <div class="card"><div class="tbl-wrap"><table class="tbl">
        <thead><tr>${rf !== 'all' ? '<th style="width:60px">Order</th>' : ''}<th>Name</th><th>Route</th><th>Phone</th><th class="num">Opening bal.</th><th class="num">Current balance</th><th class="num">Special rates</th><th></th></tr></thead>
        <tbody>${list.map((c) => { const bal = currentBalance(c.id); return `<tr data-name="${esc(c.name.toLowerCase())}" class="${q && !c.name.toLowerCase().includes(q) ? 'hidden' : ''}" style="${c.active ? '' : 'opacity:.5'}">
          ${rf !== 'all' ? `<td><div style="display:flex"><button class="btn ghost icon sm" data-action="cust-up" data-id="${c.id}" title="Move up">${icon('up')}</button><button class="btn ghost icon sm" data-action="cust-down" data-id="${c.id}" title="Move down">${icon('down')}</button></div></td>` : ''}
          <td><b>${esc(c.name)}</b>${c.active ? '' : ' <span class="pill">inactive</span>'}</td>
          <td>${esc(R(c.routeId)?.name || '—')}</td>
          <td>${esc(c.phone || '')}</td>
          <td class="num muted">${money(c.opening)}</td>
          <td class="num" style="font-weight:700;color:${bal > 0.5 ? 'var(--warn)' : 'inherit'}">${money(bal)}</td>
          <td class="num">${Object.keys(c.rates).length ? `<span class="pill warn">${Object.keys(c.rates).length}</span>` : '<span class="faint">—</span>'}</td>
          <td class="num" style="white-space:nowrap"><button class="btn sm" data-action="ledger" data-id="${c.id}">${icon('ledger')} Ledger</button> <button class="btn sm" data-action="edit-customer" data-id="${c.id}">${icon('edit')} Edit</button></td></tr>`; }).join('')}</tbody>
      </table></div></div>
      ${rf !== 'all' ? `<div class="toolbar" style="margin-top:14px"><button class="btn" data-action="rename-route" data-id="${rf}">${icon('edit')} Rename ${esc(R(rf)?.name)}</button><button class="btn danger" data-action="delete-route" data-id="${rf}">${icon('trash')} Delete route</button></div>` : ''}
      <div class="hint"><span>Use ↑ ↓ to set the delivery order — it's the row order in Order Entry and on printed sheets.</span></div>`;
  };

  function customerForm(c, opts = {}) {
    const isNew = !c;
    c = c || { id: uid('c'), name: opts.name || '', routeId: ui.route || state.routes[0]?.id, phone: '', opening: 0, rates: {}, active: true };
    let routeVal = c.routeId;
    modal({
      title: isNew ? 'New customer' : 'Edit ' + esc(c.name),
      body: `<div class="form-grid">
        <div class="field full"><label>Name</label><input class="input" id="f-name" value="${esc(c.name)}"></div>
        <div class="field"><label>Route</label><div id="f-route-box"></div></div>
        <div class="field"><label>Phone (for WhatsApp)</label><input class="input" id="f-phone" value="${esc(c.phone)}" inputmode="tel"></div>
        <div class="field"><label>Opening balance ₹ (amount they owed when you started)</label><input class="input" id="f-open" value="${c.opening || ''}" inputmode="decimal"></div>
        <div class="field"><label>Copy special rates from</label><select class="input" id="f-copy"><option value="">— keep own rates —</option>${state.customers.filter((x) => x.id !== c.id && Object.keys(x.rates).length).map((x) => `<option value="${x.id}">${esc(x.name)} (${esc(R(x.routeId)?.name || '')}, ${Object.keys(x.rates).length} rates)</option>`).join('')}</select></div>
        <div class="field full"><label class="check"><input type="checkbox" id="f-active" ${c.active ? 'checked' : ''}> Active (inactive customers are hidden from order entry)</label></div>
      </div>`,
      foot: `${isNew ? '' : `<button class="btn danger" id="f-del" style="margin-right:auto">${icon('trash')} Delete</button>`}<button class="btn" data-action="modal-close">Cancel</button><button class="btn primary" id="f-save">Save</button>`,
    });
    const rc = combobox({
      value: routeVal, placeholder: 'Choose or type a route', id: 'f-route',
      options: () => state.routes.map((r) => ({ value: r.id, label: r.name, sub: `${routeCustomers(r.id).length} customers` })),
      allowNew: true, addLabel: 'New route',
      onAddNew: (name) => { const r = { id: uid('r'), name, productIds: [] }; state.routes.push(r); save(); toast(`Route “${esc(name)}” created`, 'ok'); return r.id; },
      onPick: (v) => { routeVal = v; },
    });
    $('#f-route-box').appendChild(rc.el);
    $('#f-save').onclick = () => {
      const name = $('#f-name').value.trim();
      if (!name) { toast('Enter a name', 'err'); return; }
      if (!R(routeVal)) { toast('Choose a route', 'err'); return; }
      c.name = name; c.routeId = routeVal; c.phone = $('#f-phone').value.trim();
      c.opening = round2(parseQty($('#f-open').value, 1) || 0); c.active = $('#f-active').checked;
      const from = $('#f-copy').value;
      if (from) c.rates = { ...C(from).rates };
      if (isNew) state.customers.push(c);
      save(); closeModal();
      toast(isNew ? 'Customer added' : 'Saved', 'ok');
      if (opts.onSaved) opts.onSaved(c); else render();
    };
    if (!isNew) $('#f-del').onclick = async () => {
      const used = Object.values(state.days).some((d) => d.orders[c.id] || d.pay[c.id]);
      if (used) {
        if (await confirmBox('Customer has history', `${esc(c.name)} has orders or payments saved. Make them <b>inactive</b> instead? (History is kept.)`, 'Make inactive')) { c.active = false; save(); render(); }
        return;
      }
      if (await confirmBox('Delete customer?', `Delete <b>${esc(c.name)}</b>?`, 'Delete', true)) {
        state.customers = state.customers.filter((x) => x.id !== c.id); save(); render();
      }
    };
  }

  function showLedger(cid) {
    const c = C(cid);
    let bal = Number(c.opening) || 0;
    const rows = Object.keys(state.days).sort().map((dt) => {
      const d = state.days[dt]; const b = billOf(d, cid), p = payOf(d, cid);
      if (!b && !p) return null;
      bal = round2(bal + b - p);
      return `<tr><td>${fmtDate(dt)}</td><td class="num">${b ? money(b) : ''}</td><td class="num" style="color:var(--ok)">${p ? money(p) : ''}</td><td class="num"><b>${money(bal)}</b></td></tr>`;
    }).filter(Boolean);
    modal({
      title: `Ledger — ${esc(c.name)}`, wide: true,
      body: `<table class="tbl"><thead><tr><th>Date</th><th class="num">Bill</th><th class="num">Received</th><th class="num">Balance</th></tr></thead>
        <tbody><tr><td class="muted">Opening balance</td><td></td><td></td><td class="num"><b>${money(c.opening)}</b></td></tr>${rows.reverse().join('')}</tbody></table>`,
      foot: `<button class="btn" data-action="modal-close">Close</button>`,
    });
  }

  // ---------------------------------------------------------------- products
  VIEWS.products = () => {
    const q = ui.search.trim().toLowerCase();
    const usage = {};
    state.routes.forEach((r) => r.productIds.forEach((pid) => { usage[pid] = (usage[pid] || 0) + 1; }));
    const byBrand = state.brands.map((b) => {
      const prods = state.products.filter((p) => p.brand === b.id);
      return `<div class="card" style="margin-bottom:16px">
        <div class="card-h" style="border-top:4px solid ${b.color};border-radius:12px 12px 0 0"><input type="color" value="${b.color}" data-action="brand-color" data-id="${b.id}" style="width:28px;height:28px;border:0;background:none;padding:0;cursor:pointer" title="Brand colour"><h3>${esc(b.name)}</h3><span class="muted">${prods.length} products</span><span style="flex:1"></span>
          <button class="btn sm" data-action="add-product" data-id="${b.id}">${icon('plus')} Product</button>
          <button class="btn sm ghost" data-action="rename-brand" data-id="${b.id}">${icon('edit')}</button></div>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th style="width:70px"></th><th>Name</th><th>Brand</th><th class="num">Pieces per crate</th><th class="num">Default rate ₹</th><th class="num">Routes</th><th>Active</th><th></th></tr></thead>
        <tbody>${prods.map((p) => `<tr data-name="${esc(p.name.toLowerCase())}" class="${q && !p.name.toLowerCase().includes(q) ? 'hidden' : ''}">
          <td><div style="display:flex"><button class="btn ghost icon sm" data-action="prod-up" data-id="${p.id}" title="Move up">${icon('up')}</button><button class="btn ghost icon sm" data-action="prod-down" data-id="${p.id}" title="Move down">${icon('down')}</button></div></td>
          <td><input class="input" data-action="prod-field" data-field="name" data-id="${p.id}" value="${esc(p.name)}" style="width:100%"></td>
          <td><select class="input" data-action="prod-field" data-field="brand" data-id="${p.id}">${state.brands.map((x) => `<option value="${x.id}" ${x.id === p.brand ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></td>
          <td class="num"><input class="input num" style="width:90px;text-align:right" data-action="prod-field" data-field="crate" data-id="${p.id}" value="${p.crate}" title="1 = sold as loose pieces"></td>
          <td class="num"><input class="input num" style="width:100px;text-align:right;${p.rate ? '' : 'background:var(--warn-soft)'}" data-action="prod-field" data-field="rate" data-id="${p.id}" value="${p.rate || ''}" placeholder="not set"></td>
          <td class="num muted">${usage[p.id] || 0}</td>
          <td><label class="check"><input type="checkbox" data-action="prod-active" data-id="${p.id}" ${p.active ? 'checked' : ''}></label></td>
          <td><button class="btn ghost icon sm danger" data-action="del-product" data-id="${p.id}" title="Delete">${icon('trash')}</button></td></tr>`).join('') || `<tr><td colspan="8" class="muted">No products</td></tr>`}</tbody></table></div></div>`;
    }).join('');
    const missing = state.products.filter((p) => p.active && !p.rate).length;
    return `<div class="toolbar"><input class="search" id="prod-search" placeholder="Find product…" value="${esc(ui.search)}">
      ${missing ? `<span class="pill warn">${missing} products have no default rate</span>` : ''}
      <span class="grow"></span><button class="btn" data-action="add-brand">${icon('plus')} Brand</button></div>${byBrand}`;
  };

  // ---------------------------------------------------------------- settings
  VIEWS.settings = () => {
    const s = state.settings;
    const nDays = Object.keys(state.days).length;
    return `<div class="grid two">
      <div class="card"><div class="card-h"><h3>Business details</h3><span class="muted">printed on bills</span></div><div class="card-b form-grid">
        <div class="field full"><label>Business name</label><input class="input" data-action="setting" data-field="businessName" value="${esc(s.businessName || '')}"></div>
        <div class="field"><label>Phone</label><input class="input" data-action="setting" data-field="phone" value="${esc(s.phone || '')}"></div>
        <div class="field"><label>Address</label><input class="input" data-action="setting" data-field="address" value="${esc(s.address || '')}"></div>
      </div></div>

      <div class="card"><div class="card-h"><h3>Where is my data?</h3></div><div class="card-b" style="display:flex;flex-direction:column;gap:12px">
        <div>Everything is saved automatically in this browser on this computer. ${nDays} days of orders, ${state.customers.length} customers, ${state.products.length} products.</div>
        ${fsSupported ? `<div style="padding:12px;border:1px solid var(--line);border-radius:10px;background:#fafbfc">
          <b>Auto-save to a file</b> <span class="muted">(recommended)</span><div class="muted" style="margin:4px 0 10px">Keeps a live copy in a file you choose, for example in a Google Drive or Dropbox folder.</div>
          ${fileHandle ? `<div style="margin-bottom:8px">${fileStatus === 'ok' ? '<span class="pill ok">Linked</span>' : '<span class="pill warn">Paused</span>'} <b>${esc(fileHandle.name)}</b></div>
            ${fileStatus !== 'ok' ? `<button class="btn primary" data-action="reconnect-file">Resume auto-save</button>` : ''} <button class="btn" data-action="unlink-file">Unlink</button>`
            : `<button class="btn primary" data-action="link-file">${icon('file')} Choose auto-save file</button>`}
          <button class="btn" data-action="open-file">${icon('upload')} Open a data file</button></div>` : `<div class="muted">Tip: open this app in Google Chrome or Microsoft Edge to auto-save to a file too.</div>`}
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn primary" data-action="backup">${icon('download')} Download backup</button>
          <label class="btn">${icon('upload')} Restore backup<input type="file" accept=".json" id="restore-input" hidden></label>
        </div>
      </div></div>
    </div>

    <div class="grid two" style="margin-top:16px">
      <div class="card"><div class="card-h"><h3>Excel exports</h3></div><div class="card-b" style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn" data-action="export-day">${icon('excel')} Orders, crates & bills for ${fmtDate(ui.date, { day: 'numeric', month: 'short' })}</button>
        <button class="btn" data-action="export-rates">${icon('excel')} Rate card</button>
        <button class="btn" data-action="export-balances">${icon('excel')} Customer balances</button>
        <button class="btn" data-action="export-range">${icon('excel')} Sales report (date range)</button>
      </div></div>
      <div class="card"><div class="card-h"><h3>Keyboard shortcuts</h3></div><div class="card-b hint" style="margin:0;flex-direction:column;gap:6px">
        <span><kbd>Alt</kbd>+<kbd>1</kbd>…<kbd>8</kbd> switch page</span>
        <span><kbd>Alt</kbd>+<kbd>←</kbd>/<kbd>→</kbd> previous / next day</span>
        <span>In order entry: arrows / <kbd>Enter</kbd> to move, <kbd>3c</kbd> = 3 crates</span>
      </div></div>
    </div>

    <div class="card" style="margin-top:16px;border-color:#fecaca"><div class="card-h"><h3 style="color:var(--danger)">Start over</h3></div><div class="card-b" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
      <span class="muted">Reloads the products, customers and rates from the original Excel files and <b>deletes all entered orders and payments</b>.</span>
      <button class="btn danger" data-action="reset-all">Reset everything</button></div></div>`;
  };

  // ============================================================== exports
  function needXLSX() { if (!window.XLSX) { toast('Excel library not loaded', 'err'); return false; } return true; }
  function sheetFromRows(rows, widths) {
    const ws = XLSX.utils.aoa_to_sheet(rows);
    if (widths) ws['!cols'] = widths.map((w) => ({ wch: w }));
    return ws;
  }
  function safeSheetName(n, used) {
    let s = String(n).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31);
    let i = 2; const base = s;
    while (used.has(s)) s = (base.slice(0, 28) + ' ' + i++);
    used.add(s); return s;
  }

  function exportDay() {
    if (!needXLSX()) return;
    const wb = XLSX.utils.book_new(); const used = new Set();
    const d = getDay(ui.date);
    state.routes.forEach((r) => {
      const prev = ui.route; ui.route = r.id; const cols = gridColumns(r.id); ui.route = prev;
      const custs = routeCustomers(r.id);
      const rows = [['NAME', ...cols.map((pid) => P(pid).name), 'AMOUNT']];
      custs.forEach((c) => rows.push([c.name, ...cols.map((pid) => d.orders[c.id]?.[pid]?.q || null), billOf(d, c.id) || null]));
      rows.push(['TOTAL', ...cols.map((pid) => custs.reduce((s, c) => s + (d.orders[c.id]?.[pid]?.q || 0), 0) || null), custs.reduce((s, c) => s + billOf(d, c.id), 0)]);
      XLSX.utils.book_append_sheet(wb, sheetFromRows(rows, [22, ...cols.map(() => 11), 12]), safeSheetName(r.name + ' Orders', used));
    });
    const crate = [['BRAND', 'PRODUCT', 'PIECES', 'PER CRATE', 'FULL CRATES', 'LOOSE', 'ORDER']];
    const st = dayStats(ui.date);
    brandOrderLines('').forEach(({ b, lines, total }) => {
      lines.forEach((l) => { const ci = crateInfo(l.q, l.p.crate); crate.push([b.name, l.p.name, l.q, l.isPcs ? 'pcs' : l.p.crate, l.isPcs ? null : ci.full, l.isPcs ? null : ci.loose, l.val]); });
      crate.push([b.name + ' TOTAL', '', '', '', '', '', total]); crate.push([]);
    });
    void st;
    XLSX.utils.book_append_sheet(wb, sheetFromRows(crate, [14, 28, 10, 10, 12, 8, 8]), safeSheetName('Supplier Crates', used));
    const bills = [['ROUTE', 'CUSTOMER', 'PREVIOUS', 'BILL', 'TOTAL', 'RECEIVED', 'BALANCE']];
    const items = [['ROUTE', 'CUSTOMER', 'PRODUCT', 'QTY', 'RATE', 'AMOUNT']];
    state.routes.forEach((r) => routeCustomers(r.id).forEach((c) => {
      const prev = balanceBefore(c.id, ui.date), b = billOf(d, c.id), p = payOf(d, c.id);
      if (b || p || Math.abs(prev) > 0.5) bills.push([r.name, c.name, prev, b, round2(prev + b), p, round2(prev + b - p)]);
      Object.entries(d.orders[c.id] || {}).forEach(([pid, l]) => { const rt = lineRate(c.id, pid, l); items.push([r.name, c.name, P(pid)?.name, l.q, rt, round2(l.q * rt)]); });
    }));
    XLSX.utils.book_append_sheet(wb, sheetFromRows(bills, [12, 24, 12, 12, 12, 12, 12]), safeSheetName('Billing', used));
    XLSX.utils.book_append_sheet(wb, sheetFromRows(items, [12, 24, 28, 8, 8, 10]), safeSheetName('Bill Items', used));
    XLSX.writeFile(wb, `Orders ${ui.date}.xlsx`);
  }
  function exportRates() {
    if (!needXLSX()) return;
    const wb = XLSX.utils.book_new(); const used = new Set();
    state.routes.forEach((r) => {
      const custs = routeCustomers(r.id);
      const order = productOrder();
      const set = new Set(r.productIds); custs.forEach((c) => Object.keys(c.rates).forEach((p) => set.add(p)));
      const prods = [...set].map(P).filter(Boolean).sort((a, b) => order[a.id] - order[b.id]);
      const rows = [['PRODUCT', 'DEFAULT', ...custs.map((c) => c.name)]];
      prods.forEach((p) => rows.push([p.name, p.rate, ...custs.map((c) => rateOf(c.id, p.id))]));
      XLSX.utils.book_append_sheet(wb, sheetFromRows(rows, [28, 10, ...custs.map(() => 13)]), safeSheetName(r.name, used));
    });
    XLSX.writeFile(wb, `Rate card ${today()}.xlsx`);
  }
  function exportBalances() {
    if (!needXLSX()) return;
    const rows = [['ROUTE', 'CUSTOMER', 'PHONE', 'OPENING', 'TOTAL BILLED', 'TOTAL RECEIVED', 'BALANCE']];
    state.routes.forEach((r) => routeCustomers(r.id, true).forEach((c) => {
      let b = 0, p = 0; Object.values(state.days).forEach((d) => { b += billOf(d, c.id); p += payOf(d, c.id); });
      rows.push([r.name, c.name, c.phone, c.opening, round2(b), round2(p), currentBalance(c.id)]);
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheetFromRows(rows, [12, 24, 14, 12, 14, 14, 12]), 'Balances');
    XLSX.writeFile(wb, `Balances ${today()}.xlsx`);
  }
  function exportRange() {
    const from = addDays(ui.date, -29);
    modal({
      title: 'Sales report',
      body: `<div class="form-grid"><div class="field"><label>From</label><input type="date" class="input" id="r-from" value="${from}"></div><div class="field"><label>To</label><input type="date" class="input" id="r-to" value="${ui.date}"></div></div>
        <p class="muted">One row per customer per day, plus product totals for the period.</p>`,
      foot: `<button class="btn" data-action="modal-close">Cancel</button><button class="btn primary" id="r-go">${icon('excel')} Export</button>`,
    });
    $('#r-go').onclick = () => {
      if (!needXLSX()) return;
      const a = $('#r-from').value, b = $('#r-to').value;
      const dates = Object.keys(state.days).filter((dt) => dt >= a && dt <= b).sort();
      const rows = [['DATE', 'ROUTE', 'CUSTOMER', 'BILL', 'RECEIVED']];
      const prodTot = {};
      dates.forEach((dt) => {
        const d = state.days[dt];
        state.customers.forEach((c) => {
          const bl = billOf(d, c.id), p = payOf(d, c.id);
          if (bl || p) rows.push([dt, R(c.routeId)?.name || '', c.name, bl, p]);
          Object.entries(d.orders[c.id] || {}).forEach(([pid, l]) => { const x = (prodTot[pid] = prodTot[pid] || { q: 0, amt: 0 }); x.q += l.q; x.amt += l.q * lineRate(c.id, pid, l); });
        });
      });
      const prows = [['BRAND', 'PRODUCT', 'QTY', 'AMOUNT']];
      state.products.forEach((p) => { if (prodTot[p.id]) prows.push([B(p.brand).name, p.name, round2(prodTot[p.id].q), round2(prodTot[p.id].amt)]); });
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, sheetFromRows(rows, [12, 12, 24, 12, 12]), 'Daily');
      XLSX.utils.book_append_sheet(wb, sheetFromRows(prows, [14, 28, 10, 12]), 'Products');
      XLSX.writeFile(wb, `Sales ${a} to ${b}.xlsx`);
      closeModal();
    };
  }

  // ============================================================== print
  function printBrands(bid) {
    const groups = brandOrderLines(bid);
    if (!groups.length) { toast('Nothing to print', 'err'); return; }
    printHTML(groups.map(({ b, lines, total }) => `<div class="print-section"><div class="print-h">${esc(b.name)} order — ${fmtDate(ui.date)}</div>
      <table class="print-tbl"><thead><tr><th>Product</th><th class="r">Pieces</th><th class="r">Per crate</th><th class="r">Order</th></tr></thead>
      <tbody>${lines.map((l) => `<tr><td>${esc(l.p.name)}</td><td class="r">${qty(l.q)}</td><td class="r">${l.isPcs ? 'pcs' : l.p.crate}</td><td class="r"><b>${qty(l.val)}${l.isPcs ? ' pcs' : ' cr'}</b></td></tr>`).join('')}
      <tr><td colspan="3"><b>Total crates</b></td><td class="r"><b>${total}</b></td></tr></tbody></table></div>`).join(''));
  }
  function printRouteSheet() {
    const r = R(ui.route); const d = getDay(ui.date);
    const cols = gridColumns(r.id).filter((pid) => routeCustomers(r.id).some((c) => d.orders[c.id]?.[pid]));
    const custs = routeCustomers(r.id);
    printHTML(`<div class="print-h">${esc(state.settings.businessName || '')} — ${esc(r.name)} — ${fmtDate(ui.date)}</div>
      <table class="print-tbl"><thead><tr><th>Customer</th>${cols.map((pid) => `<th>${esc(P(pid).name)}</th>`).join('')}<th>Bill</th><th>Prev.</th><th>Total</th><th>Received</th><th>Balance</th></tr></thead>
      <tbody>${custs.map((c) => { const prev = balanceBefore(c.id, ui.date), b = billOf(d, c.id), p = payOf(d, c.id); return `<tr><td>${esc(c.name)}</td>${cols.map((pid) => `<td class="r">${d.orders[c.id]?.[pid] ? qty(d.orders[c.id][pid].q) : ''}</td>`).join('')}<td class="r">${b ? qty(b) : ''}</td><td class="r">${qty(prev)}</td><td class="r"><b>${qty(prev + b)}</b></td><td class="r">${p ? qty(p) : ''}</td><td class="r">${p ? qty(prev + b - p) : ''}</td></tr>`; }).join('')}
      <tr><td><b>Total</b></td>${cols.map((pid) => `<td class="r"><b>${qty(custs.reduce((s, c) => s + (d.orders[c.id]?.[pid]?.q || 0), 0))}</b></td>`).join('')}<td class="r"><b>${qty(custs.reduce((s, c) => s + billOf(d, c.id), 0))}</b></td><td colspan="4"></td></tr></tbody></table>`);
  }
  function printBills() {
    const d = getDay(ui.date);
    const custs = routeCustomers(ui.route).filter((c) => billOf(d, c.id));
    if (!custs.length) { toast('No bills on this route for this day', 'err'); return; }
    printHTML(`<div class="print-bills">${custs.map((c) => invoiceHTML(c.id, ui.date)).join('')}</div>`);
  }

  // ============================================================== events
  function moveInArray(arr, item, dir, sameGroup) {
    const i = arr.indexOf(item);
    let j = i + dir;
    while (j >= 0 && j < arr.length && sameGroup && !sameGroup(arr[j])) j += dir;
    if (j < 0 || j >= arr.length) return false;
    arr.splice(i, 1); arr.splice(j, 0, item);
    return true;
  }

  const ACTIONS = {
    'modal-close': closeModal,
    'date-prev': () => setDate(addDays(ui.date, -1)),
    'date-next': () => setDate(addDays(ui.date, 1)),
    'date-today': () => setDate(today()),
    'goto-date': (el) => setDate(el.dataset.id),
    'set-route': (el) => { ui.route = el.dataset.id; saveUI(); render(); },
    'cust-route': (el) => { ui.custRoute = el.dataset.id; saveUI(); render(); },
    'open-route-orders': (el) => { ui.route = el.dataset.id; go('orders'); },
    'open-route-bills': (el) => { ui.route = el.dataset.id; go('billing'); },
    'copy-prev': async () => {
      const d = getDay(ui.date); const has = routeCustomers(ui.route).some((c) => d.orders[c.id]);
      if (has && !(await confirmBox('Replace orders?', `${esc(R(ui.route).name)} already has orders on ${fmtDate(ui.date)}. Replace them with the previous order?`, 'Replace'))) return;
      copyPrevious(ui.route);
    },
    'copy-prev-all': () => copyPrevious(null),
    'clear-route': async () => {
      if (!(await confirmBox('Clear orders?', `Remove all quantities for <b>${esc(R(ui.route).name)}</b> on ${fmtDate(ui.date)}?`, 'Clear', true))) return;
      const d = getDay(ui.date); routeCustomers(ui.route, true).forEach((c) => delete d.orders[c.id]);
      cleanupDay(ui.date); save(); render();
    },
    'remove-col': (el) => {
      const r = R(ui.route); r.productIds = r.productIds.filter((x) => x !== el.dataset.id); save(); render();
    },
    'add-customer': (el) => { if (el.dataset.id) ui.route = el.dataset.id; if (!state.routes.length) { toast('Add a route first', 'err'); return; } customerForm(null); },
    'edit-customer': (el) => customerForm(C(el.dataset.id)),
    ledger: (el) => showLedger(el.dataset.id),
    'cust-up': (el) => { const c = C(el.dataset.id); if (moveInArray(state.customers, c, -1, (x) => x.routeId === c.routeId)) { save(); render(); } },
    'cust-down': (el) => { const c = C(el.dataset.id); if (moveInArray(state.customers, c, 1, (x) => x.routeId === c.routeId)) { save(); render(); } },
    'add-route': () => {
      modal({ title: 'New route', body: `<div class="field"><label>Route name</label><input class="input" id="rt-name" value="Route ${state.routes.length + 1}"></div>`, foot: `<button class="btn" data-action="modal-close">Cancel</button><button class="btn primary" id="rt-save">Add route</button>` });
      $('#rt-save').onclick = () => { const n = $('#rt-name').value.trim(); if (!n) return; const r = { id: uid('r'), name: n, productIds: [] }; state.routes.push(r); ui.custRoute = r.id; ui.route = r.id; save(); closeModal(); render(); };
    },
    'rename-route': (el) => {
      const r = R(el.dataset.id);
      modal({ title: 'Rename route', body: `<div class="field"><label>Route name</label><input class="input" id="rt-name" value="${esc(r.name)}"></div>`, foot: `<button class="btn" data-action="modal-close">Cancel</button><button class="btn primary" id="rt-save">Save</button>` });
      $('#rt-save').onclick = () => { const n = $('#rt-name').value.trim(); if (!n) return; r.name = n; save(); closeModal(); render(); };
    },
    'delete-route': async (el) => {
      const r = R(el.dataset.id);
      if (routeCustomers(r.id, true).length) { toast('Move or delete the customers in this route first', 'err'); return; }
      if (await confirmBox('Delete route?', `Delete <b>${esc(r.name)}</b>?`, 'Delete', true)) { state.routes = state.routes.filter((x) => x !== r); ui.custRoute = 'all'; ui.route = state.routes[0]?.id; save(); render(); }
    },
    'view-bill': (el) => showBill(el.dataset.id),
    'print-bill': (el) => printHTML(`<div style="max-width:120mm">${invoiceHTML(el.dataset.id, ui.date)}</div>`),
    'copy-bill': (el) => copyText(invoiceText(el.dataset.id, ui.date)),
    'pay-full': (el) => {
      const cid = el.dataset.id; const d = getDay(ui.date, true);
      const due = round2(balanceBefore(cid, ui.date) + billOf(d, cid));
      if (due > 0) d.pay[cid] = due; else delete d.pay[cid];
      cleanupDay(ui.date); save(); render();
    },
    'print-bills': printBills,
    'print-route-sheet': printRouteSheet,
    'refresh-rates': async () => {
      if (!(await confirmBox('Use current rates?', `Recalculate bills for <b>${esc(R(ui.route).name)}</b> on ${fmtDate(ui.date)} using today's rate card?`, 'Update bills'))) return;
      const d = getDay(ui.date);
      routeCustomers(ui.route, true).forEach((c) => Object.entries(d.orders[c.id] || {}).forEach(([pid, l]) => { l.r = rateOf(c.id, pid); }));
      save(); render(); toast('Bills updated', 'ok');
    },
    'reset-final': () => { const d = state.days[ui.date]; if (d) { d.final = {}; cleanupDay(ui.date); save(); } render(); },
    'copy-brand': (el) => {
      const groups = brandOrderLines(el.dataset.id);
      if (!groups.length) { toast('Nothing to copy', 'err'); return; }
      copyText(groups.map(({ b, lines, total }) => [`*${b.name} order — ${fmtDate(ui.date, { day: 'numeric', month: 'short' })}*`, ...lines.map((l) => `${l.p.name}: ${qty(l.val)}${l.isPcs ? ' pcs' : ' cr'}`), `*Total: ${total} crates*`].join('\n')).join('\n\n'));
    },
    'print-brand': (el) => printBrands(el.dataset.id),
    'export-day': exportDay,
    'export-rates': exportRates,
    'export-balances': exportBalances,
    'export-range': exportRange,
    'add-product': (el) => openAddProduct({ brand: el.dataset.id }),
    'order-mode': (el) => { ui.orderMode = el.dataset.id; saveUI(); render(); },
    'qe-route': (el) => { ui.qeRoute = el.dataset.id; saveUI(); render(); },
    'qe-pick': (el) => { ui.qeCust = el.dataset.id; ui.qeProd = null; ui.qeFocus = 'prod'; $('#content').scrollTop = 0; render(); },
    'qe-add': () => qeAdd(),
    'qe-next': () => { ui.qeCust = null; ui.qeProd = null; ui.qeFocus = 'cust'; render(); },
    'qe-del': (el) => { const d = getDay(ui.date); setQty(d, ui.qeCust, el.dataset.id, 0); cleanupDay(ui.date); save(); render(); },
    'qe-repeat': () => {
      const cid = ui.qeCust;
      const src = Object.keys(state.days).filter((dt) => dt < ui.date && state.days[dt].orders[cid]).sort().pop();
      if (!src) { toast('No earlier order for this customer', 'err'); return; }
      const d = getDay(ui.date, true);
      d.orders[cid] = {};
      Object.entries(state.days[src].orders[cid]).forEach(([pid, l]) => { d.orders[cid][pid] = { q: l.q, r: rateOf(cid, pid) }; });
      save(); render(); toast(`Copied order from ${fmtDate(src)}`, 'ok');
    },
    'pay-add': () => payAdd(),
    'pay-fill': () => {
      const c = C(ui.payCust); if (!c) return; const d = getDay(ui.date);
      const due = round2(balanceBefore(c.id, ui.date) + billOf(d, c.id) - payOf(d, c.id));
      $('#pay-amt').value = due > 0 ? due : ''; $('#pay-amt').focus();
    },
    'del-product': async (el) => {
      const p = P(el.dataset.id);
      const used = Object.values(state.days).some((d) => Object.values(d.orders).some((o) => o[p.id]));
      if (used) { toast('This product has orders saved — untick “Active” to hide it instead', 'err'); return; }
      if (!(await confirmBox('Delete product?', `Delete <b>${esc(p.name)}</b>?`, 'Delete', true))) return;
      state.products = state.products.filter((x) => x !== p);
      state.routes.forEach((r) => { r.productIds = r.productIds.filter((x) => x !== p.id); });
      state.customers.forEach((c) => delete c.rates[p.id]);
      save(); render();
    },
    'prod-up': (el) => { const p = P(el.dataset.id); if (moveInArray(state.products, p, -1, (x) => x.brand === p.brand)) { save(); render(); } },
    'prod-down': (el) => { const p = P(el.dataset.id); if (moveInArray(state.products, p, 1, (x) => x.brand === p.brand)) { save(); render(); } },
    'add-brand': () => {
      modal({ title: 'New brand', body: `<div class="form-grid"><div class="field"><label>Brand name</label><input class="input" id="nb-name"></div><div class="field"><label>Colour</label><input type="color" id="nb-color" value="#0ea5e9" style="height:36px;width:60px"></div></div>`, foot: `<button class="btn" data-action="modal-close">Cancel</button><button class="btn primary" id="nb-save">Add brand</button>` });
      $('#nb-save').onclick = () => { const n = $('#nb-name').value.trim(); if (!n) return; state.brands.push({ id: uid('b'), name: n, color: $('#nb-color').value }); save(); closeModal(); render(); };
    },
    'rename-brand': (el) => {
      const b = B(el.dataset.id);
      modal({ title: 'Rename brand', body: `<div class="field"><label>Brand name</label><input class="input" id="nb-name" value="${esc(b.name)}"></div>`, foot: `<button class="btn" data-action="modal-close">Cancel</button><button class="btn primary" id="nb-save">Save</button>` });
      $('#nb-save').onclick = () => { const n = $('#nb-name').value.trim(); if (!n) return; b.name = n; save(); closeModal(); render(); };
    },
    backup: () => {
      state.settings.lastBackup = new Date().toISOString();
      persist();
      download(`dairy-backup-${today()}.json`, JSON.stringify(state, null, 1), 'application/json');
      renderSide();
    },
    'link-file': linkNewFile,
    'open-file': openDataFile,
    'reconnect-file': reconnectFile,
    'unlink-file': unlinkFile,
    'reset-all': async () => {
      if (!(await confirmBox('Reset everything?', 'All orders, payments and edits will be deleted and the original Excel data reloaded. <b>Download a backup first</b> if you might need it.', 'Reset everything', true))) return;
      if (!window.SEED && window.SEED_ENC) await askPassword();
      state =JSON.parse(JSON.stringify(window.SEED)); migrate();
      if (state.seedOrders) { const d = getDay(today(), true); Object.entries(state.seedOrders).forEach(([cid, lines]) => Object.entries(lines).forEach(([pid, l]) => setQty(d, cid, pid, l.q))); delete state.seedOrders; }
      ui.route = state.routes[0]?.id; persist(); render(); toast('Reset done', 'ok');
    },
  };

  document.addEventListener('click', (e) => {
    const nav = e.target.closest('[data-nav]');
    if (nav) { e.preventDefault(); go(nav.dataset.nav); return; }
    if (e.target.matches('[data-modal-back]')) { closeModal(); return; }
    const el = e.target.closest('[data-action]');
    if (!el || el.tagName === 'INPUT' || el.tagName === 'SELECT') return;
    const fn = ACTIONS[el.dataset.action];
    if (fn) { e.preventDefault(); fn(el); }
  });

  document.addEventListener('change', (e) => {
    const el = e.target;
    if (el.id === 'date-input') { setDate(el.value); return; }
    if (el.id === 'restore-input') { restoreBackup(el.files[0]); return; }
    const a = el.dataset.action;
    if (!a) {
      if (el.matches('#sheet input')) onGridInput(el, true);
      return;
    }
    switch (a) {
      case 'toggle-allcols': ui.allCols = el.checked; saveUI(); render(); break;
      case 'toggle-crateall': ui.crateAll = el.checked; saveUI(); render(); break;
      case 'toggle-billall': ui.billAll = el.checked; saveUI(); render(); break;
      case 'toggle-rateall': ui.rateAll = el.checked; saveUI(); render(); break;
      case 'add-col': if (el.value) { R(ui.route).productIds.push(el.value); save(); render(); } break;
      case 'final': {
        const d = getDay(ui.date, true); d.final = d.final || {};
        const v = el.value.trim();
        if (v === '') delete d.final[el.dataset.id]; else { const n = parseQty(v, 1); if (Number.isNaN(n)) { toast('Not a number', 'err'); return; } d.final[el.dataset.id] = n; }
        cleanupDay(ui.date); save(); render(); break;
      }
      case 'pay': {
        const v = parseQty(el.value, 1);
        if (Number.isNaN(v)) { toast('Not a number', 'err'); return; }
        const cid = el.dataset.id;
        const d = getDay(ui.date, true);
        if (v) d.pay[cid] = v; else delete d.pay[cid];
        cleanupDay(ui.date); save();
        el.value = v || '';
        updateBillingRow(cid);
        if (payEnterNext) {
          payEnterNext = false;
          const boxes = $$('[data-action="pay"]'); const i = boxes.indexOf(el);
          if (boxes[i + 1]) boxes[i + 1].focus();
        }
        break;
      }
      case 'default-rate': {
        const v = parseQty(el.value, 1); if (Number.isNaN(v)) { toast('Not a number', 'err'); return; }
        const p = P(el.dataset.id); p.rate = v;
        // a customer rate equal to the new default is no longer special
        state.customers.forEach((c) => { if (c.rates[p.id] === v) delete c.rates[p.id]; });
        save(); render(); break;
      }
      case 'cust-rate': {
        const c = C(el.dataset.cid), p = P(el.dataset.pid);
        const raw = el.value.trim();
        if (raw === '') delete c.rates[p.id];
        else { const v = parseQty(raw, 1); if (Number.isNaN(v)) { toast('Not a number', 'err'); return; } if (v === p.rate) delete c.rates[p.id]; else c.rates[p.id] = v; }
        el.classList.toggle('special', c.rates[p.id] !== undefined);
        el.value = c.rates[p.id] ?? '';
        save(); break;
      }
      case 'prod-field': {
        const p = P(el.dataset.id); const f = el.dataset.field;
        if (f === 'name') { if (el.value.trim()) p.name = el.value.trim(); }
        else if (f === 'brand') { p.brand = el.value; save(); render(); return; }
        else { const v = parseQty(el.value, 1); if (Number.isNaN(v)) { toast('Not a number', 'err'); return; } p[f] = f === 'crate' ? Math.max(1, v || 1) : v; }
        save(); if (f === 'rate') render(); break;
      }
      case 'prod-active': P(el.dataset.id).active = el.checked; save(); break;
      case 'qe-line': {
        const p = P(el.dataset.id); const v = parseQty(el.value, p?.crate);
        if (Number.isNaN(v)) { toast('Not a number', 'err'); return; }
        const d = getDay(ui.date, true); setQty(d, ui.qeCust, el.dataset.id, v); cleanupDay(ui.date); save(); render(); break;
      }
      case 'brand-color': B(el.dataset.id).color = el.value; save(); render(); break;
      case 'setting':
        state.settings[el.dataset.field] = el.value;
        if (el.dataset.field === 'businessName') state.settings.nameEdited = true;
        save(); renderSide(); break;
    }
  });

  function updateBillingRow(cid) {
    const d = getDay(ui.date);
    const bal = round2(balanceBefore(cid, ui.date) + billOf(d, cid) - payOf(d, cid));
    const cell = $(`[data-bal="${cid}"]`);
    if (cell) { cell.textContent = money(bal); cell.style.color = bal > 0.5 ? 'var(--warn)' : bal < -0.5 ? 'var(--ok)' : 'inherit'; }
    let pay = 0, tb = 0;
    $$('[data-action="pay"]').forEach((b) => {
      const id = b.dataset.id; pay += payOf(d, id);
      tb += balanceBefore(id, ui.date) + billOf(d, id) - payOf(d, id);
    });
    if ($('#pay-total')) $('#pay-total').textContent = money(pay);
    if ($('#bal-total')) $('#bal-total').textContent = money(tb);
    renderTop();
  }

  let payEnterNext = false;
  document.addEventListener('keydown', (e) => {
    if (e.target.id === 'qe-qty' && e.key === 'Enter') { e.preventDefault(); qeAdd(); return; }
    if (e.target.id === 'pay-amt' && e.key === 'Enter') { e.preventDefault(); payAdd(); return; }
    if (e.target.matches && e.target.matches('[data-action="qe-line"]') && e.key === 'Enter') { e.target.blur(); return; }
    if (e.target.matches && e.target.matches('[data-action="pay"]') && e.key === 'Enter') {
      e.preventDefault();
      const boxes = $$('[data-action="pay"]'); const i = boxes.indexOf(e.target);
      payEnterNext = true;
      e.target.blur(); // fires "change" (which moves focus) if the value changed
      if (payEnterNext) { payEnterNext = false; if (boxes[i + 1]) boxes[i + 1].focus(); }
      return;
    }
    if (e.target.matches && e.target.matches('.rate-in') && e.key === 'Enter') { e.target.blur(); return; }
    if (e.key === 'Escape' && $('#modal-root').innerHTML && !openCombo) { closeModal(); return; }
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const n = parseInt(e.code.replace('Digit', ''), 10);
      if (n >= 1 && n <= PAGES.length) { e.preventDefault(); go(PAGES[n - 1][0]); return; }
      if (e.key === 'ArrowLeft') { e.preventDefault(); setDate(addDays(ui.date, -1)); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); setDate(addDays(ui.date, 1)); return; }
    }
    gridKey(e);
  });

  document.addEventListener('input', (e) => {
    const el = e.target;
    if (el.id === 'qe-qty') updateQe();
    if (el.matches('#sheet input')) onGridInput(el, false);
    if (['grid-search', 'rate-search', 'cust-search', 'prod-search'].includes(el.id)) {
      ui.search = el.value;
      if (el.id === 'grid-search') applyGridSearch();
      else {
        const q = el.value.trim().toLowerCase();
        $$('#content tr[data-name]').forEach((tr) => tr.classList.toggle('hidden', !!q && !tr.dataset.name.includes(q)));
      }
    }
  });

  document.addEventListener('focusin', (e) => {
    const el = e.target;
    if (el.matches('#sheet input')) {
      el.select();
      $$('#sheet .row-focus').forEach((x) => x.classList.remove('row-focus'));
      $$('#sheet .col-focus').forEach((x) => x.classList.remove('col-focus'));
      el.closest('tr').classList.add('row-focus');
      const c = el.dataset.c;
      $$(`#sheet input[data-c="${c}"]`).forEach((i) => i.parentElement.classList.add('col-focus'));
    } else if (el.matches('.rate-in, [data-action="pay"], .crate-input')) el.select();
  });

  function restoreBackup(file) {
    if (!file) return;
    const fr = new FileReader();
    fr.onload = async () => {
      try {
        const data = JSON.parse(fr.result);
        if (!data.products || !data.customers) throw new Error('Not a backup file');
        if (!(await confirmBox('Restore backup?', `Replace all current data with <b>${esc(file.name)}</b>?`, 'Restore', true))) return;
        state = data; migrate(); persist(); ui.route = state.routes[0]?.id; render(); toast('Backup restored', 'ok');
      } catch (e) { toast('Could not read backup: ' + e.message, 'err'); }
    };
    fr.readAsText(file);
  }

  window.addEventListener('beforeunload', () => { if (saveTimer) persist(); });

  // ============================================================== password-protected starting data
  // The hosted copy ships seed.js as window.SEED_ENC (AES-GCM, key from the password via PBKDF2).
  async function decryptSeed(pass) {
    const e = window.SEED_ENC;
    const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64(e.salt), iterations: e.iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(e.iv) }, key, b64(e.data));
    return JSON.parse(new TextDecoder().decode(plain));
  }
  function askPassword() {
    return new Promise((resolve) => {
      const box = document.createElement('div');
      box.className = 'modal-back';
      box.style.background = 'linear-gradient(135deg,#0b1f26,#134e4a)';
      box.innerHTML = `<div class="modal" style="width:min(400px,100%)"><div class="modal-b" style="padding:28px">
        <div class="brand-mark" style="padding:0 0 16px"><div class="logo">🥛</div><div><div style="font-weight:700;font-size:17px">${APP_NAME}</div><div class="muted" style="font-size:13px">Enter the password to open the business data</div></div></div>
        <form id="unlock-form" style="display:flex;flex-direction:column;gap:10px">
          <input class="input" id="unlock-pass" type="password" placeholder="Password" autocomplete="current-password" style="padding:11px 12px;font-size:16px" autofocus>
          <div id="unlock-err" style="color:var(--danger);font-size:13px;min-height:18px"></div>
          <button class="btn primary" id="unlock-go" type="submit" style="justify-content:center;padding:11px">Open</button>
        </form>
        <div class="muted" style="font-size:12px;margin-top:12px">Asked only once on this device. After that, the data stays saved in this browser.</div></div></div>`;
      document.body.appendChild(box);
      $('#unlock-form').onsubmit = async (ev) => {
        ev.preventDefault();
        $('#unlock-err').textContent = '';
        $('#unlock-go').disabled = true; $('#unlock-go').textContent = 'Opening…';
        try {
          window.SEED = await decryptSeed($('#unlock-pass').value);
          box.remove(); resolve();
        } catch (err) {
          $('#unlock-err').textContent = 'Wrong password — please try again.';
          $('#unlock-go').disabled = false; $('#unlock-go').textContent = 'Open';
        }
      };
    });
  }

  // ============================================================== boot
  window.__dairy = { get state() { return state; }, ui, parseQty, crateInfo, balanceBefore }; // for debugging
  (async function boot() {
    if (!window.SEED && window.SEED_ENC && !localStorage.getItem(STORE_KEY)) await askPassword();
    load();
    render();
    restoreFileHandle();
  })();
})();
