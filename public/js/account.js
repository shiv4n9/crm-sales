// Sign-in, password changes, the user menu and the Users page (Sales Head).
'use strict';
let USER = null, USERS = null, USERS_LOADING = false;
const ROLE_NAMES = { exec: 'Salesperson', head: 'Sales Head', mgmt: 'Management', plant: 'Plant / Technical' };

const AUTH = {
  layer: () => document.getElementById('auth-layer'),
  shell(inner, cls = '') {
    AUTH.layer().innerHTML = `<div class="auth ${cls}"><div class="auth-art" aria-hidden="true"><i></i><b></b></div><div class="auth-box">${inner}</div></div>`;
    document.body.classList.add('auth-on');
    const f = AUTH.layer().querySelector('input'); if (f) setTimeout(() => f.focus(), 30);
  },
  close() { AUTH.layer().innerHTML = ''; document.body.classList.remove('auth-on'); },
  err(msg) { const e = AUTH.layer().querySelector('.auth-err'); if (e) { e.textContent = msg || ''; e.hidden = !msg; } },
  busy(form, on) { form.querySelectorAll('button, input').forEach(x => { x.disabled = on; }); },

  showLogin(relogin = false) {
    AUTH.shell(`<div class="auth-brand">catalyst</div>
      <h1>${relogin ? 'Signed out' : 'Sign in'}</h1>
      <p class="auth-sub">${relogin ? 'Your session ended. Sign in again; changes not yet saved are kept and will be sent.' : 'Cross-selling CRM · SAP billing data'}</p>
      <form id="login-f" class="auth-f" autocomplete="on">
        <label>Email<input name="email" type="email" autocomplete="username" required></label>
        <label>Password<input name="password" type="password" autocomplete="current-password" required></label>
        <p class="auth-err" role="alert" hidden></p>
        <button class="btn pr" type="submit">Sign in</button>
      </form>
      <p class="auth-foot">No login yet, or forgot your password? Ask your Sales Head.</p>`);
    document.getElementById('login-f').onsubmit = async ev => {
      ev.preventDefault(); const f = ev.target; AUTH.err(''); AUTH.busy(f, true);
      try {
        const { user } = await API.post('/api/login', { email: f.email.value, password: f.password.value });
        if (relogin && USER && user.id === USER.id && !user.mustChange) { USER = user; AUTH.close(); SYNC.status('saving'); SYNC.flush(); return; }
        location.reload();
      } catch (e) { AUTH.busy(f, false); AUTH.err(e.message); f.password.value = ''; f.password.focus(); }
    };
  },

  showSetPassword(user) {
    AUTH.shell(`<div class="auth-brand">catalyst</div>
      <h1>Choose your password</h1>
      <p class="auth-sub">Hi ${esc(user.name)}. You signed in with a one-time password; set your own to continue.</p>
      <form id="setpw-f" class="auth-f">
        <label>One-time password<input name="current" type="password" autocomplete="current-password" required></label>
        <label>New password <span>at least 8 characters</span><input name="next" type="password" autocomplete="new-password" minlength="8" required></label>
        <label>Repeat new password<input name="again" type="password" autocomplete="new-password" minlength="8" required></label>
        <p class="auth-err" role="alert" hidden></p>
        <button class="btn pr" type="submit">Save and continue</button>
      </form>
      <p class="auth-foot"><button type="button" class="lk" data-logout="1">Sign out</button></p>`);
    document.getElementById('setpw-f').onsubmit = async ev => {
      ev.preventDefault(); const f = ev.target; AUTH.err('');
      if (f.next.value !== f.again.value) return AUTH.err('The new passwords don’t match');
      AUTH.busy(f, true);
      try { await API.post('/api/password', { current: f.current.value, next: f.next.value }); location.reload(); }
      catch (e) { AUTH.busy(f, false); AUTH.err(e.message); }
    };
  },

  // change password from the user menu, over the app
  showChangePassword() {
    AUTH.layer().innerHTML = `<div class="overlay auth-ov"><div class="dialog" role="dialog" aria-modal="true" aria-label="Change password">
      <div class="dialog-head"><h2>Change password</h2><button class="lk" data-auth-close="1">Close</button></div>
      <form id="chpw-f" class="auth-f">
        <label>Current password<input name="current" type="password" autocomplete="current-password" required></label>
        <label>New password <span>at least 8 characters</span><input name="next" type="password" autocomplete="new-password" minlength="8" required></label>
        <label>Repeat new password<input name="again" type="password" autocomplete="new-password" minlength="8" required></label>
        <p class="auth-err" role="alert" hidden></p>
        <div class="dialog-actions"><button type="button" class="btn ghost" data-auth-close="1">Cancel</button><button class="btn pr" type="submit">Change password</button></div>
      </form></div></div>`;
    setTimeout(() => AUTH.layer().querySelector('input').focus(), 30);
    document.getElementById('chpw-f').onsubmit = async ev => {
      ev.preventDefault(); const f = ev.target; AUTH.err('');
      if (f.next.value !== f.again.value) return AUTH.err('The new passwords don’t match');
      AUTH.busy(f, true);
      try { await API.post('/api/password', { current: f.current.value, next: f.next.value }); AUTH.layer().innerHTML = ''; toast('Password changed. Other devices are signed out.'); }
      catch (e) { AUTH.busy(f, false); AUTH.err(e.message); }
    };
  },

  // one-time password shown once to the Sales Head after creating or resetting a login
  showTemp(user, pw) {
    AUTH.layer().innerHTML = `<div class="overlay auth-ov"><div class="dialog" role="dialog" aria-modal="true" aria-label="One-time password">
      <div class="dialog-head"><h2>One-time password</h2></div>
      <p>Give this to <b>${esc(user.name)}</b> (${esc(user.email)}). It works once: they choose their own password when they sign in. It won’t be shown again.</p>
      <div class="temp-pw"><code id="temp-pw">${esc(pw)}</code><button class="btn" type="button" id="temp-copy">Copy</button></div>
      <div class="dialog-actions"><button class="btn pr" type="button" data-auth-close="1">Done</button></div></div></div>`;
    document.getElementById('temp-copy').onclick = async () => { try { await navigator.clipboard.writeText(pw); toast('Copied'); } catch (e) { toast('Select the text and copy it'); } };
  },

  expired() { if (!document.getElementById('login-f')) AUTH.showLogin(true); },
  async logout() {
    if (SYNC.state === 'saving' || SYNC.state === 'offline') { await SYNC.flush(); if (SYNC.state !== 'saved' && !confirm('Some changes are not saved yet. Sign out anyway?')) return; }
    try { await API.post('/api/logout'); } catch (e) { }
    location.replace(location.pathname);
  },
};

