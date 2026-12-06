// common.js - shared by every page: navbar, API helper, popup, toast
const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

const DROP_SVG = `<svg viewBox="0 0 24 32"><defs><linearGradient id="dg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff3d7f"/><stop offset="1" stop-color="#e5195a"/></linearGradient></defs><path d="M12 1C12 1 1 14 1 20a11 11 0 0 0 22 0C23 14 12 1 12 1z" fill="url(#dg)"/></svg>`;

// Talk to the server. Throws an Error with the server's message when something goes wrong.
async function api(url, options = {}) {
  const config = { method: options.method || 'GET', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' } };
  if (options.body) config.body = JSON.stringify(options.body);
  const res = await fetch(url, config);
  let data = {};
  try { data = await res.json(); } catch (e) {}
  if (!res.ok) {
    const err = new Error(data.message || 'Something went wrong.');
    err.data = data;
    err.status = res.status;
    throw err;
  }
  return data;
}

// Stop HTML injection when showing text from the database
function esc(text) {
  return String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function fmtDate(d) { return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }); }

// Popup notification (used for "blood not available" etc.)
function showPopup(title, message, type = 'info') {
  const icons = { info: 'ℹ️', error: '🩸', success: '✅' };
  const o = document.createElement('div');
  o.className = 'overlay';
  o.innerHTML = `<div class="modal"><div class="mi">${icons[type] || icons.info}</div><h3>${esc(title)}</h3><p>${esc(message)}</p><button class="btn btn-red">OK</button></div>`;
  o.querySelector('button').onclick = () => o.remove();
  o.onclick = (e) => { if (e.target === o) o.remove(); };
  document.body.appendChild(o);
}

// Small message at the bottom right
function toast(message, type = 'success') {
  const t = document.createElement('div');
  t.className = 'toast ' + type;
  t.textContent = message;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3500);
}

// Fill a <select> with blood groups
function fillBloodGroups(select, placeholder = 'Select blood group') {
  select.innerHTML = `<option value="">${placeholder}</option>` + BLOOD_GROUPS.map((g) => `<option>${g}</option>`).join('');
}

// Current logged-in user (or null)
async function getUser() {
  try { return (await api('/api/auth/me')).user; } catch (e) { return null; }
}

// Build navbar + footer. Returns the user (or null).
async function initPage(active) {
  const user = await getUser();
  const links = [
    ['/', 'Home', 'home'], ['/about.html', 'About', 'about'], ['/availability.html', 'Blood Availability', 'availability'],
    ['/donate.html', 'Donate', 'donate'], ['/request.html', 'Request Blood', 'request']
  ];
  let html = links.map(([href, label, key]) => `<a href="${href}" class="${active === key ? 'active' : ''}">${label}</a>`).join('');
  if (user) {
    html += `<a href="${user.role === 'admin' ? '/admin.html' : '/dashboard.html'}" class="${active === 'dashboard' ? 'active' : ''}">${user.role === 'admin' ? 'Admin' : 'Dashboard'}</a>`;
    html += `<button id="logoutBtn">Logout</button>`;
  } else {
    html += `<a href="/login.html" class="${active === 'login' ? 'active' : ''}">Login</a>`;
  }
  document.body.insertAdjacentHTML('afterbegin',
    `<header class="nav"><div class="container"><a href="/" class="logo">${DROP_SVG}LifeFlow</a>
     <button class="menu-btn" id="menuBtn">☰</button><nav class="links" id="navLinks">${html}</nav></div></header>`);
  document.body.insertAdjacentHTML('beforeend', `<footer>© LifeFlow Blood Bank Management System</footer>`);
  document.getElementById('menuBtn').onclick = () => document.getElementById('navLinks').classList.toggle('open');
  const lo = document.getElementById('logoutBtn');
  if (lo) lo.onclick = async () => { await api('/api/auth/logout', { method: 'POST' }); location.href = '/'; };
  return user;
}

// For pages that need a login. Sends the visitor to the login page if not logged in.
async function requireLogin(active) {
  const user = await initPage(active);
  if (!user) { location.href = '/login.html?next=' + encodeURIComponent(location.pathname); return null; }
  return user;
}
