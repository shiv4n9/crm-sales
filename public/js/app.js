// Shell: routing, sliding sidebar, top bar, render loop and event wiring.
'use strict';
let NAV = { page: 'pipeline' };
function readHash() {
  const p = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  if (p[0] === 'c' && p[1]) NAV = { page: 'acct', acc: p[1], scr: p[2] || null };
  else if (p[0] === 'new-accounts') NAV = { page: 'newaccounts' };
  else if (p[0] === 'management') NAV = { page: 'management' };
  else if (p[0] === 'plant') NAV = { page: 'plant' };
  else if (p[0] === 'reviews') NAV = { page: 'reviews', rev: p[1] || 'ws' };
  else if (p[0] === 'customers') NAV = { page: 'customers' };
  else if (p[0] === 'tasks') NAV = { page: 'tasks', task: p[1] || null };
  else if (p[0] === 'feedback' && p[1]) NAV = { page: 'feedback', assessment: p[1] };
  else if (p[0] === 'admin' && ADMIN) NAV = { page: 'admin' };
  else if (p[0] === 'users' && USER && USER.role === 'head') NAV = { page: 'users' };
  else NAV = { page: 'pipeline' };
}
function go(h) { if (location.hash === h) render(); else location.hash = h; }
const mobile = () => window.matchMedia('(max-width: 1000px)').matches;

// ---------- sliding sidebar ----------
function setRail(closed, persist = true) {
  UI.railClosed = closed; UI.railPeek = false;
  document.body.classList.toggle('rail-closed', closed); document.body.classList.remove('rail-peek');
  if (persist && !mobile()) lset('gt-crm-rail', closed ? 'closed' : 'open');
  const b = document.getElementById('hamb'); if (b) { b.setAttribute('aria-expanded', String(!closed)); b.title = closed ? 'Open sidebar ( [ )' : 'Close sidebar ( [ )'; }
}
function peek(on) { if (!UI.railClosed || mobile()) return; UI.railPeek = on; document.body.classList.toggle('rail-peek', on); }
function rail() {
  const it = (key, label, h, on, extra = '') => `<a class="st${on ? ' on' : ''}" href="${h}" title="${esc(label)}">${icon(key)}<span class="stt">${label}</span>${extra}</a>`;
  const od = mine().filter(a => status(a.id).overdue).length, tl = myTasks().filter(x => x.status === 'open' && x.due && x.due <= today()).length;
  const role = VIEWER === MGMT ? 'Commercial requests' : VIEWER === PLANT ? 'Plant / Technical' : VIEWER === TEAM_HEAD ? 'Marketing head · whole team' : 'Salesperson in SAP';
  const mg = DB.offers.filter(o => o.managementRequestedAt && !commercialReady(o)).length;
  return `<span class="rail-pill" aria-hidden="true"></span><div class="rail-head"><div class="acc" title="${esc(VIEWER)}"><span class="logo">${esc(initials(VIEWER))}</span><div><div class="an">${esc(disp(VIEWER))}</div><div class="am">${role}</div></div></div><button class="rtog" data-rail="1" title="${UI.railPeek ? 'Pin sidebar open' : 'Slide sidebar away ( [ )'}" aria-label="${UI.railPeek ? 'Pin sidebar' : 'Close sidebar'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>${UI.railClosed ? '<path d="M13 10l2 2-2 2"/>' : '<path d="M16 10l-2 2 2 2"/>'}</svg></button></div>
   <div class="rh">CRM</div>
   ${it('task', 'Tasks', '#/tasks', NAV.page === 'tasks', tl ? `<span class="cnt">${tl}</span>` : '')}
   ${it('pipe', 'Pipeline', '#/pipeline', NAV.page === 'pipeline' || (NAV.page === 'acct' && !(A() && A().kind === 'new' && isUnassigned(A()))), od ? `<span class="cnt">${od}</span>` : '')}
   ${VIEWER === MGMT || VIEWER === TEAM_HEAD ? it('mgmt', 'Management requests', '#/management', NAV.page === 'management', mg ? `<span class="cnt">${mg}</span>` : '') : ''}
   ${VIEWER === PLANT || VIEWER === TEAM_HEAD ? it('plant', 'Plant requests', '#/plant', NAV.page === 'plant') : ''}
   ${it('newc', 'New accounts', '#/new-accounts', NAV.page === 'newaccounts' || (NAV.page === 'acct' && A() && A().kind === 'new' && isUnassigned(A())))}
   ${it('cust', 'Customers', '#/customers', NAV.page === 'customers')}
   ${it('rev', 'Reviews', href('reviews', 'ws'), NAV.page === 'reviews')}
   ${USER && USER.role === 'head' ? `<div class="rh adm">Admin</div>${it('cust', 'Users', '#/users', NAV.page === 'users')}${ADMIN ? it('admin', 'Data model', '#/admin', NAV.page === 'admin') : ''}` : ''}
   <div class="rail-foot"><div class="sub2">SAP file ${dd(J.meta.dataFrom)} – ${dd(SAPTO())}</div><div class="sub2">${nf(Object.keys(J.sap).length)} customers · ${nf(J.meta.salesLines)} lines</div><div class="sub2 kbd-hint"><kbd>[</kbd> slide sidebar · <kbd>/</kbd> search</div></div>`;
}

