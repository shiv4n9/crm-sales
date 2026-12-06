// Core: globals, formatting, storage and the small UI components every page uses.
'use strict';
let J, DB, L, PF, PRODS, VIEWER;
const KEY = 'gt-crm-db-v1';
const TEAM_HEAD = 'Sales Head', MGMT = 'Management', PLANT = 'Plant';
const ADMIN = (() => { try { return new URLSearchParams(location.search).get('as') === 'admin'; } catch (e) { return false; } })();

// ---------- formatting ----------
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (v, d = 0) => (Number(v) || 0).toLocaleString('en-IN', { maximumFractionDigits: d });
const rs = v => (v < 0 ? '−' : '') + '₹ ' + Math.round(Math.abs(Number(v) || 0)).toLocaleString('en-IN');
const rs2 = v => '₹ ' + (Number(v) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
function inr(v) {
  v = Number(v) || 0; const a = Math.abs(v), s = v < 0 ? '−' : '';
  if (a >= 1e7) return s + '₹ ' + (a / 1e7).toLocaleString('en-IN', { maximumFractionDigits: 2 }) + ' Cr';
  if (a >= 1e5) return s + '₹ ' + (a / 1e5).toLocaleString('en-IN', { maximumFractionDigits: 1 }) + ' L';
  return s + '₹ ' + Math.round(a).toLocaleString('en-IN');
}
const inrShort = v => { const a = Math.abs(Number(v) || 0); return a >= 1e7 ? (a / 1e7).toFixed(1) + 'Cr' : a >= 1e5 ? (a / 1e5).toFixed(a >= 1e6 ? 0 : 1) + 'L' : a >= 1e3 ? Math.round(a / 1e3) + 'k' : String(Math.round(a)); };
const UNIT = { KG: 'kg', L: 'L', LTR: 'L', EA: 'ea', ST: 'pcs' };
const qty = (v, u) => nf(v, 2) + ' ' + (UNIT[u] || (u || '').toLowerCase() || 'units');
const pctS = (a, b) => a ? ((b >= a ? '+' : '−') + Math.abs(Math.round((b / a - 1) * 100)) + '%') : (b ? 'new' : '—');
const dd = iso => iso ? iso.slice(8, 10) + '.' + iso.slice(5, 7) + '.' + iso.slice(0, 4) : '—';
const mmyy = iso => iso ? iso.slice(5, 7) + '.' + iso.slice(0, 4) : '';
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const mlab = m => MON[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4);
const pad2 = n => String(n).padStart(2, '0');
const isoOf = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const today = () => isoOf(new Date());
const nowISO = () => new Date().toISOString();
function addDays(iso, n) { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return isoOf(d); }
function addYears(iso, y) { const [Y, M, D] = iso.split('-').map(Number), last = new Date(Y + y, M, 0).getDate(); return `${Y + y}-${pad2(M)}-${pad2(Math.min(D, last))}`; }
const daysBetween = (a, b) => (!a || !b) ? 0 : Math.round((Date.parse(b + 'T00:00:00') - Date.parse(a + 'T00:00:00')) / 864e5);
const daysTo = iso => daysBetween(today(), iso);
function when(iso, who) {
  if (!iso) return ''; const d = new Date(iso);
  const day = isoOf(d).split('-').reverse().join('.');
  const t = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  return `${day} · ${t}${who ? ' · ' + esc(disp(who)) : ''}`;
}
const titleCase = s => String(s || '').toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
const initials = w => String(w || '').replace(/\(.*?\)/g, '').replace(/[^A-Za-z ]/g, ' ').trim().split(/\s+/)
  .filter(x => !/^(pvt|ltd|limited|private|the|and|of|m|co|llp|india)$/i.test(x)).map(x => x[0]).join('').slice(0, 2).toUpperCase() || '?';
const disp = e => e === TEAM_HEAD ? 'Sales Head' : (e || '');
const median = a => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// ---------- storage ----------
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) { toast('Browser storage is full'); } };
const ls = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch (e) { return d; } };
const lset = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } };
function toast(t) { const el = document.getElementById('toast'); if (!el) return; el.textContent = t; el.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.remove('on'), 2200); }
function stampSave(x) { if (!x || typeof x !== 'object') return; const t = nowISO(); if (!x.enteredAt) { x.enteredAt = t; x.enteredBy = VIEWER; } x.updatedAt = t; x.updatedBy = VIEWER; }