// ---------- user menu ----------
function userMenu() {
  const m = document.getElementById('me-menu'); if (!m) return;
  m.innerHTML = `<div class="me-id"><b>${esc(USER.name)}</b><span>${esc(USER.email)}</span><span>${esc(USER.roleName)}${USER.person ? ' · ' + esc(USER.person) : ''}</span></div>
    <button type="button" data-me="pw">Change password</button>
    ${USER.role === 'head' ? `<button type="button" data-me="users">Users and logins</button><button type="button" data-me="reset">Reset demo data…</button>` : ''}
    <button type="button" data-me="out">Sign out</button>`;
}
function meButton() {
  const b = document.getElementById('me-btn'); if (!b || !USER) return;
  b.hidden = false; b.innerHTML = `<span class="me-av">${esc(initials(USER.name))}</span><span class="me-nm">${esc(USER.name)}</span>`;
  b.title = `${USER.name} · ${USER.roleName}`; userMenu();
}
async function resetDemo() {
  if (!confirm('Replace ALL CRM records on the server (everyone’s assessments, tasks, meetings…) with the demo data? This can’t be undone.')) return;
  SYNC.paused = true;
  try { seedDemo(); const res = await API.post('/api/seed', { rows: SYNC.rowsOf(), reset: true }); SYNC.load(res); migrate(); }
  catch (e) { toast('Reset failed: ' + e.message); }
  finally { SYNC.paused = false; }
  Object.assign(UI, { open: {}, edit: {}, drawer: null, repeatPopClosed: {} }); toast('Back to the demo data'); go('#/pipeline');
}
function onAuthClick(ev) {
  const t = ev.target, $ = s => t.closest(s);
  if ($('[data-auth-close]')) { AUTH.layer().innerHTML = ''; return true; }
  if ($('[data-logout]')) { AUTH.logout(); return true; }
  if ($('#me-btn')) { const m = document.getElementById('me-menu'); m.hidden = !m.hidden; document.getElementById('me-btn').setAttribute('aria-expanded', String(!m.hidden)); return true; }
  const me = $('[data-me]');
  if (me) {
    document.getElementById('me-menu').hidden = true;
    const k = me.dataset.me;
    if (k === 'pw') AUTH.showChangePassword(); else if (k === 'users') go('#/users'); else if (k === 'reset') resetDemo(); else if (k === 'out') AUTH.logout();
    return true;
  }
  if (!$('#me-menu')) { const m = document.getElementById('me-menu'); if (m && !m.hidden) m.hidden = true; }
  return false;
}