// ---------- render ----------
function render() {
  seedDemoMeetings(); REG = {};
  if (!DB.tasks) seedTasks(); else syncTaskOwners();
  syncSAPOrders(); syncCrossSellRevisits(); applyPolicies(); syncRepeatAlertTasks(); syncMeetingTasks();
  const vis = id => { const a = ACC(id); return a && canViewAccount(a); };
  if (NAV.page === 'acct' && !vis(NAV.acc)) NAV = { page: 'pipeline' };
  if (NAV.page === 'tasks' && NAV.task && !(TK(NAV.task) && vis(TK(NAV.task).account))) NAV = { page: 'tasks', task: null };
  if (NAV.page === 'feedback' && !(DB.assessments.find(z => z.id === NAV.assessment))) NAV = { page: 'pipeline' };
  if (NAV.page === 'management' && ![MGMT, TEAM_HEAD].includes(VIEWER)) NAV = { page: 'pipeline' };
  if (NAV.page === 'plant' && ![PLANT, TEAM_HEAD].includes(VIEWER)) NAV = { page: 'pipeline' };
  if (NAV.page === 'tasks' && NAV.task) { const t = TK(NAV.task); CUR = t.account; const z = DB.assessments.find(q => q.id === t.assessmentId && q.account === CUR); if (z && ACC(CUR).activeNeedId !== z.need) { ACC(CUR).activeNeedId = z.need; save(); } if (t.type !== 'startmeeting') { ensure(); if (t.type === 'norepeat') fillRepeatForecastFromSAP(); derive(); } }
  if (NAV.page === 'acct') { CUR = NAV.acc; ensure(); if (NAV.scr === '8') fillRepeatForecastFromSAP(); derive(); pushRecent(CUR); }
  document.body.classList.toggle('rail-closed', UI.railClosed);
  const foot = document.getElementById('foot'); foot.style.display = NAV.page === 'acct' ? '' : 'none';
  const P = { acct: accountPage, management: managementPage, plant: plantPage, newaccounts: newAccountsPage, feedback: feedbackPage, customers: customersPage, tasks: tasksPage, reviews: reviewsPage, admin: adminPage, users: usersPage }[NAV.page] || pipelinePage;
  document.getElementById('main').innerHTML = P();
  if (NAV.page === 'tasks' && NAV.task) { const m = DB.meetings.find(z => z.id === (TK(NAV.task) || {}).meetingId); if (m && m.audioSavedAt) loadPlayback(m.id); }
  document.getElementById('rail').innerHTML = rail(); placePill();
  document.getElementById('dialogs').innerHTML = UI.closeTaskId ? taskCloseDialog() : UI.giveOpen ? giveAccessDialog() : UI.lossOpen ? lossDialog() : repeatPopup();
  const vs = document.getElementById('viewer');
  if (vs && !vs.options.length) vs.innerHTML = `<optgroup label="Salespeople">${L.executives.map(e => `<option value="${esc(e)}">${esc(e)}</option>`).join('')}</optgroup><optgroup label="Team"><option value="${TEAM_HEAD}">Sales Head (whole team)</option><option value="${MGMT}">Management (requests)</option><option value="${PLANT}">Plant / Technical</option></optgroup>`;
  if (vs) { vs.value = VIEWER; vs.closest('.viewer').hidden = !USER || USER.role !== 'head'; }
  const dw = document.getElementById('drawer');
  if (UI.drawer) { const [t, body] = drawer(UI.drawer); dw.innerHTML = `<div class="dw-bg" data-close="1"></div><aside class="dw" role="dialog" aria-label="${esc(t)}"><div class="dw-h"><b>${t}</b><button class="lk" data-close="1">Close</button></div><div class="dw-b">${body}</div></aside>`; } else dw.innerHTML = '';
  const q = document.querySelector('.dd-q'); if (q) q.focus();
  if (TUI.focus) { const s = document.getElementById('tq'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } TUI.focus = false; }
  if (UI.focusQ) { const s = document.getElementById('q'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } UI.focusQ = false; }
  UI.justOpened = '';
  if (FX.nav) { FX.nav = false; playEnter(); }
}

// ---------- motion ----------
const FX = { nav: true, pillY: null, t: 0 };
// the active-item highlight glides from the previous item to the new one
function placePill() {
  const r = document.getElementById('rail'), on = r.querySelector('.st.on'), pill = r.querySelector('.rail-pill');
  if (!pill) return; if (!on) { pill.style.opacity = 0; return; }
  const y = on.offsetTop, h = on.offsetHeight;
  if (FX.pillY != null && FX.pillY !== y) { pill.style.transition = 'none'; pill.style.transform = `translateY(${FX.pillY}px)`; pill.style.height = h + 'px'; void pill.offsetWidth; pill.style.transition = ''; }
  pill.style.transform = `translateY(${y}px)`; pill.style.height = h + 'px'; pill.style.opacity = 1; FX.pillY = y;
}
// staggered entrance for the page that just opened
function playEnter() {
  const m = document.getElementById('main'), b = document.body;
  const tag = (sel, max) => m.querySelectorAll(sel).forEach((el, i) => { if (i < max) el.style.setProperty('--i', i); });
  tag('.stats > .stat', 12); tag('.lanes > .lane', 6); tag('.page > .card, .see > .card, .split > .col', 10); tag('.li', 16); tag('.lr', 24); tag('.mrow', 24); tag('.funnel > .fs', 8); tag('.kr', 14);
  b.classList.remove('nav-enter'); void b.offsetWidth; b.classList.add('nav-enter');
  countUp(m); clearTimeout(FX.t); FX.t = setTimeout(() => b.classList.remove('nav-enter'), 1500);
}
function setTheme(t) { document.documentElement.dataset.theme = t; lset('gt-crm-theme', t); }