// ---------- categories (product families) ----------
let CATS = [], CATN = {}, ORDER = [];
const CATC = ['cb1', 'cb2', 'cb3', 'cb4', 'cb5', 'cb7', 'cb8', 'cb9', 'cb10', 'cb11', 'cb6'];
const catCls = c => CATC[ORDER.indexOf(c)] || 'cb6';
const tile = (c, sm) => `<span class="tile ${catCls(c)}${sm ? ' sm' : ''}" title="${esc(CATN[c] || c)}">${esc(c)}</span>`;
const itile = (name, i) => `<span class="tile ${['cb1', 'cb2', 'cb3', 'cb4', 'cb5'][Math.abs(i) % 5]}">${esc(initials(name))}</span>`;
const prodName = pk => (PRODS[pk] || {}).n || pk;
const prodCat = pk => (PRODS[pk] || {}).c || 'OT';
const prodUnit = pk => (PRODS[pk] || {}).u || '';
const pl = (pk) => `${esc(prodName(pk))} <span class="sub2">(${esc(CATN[prodCat(pk)] || '')})</span>`;

// ---------- UI state ----------
const UI = {
  open: {}, edit: {}, drawer: null, show: 25, filter: 'all', q: '', cat: '', owner: '', seg: '', scope: 'all',
  railClosed: ls('gt-crm-rail', '') === 'closed', railPeek: false,
  salesKind: 'all', salesFrom: '', salesTo: '', historyView: 'purchase',
  selectedCustomer: '', selectedCustomerPage: '', lossOpen: false, lossCompany: '', lossAssessment: '',
  giveOpen: false, giveCompany: '', closeTaskId: '', newAssessmentForm: false, failureForm: '', meetingForm: false, bookOnNavigate: '',
  repeatPopClosed: {}, rseg: 'late', affAll: false, stg: '', asf: 'all', addAcct: false,
};
const isOpen = (id, def) => UI.open[id] ?? def;
let OPEN = null, REG = {}, CURS = null, TGRPS = null, TASKV = false, TASKTYPE = '';

// ---------- (i) tooltips ----------
const nval = v => typeof v === 'function' ? v() : v;
function info(t) { t = nval(t); return t ? `<span class="info" tabindex="0" role="button" aria-label="What this means">i<span class="tip">${t}</span></span>` : ''; }