// ---------- Users page ----------
async function loadUsers() {
  if (USERS_LOADING) return; USERS_LOADING = true;
  try { USERS = (await API.get('/api/users')).users; } catch (e) { toast(e.message); USERS = USERS || []; }
  USERS_LOADING = false; if (NAV.page === 'users') render();
}
async function userAction(body, okMsg) {
  try {
    const r = await API.post('/api/users', body);
    if (r.tempPassword) AUTH.showTemp(r.user, r.tempPassword); else if (okMsg) toast(okMsg);
    UI.addUser = false; USERS = null; loadUsers();
  } catch (e) { toast(e.message); }
}
function usersPage() {
  if (!USERS) { loadUsers(); return `<div class="hd"><div><div class="eyebrow">Sales Head · admin</div><h1>Users</h1></div></div><div class="page"><div class="hint">Loading…</div></div>`; }
  const execOpts = L.executives.map(e => `<option value="${esc(e)}">${esc(e)}</option>`).join('');
  const roleSel = (v, attrs = '') => `<select class="inp sel" ${attrs}>${Object.entries(ROLE_NAMES).map(([k, n]) => `<option value="${k}"${k === v ? ' selected' : ''}>${n}</option>`).join('')}</select>`;
  const rows = USERS.map(u => {
    const self = u.id === USER.id, last = u.lastLogin ? dd(String(u.lastLogin).slice(0, 10)) : 'never';
    return `<div class="lr users${u.active ? '' : ' off'}">
      <span class="c1"><b>${esc(u.name)}${self ? ' <span class="tagd">you</span>' : ''}</b><span class="sub2">${esc(u.email)}</span></span>
      <span>${self ? esc(ROLE_NAMES[u.role]) : roleSel(u.role, `data-urole="${u.id}"`)}</span>
      <span>${u.role === 'exec' ? (self ? esc(u.person) : `<select class="inp sel" data-uperson="${u.id}">${L.executives.map(e => `<option${e === u.person ? ' selected' : ''}>${esc(e)}</option>`).join('')}</select>`) : '<span class="sub2">whole team</span>'}</span>
      <span class="sub2">${u.mustChange ? 'waiting for first sign-in' : 'last sign-in ' + last}${u.active ? '' : ' · <b>disabled</b>'}</span>
      <span class="acts">${self ? '' : `<button class="btn sm" data-ureset="${u.id}">Reset password</button><button class="btn sm ghost" data-uactive="${u.id}">${u.active ? 'Disable' : 'Enable'}</button><button class="btn sm ghost" data-udel="${u.id}">Delete</button>`}</span>
    </div>`;
  }).join('');
  const form = UI.addUser ? `<div class="addt"><div class="gh"><span class="gt">New login</span><span class="sp"></span><button class="lk" data-uadd="0">Cancel</button></div>
    <div class="ufields">
      <div class="f"><label class="l">Name</label><input class="inp" id="nu-name" autocomplete="off"></div>
      <div class="f"><label class="l">Email</label><input class="inp" id="nu-email" type="email" autocomplete="off"></div>
      <div class="f"><label class="l">Role</label>${roleSel('exec', 'id="nu-role"')}</div>
      <div class="f" id="nu-person-f"><label class="l">Salesperson in SAP</label><select class="inp sel" id="nu-person">${execOpts}</select></div>
    </div>
    <p class="hint">A salesperson sees only their own customers. Sales Head sees everything and manages logins. Management and Plant see all customers for their approvals.</p>
    <button class="btn pr" id="nu-save">Create login</button></div>` : '';
  return `<div class="hd"><div><div class="eyebrow">Sales Head · admin</div><h1>Users</h1></div><span class="sp"></span>${UI.addUser ? '' : '<button class="btn pr" data-uadd="1">+ Add a login</button>'}</div>
    <div class="page">${form}
    <div class="card open"><div class="ch"><span class="ct">${USERS.length} login${USERS.length === 1 ? '' : 's'}</span><span class="cs">${USERS.filter(u => u.active).length} active</span></div><div class="cb">
      <div class="lh users"><span>Person</span><span>Role</span><span>Salesperson</span><span>Status</span><span></span></div>${rows}
    </div></div></div>`;
}
function onUsersClick(ev) {
  const t = ev.target, $ = s => t.closest(s);
  const ad = $('[data-uadd]'); if (ad) { UI.addUser = ad.dataset.uadd === '1'; render(); return true; }
  if (t.id === 'nu-save') { const v = id => (document.getElementById(id) || {}).value || ''; userAction({ action: 'create', name: v('nu-name'), email: v('nu-email'), role: v('nu-role'), person: v('nu-person') }); return true; }
  const rs = $('[data-ureset]'); if (rs) { if (confirm('Make a new one-time password for this person? Their current password stops working.')) userAction({ action: 'reset', id: +rs.dataset.ureset }); return true; }
  const ac = $('[data-uactive]'); if (ac) { const u = USERS.find(z => z.id === +ac.dataset.uactive); userAction({ action: 'update', id: u.id, active: !u.active }, u.active ? 'Login disabled' : 'Login enabled'); return true; }
  const dl = $('[data-udel]'); if (dl) { const u = USERS.find(z => z.id === +dl.dataset.udel); if (confirm(`Delete the login of ${u.name}? Their CRM records stay.`)) userAction({ action: 'delete', id: u.id }, 'Login deleted'); return true; }
  return false;
}
function onUsersChange(ev) {
  const t = ev.target;
  if (t.id === 'nu-role') { document.getElementById('nu-person-f').hidden = t.value !== 'exec'; return true; }
  if (t.dataset.urole) { const role = t.value, body = { action: 'update', id: +t.dataset.urole, role }; if (role === 'exec') body.person = L.executives[0]; userAction(body, 'Role changed'); return true; }
  if (t.dataset.uperson) { userAction({ action: 'update', id: +t.dataset.uperson, person: t.value }, 'Salesperson changed'); return true; }
  return false;
}