// ---------- top-bar search ----------
let GSEL = 0;
const recentAccounts = () => (ls('gt-crm-recent', '') || '').split(',').filter(Boolean).map(ACC).filter(a => a && canViewAccount(a)).slice(0, 5);
function pushRecent(id) { const l = (ls('gt-crm-recent', '') || '').split(',').filter(x => x && x !== id); l.unshift(id); lset('gt-crm-recent', l.slice(0, 10).join(',')); }
function gsearch() {
  const inp = document.getElementById('gq'), box = document.getElementById('gres'); if (!inp) return;
  const q = inp.value.trim().toLowerCase(), line = (a, i) => { const x = SX(a.id); return `<a class="gr${i === GSEL ? ' on' : ''}" href="${href('c', a.id)}"><span class="gn">${esc(nm(a))}</span><span class="gm">${esc(disp(a.owner) || 'Unassigned')}${x ? ' · ' + esc(a.id) + ' · ' + inr(x.rev) : ' · new company'}</span></a>`; };
  if (!q) { const rec = recentAccounts(); if (!rec.length) { box.classList.remove('on'); box.innerHTML = ''; return; } GSEL = Math.min(GSEL, rec.length - 1); box.innerHTML = `<div class="ghead">Recently viewed</div>` + rec.map(line).join(''); box.classList.add('on'); return; }
  const pool = isTeam() ? DB.accounts : DB.accounts.filter(canViewAccount);
  const hits = pool.filter(a => a.name.toLowerCase().includes(q) || a.id.includes(q)).sort((p, r) => (r.name.toLowerCase().startsWith(q) - p.name.toLowerCase().startsWith(q)) || rev(r) - rev(p)).slice(0, 8);
  GSEL = Math.min(GSEL, Math.max(hits.length - 1, 0));
  box.innerHTML = hits.length ? hits.map(line).join('') : '<div class="gnone">No company matches</div>'; box.classList.add('on');
}
function gclose() { const i = document.getElementById('gq'), b = document.getElementById('gres'); if (i) { i.value = ''; i.blur(); } if (b) { b.innerHTML = ''; b.classList.remove('on'); } GSEL = 0; }