// ---------- icons ----------
const SI = {
  kg: '<path d="M4 8l8-4 8 4v8l-8 4-8-4z"/><path d="M4 8l8 4 8-4M12 12v8"/>', rev: '<path d="M7 5h10M7 10h10M7 5c6 0 6 9 0 9l8 6"/>', doc: '<path d="M6 3h9l4 4v14H6zM14 3v5h5"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  flag: '<path d="M5 21V4h11l-2 4 2 4H5"/>', check: '<circle cx="12" cy="12" r="8"/><path d="M8.5 12.5l2.5 2.5 4.5-5"/>', layers: '<path d="M12 4l9 5-9 5-9-5z"/><path d="M3 14l9 5 9-5"/>',
  flask: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3"/><path d="M7.5 15h9"/>', chart: '<path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/>',
  tool: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  pct: '<path d="M19 5L5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>', clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
  truck: '<path d="M3 6h11v10H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="17" r="1.8"/><circle cx="17" cy="17" r="1.8"/>',
};
const siFor = l => { l = String(l).toLowerCase(); return /overdue|late|wait|lead|days/.test(l) ? 'clock' : /margin|share/.test(l) ? 'pct' : /freight|deliver|ship/.test(l) ? 'truck' : /price|cost|revenue|value|₹|gap|space/.test(l) ? 'rev' : /qty|quantity|volume|moq|order|so/.test(l) ? 'kg' : /invoice|need|record/.test(l) ? 'doc' : /famil|categor|matrix|dropdown|product/.test(l) ? 'grid' : /status|trial|offer|progress|answer/.test(l) ? 'check' : /application|attribute/.test(l) ? 'layers' : /chemi|sample/.test(l) ? 'flask' : /equipment|machine|plant/.test(l) ? 'tool' : /stopped|never|single|one/.test(l) ? 'flag' : /customer|account|executive|buying|coverage|compan|assess/.test(l) ? 'user' : 'chart'; };
const sicon = l => `<span class="si"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${SI[siFor(l)]}</svg></span>`;
const IC = {
  task: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.5 12.5l2.5 2.5 4.5-5"/>', pipe: '<path d="M3 5h18M6 12h12M10 19h4"/>',
  cust: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.5 3.5-5.5 6.5-5.5s5.5 2 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20c-.6-2.6-2-4.4-4-5.1"/>',
  newc: '<circle cx="10" cy="8" r="3.5"/><path d="M3.5 20c1-3.5 3.5-5.5 6.5-5.5 1.6 0 3 .5 4.2 1.4M18 14v6M15 17h6"/>',
  rev: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  admin: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  mgmt: '<path d="M4 20V10l8-6 8 6v10"/><path d="M9 20v-6h6v6"/>', plant: '<path d="M3 21V10l6 4V10l6 4V6l6 4v11z"/>',
};
const icon = k => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${IC[k] || ''}</svg>`;

// ---------- building blocks ----------
const pill = (c, t) => `<span class="pill ${c}">${esc(t)}</span>`;
const row = (cells, o = {}) => `<div class="lr${o.cls ? ' ' + o.cls : ''}${o.on ? ' on' : ''}${o.click ? ' click' : ''}"${o.click ? ` ${o.click}` : ''}>${cells}</div>`;
const drawerBtn = (key, label = 'Details') => `<button class="lk" data-drawer="${esc(key)}">${label}</button>`;
const view = pairs => `<div class="vw">${pairs.map(([k, v]) => `<div class="vk">${k}</div><div class="vv">${v === '' || v == null ? '<span class="empty-v">Not entered</span>' : v}</div>`).join('')}</div>`;
const tbl = (head, rows, cls = '') => `<div class="tx"><table class="t ${cls}"><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr>${rows.join('')}</table></div>`;
function stats(items) {
  return `<div class="stats">${items.map(([l, v, s, c, click, nar]) => `<div class="stat${c ? ' ' + c : ''}${click ? ' click' : ''}"${click ? ` ${click}` : ''}><div class="sl">${sicon(l)}<span>${l}</span>${info(nar ?? NARR[l])}</div><div class="sv">${v}</div>${s ? `<div class="ss">${s}</div>` : ''}</div>`).join('')}</div>`;
}
function card(id, ttl, summary, body, def = false) {
  const o = isOpen(id, def);
  return `<div class="card${o ? ' open' : ''}${o && UI.justOpened === id ? ' just' : ''}"><button class="ch" data-tog="${esc(id)}"><span class="ct">${ttl}</span>${info(CNARR[id] || CNARR[String(id).split('-')[0]])}<span class="cs">${summary || ''}</span><span class="chev"></span></button>${o ? `<div class="cb">${body}</div>` : ''}</div>`;
}
function grp(id, ttl, vw, edit, o = {}) {
  if (TGRPS && !TGRPS.includes(id)) return '';
  const ed = !o.ro && (UI.edit[id] ?? (!!o.startEdit || TASKV));
  return `<div class="grp${ed ? ' ed' : ''}"><div class="gh"><span class="gt">${ttl}</span>${o.badge || ''}<span class="sp"></span>${o.ro ? '' : `<button class="lk" data-edit="${id}">${ed ? 'Done' : 'Edit'}</button>`}</div><div class="gb">${ed ? edit : vw}</div></div>`;
}
function enteredGrp(id, z) {
  return grp(id, 'Entered', z && z.enteredAt ? view([['Entered', when(z.enteredAt, z.enteredBy)], ...(z.updatedAt && z.updatedAt !== z.enteredAt ? [['Last changed', when(z.updatedAt, z.updatedBy)]] : [])])
    : '<div class="hint">Filled in by itself: the date, time and person are recorded when the first field on this step is saved.</div>', '', { ro: true });
}
// form fields bound to an entity key (see ent() in model.js)
const QTY_FIELDS = new Set(['volumeMonth', 'moq', 'monthlyQty', 'capacityMonth', 'qtySample', 'qty', 'repeatQty']);
const fromTag = (o, v) => o.from && v != null && v !== '' && same(v, o.from[1]) ? `<span class="from">↳ from ${esc(o.from[0])}</span>` : '';
const wrap = (label, el, o = {}, v) => `<div class="f"><label class="l">${label}${fromTag(o, v)}</label>${el}</div>`;
function txt(e, k, label, o = {}) {
  const v = ent(e)[k], t = o.type || 'text', ro = o.ro ? ' disabled' : '', ph = (v == null || v === '') ? ` placeholder="${esc(o.ph || 'Type here')}"` : '';
  const el = o.area ? `<textarea class="inp" rows="2" data-e="${e}" data-k="${k}"${ro}${ph}>${esc(v ?? '')}</textarea>`
    : `<input class="inp" type="${t}" data-e="${e}" data-k="${k}" value="${esc(v ?? '')}"${t === 'number' ? ' step="any"' : ''}${ro}${ph}${o.rr ? ' data-rr="1"' : ''}${o.max ? ` max="${o.max}"` : ''}>`;
  return wrap(label, el, o, v);
}
const norm = opts => opts.map(o => Array.isArray(o) ? o : [o, o]);
function dsel(e, k, label, opts, o = {}) {
  const id = e + '|' + k, op = norm(opts), v = ent(e)[k], cur = op.find(x => same(x[0], v)); REG[id] = { e, k, op, multi: false };
  return wrap(label, `<div class="dd"><button type="button" class="dd-btn${o.ro ? ' ro' : ''}${OPEN === id ? ' open' : ''}" data-dd="${esc(id)}"${o.ro ? ' disabled' : ''}><span class="cv">${cur ? esc(cur[1]) : v ? esc(v) : '<span class="phd">Pick</span>'}</span><span class="car"></span></button>${OPEN === id ? ddPanel(id) : ''}</div>`, o, v);
}
function msel(e, k, label, opts, o = {}) {
  const id = e + '|' + k, op = norm(opts), v = Array.isArray(ent(e)[k]) ? ent(e)[k] : []; REG[id] = { e, k, op, multi: true };
  const chips = op.filter(x => v.some(y => same(y, x[0]))).map(x => `<span class="dd-chip">${esc(x[1])}</span>`).join('');
  return wrap(label, `<div class="dd"><button type="button" class="dd-btn${OPEN === id ? ' open' : ''}" data-dd="${esc(id)}"><span class="cv">${chips || '<span class="phd">Pick one or more</span>'}</span><span class="car"></span></button>${OPEN === id ? ddPanel(id) : ''}</div>`, o, v);
}
function ddPanel(id) {
  const r = REG[id], v = ent(r.e)[r.k], on = x => r.multi ? (v || []).some(y => same(y, x)) : same(v, x);
  return `<div class="dd-panel">${r.op.length > 10 ? '<input class="dd-q" placeholder="Type to search">' : ''}${r.op.map((x, i) => `<div class="dd-o${on(x[0]) ? ' on' : ''}" data-i="${i}" data-for="${esc(id)}">${r.multi ? `<input type="checkbox" tabindex="-1"${on(x[0]) ? ' checked' : ''}>` : ''}${esc(x[1])}</div>`).join('')}</div>`;
}
const val = (e, k, f) => { const v = ent(e)[k]; if (v == null || v === '' || (Array.isArray(v) && !v.length)) return ''; return f ? f(v) : Array.isArray(v) ? v.map(esc).join(', ') : esc(v); };
// optional reference photos kept on a record
function photoRow(arr, { ro = false, e = '', k = '' } = {}) {
  const list = Array.isArray(arr) ? arr : [];
  const thumbs = list.map((p, i) => `<span class="ph-th"><img src="${esc(p.dataUrl)}" alt="${esc(p.name || 'photo')}" title="${esc((p.name || 'photo') + (p.addedAt ? ' · ' + when(p.addedAt, p.addedBy) : ''))}" data-ph-open="${i}">${ro ? '' : `<button type="button" class="ph-x" data-ph-rm="${esc(e)}|${esc(k)}|${i}" title="Remove">×</button>`}</span>`).join('');
  return `<div class="ph-row" data-ph-arr="${esc(e)}|${esc(k)}">${thumbs || (ro ? '<span class="muted">None</span>' : '')}</div>`;
}
function photos(e, k, o = {}) {
  const arr = Array.isArray(ent(e)[k]) ? ent(e)[k] : [], max = o.max || 4, maxKb = o.maxKb || 800, over = arr.length >= max;
  const add = o.ro || over ? (over && !o.ro ? `<div class="hint">Up to ${max} photos. Remove one to add another.</div>` : '') : `<label class="ph-add"><input type="file" accept="image/*" data-ph-add="${esc(e)}|${esc(k)}|${maxKb}" hidden><span>+ Add</span><span class="sub2">photo</span></label>`;
  return photoRow(arr, { ro: !!o.ro, e, k }).replace(/<\/div>$/, add + '</div>') + (o.ro ? '' : `<div class="hint">Optional. Attach a panel photo, a defect photo or a competitor label; Plant sees them at feasibility and sample. Up to ${max} images, ${maxKb} KB each.</div>`);
}
function threadCard(e, sides) {
  const t = ent(e).thread || [], last = t[t.length - 1];
  const body = `<div class="thr">${t.map(m => `<div class="msg ${m.who === 'Marketing' ? 'mk' : 'ot'}"><span class="av">${initials(m.who)}</span><div><div class="mh">${esc(m.who)} · ${dd(m.on)}</div>${esc(m.text)}</div></div>`).join('') || '<div class="hint">No messages yet.</div>'}</div>
    <div class="send"><select class="inp" id="th-w">${sides.map(s => `<option>${s}</option>`).join('')}</select><input class="inp" id="th-t" placeholder="Write a message"><button class="btn" data-th="${e}">Send</button></div>`;
  return card('thr-' + e, 'Messages', last ? `${t.length} · last from ${esc(last.who)}, ${dd(last.on)}` : 'none yet', body);
}
const outcomePill = v => /approved/i.test(v) ? pill('p-ok', v) : /closed|rejected/i.test(v) ? pill('p-er', v) : pill('p-nu', v || 'Open');

// ---------- charts ----------
function barChart(title, series, months, o = {}) {
  const W = 640, H = 140, bw = W / months.length, k = series.length, b = (bw - 12) / k;
  const mx = Math.max(1, ...series.flatMap(s => months.map(m => Math.abs(s.v[m] || 0))));
  const bars = months.map((m, i) => series.map((s, j) => {
    const x = s.v[m] || 0, h = Math.max(x ? 3 : 1, Math.abs(x) / mx * (H - 32));
    return `<rect x="${i * bw + 6 + j * b}" y="${H - 18 - h}" width="${b - 2}" height="${h}" rx="2" class="${x ? s.cls : 'b0'}" style="--j:${i}"><title>${mlab(m)} · ${s.name}: ${o.fmt ? o.fmt(x) : inr(x)}</title></rect>`;
  }).join('') + `<text x="${i * bw + bw / 2}" y="${H - 4}" text-anchor="middle">${MON[+m.slice(5) - 1]}${i === 0 || m.endsWith('-01') ? ' ' + m.slice(2, 4) : ''}</text>`).join('');
  const legend = series.length > 1 ? `<span class="lg">${series.map(s => `<i class="${s.cls}"></i>${esc(s.name)}`).join('')}</span>` : `<span class="cs2">${o.sub || ''}</span>`;
  return `<div class="chart"><div class="chh"><span class="ct2">${title}${o.info ? info(o.info) : ''}</span>${legend}</div><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${bars}</svg>${o.note ? `<div class="cs2 note2">${o.note}</div>` : ''}</div>`;
}
function spark(t) { const mx = Math.max(...t, 1); return `<svg class="spk" viewBox="0 0 ${t.length * 12} 24" preserveAspectRatio="none">${t.map((v, i) => `<rect x="${i * 12}" y="${24 - Math.max(1, v / mx * 22)}" width="9" height="${Math.max(1, v / mx * 22)}" rx="1" style="--j:${i}"><title>${inr(v)}</title></rect>`).join('')}</svg>`; }

// ---------- motion helpers ----------
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
// a small burst of particles where a milestone was reached
function celebrate(x, y) {
  if (reduceMotion()) return;
  const box = document.getElementById('fx'); if (!box) return;
  x = x ?? innerWidth / 2; y = y ?? innerHeight - 110;
  const cols = ['#e30613', '#0047bb', '#ffc900', '#0d0d0d'], shapes = ['c', 's', 't'];
  for (let i = 0; i < 22; i++) {
    const s = document.createElement('i'), a = Math.random() * Math.PI * 2, d = 50 + Math.random() * 130;
    s.className = shapes[i % shapes.length];
    s.style.cssText = `left:${x}px;top:${y}px;color:${cols[i % cols.length]};--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d - 70}px;--r:${Math.random() * 120 - 60}deg;--s:${0.8 + Math.random() * 1.1}`;
    box.appendChild(s); setTimeout(() => s.remove(), 1400);
  }
}
// numbers in stat tiles count up from zero when a page opens
function countUp(root) {
  if (reduceMotion()) return;
  root.querySelectorAll('.stat .sv, .fn').forEach(el => {
    if (el.children.length) return;
    const t = el.textContent, m = t.match(/[\d,]+(\.\d+)?/); if (!m) return;
    const target = parseFloat(m[0].replace(/,/g, '')); if (!isFinite(target) || target === 0) return;
    const dec = m[1] ? m[1].length - 1 : 0, pre = t.slice(0, m.index), post = t.slice(m.index + m[0].length), t0 = performance.now(), D = 900;
    const fmt = v => v.toLocaleString('en-IN', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    const step = now => { if (!el.isConnected) return; const k = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - k, 4); el.textContent = pre + fmt(target * e) + post; if (k < 1) requestAnimationFrame(step); else el.textContent = t; };
    requestAnimationFrame(step);
  });
}
