// Utilitas bersama semua halaman: header/footer, sesi, iklan untuk paket Publik, toast, dan ATLAS.

export const LEVELS = ['Normal', 'Waspada', 'Siaga', 'Awas'];
export const LEVEL_COLORS = ['#2f9e6b', '#e6b422', '#f07a1a', '#d62f2f'];

import { call } from './backend.js';

// Semua data lewat backend Firebase (tanpa server). Antarmuka sama dengan API lama.
export async function api(path, opts = {}) {
  return call(path, opts);
}

// Tautan unduhan CSV (href="/api/...format=csv" atau ".csv") dibuat di browser.
document.addEventListener('click', async (e) => {
  const a = e.target.closest('a[href^="/api/"]');
  if (!a) return;
  e.preventDefault();
  try {
    const r = await call(a.getAttribute('href').slice(4));
    const url = URL.createObjectURL(new Blob([r.csv], { type: 'text/csv' }));
    const tmp = Object.assign(document.createElement('a'), { href: url, download: r.filename || 'agnitra.csv' });
    document.body.append(tmp); tmp.click(); tmp.remove(); URL.revokeObjectURL(url);
  } catch (err) { toast(err.message, 'err'); }
});

export const rupiah = (n) => 'Rp' + Number(n).toLocaleString('id-ID');
export const fmtTime = (iso) => (iso ? new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '-');
export const ago = (iso) => {
  if (!iso) return 'belum pernah';
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  if (m < 1) return 'baru saja';
  if (m < 60) return `${m} menit lalu`;
  if (m < 1440) return `${Math.round(m / 60)} jam lalu`;
  return `${Math.round(m / 1440)} hari lalu`;
};
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const levelBadge = (l) => (l == null ? '<span class="badge muted">Tidak ada data</span>' : `<span class="badge lv-${l}"><span class="dot"></span>${LEVELS[l]}</span>`);
export const $ = (sel, root = document) => root.querySelector(sel);

export function toast(msg, kind = '') {
  let wrap = $('.toast-wrap');
  if (!wrap) { wrap = document.createElement('div'); wrap.className = 'toast-wrap'; document.body.append(wrap); }
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = msg;
  wrap.append(el);
  setTimeout(() => el.remove(), 4500);
}