// ---------- events ----------
function closeDialogs() { UI.lossOpen = false; UI.giveOpen = false; UI.closeTaskId = ''; }
function wire() {
  window.addEventListener('hashchange', () => {
    FX.nav = true; readHash(); OPEN = null; UI.edit = {}; UI.drawer = null; UI.selectedCustomer = ''; UI.newAssessmentForm = false; UI.failureForm = ''; closeDialogs();
    UI.meetingForm = NAV.page === 'acct' && NAV.acc === UI.bookOnNavigate; UI.bookOnNavigate = ''; UI.show = 25; UI.addAcct = false;
    if (mobile()) setRail(true, false); else if (UI.railPeek) peek(false);
    render(); scrollTo(0, 0); if (UI.meetingForm) { const d = document.getElementById('meeting-date'); if (d) d.focus(); }
  });
  document.addEventListener('click', onClick);
  document.addEventListener('input', onInput);
  document.addEventListener('change', onChange);
  document.addEventListener('keydown', onKey);
  document.addEventListener('pointermove', e => { const el = e.target.closest && e.target.closest('.stat,.lane,.panel,.chart,.fs,.explain,.dialog'); if (!el) return; const r = el.getBoundingClientRect(); el.style.setProperty('--mx', (e.clientX - r.left) + 'px'); el.style.setProperty('--my', (e.clientY - r.top) + 'px'); }, { passive: true });
  document.addEventListener('focusin', ev => { if (ev.target.id === 'gq') { GSEL = 0; gsearch(); } });
  // sliding sidebar: edge hover to peek, swipe on touch screens
  document.getElementById('peek').addEventListener('mouseenter', () => peek(true));
  document.getElementById('rail').addEventListener('mouseleave', () => { if (UI.railPeek) peek(false); });
  document.addEventListener('mousemove', e => { if (UI.railPeek && e.clientX > document.getElementById('rail').offsetWidth + 24) peek(false); }, { passive: true });
  let tx = null, ty = null, fromRail = false;
  document.addEventListener('touchstart', e => { const t = e.touches[0]; tx = t.clientX; ty = t.clientY; fromRail = !!e.target.closest('#rail'); }, { passive: true });
  document.addEventListener('touchend', e => { if (tx == null) return; const t = e.changedTouches[0], dx = t.clientX - tx, dy = Math.abs(t.clientY - ty);
    if (dy < 60) { if (UI.railClosed && tx < 28 && dx > 60) setRail(false, false); else if (!UI.railClosed && fromRail && dx < -60) setRail(true, false); } tx = null; }, { passive: true });
  window.addEventListener('resize', () => { if (mobile() && !UI.railClosed && !document.body.classList.contains('rail-touched')) setRail(true, false); });
}
function onClick(ev) {
  if (onAuthClick(ev) || onUsersClick(ev)) return;
  const t = ev.target, $ = s => t.closest(s);
  if ($('#gres .gr')) { setTimeout(gclose, 0); return; }
  if (!$('.gs')) { const b = document.getElementById('gres'); if (b) b.classList.remove('on'); }
  if ($('.info')) { ev.preventDefault(); ev.stopPropagation(); return; }
  if (t.classList.contains('ph-lb')) { t.remove(); return; }
  if ($('#theme')) return setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  // sidebar
  if ($('#hamb')) { document.body.classList.add('rail-touched'); return setRail(!UI.railClosed); }
  if ($('[data-rail]')) { if (UI.railPeek) return setRail(false); return setRail(true); }
  if ($('#scrim')) return setRail(true, false);
  if ($('.rail a.st') && mobile()) setRail(true, false);
  // dropdowns
  const o = $('.dd-o');
  if (o) { const r = REG[o.dataset.for]; if (!r) return; const v = r.op[+o.dataset.i][0]; pinEdit(o);
    if (r.multi) { const arr = [...(ent(r.e)[r.k] || [])], i = arr.findIndex(y => same(y, v)); i >= 0 ? arr.splice(i, 1) : arr.push(v); setVal(r.e, r.k, arr); if (r.k === 'applications' && arr.length && NEED() && !arr.includes(NEED().application)) { NEED().application = arr[0]; save(); } }
    else { setVal(r.e, r.k, v); OPEN = null; }
    return render(); }
  if ($('.dd-q')) return;
  const b = $('.dd-btn'); if (b) { OPEN = OPEN === b.dataset.dd ? null : b.dataset.dd; return render(); }
  if (OPEN && !$('.dd')) { OPEN = null; render(); }
  // selection, dialogs, sharing
  const pick = $('[data-select-customer]'); if (pick) { ev.stopPropagation(); const id = pick.dataset.selectCustomer; UI.selectedCustomer = UI.selectedCustomerPage === NAV.page && UI.selectedCustomer === id ? '' : id; UI.selectedCustomerPage = NAV.page; return render(); }
  if ($('[data-clear-customer]')) { UI.selectedCustomer = ''; return render(); }
  const ml = $('[data-mark-lost]'); if (ml) { UI.lossCompany = ml.dataset.markLost; UI.lossAssessment = ''; UI.lossOpen = true; return render(); }
  if ($('[data-loss-cancel]')) { UI.lossOpen = false; return render(); }
  if ($('[data-loss-save]')) { const v = id => (document.getElementById(id) || {}).value || '', company = v('loss-company'), scope = v('loss-scope'), date = v('loss-date'), reason = v('loss-reason').trim();
    if (!company || !scope || !date || date > today() || !reason) return toast('Choose the scope, date and reason');
    if (!markLost(company, scope, date, reason)) return toast('This company or assessment cannot be marked lost');
    UI.lossOpen = false; UI.selectedCustomer = ''; UI.repeatPopClosed[VIEWER] = true; toast(scope === 'company' ? 'Company marked lost' : 'Assessment marked lost'); return render(); }
  const ga = $('[data-give-access]'); if (ga) { UI.giveCompany = ga.dataset.giveAccess; UI.giveOpen = true; return render(); }
  if ($('[data-give-cancel]')) { UI.giveOpen = false; return render(); }
  if ($('[data-give-save]')) { const v = id => (document.getElementById(id) || {}).value || '', id2 = v('give-company'), to = v('give-to'), until = v('give-until');
    if (!to || !until || until <= today()) return toast('Pick an executive and a future end date');
    if (!giveAccess(id2, to, until)) return toast('Cannot share this account');
    UI.giveOpen = false; toast('Access given to ' + to + ' until ' + dd(until)); return render(); }
  const rv = $('[data-revoke-share]'); if (rv) { if (!revokeAccess(rv.dataset.revokeShare)) return toast('Cannot revoke this share'); toast('Share revoked'); return render(); }
  if ($('[data-repeat-review]')) { UI.repeatPopClosed[VIEWER] = true; Object.assign(TUI, { st: 'open', type: 'norepeat', grp: '', q: '' }); UI.show = 25; return go('#/tasks'); }
  if ($('[data-repeat-dismiss]')) { UI.repeatPopClosed[VIEWER] = true; return render(); }
  const orp = $('[data-open-repeat]'); if (orp) { UI.repeatPopClosed[VIEWER] = true; return go(href('c', orp.dataset.openRepeat, '8')); }
  // tasks
  const tl = $('[data-task-loss]'); if (tl) { ev.stopPropagation(); const x = TK(tl.dataset.taskLoss); if (x && x.status === 'open') { UI.lossCompany = x.account; UI.lossAssessment = x.assessmentId || ''; UI.lossOpen = true; render(); } return; }
  const ca = $('[data-task-close-any]'); if (ca) { ev.stopPropagation(); const x = TK(ca.dataset.taskCloseAny); if (x && x.status === 'open') { UI.closeTaskId = x.id; render(); } return; }
  if ($('[data-task-close-cancel]')) { UI.closeTaskId = ''; return render(); }
  if ($('[data-task-close-save]')) { const reason = ((document.getElementById('task-close-reason') || {}).value || '').trim(); if (!reason) return toast('Enter a reason to close this task');
    if (!closeTaskWithReason(TK(UI.closeTaskId), reason)) return toast('This task cannot be closed'); UI.closeTaskId = ''; toast('Task closed with reason'); return render(); }
  const tb = $('[data-task-book]'); if (tb) { ev.stopPropagation(); const a = ACC(tb.dataset.taskBook); if (!a || !canViewAccount(a)) return; UI.bookOnNavigate = a.id; UI.open['meetings-' + a.id] = true; if (NAV.page === 'acct' && NAV.acc === a.id) { UI.meetingForm = true; return render(); } return go(href('c', a.id)); }
  const sm = $('[data-start-meeting]'); if (sm) { ev.stopPropagation(); const m = DB.meetings.find(z => z.id === sm.dataset.startMeeting); if (!m || m.status !== 'Booked' || (ACC(m.account) || {}).owner !== VIEWER) return; Object.assign(m, { status: 'Started', startedAt: nowISO() }); const task = tasks().find(z => z.meetingId === m.id); save(); toast('Meeting started'); return task ? go(href('tasks', task.id)) : render(); }
  const fm = $('[data-finish-meeting]'); if (fm) { const m = DB.meetings.find(z => z.id === fm.dataset.finishMeeting); if (!m) return; const res = (document.getElementById('meeting-result') || {}).value || 'Held', out = (document.getElementById('meeting-outcome') || {}).value || '';
    if (res === 'Held' && !out) return toast('Pick the outcome');
    Object.assign(m, { status: res === 'Held' ? 'Held' : res, result: res, outcome: out, endedAt: nowISO(), summary: ((document.getElementById('meeting-summary') || {}).value || m.summary || '').trim(), transcript: ((document.getElementById('meeting-transcript') || {}).value || m.transcript || '').trim() });
    const a = ACC(m.account); if (res === 'Held') { if (a.kind === 'new') a.meetingHeld = 'Yes'; const p = DB.profiles.find(z => z.account === a.id); if (p && !p.on) { p.on = m.date; stampSave(p); } }
    if (out === 'New requirement' || out === 'Sample or quote asked') { a.nextStep = 'Punch in the need'; a.nextOn = addDays(today(), 3); }
    save(); toast('Meeting saved'); celebrate(ev.clientX, ev.clientY); return render(); }
  const mr = $('[data-meeting-record]'); if (mr) { ev.stopPropagation(); return mr.dataset.meetingRecord === 'stop' ? stopRecording() : startRecording(mr.dataset.meetingId); }
  const md = $('[data-meeting-demo]'); if (md) { const m = DB.meetings.find(z => z.id === md.dataset.meetingDemo); if (!m || m.status !== 'Started') return; m.transcript = demoTranscript(m); m.transcriptSource = 'Demo transcript'; save(); toast('Demo transcript added'); return render(); }
  const ms = $('[data-meeting-summarise]'); if (ms) { const m = DB.meetings.find(z => z.id === ms.dataset.meetingSummarise); if (!m) return; m.transcript = ((document.getElementById('meeting-transcript') || {}).value || m.transcript || '').trim(); if (!m.transcript) return toast('Add or record a transcript first'); summariseAndFill(m, false); toast('Summary and pointers ready'); return render(); }
  const mai = $('[data-meeting-ai]'); if (mai) { const m = DB.meetings.find(z => z.id === mai.dataset.meetingAi); if (!m) return; m.transcript = ((document.getElementById('meeting-transcript') || {}).value || m.transcript || '').trim(); if (!m.transcript) return toast('Add or record a transcript first'); const n = summariseAndFill(m, true); toast(n ? `Filled ${n} answer${n === 1 ? '' : 's'} from the transcript` : 'No empty field the transcript clearly answers'); return render(); }
  const tst = $('[data-tst]'); if (tst) { TUI.st = tst.dataset.tst; UI.show = 25; return render(); }
  const tgp = $('[data-tgp]'); if (tgp) { TUI.grp = tgp.dataset.tgp; TUI.type = ''; UI.show = 25; return render(); }
  const tad = $('[data-tadd]'); if (tad) { TUI.add = tad.dataset.tadd === '1'; return render(); }
  if ($('[data-tsave]')) { const name = ((document.getElementById('ta-c') || {}).value || '').trim().toLowerCase(), a = mine().find(z => nm(z).toLowerCase() === name) || mine().find(z => nm(z).toLowerCase().includes(name) && name);
    if (!a) return toast('Pick a customer from the list'); const due2 = (document.getElementById('ta-d') || {}).value || addDays(today(), 2), ty = (document.getElementById('ta-t') || {}).value;
    const prev = CUR; CUR = a.id; ensure(); CUR = prev; DB.tasks.push(newTask(a.id, ty, due2, VIEWER)); TUI.add = false; save(); toast('Task added for ' + nm(a)); return render(); }
  const tc = $('[data-tclose]'); if (tc) { const x = TK(tc.dataset.tclose); if (closeTask(x, ((document.getElementById('tc-n') || {}).value || '').trim(), (document.getElementById('tc-d') || {}).value)) { celebrate(ev.clientX, ev.clientY); return x.spawned ? go(href('tasks', x.spawned)) : render(); } return; }
  const tro = $('[data-treopen]'); if (tro) { const x = TK(tro.dataset.treopen); if (x) { Object.assign(x, { status: 'open', closedAt: '', closedBy: '', note: '', closedMode: '' }); if (x.type === 'startmeeting') { const m = DB.meetings.find(z => z.id === x.meetingId); if (m && m.status === 'Cancelled') m.status = 'Booked'; } save(); toast('Task reopened'); } return render(); }
  const tk = $('[data-task]'); if (tk) return go(href('tasks', tk.dataset.task));
  const mtk = $('[data-meeting-task]'); if (mtk) return go(href('tasks', mtk.dataset.meetingTask));
  // AI demos, photos
  if ($('[data-ai-profile]')) return fillBusinessWithAIDemo();
  if ($('[data-ai-brief]')) { A().aiBriefDemo = true; save(); toast('Demo web-search brief loaded'); return render(); }
  const rm = $('[data-ph-rm]'); if (rm) { const [e, k, i] = rm.dataset.phRm.split('|'), arr = ent(e)[k]; if (Array.isArray(arr)) { arr.splice(+i, 1); stampSave(ent(e)); save(); } return render(); }
  const ph = $('[data-ph-open]'); if (ph) { const r2 = ph.closest('[data-ph-arr]'); if (r2) { const [e, k] = r2.dataset.phArr.split('|'), p = (ent(e)[k] || [])[+ph.dataset.phOpen]; if (p) { const lb = document.createElement('div'); lb.className = 'ph-lb'; lb.innerHTML = `<img src="${esc(p.dataUrl)}" alt="${esc(p.name || '')}">`; document.body.appendChild(lb); } } return; }
  // navigation inside pages
  if ($('[data-close]')) { UI.drawer = null; return render(); }
  const os = $('[data-open-step]'); if (os) { const a = ACC(os.dataset.openStep); if (a && os.dataset.need) { a.activeNeedId = os.dataset.need; save(); } return go(href('c', os.dataset.openStep, os.dataset.step || '1')); }
  const op = $('[data-open]'); if (op) return go(href('c', op.dataset.open));
  const fo = $('[data-flt-open]'); if (fo) { UI.filter = fo.dataset.fltOpen; UI.open.allcust = true; render(); const c = document.querySelector('[data-tog="allcust"]'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  const gs2 = $('[data-goseg]'); if (gs2) { UI.seg = gs2.dataset.goseg; UI.q = ''; return go('#/customers'); }
  const fl = $('[data-flt]'); if (fl) { UI.filter = fl.dataset.flt; UI.show = 25; return render(); }
  const hv = $('[data-history-view]'); if (hv) { UI.historyView = hv.dataset.historyView; UI.histAcc = CUR; return render(); }
  const ah = $('[data-open-assessment-history]'); if (ah) { UI.historyView = 'assessment'; UI.histAcc = ah.dataset.openAssessmentHistory; return go(href('c', ah.dataset.openAssessmentHistory, '1')); }
  const rsg = $('[data-rseg]'); if (rsg) { UI.rseg = rsg.dataset.rseg; UI.show = 25; return render(); }
  if ($('[data-affall]')) { UI.affAll = !UI.affAll; return render(); }
  const va = $('[data-viewas]'); if (va) { VIEWER = va.dataset.viewas; lset('gt-crm-viewer', VIEWER); return go('#/pipeline'); }
  const sg = $('[data-stg]'); if (sg) { UI.stg = UI.stg === sg.dataset.stg ? '' : sg.dataset.stg; return render(); }
  const af = $('[data-asf]'); if (af) { UI.asf = af.dataset.asf; UI.show = 25; return render(); }
  const se = $('[data-seg]'); if (se) { UI.seg = se.dataset.seg; UI.q = ''; UI.show = 25; return render(); }
  const sc = $('[data-scope]'); if (sc) { UI.scope = sc.dataset.scope; UI.seg = 'all'; UI.q = ''; UI.show = 25; return render(); }
  const sk = $('[data-sales-kind]'); if (sk) { UI.salesKind = sk.dataset.salesKind; if (UI.salesKind === 'custom') { UI.salesFrom ||= RECENT().from; UI.salesTo ||= SAPTO(); } return render(); }
  if ($('[data-sales-apply]')) { const f = (document.getElementById('sales-from') || {}).value, g = (document.getElementById('sales-to') || {}).value; if (!f || !g || f > g) return toast('Pick a valid From–To range'); UI.salesFrom = f; UI.salesTo = g; return render(); }
  if ($('[data-more]')) { UI.show += 25; return render(); }
  const pr = $('[data-prop]'); if (pr) { const n = NEED(), k = pr.dataset.prop; n.products = n.products.includes(k) ? n.products.filter(z => z !== k) : [...n.products, k]; stampSave(n); save(); return render(); }
  const dr = $('[data-drawer]'); if (dr) { UI.drawer = dr.dataset.drawer; return render(); }
  const tg = $('[data-tog]'); if (tg) { const id = tg.dataset.tog; UI.open[id] = !isOpen(id, !!document.querySelector(`.card.open > [data-tog="${CSS.escape(id)}"], .lr.on[data-tog="${CSS.escape(id)}"]`)); UI.justOpened = UI.open[id] ? id : ''; return render(); }
  const ed = $('[data-edit]'); if (ed) { UI.edit[ed.dataset.edit] = !ed.closest('.grp').classList.contains('ed'); return render(); }
  const th = $('[data-th]'); if (th) { const v = document.getElementById('th-t').value.trim(); if (!v) return; const e = ent(th.dataset.th); e.thread = (e.thread || []).concat({ who: document.getElementById('th-w').value, on: today(), text: v }); e.updatedAt = nowISO(); save(); return render(); }
  // new accounts
  const aa = $('[data-add-acct]'); if (aa) { UI.addAcct = aa.dataset.addAcct === '1'; return render(); }
  if ($('[data-add-acct-save]')) { const v = id => ((document.getElementById(id) || {}).value || '').trim(), name = v('na-name'); if (!name) return toast('Enter the company name');
    const id = 'NEW-' + Date.now().toString(36).toUpperCase(); DB.accounts.push({ id, kind: 'new', name, industry: [v('na-ind'), v('na-city')].filter(Boolean).join(' · '), city: v('na-city'), owner: 'Unassigned', createdAt: nowISO(), createdBy: VIEWER }); UI.addAcct = false; save(); toast('Company added'); celebrate(ev.clientX, ev.clientY); return go(href('c', id, '0')); }
  // customer page buttons
  if (t.id === 'send-management') { const f = by('feasibility'), o2 = by('offers'); if (!f.feasible || o2.managementRequestedAt) return; o2.managementRequestedAt = nowISO(); o2.managementRequestedBy = VIEWER; o2.thread = (o2.thread || []).concat({ who: 'Marketing', on: today(), text: 'Offer sent to Management for price and terms.' }); stampSave(o2); save(); toast('Sent to the Management queue'); return render(); }
  if (t.id === 'punch') { const n = NEED(); if (!n.application || !(n.products.length || n.newProduct)) return toast('Choose the application and a product in 2a-2 first'); Object.assign(n, { punchedOn: today(), punchedAt: nowISO(), punchedBy: VIEWER }); UI.edit.n1 = false; save(); toast('Need punched in'); celebrate(ev.clientX, ev.clientY); return render(); }
  if (t.id === 'book-meeting') { UI.meetingForm = true; UI.open['meetings-' + CUR] = true; render(); const d = document.getElementById('meeting-date'); if (d) d.focus(); return; }
  if (t.id === 'meeting-voice') return listenForMeeting();
  if (t.id === 'meeting-parse') { const s = (document.getElementById('meeting-say') || {}).value || ''; if (!s.trim()) return toast('Type what you would say first'); fillMeetingFromSpeech(s); return toast('Form filled from the text'); }
  if ($('[data-meeting-cancel]')) { if (MEETING_RECOG) MEETING_RECOG.stop(); UI.meetingForm = false; return render(); }
  if ($('[data-meeting-save]')) { const v = id => ((document.getElementById(id) || {}).value || '').trim(), date = v('meeting-date'), time = v('meeting-time'), aid = v('meeting-assessment');
    if (!date || !time) { toast('Choose the meeting date and time'); const f = document.getElementById(!date ? 'meeting-date' : 'meeting-time'); if (f) f.focus(); return; }
    if (Date.parse(date + 'T' + time + ':00+05:30') < Date.now()) return toast('Choose a future meeting time');
    DB.meetings.push({ id: uid('M-'), account: CUR, date, time, duration: Number(v('meeting-duration')), initiatedBy: v('meeting-initiated'), nextStep: v('meeting-next'), where: v('meeting-where'), location: v('meeting-location'), mapsUrl: v('meeting-map'), customerPeople: v('meeting-customer'), ourTeam: v('meeting-team'), assessmentId: aid, note: v('meeting-say'), status: 'Booked', bookedAt: nowISO(), bookedBy: VIEWER });
    if (A().kind === 'new' && !A().meetingOn) A().meetingOn = date; if (v('meeting-customer') && !A().reached) A().reached = v('meeting-customer');
    if (MEETING_RECOG) MEETING_RECOG.stop(); UI.meetingForm = false; UI.open['meetings-' + CUR] = true; save(); toast('Meeting booked · a Start meeting task was added'); return render(); }
  if (t.id === 'new-assessment') { UI.newAssessmentForm = true; UI.open['assessments-' + CUR] = true; render(); const f = document.getElementById('assessment-product'); if (f) f.focus(); return; }
  const cf = $('[data-cross-fail]'); if (cf) { UI.failureForm = cf.dataset.crossFail; UI.open['assessments-' + CUR] = true; return render(); }
  if ($('[data-cross-fail-cancel]')) { UI.failureForm = ''; return render(); }
  const cfs = $('[data-cross-fail-save]'); if (cfs) { const c = DB.assessments.find(z => z.id === cfs.dataset.crossFailSave && z.account === CUR), date = (document.getElementById('cross-failed-on') || {}).value, reason = ((document.getElementById('cross-failed-reason') || {}).value || '').trim();
    if (!c || crossSellFailure(c)) return; if (!date || date > today() || !reason) return toast('Enter the failure date and reason');
    Object.assign(c, { kind: 'crosssell', crossSellFailedOn: date, crossSellFailureReason: reason, failedBy: VIEWER, failedAt: nowISO() }); UI.failureForm = ''; save(); toast('Revisit set for ' + dd(addYears(date, POLICY.revisitYears))); return render(); }
  const ao = $('[data-assessment-open]'); if (ao) { const n = DB.needs.find(z => z.id === ao.dataset.assessmentOpen && z.account === CUR); if (!n) return; A().activeNeedId = n.id; UI.newAssessmentForm = false; UI.edit = {}; save(); return go(href('c', CUR, n.punchedOn ? '3' : '2a-2')); }
  if ($('[data-assessment-create]')) { const v = id => ((document.getElementById(id) || {}).value || '').trim(), p = v('assessment-product'), s = v('assessment-segment');
    if (!p || !s) { toast('Enter the application/product and segment'); const f = document.getElementById(!p ? 'assessment-product' : 'assessment-segment'); if (f) f.focus(); return; }
    const n = startAssessment(p, s, v('assessment-spec')); UI.newAssessmentForm = false; UI.edit = {}; toast('Opened ' + n.assessmentId); return go(href('c', CUR, '2a-1')); }
  if ($('[data-assessment-cancel]')) { UI.newAssessmentForm = false; return render(); }
  if (t.id === 'feedback-submit') { const c = DB.assessments.find(z => z.id === NAV.assessment), v = (document.getElementById('feedback-text') || {}).value.trim(); if (!c || !v) return toast('Enter feedback first');
    const old = DB.feedbackResponses.find(z => z.assessmentId === c.id); if (old) Object.assign(old, { text: v, at: nowISO() }); else DB.feedbackResponses.push({ assessmentId: c.id, account: c.account, text: v, at: nowISO() });
    const u = DB.followups.find(z => z.need === c.need); if (u && !u.feedback) { u.feedback = 'Customer form: ' + v; stampSave(u); } save(); toast('Feedback saved'); celebrate(ev.clientX, ev.clientY); return render(); }
  if (t.id === 'newprod') { NEED().newProduct = { family: null, form: '', pack: '', attributes: [], note: '', proposedAt: nowISO(), proposedBy: VIEWER }; UI.edit.np = true; save(); return render(); }
  if (t.id === 'dropnp') { NEED().newProduct = null; save(); toast('New product removed'); return render(); }
  if (t.id === 'lock') { const s = by('samples'); s.locked = !s.locked; save(); return render(); }
  if (t.id === 'manual-po') { const d = by('orders'); d.manual = true; UI.edit.o1 = true; UI.edit.o3 = true; save(); return render(); }
  if (t.id === 'dl' || t.id === 'dl2') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ meta: J.meta, crm: DB }, null, 1)], { type: 'application/json' })); a.download = 'crm-records.json'; a.click(); }
}
function onInput(ev) {
  const t = ev.target;
  if (t.id === 'gq') { GSEL = 0; return gsearch(); }
  if (t.classList.contains('dd-q')) { const q = t.value.toLowerCase(); t.parentElement.querySelectorAll('.dd-o').forEach(o => { o.style.display = o.textContent.toLowerCase().includes(q) ? '' : 'none'; }); return; }
  if (t.id === 'q') { UI.q = t.value; UI.show = 25; UI.focusQ = true; return render(); }
  if (t.id === 'tq') { TUI.q = t.value; UI.show = 25; TUI.focus = true; return render(); }
  if (t.id === 'meeting-transcript' || t.id === 'meeting-summary') { const x = TK(NAV.task), m = x && DB.meetings.find(z => z.id === x.meetingId); if (m) { m[t.id === 'meeting-transcript' ? 'transcript' : 'summary'] = t.value; save(); } return; }
  if (t.dataset.e) { pinEdit(t); setVal(t.dataset.e, t.dataset.k, t.type === 'number' ? (t.value === '' ? null : Number(t.value)) : t.value); }
}
// keep a group in edit mode while the user is filling it, even if its "start in edit" condition flips
function pinEdit(el) { const g = el.closest('.grp'), b = g && g.querySelector(':scope > .gh [data-edit]'); if (b) UI.edit[b.dataset.edit] = true; }
function onChange(ev) {
  if (onUsersChange(ev)) return;
  const t = ev.target;
  if (t.id === 'ownf') { UI.owner = t.value; UI.show = 25; return render(); }
  if (t.id === 'catf') { UI.cat = t.value; UI.show = 25; return render(); }
  if (t.id === 'ttype') { TUI.type = t.value; UI.show = 25; return render(); }
  if (t.id === 'tsort') { TUI.sort = t.value; return render(); }
  if (t.id === 'viewer') { FX.nav = true; VIEWER = t.value; lset('gt-crm-viewer', VIEWER); UI.show = 25; UI.owner = ''; UI.seg = 'all'; UI.selectedCustomer = ''; return VIEWER === MGMT ? go('#/management') : VIEWER === PLANT ? go('#/plant') : render(); }
  if (t.dataset.tdue) { const x = TK(t.dataset.tdue); if (x && t.value) { x.due = t.value; const a = ACC(x.account); if (a.nextStep === TTB[x.type].t) a.nextOn = t.value; save(); toast('Deadline moved to ' + dd(t.value)); render(); } return; }
  if (t.dataset.meetingUpload) return uploadAudio(t.dataset.meetingUpload, t.files && t.files[0]);
  if (t.dataset.phAdd) {
    const [e, k, mk] = t.dataset.phAdd.split('|'), maxKb = +mk || 800, f = t.files && t.files[0]; if (!f) return;
    if (!/^image\//.test(f.type)) { toast('Not an image'); t.value = ''; return; }
    if (f.size > maxKb * 1024) { toast(`Image is ${(f.size / 1024).toFixed(0)} KB; keep it under ${maxKb} KB`); t.value = ''; return; }
    const fr = new FileReader();
    fr.onload = () => { const arr = Array.isArray(ent(e)[k]) ? ent(e)[k] : []; arr.push({ id: uid('ph-'), name: f.name, mime: f.type, sizeKb: Math.round(f.size / 1024), dataUrl: fr.result, addedAt: nowISO(), addedBy: VIEWER }); ent(e)[k] = arr; stampSave(ent(e)); save(); render(); };
    fr.onerror = () => toast('Could not read that image'); fr.readAsDataURL(f); return;
  }
  if (t.dataset.rr || (t.dataset.e && (t.type === 'date' || t.type === 'number'))) render();
}
function onKey(ev) {
  const t = ev.target, typing = /INPUT|TEXTAREA|SELECT/.test(t.tagName);
  if (ev.key === 'Escape') {
    const mm = document.getElementById('me-menu'); if (mm && !mm.hidden) { mm.hidden = true; return; }
    if (document.querySelector('#auth-layer .auth-ov')) { document.getElementById('auth-layer').innerHTML = ''; return; }
    const lb = document.querySelector('.ph-lb'); if (lb) { lb.remove(); return; }
    if (t.id === 'gq') return gclose();
    if (UI.drawer || OPEN || UI.lossOpen || UI.giveOpen || UI.closeTaskId) { UI.drawer = null; OPEN = null; closeDialogs(); return render(); }
    if (mobile() && !UI.railClosed) return setRail(true, false);
    if (UI.railPeek) return peek(false);
    return;
  }
  if (!typing && ev.key === '/') { ev.preventDefault(); const g = document.getElementById('gq'); if (g) g.focus(); return; }
  if (!typing && ev.key === '[' && !ev.metaKey && !ev.ctrlKey) { ev.preventDefault(); return setRail(!UI.railClosed); }
  if (t.id === 'gq') {
    const rows = [...document.querySelectorAll('#gres .gr')];
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); if (!rows.length) return; GSEL = (GSEL + (ev.key === 'ArrowDown' ? 1 : rows.length - 1)) % rows.length; gsearch(); }
    else if (ev.key === 'Enter' && rows[GSEL]) { ev.preventDefault(); const h = rows[GSEL].getAttribute('href'); gclose(); go(h); }
  }
  if (t.id === 'th-t' && ev.key === 'Enter') { ev.preventDefault(); const b = document.querySelector('[data-th]'); if (b) b.click(); }
}

// ---------- boot ----------
function bootMsg(html) { document.getElementById('main').innerHTML = `<div class="boot"><span class="boot-hex"></span>${html}</div>`; }
async function boot() {
  try { localStorage.removeItem('gt-crm-db-v1'); } catch (e) { }   // records used to live in the browser
  let me;
  try { me = (await API.get('/api/me')).user; } catch (e) { return bootMsg(`Can’t reach the server. <button class="lk" onclick="location.reload()">Try again</button>`); }
  if (!me) return AUTH.showLogin();
  if (me.mustChange) return AUTH.showSetPassword(me);
  USER = me;
  try { await start(); } catch (e) { console.error(e); if (e.status === 401) return AUTH.showLogin(); bootMsg(`Couldn’t load the CRM: ${esc(e.message)}. <button class="lk" onclick="location.reload()">Try again</button>`); }
}
async function start() {
  document.body.classList.add('signed-in'); meButton(); bootMsg('Loading your customers…');
  const [data, recs] = await Promise.all([API.get('/api/data'), API.get('/api/records')]);
  J = window.CRM_DATA = data; prep();
  if (!recs.rows.length) {
    if (USER.role !== 'head') return bootMsg('The CRM isn’t set up yet. The Sales Head needs to sign in once first.');
    SYNC.paused = true; bootMsg('Setting up the CRM for the first time…');
    seedDemo(); SYNC.load(await API.post('/api/seed', { rows: SYNC.rowsOf() })); SYNC.paused = false;
  } else SYNC.load(recs);
  migrate();
  const want = ls('gt-crm-viewer', '');
  VIEWER = USER.role === 'head' ? (L.executives.includes(want) || [TEAM_HEAD, MGMT, PLANT].includes(want) ? want : TEAM_HEAD) : USER.viewer;
  ADMIN = ADMIN && USER.role === 'head';
  if (mobile()) UI.railClosed = true;
  document.getElementById('brand-sub').textContent = `cross-selling CRM · ${J.meta.company}`;
  if (ADMIN) document.getElementById('dl').hidden = false;
  readHash(); wire(); setRail(UI.railClosed, false); render(); askWire(); SYNC.start(); SYNC.touch();
}
document.addEventListener('DOMContentLoaded', boot);