export function modal(html, { onClose } = {}) {
  const back = document.createElement('div');
  back.className = 'modal-back';
  back.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><button class="close" aria-label="Tutup">×</button>${html}</div>`;
  const close = () => { back.remove(); onClose?.(); };
  back.addEventListener('click', (e) => { if (e.target === back || e.target.closest('.close')) close(); });
  document.body.append(back);
  return { el: back.querySelector('.modal'), close };
}

const LOGO = `<svg viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="lg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb347"/><stop offset="1" stop-color="#e5481b"/></linearGradient></defs>
<path d="M16 2c1 5 6 7 6 13a6 6 0 0 1-12 0c0-3 2-5 3-7 0 3 1 4 3 4-1-3-1-6 0-10z" fill="url(#lg)"/>
<path d="M4 24h24M7 28h18" stroke="#6b4a32" stroke-width="2.4" stroke-linecap="round"/></svg>`;

const NAV = [
  ['/', 'Beranda'], ['/map', 'Peta'], ['/pricing', 'Langganan'], ['/about', 'Tentang'],
];

export let session = { user: null, config: null };

// Tema disimpan bersama landing page (kunci agn_theme).
try { const t = localStorage.getItem('agn_theme'); if (t) document.documentElement.dataset.theme = t; } catch { /* abaikan */ }
const isDark = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : !matchMedia('(prefers-color-scheme: light)').matches; };
const SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
export const themeIsDark = isDark;

export async function initPage({ requireAuth = false, roles = null } = {}) {
  const [me, config] = await Promise.all([api('/me'), api('/config')]);
  session = { user: me.user, config };
  renderHeader();
  renderFooter();
  if (requireAuth && !session.user) { location.href = '/login?next=' + encodeURIComponent(location.pathname); throw new Error('redirect'); }
  if (roles && !roles.includes(session.user?.role)) { location.href = '/'; throw new Error('redirect'); }
  scheduleAds();
  mountAtlas();
  return session;
}

function renderHeader() {
  const el = $('#site-header');
  if (!el) return;
  const u = session.user;
  const links = [...NAV];
  if (u) links.push(['/dashboard', 'Dashboard']);
  if (u?.role === 'superadmin') links.push(['/admin', 'Admin']);
  el.className = 'site-header';
  el.innerHTML = `<div class="container">
    <a class="brand" href="/">${LOGO}AGNITRA</a>
    <button class="nav-toggle" aria-label="Menu">☰</button>
    <nav class="nav">
      ${links.map(([href, label]) => `<a href="${href}" class="${location.pathname === href ? 'active' : ''}">${label}</a>`).join('')}
      <button class="theme-btn" id="theme-btn" aria-label="Ganti tema">${isDark() ? SUN : MOON}</button>
      ${u ? `<button class="user-chip" id="user-chip"><span class="avatar">${u.avatar ? `<img src="${esc(u.avatar)}" alt="">` : esc(u.name[0])}</span><span>${esc(u.name.split(' ')[0])}</span></button>`
    : '<a class="btn btn-primary btn-sm" href="/login" style="color:#fff">Masuk</a>'}
    </nav></div>`;
  $('#theme-btn', el).onclick = () => {
    const next = isDark() ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('agn_theme', next); } catch { /* abaikan */ }
    $('#theme-btn', el).innerHTML = isDark() ? SUN : MOON;
    document.dispatchEvent(new CustomEvent('agn:theme'));
  };
  $('.nav-toggle', el).onclick = () => $('.nav', el).classList.toggle('open');
  const chip = $('#user-chip', el);
  if (chip) chip.onclick = (e) => {
    e.stopPropagation();
    let menu = $('.user-menu');
    if (menu) return menu.remove();
    menu = document.createElement('div');
    menu.className = 'user-menu';
    menu.innerHTML = `<div class="meta"><strong>${esc(u.name)}</strong><div class="small muted">${esc(u.email)}</div>
      <div class="small" style="margin-top:6px"><span class="badge">${esc(u.plan_name)}</span> <span class="badge">⭐ ${u.points} poin</span></div></div>
      <a href="/dashboard">Dashboard saya</a><a href="/pricing">Langganan & poin</a>
      ${u.role === 'superadmin' ? '<a href="/admin">Panel super admin</a>' : ''}
      <button id="logout">Keluar</button>`;
    el.append(menu);
    $('#logout', menu).onclick = async () => { await api('/auth/logout', { method: 'POST' }); location.href = '/'; };
    document.addEventListener('click', () => menu.remove(), { once: true });
  };
}

function renderFooter() {
  const el = $('#site-footer');
  if (!el) return;
  el.className = 'site-footer';
  el.innerHTML = `<div class="container">
    <div><a class="brand" href="/">${LOGO}AGNITRA</a><p class="small" style="max-width:340px;margin-top:10px">Sistem peringatan dini kebakaran gambut bawah permukaan berbasis sektor, dengan jaringan sensor multi-kedalaman dan sensor gas laser jarak jauh.</p></div>
    <div><strong style="color:var(--text)">Platform</strong><br><a href="/map">Peta risiko</a><br><a href="/dashboard">Dashboard node</a><br><a href="/pricing">Langganan</a></div>
    <div><strong style="color:var(--text)">Dukung</strong><br><a href="/pricing#donasi">Donasi</a><br><a href="/pricing#beli">Beli node</a><br><a href="/about">Tentang kami</a></div>
    <div class="small">Peta © kontributor <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a><br>Grid sektor: <a href="https://h3geo.org" target="_blank" rel="noopener">H3</a><br>© ${new Date().getFullYear()} Agnitra</div>
  </div>`;
}

// ---- Iklan & pop-up untuk paket Publik ----------------------------------------
function scheduleAds() {
  const user = session.user;
  if (user && !user.perks.ads) return;
  if (['/login', '/admin'].includes(location.pathname)) return;
  const KEY = 'agn_last_ad';
  let last = 0;
  try { last = Number(sessionStorage.getItem(KEY)) || 0; } catch { /* storage diblokir */ }
  const wait = Math.max(12000, 180000 - (Date.now() - last));
  setTimeout(async () => {
    const ad = await api('/ads/next').catch(() => null);
    if (!ad) return;
    try { sessionStorage.setItem(KEY, String(Date.now())); } catch { /* abaikan */ }
    modal(`<div class="ad-tag">Iklan</div><h3 style="margin-top:6px">${esc(ad.title)}</h3><p class="muted">${esc(ad.body)}</p>
      <div class="row"><a class="btn btn-primary" href="${esc(ad.url)}" target="${ad.url.startsWith('/') ? '_self' : '_blank'}" rel="noopener" style="color:#fff">${esc(ad.cta)}</a>
      <a class="btn btn-ghost" href="/pricing">Hilangkan iklan</a></div>`);
  }, wait);
}

export async function inlineAd(container) {
  if (session.user && !session.user.perks.ads) return;
  const ad = await api('/ads/next').catch(() => null);
  if (!ad || !container) return;
  container.innerHTML = `<div class="card ad-card"><div class="ad-tag">Iklan · <a href="/pricing">hapus iklan</a></div>
    <strong>${esc(ad.title)}</strong><p class="small muted" style="margin:4px 0 8px">${esc(ad.body)}</p>
    <a class="btn btn-sm" href="${esc(ad.url)}" target="${ad.url.startsWith('/') ? '_self' : '_blank'}" rel="noopener">${esc(ad.cta)}</a></div>`;
}

// ---- ATLAS AI ------------------------------------------------------------------
function mountAtlas() {
  if (['/login'].includes(location.pathname)) return;
  const fab = document.createElement('button');
  fab.className = 'btn btn-primary atlas-fab';
  fab.innerHTML = '✦ Tanya ATLAS';
  document.body.append(fab);
  let panel = null;
  const history = [];
  fab.onclick = () => {
    if (panel) { panel.remove(); panel = null; return; }
    panel = document.createElement('div');
    panel.className = 'atlas-panel';
    const u = session.user;
    const allowed = u && u.perks.atlasPerDay > 0;
    panel.innerHTML = `<div class="atlas-head"><div class="orb"></div><div><strong>ATLAS</strong><div class="small muted">Asisten AI peringatan dini gambut</div></div></div>
      ${allowed ? `<div class="atlas-log"><div class="msg assistant">Halo ${esc(u.name.split(' ')[0])}! Saya ATLAS. Tanyakan kondisi sektor, arti status risiko, atau analisis node Anda (sebut ID seperti AGN-0003).</div></div>
        <form class="atlas-form"><input name="q" placeholder="Tanya ATLAS…" autocomplete="off" required><button class="btn btn-primary">Kirim</button></form>`
    : `<div class="atlas-lock"><div style="font-size:2.4rem">🔒</div><h3>ATLAS untuk pelanggan</h3>
        <p class="muted">ATLAS menganalisis data sensor secara interaktif: ringkasan risiko sektor, tren node, dan langkah keselamatan. Tersedia mulai paket <strong>Warga+</strong>, atau tukarkan 300 poin untuk sebulan gratis.</p>
        <a class="btn btn-primary" href="${u ? '/pricing' : '/login'}" style="color:#fff">${u ? 'Lihat paket' : 'Masuk dulu'}</a></div>`}`;
    document.body.append(panel);
    const form = $('.atlas-form', panel);
    if (!form) return;
    const log = $('.atlas-log', panel);
    const push = (role, text) => { const m = document.createElement('div'); m.className = `msg ${role}`; m.textContent = text; log.append(m); log.scrollTop = log.scrollHeight; return m; };
    form.onsubmit = async (e) => {
      e.preventDefault();
      const q = form.q.value.trim();
      if (!q) return;
      form.q.value = '';
      push('user', q);
      const pending = push('assistant', 'ATLAS sedang menganalisis…');
      try {
        const r = await api('/atlas', { body: { question: q, history } });
        pending.textContent = r.text;
        history.push({ role: 'user', content: q }, { role: 'assistant', content: r.text });
      } catch (err) { pending.textContent = err.message; }
    };
    form.q.focus();
  };
}
