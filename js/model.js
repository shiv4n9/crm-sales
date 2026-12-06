// Model: SAP view per account, CRM records, SOP status, signals, policies, tasks and demo seeding.
'use strict';

// ---------- reference data ----------
let appBy = {}, segBy = {}, an = id => id;
function prep() {
  L = J.lookups; PF = J.portfolio; PRODS = J.products;
  CATS = J.cats; ORDER = CATS.map(c => c[0]); CATN = Object.fromEntries(CATS);
  appBy = Object.fromEntries(PF.apps.map(a => [a.id, a])); segBy = Object.fromEntries(PF.segs.map(s => [s.id, s.n]));
  an = id => PF.attrs[id] || id;
}
const appN = id => (appBy[id] || {}).n || '—';
const SAPTO = () => J.meta.dataTo;
const RECENT = () => J.meta.recent, PREV = () => J.meta.prev;

// ---------- accounts and visibility ----------
let CUR = null;
const ACC = id => DB.accounts.find(a => a.id === id);
const A = () => ACC(CUR);
const SX = id => J.sap[id || CUR] || null;
const nm = a => a ? a.name : '';
const isTeam = () => [TEAM_HEAD, MGMT, PLANT].includes(VIEWER);
const isExec = () => !isTeam();
const isUnassigned = a => !a.owner || a.owner === 'Unassigned';
const isSharedTo = (a, v) => !!a && (DB.shares || []).some(s => s.account === a.id && s.to === v && s.until >= today());
const sharedRecordFor = a => !!a && (DB.shares || []).find(s => s.account === a.id && s.to === VIEWER && s.until >= today());
const sharesOutActive = id => (DB.shares || []).filter(s => s.account === id && s.until >= today());
const isPrimary = a => !!a && a.owner === VIEWER;
const isSecondary = a => !!a && a.owner !== VIEWER && isSharedTo(a, VIEWER);
const mine = () => DB.accounts.filter(a => isTeam() ? !(a.kind === 'new' && isUnassigned(a)) : (a.owner === VIEWER || isSharedTo(a, VIEWER)));
const canViewAccount = a => !!a && (isTeam() || a.owner === VIEWER || isSharedTo(a, VIEWER) || (a.kind === 'new' && isUnassigned(a)));
const canEdit = a => !!a && (a.owner === VIEWER || isSharedTo(a, VIEWER) || VIEWER === TEAM_HEAD);
const rev = a => (SX(a.id) || { rev: 0 }).rev;
const revR = a => (SX(a.id) || { revR: 0 }).revR;
const nCat = a => SX(a.id) ? Object.keys(SX(a.id).cats).length : 0;
const REC = a => (SX(a.id) || {}).rec || {};
const buys = x => ORDER.filter(c => x && x.cats[c] > 0);

// ---------- records of the active assessment ----------
const activeNeed = id => {
  const a = ACC(id), task = NAV.page === 'tasks' && NAV.task && (DB.tasks || []).find(x => x.id === NAV.task && x.account === id);
  if (task && task.assessmentId) return DB.needs.find(x => x.assessmentId === task.assessmentId);
  return a && a.activeNeedId ? DB.needs.find(x => x.id === a.activeNeedId) : DB.needs.filter(x => x.account === id).at(-1);
};
function recs(id) {
  const n = activeNeed(id), f = c => n ? DB[c].find(x => x.need === n.id) : null;
  return { p: DB.profiles.find(x => x.account === id), n, r: f('requirements'), f: f('feasibility'), o: f('offers'), s: f('samples'), d: f('orders'), u: f('followups') };
}
const PROF = () => DB.profiles.find(p => p.account === CUR);
const NEED = () => activeNeed(CUR);
const by = coll => DB[coll].find(x => x.need === NEED().id);
const SPEC = id => DB.specs.find(s => s.id === id);
const specs = () => DB.specs.filter(s => s.need === NEED().id).sort((a, b) => a.v - b.v);
const ENT = {
  acc: A, prof: PROF, need: NEED, newp: () => NEED().newProduct || {}, req: () => by('requirements'), s1: () => specs()[0], feas: () => by('feasibility'), off: () => by('offers'),
  smp: () => by('samples'), smpSpec: () => SPEC(by('samples').spec), ord: () => by('orders'), ordSpec: () => SPEC(by('orders').spec),
  fup: () => by('followups'), wk: () => DB.reviews.find(r => r.kind === 'weekly'), mo: () => DB.reviews.find(r => r.kind === 'monthly'),
};
const ent = e => e.startsWith('acc:') ? ACC(e.slice(4)) : ENT[e]();

function blankRecords(id, nid, aid, sid) {
  DB.needs.push({ id: nid, assessmentId: aid, account: id, plant: '', application: null, products: [], why: '', targetPrice: null, volumeMonth: null, from: '', moq: null, pdNote: '', punchedOn: '', techSample: '', techReadyBy: '', refPhotos: [] });
  DB.requirements.push({ need: nid, otherChem: [], suppliers: null, monthlyQty: null, equipment: null, equipmentDetail: [], on: '' });
  DB.specs.push({ id: sid, need: nid, v: 1, source: 'Step 3, needs', product: null, conc: '', pack: '', temp: '', form: '', endUse: null, on: '' });
  DB.feasibility.push({ need: nid, spec: sid, feasible: '', availableBy: '', capacityMonth: null, capacityFrom: '', constraints: '', thread: [] });
  DB.offers.push({ need: nid, price: null, cost: null, freight: '', credit: '', exceptions: '', outcome: 'Open', on: '', quoteNo: '', thread: [] });
  DB.samples.push({ need: nid, spec: sid, sampleId: '', qtySample: null, sentOn: '', batch: '', carrier: '', producedSpecVariance: '', qualityTests: [], qcDoneOn: '', dispatchDate: '', locked: false, trialOn: '', observations: '', result: '', writtenAcceptance: '' });
  DB.orders.push({ need: nid, po: '', poDate: '', plant: null, qty: null, spec: sid, so: '', dispatchedOn: '', invoicedOn: '' });
  DB.followups.push({ need: nid, feedback: '', repeatOn: '', repeatQty: null });
}
function ensure() { // a customer's records are created the first time its page is opened
  const id = CUR; let ch = false;
  if (!PROF()) { DB.profiles.push({ account: id, markets: '', productLines: [], trends: '', equipment: [], equipmentDetail: [], substrates: [], otherChem: [], families: [], competitor: '', competitorNote: '', applications: [], attributes: [], on: '' }); ch = true; }
  if (!NEED()) {
    const count = DB.assessments.filter(x => x.account === id).length + 1, aid = `A-${id}-${count}`, nid = `N-${id}-${count}`, sid = `S-${id}-${count}-1`;
    DB.assessments.push({ id: aid, account: id, need: nid, startedOn: today(), createdAt: nowISO(), createdBy: VIEWER });
    A().activeNeedId = nid; blankRecords(id, nid, aid, sid); ch = true;
  }
  if (ch) save();
}
function startAssessment(product, segment, spec = '') {
  const a = A();
  if (a.lostOn) { a.lostHistory ||= []; a.lostHistory.push({ on: a.lostOn, reason: a.lostReason, by: a.lostBy, at: a.lostAt }); delete a.lostOn; delete a.lostReason; delete a.lostBy; delete a.lostAt; }
  const count = DB.assessments.filter(x => x.account === CUR).length + 1;
  a.activeNeedId = `N-${CUR}-${count}`;
  ensure(); const n = NEED(), z = DB.assessments.find(x => x.need === n.id);
  Object.assign(z, { topic: product.trim(), product: product.trim(), segment: segment.trim(), specText: spec.trim(), startedOn: today(), createdAt: nowISO(), createdBy: VIEWER });
  n.product = z.product; n.segment = z.segment; n.specText = z.specText;
  const app = PF.apps.find(x => x.n.toLowerCase() === z.product.toLowerCase()); if (app) n.application = app.id;
  save(); return n;
}
function newSpecFrom(s, source) {
  const v = Math.max(...specs().map(x => x.v)) + 1, n = { ...s, id: `S-${CUR}-${NEED().assessmentId.split('-').at(-1)}-${v}`, v, source, on: today() };
  DB.specs.push(n); return n;
}
function setVal(e, k, v) {
  if (e === 'smpQa') { ent(e)[k] = v; stampSave(by('samples')); save(); return; }
  if (e === 'smpSpec') { const sm = by('samples'); if (sm.locked) return; const cur = SPEC(sm.spec); if (cur.id === by('feasibility').spec || cur.id === specs()[0].id) { sm.spec = newSpecFrom(cur, 'Step 6, sample').id; toast('Saved as specification v' + SPEC(sm.spec).v); } }
  if (e === 'ordSpec') { const o = by('orders'); const cur = SPEC(o.spec); if (cur.id === by('samples').spec) { o.spec = newSpecFrom(cur, 'Step 7, PO changed it').id; toast('Saved as specification v' + SPEC(o.spec).v); } }
  const x = ent(e), old = x[k]; x[k] = v; stampSave(x);
  if (k === 'declineReasons' || k === 'declineNote') { x.declineAt = nowISO(); x.declineBy = VIEWER; }
  if (e === 'req' && !x.on) x.on = today();
  if (e === 'feas' && k === 'feasible' && v && !x.on) x.on = today();
  if (e === 'off' && !x.on) x.on = today();
  if (e === 'fup' && (k === 'repeatOn' || k === 'repeatQty')) { x.forecastSource = 'Executive'; x.forecastEditedAt = nowISO(); }
  if (e === 'fup' && k === 'noRepeatReason') { const r = repeatAlert(A()); x.cadenceReasonFor = v ? (r ? r.repeatFor : x.cadenceReasonFor || '') : ''; x.noRepeatAnsweredOn = v ? today() : ''; }
  if (e === 'off' && VIEWER === MGMT && x.managementRequestedAt && commercialReady(x) && !x.managementCompletedAt) x.managementCompletedAt = nowISO();
  if (e === 'off' && commercialReady(x) && x.outcome === 'Open') x.outcome = 'Order approved';
  if (e === 'ord' && k === 'invoicedOn' && v && v !== old) queueFeedbackEmail(NEED(), v);
  save();
  if (e.startsWith('acc:') && k === 'owner') {
    const aid = e.slice(4); let n = 0;
    (DB.tasks || []).forEach(t => { if (t.account === aid && t.owner !== v) { t.owner = v; n++; } });
    if (n) { save(); toast(`Reassigned ${n} task${n === 1 ? '' : 's'} to ${disp(v)}`); }
  }
}
function queueFeedbackEmail(n, invoicedOn, silent) {
  DB.feedbackEmails ||= [];
  const scheduled = invoicedOn > today(), status = scheduled ? 'scheduled' : 'waiting_for_email';
  const ex = DB.feedbackEmails.find(x => x.need === n.id);
  if (ex) { Object.assign(ex, { invoicedOn, status, queuedAt: scheduled ? '' : nowISO() }); return ex; }
  const a = ACC(n.account), x = { id: 'F-' + n.assessmentId, account: n.account, assessmentId: n.assessmentId, need: n.id, invoicedOn, queuedAt: scheduled ? '' : nowISO(), to: a.customerEmail || '', status };
  DB.feedbackEmails.push(x); if (!silent) toast(scheduled ? 'Feedback draft scheduled for the invoice date' : 'Feedback draft ready; customer email needed'); return x;
}
// fill what an earlier record already knows, only where nothing is stored yet
function derive() {
  const n = NEED(), p = PROF(), r = by('requirements'), s = specs()[0], o = by('orders');
  if (r.monthlyQty == null && n.volumeMonth) r.monthlyQty = n.volumeMonth;
  if (r.equipment == null && (p.equipment || []).length) r.equipment = [...p.equipment];
  if (r.suppliers == null && p.competitorNote) r.suppliers = p.competitorNote;
  if (s.product == null && n.products.length) s.product = n.products[0];
  if (s.product && !s.form && PRODS[s.product]) s.form = /LIQUID/i.test(PRODS[s.product].g) ? 'Liquid' : /POWDER/i.test(PRODS[s.product].g) ? 'Powder' : '';
  if (s.product && !s.pack && PRODS[s.product]) s.pack = PRODS[s.product].packs[0] || '';
  if (s.endUse == null && n.application) s.endUse = appN(n.application);
  if (o.plant == null && n.plant) o.plant = n.plant;
}

// ---------- SAP lines for the current account ----------
const INVL = {}, CADC = {};
const invLines = id => INVL[id] ||= (SX(id) ? SX(id).invoices : []).flatMap(i => i.l.map(([pk, pack, q, amt, rate, fr, disc, mat]) => ({ no: i.no, day: i.day, so: i.so, soDay: i.soDay, doc: i.doc, plant: i.plant, ship: i.ship, pk, pack, q, amt, rate, fr, disc, mat, c: prodCat(pk) })));
function group(lines, f) {
  const o = {};
  lines.forEach(l => { const id = f(l), g = o[id] ||= { key: id, c: l.c, pk: l.pk, q: 0, a: 0, inv: new Set(), mo: new Set(), last: '', packs: new Set(), u: prodUnit(l.pk) };
    g.q += l.q; g.a += l.amt; g.inv.add(l.no); g.mo.add(l.day.slice(0, 7)); if (l.day > g.last) g.last = l.day; if (l.pack) g.packs.add(l.pack); });
  return Object.values(o).sort((a, b) => b.a - a.a);
}
const lastRate = (pk, id = CUR) => { const ls2 = invLines(id).filter(l => l.pk === pk && l.rate > 0).sort((a, b) => b.day.localeCompare(a.day)); return ls2[0] ? { r: ls2[0].rate, day: ls2[0].day, u: prodUnit(pk) } : null; };
const plants = () => SX() ? [...new Set(SX().invoices.map(i => i.plant))] : L.plants;
function gaps(id = CUR) {
  const x = SX(id); if (!x) return ORDER.map(c => ({ c, st: 'never' }));
  const last = {}; invLines(id).forEach(l => { if (!last[l.c] || l.day > last[l.c]) last[l.c] = l.day; });
  return ORDER.map(c => ({ c, st: x.catsR[c] > 0 ? 'bought' : x.cats[c] > 0 ? 'stopped' : 'never', last: last[c] }));
}

// ---------- SOP progress of any account ----------
const STEPS = ['1', '2', '3', '4', '5', '6', '7', '8'];
const STEPN = { '0': 'AI company brief', '1': 'Sale history', '2': 'Product gaps and need', '3': 'Discuss needs', '4': 'Feasibility', '5': 'Commercial', '6': 'Sample and trial', '7': 'PO and order', '8': 'Feedback and repeat' };
const commercialReady = o => !!(o && o.price != null && o.cost != null && o.freight && o.credit);
function subState(id, sid) {
  const x = recs(id), n = x.n || {}, p = x.p || {};
  const meetingDone = !!((p.applications || []).length && (p.attributes || []).length);
  const proposalDone = meetingDone && !!n.application && !!((n.products || []).length || n.newProduct);
  const started = sid === '2a-1' ? !!(p.enteredAt || p.markets || p.trends || (p.equipment || []).length || (p.applications || []).length || (p.attributes || []).length)
    : sid === '2a-2' ? !!(n.application || (n.products || []).length || n.newProduct)
      : sid === '2a-3' ? !!(n.punchedOn || n.volumeMonth != null || n.targetPrice != null || n.moq != null || n.pdNote) : false;
  const done = sid === '2a-1' ? meetingDone : sid === '2a-2' ? proposalDone : sid === '2a-3' ? proposalDone && !!n.punchedOn : false;
  return done ? 'done' : started ? 'doing' : '';
}
function doneMap(id) {
  const a = ACC(id), x = recs(id), r = x.r || {}, fe = x.f || {}, o = x.o || {}, sm = x.s || {}, dl = x.d || {}, u = x.u || {};
  return {
    '0': !!a.aiBriefDemo, '1': !SX(id) || !!((a.declineReasons || []).length || a.declineNote), '2': subState(id, '2a-3') === 'done',
    '3': !!((r.monthlyQty != null || r.suppliers || (r.equipment || []).length) && r.enteredAt), '4': !!fe.feasible, '5': commercialReady(o),
    '6': !!(sm.result && sm.observations), '7': !!(dl.poDate && dl.po), '8': !!(u.feedback && String(u.feedback).trim()),
  };
}
function startedMap(id) {
  const a = ACC(id), x = recs(id), p = x.p || {}, n = x.n || {}, r = x.r || {}, fe = x.f || {}, o = x.o || {}, sm = x.s || {}, dl = x.d || {}, u = x.u || {};
  const m = {
    '0': !!a.aiBriefDemo,
    '1': !!SX(id) && !!(a.nextStep || a.nextOn || p.on || p.enteredAt || p.markets || (p.equipment || []).length || (p.applications || []).length),
    '2': !!(n.punchedOn || n.application || (n.products || []).length || n.pdNote || n.volumeMonth || n.enteredAt),
    '3': !!(r.on || r.monthlyQty != null || r.suppliers || r.enteredAt), '4': !!(fe.on || fe.feasible || (fe.thread || []).length || fe.enteredAt),
    '5': !!(o.on || o.price != null || (o.thread || []).length || o.enteredAt), '6': !!(sm.sentOn || sm.trialOn || sm.sampleId || sm.result || sm.enteredAt),
    '7': !!(dl.poDate || dl.po || dl.invoicedOn || dl.enteredAt), '8': !!(u.feedback || u.repeatOn || u.repeatQty || u.enteredAt),
  };
  (DB.tasks || []).forEach(t => { if (t.account === id && t.status === 'open' && t.assessmentId === (activeNeed(id) || {}).assessmentId) [].concat((TTB[t.type] || {}).does || []).forEach(g => { if (g) m[g] = true; }); });
  return m;
}
function doingMap(id) { const d = doneMap(id), s = startedMap(id), m = {}; Object.keys(s).forEach(g => { m[g] = s[g] && !d[g]; }); return m; }
function status(id) {
  const a = ACC(id), m = doneMap(id), done = STEPS.filter(s => m[s]), x = recs(id), next = STEPS.find(s => !m[s]);
  const waiting = x.f && !x.f.feasible && (x.f.thread || []).length ? 'Plant' : x.o && x.o.managementRequestedAt && !commercialReady(x.o) ? 'Management' : '';
  return { done: done.length, total: STEPS.length, started: done.length > 0, next, waiting, overdue: !!(a.nextOn && a.nextOn < today() && next) };
}
const inPlay = a => status(a.id).started;

// ---------- where to start: SAP signals ----------
const SELFN = /GTZ|GROWEL|GRAUER/i;
const due = list => list.filter(a => { const st = status(a.id); if (a.lostOn || !st.started || !st.next) return false; return st.overdue || st.waiting || (a.nextOn && a.nextOn <= addDays(today(), 7)); }).sort((p, q) => (p.nextOn || '9') < (q.nextOn || '9') ? -1 : 1);
const falling = list => list.filter(a => !a.lostOn && !SELFN.test(a.name) && !inPlay(a) && REC(a).fall).sort((p, q) => (REC(q).fall.revP - REC(q).fall.revR) - (REC(p).fall.revP - REC(p).fall.revR));
const winBack = list => list.filter(a => !a.lostOn && !SELFN.test(a.name) && !inPlay(a) && REC(a).win && !REC(a).fall).sort((p, q) => REC(q).win[0][1] - REC(p).win[0][1]);
const crossSell = list => list.filter(a => !a.lostOn && !SELFN.test(a.name) && !inPlay(a) && REC(a).cross && !REC(a).fall).sort((p, q) => rev(q) - rev(p));
const traders = list => list.filter(a => !a.lostOn && REC(a).trader).sort((p, q) => rev(q) - rev(p));
const fallWhy = r => r.revR > 0 ? `Down ${-r.pct}% · ${inr(r.revP)} to ${inr(r.revR)}${r.dropped[0] ? ' · mostly ' + esc(prodName(r.dropped[0][0])) : ''}` : `No order in ${RECENT().label} · ${inr(r.revP)} in ${PREV().label}${r.dropped[0] ? ', mostly ' + esc(prodName(r.dropped[0][0])) : ''}`;
const winWhy = w => `Stopped ${esc(prodName(w[0]))} after ${mmyy(w[2])} · ${inr(w[1])} bought before`;
const crossWhy = c => `${c[2]} of ${c[3]} customers who buy ${esc(prodName(c[4]))} also buy ${esc(prodName(c[0]))}`;
function recLine(a) {
  const r = REC(a);
  if (r.fall) return 'Ask why it fell (' + (r.fall.revR > 0 ? r.fall.pct + '%' : 'no order recently') + ')';
  if (r.win) return 'Win back ' + prodName(r.win[0][0]);
  if (r.cross) return 'Cross-sell ' + prodName(r.cross[0][0]);
  return SX(a.id) ? 'Read sale history' : 'Research the company';
}

// ---------- repeat order cadence from SAP ----------
function repeatCadence(id = CUR) { if (!(id in CADC)) CADC[id] = repeatCadence0(id); return CADC[id]; }
function repeatCadence0(id) {
  const bySku = new Map(), qtyBy = new Map(); let lastOrder = '';
  ((SX(id) || {}).invoices || []).forEach(i => i.l.forEach(l => {
    const day = i.soDay || i.day; if (!i.so || !day || !l[0] || i.doc === 'G2' || i.doc === 'CBRE') return;
    if (!bySku.has(l[0])) { bySku.set(l[0], new Map()); qtyBy.set(l[0], new Map()); }
    const o = bySku.get(l[0]), f = o.get(i.so); if (!f || day < f) o.set(i.so, day);
    const q = qtyBy.get(l[0]); q.set(i.so, (q.get(i.so) || 0) + (Number(l[2]) || 0));
  }));
  const gaps2 = [];
  bySku.forEach(o => { const ds = [...o.values()].sort(); if (ds.at(-1) > lastOrder) lastOrder = ds.at(-1); for (let i = 1; i < ds.length; i++) { const d = daysBetween(ds[i - 1], ds[i]); if (d > 0) gaps2.push(d); } });
  if (gaps2.length < 4) return null;
  const mid = median(gaps2), mad = median(gaps2.map(g => Math.abs(g - mid)));
  const kept = mad ? gaps2.filter(g => 0.6745 * Math.abs(g - mid) / mad <= 3.5) : gaps2;
  if (kept.length < 3) return null;
  const sizes = [...qtyBy.values()].flatMap(o => [...o.values()]).filter(q => q > 0), sm = median(sizes), smad = median(sizes.map(q => Math.abs(q - sm)));
  const ks = smad ? sizes.filter(q => 0.6745 * Math.abs(q - sm) / smad <= 3.5) : sizes;
  return { days: Math.round(kept.reduce((a, b) => a + b, 0) / kept.length), avgQty: ks.length >= 3 ? Math.round(ks.reduce((a, b) => a + b, 0) / ks.length) : null, used: kept.length, total: gaps2.length, lastOrder, removed: gaps2.filter(g => !kept.includes(g)).sort((a, b) => a - b) };
}
function fillRepeatForecastFromSAP() {
  const c = repeatCadence(), u = by('followups'); if (!c || u.forecastEditedAt) return;
  const first = [c.lastOrder, by('orders').invoicedOn || ''].sort().at(-1); let ch = false;
  if (!u.repeatOn) { u.repeatOn = addDays(first, c.days); ch = true; }
  if (u.repeatQty == null && c.avgQty != null) { u.repeatQty = c.avgQty; ch = true; }
  if (ch) { u.forecastSource = 'SAP average'; u.forecastBasisOrder = first; save(); }
}
function repeatAlert(a) {
  if (!SAPTO() || a.lostOn || !SX(a.id)) return null;
  const c = repeatCadence(a.id), x = recs(a.id), u = x.u, d = x.d, n = x.n;
  // A new invoice in the same product family counts as the repeat.
  const refCat = n && n.products && n.products[0] ? prodCat(n.products[0]) : '';
  const inCat = i => !refCat || i.l.some(l => prodCat(l[0]) === refCat);
  const soDates = new Map(); SX(a.id).invoices.filter(inCat).forEach(i => { const day = i.soDay || i.day; if (i.so && day && (!soDates.has(i.so) || day < soDates.get(i.so))) soDates.set(i.so, day); });
  const lastOrder = [...soDates.values()].sort().at(-1) || '', lastKnown = [lastOrder, d && d.invoicedOn || ''].sort().at(-1);
  const dueOn = (u && u.repeatOn) || (c && addDays(c.lastOrder, c.days));
  if (!dueOn || !((d && (d.poDate || d.invoicedOn)) || lastOrder)) return null;
  const estimated = !(u && u.repeatOn) || u.forecastSource === 'SAP average';
  const first = estimated && c ? c.lastOrder : (d && (d.invoicedOn || d.poDate)) || lastOrder;
  const repeatFor = estimated && c ? c.lastOrder : 'forecast:' + dueOn + ':' + first;
  const basis = estimated ? `SAP average · ${c ? c.days : '—'} days` : 'Executive forecast';
  if ((u && u.sapRepeatOn) || lastOrder > first || first >= dueOn) return null;
  if (dueOn >= SAPTO() || (u && u.cadenceReasonFor === repeatFor) || lastKnown >= dueOn) return null;
  return { a, c, due: dueOn, repeatFor, basis, lastOrder: lastKnown, daysLate: daysBetween(dueOn, SAPTO()) };
}
const repeatAlerts = () => mine().filter(a => a.kind !== 'new').map(repeatAlert).filter(r => r && tasks().some(t => t.type === 'norepeat' && t.account === r.a.id && t.repeatFor === r.repeatFor && t.status === 'open')).sort((a, b) => b.daysLate - a.daysLate);

// ---------- SAP order sync: a proposed product invoiced after the need was punched ----------
function syncSAPOrders() {
  let ch = false;
  DB.needs.forEach(n => {
    if (!n.punchedOn || !(n.products || []).length) return;
    const o = DB.orders.find(x => x.need === n.id), u = DB.followups.find(x => x.need === n.id), x = J.sap[n.account];
    if (!o || !x || (o.po && !o.sapSync)) return;
    const hits = x.invoices.filter(i => i.so && (i.soDay || i.day) >= n.punchedOn && i.l.some(l => n.products.includes(l[0]))).sort((p, q) => (p.soDay || p.day).localeCompare(q.soDay || q.day));
    if (!hits.length) return;
    const i = hits[0], sameSO = x.invoices.filter(z => z.so === i.so), q = sameSO.flatMap(z => z.l).filter(l => n.products.includes(l[0])).reduce((s, l) => s + l[2], 0);
    if (!o.sapSync) {
      Object.assign(o, { po: i.so, so: i.so, poDate: i.soDay || i.day, qty: q, plant: i.plant, dispatchedOn: i.dlDay || '', invoicedOn: i.day, invNo: i.no, sapSync: true });
      o.enteredAt ||= nowISO(); o.enteredBy ||= 'SAP'; queueFeedbackEmail(n, i.day, true); ch = true;
    }
    const nextSO = hits.find(z => z.so !== i.so);
    if (u && nextSO && !u.sapRepeatOn) { u.sapRepeatOn = nextSO.soDay || nextSO.day; u.sapRepeatQty = x.invoices.filter(z => z.so === nextSO.so).flatMap(z => z.l).filter(l => n.products.includes(l[0])).reduce((s, l) => s + l[2], 0); ch = true; }
  });
  if (ch) save();
}

// ---------- policies ----------
// Auto-close after silence, auto-reopen on new activity, and a revisit task for dormant accounts.
const POLICY = { silenceDays: 25, dormancyDays: 60, dormancyFloor: 500000, autoReopen: true, revisitYears: 2 };
function assessmentLastActivity(c) {
  const st = [(c.createdAt || '').slice(0, 10), c.startedOn || ''];
  DB.profiles.filter(x => x.account === c.account).forEach(x => st.push((x.updatedAt || '').slice(0, 10), (x.enteredAt || '').slice(0, 10)));
  const n = DB.needs.find(x => x.id === c.need);
  if (n) {
    ['requirements', 'feasibility', 'offers', 'samples', 'orders', 'followups'].forEach(coll => DB[coll].filter(x => x.need === n.id).forEach(x => { st.push((x.updatedAt || '').slice(0, 10), (x.enteredAt || '').slice(0, 10)); (x.thread || []).forEach(m => st.push(m.on || '')); }));
    st.push((n.updatedAt || '').slice(0, 10), n.punchedOn || '');
  }
  (DB.tasks || []).filter(t => t.assessmentId === c.id).forEach(t => st.push((t.createdAt || '').slice(0, 10), (t.closedAt || '').slice(0, 10)));
  (DB.meetings || []).filter(m => m.assessmentId === c.id).forEach(m => st.push((m.bookedAt || '').slice(0, 10)));
  return st.filter(Boolean).sort().at(-1) || '';
}
const hasOpenAssessment = id => DB.assessments.some(c => c.account === id && !c.lostOn && !c.autoClosedOn && !DB.orders.some(o => o.need === c.need && o.po));
function applyPolicies() {
  let ch = false; const t = today();
  DB.assessments.forEach(c => {
    if (c.lostOn || DB.orders.some(o => o.need === c.need && o.po)) return;
    const la = assessmentLastActivity(c); if (!la) return;
    const idle = daysBetween(la, t);
    if (!c.autoClosedOn && idle >= POLICY.silenceDays) {
      Object.assign(c, { autoClosedOn: t, autoClosedAt: nowISO(), autoCloseReason: 'silence', autoCloseIdleDays: idle });
      (DB.tasks || []).forEach(x => { if (x.status === 'open' && x.assessmentId === c.id && x.type !== 'norepeat') Object.assign(x, { status: 'done', closedAt: nowISO(), closedBy: 'Policy', note: 'Auto-closed · ' + idle + ' days of silence' }); });
      ch = true;
    } else if (POLICY.autoReopen && c.autoClosedOn) {
      const closedOn = (c.autoClosedAt || c.autoClosedOn).slice(0, 10);
      if (la > closedOn) { delete c.autoClosedOn; delete c.autoClosedAt; delete c.autoCloseReason; delete c.autoCloseIdleDays; c.autoReopenedOn = t; ch = true; }
    }
  });
  DB.accounts.forEach(a => {
    const x = SX(a.id); if (a.kind === 'new' || a.lostOn || !x || !x.last || hasOpenAssessment(a.id)) return;
    const idle = daysBetween(x.last, SAPTO());
    if (idle < POLICY.dormancyDays || x.rev < POLICY.dormancyFloor) return;
    if ((DB.tasks || []).some(z => z.account === a.id && z.policyKind === 'dormant-revisit')) return;
    DB.tasks.push(newTask(a.id, 'gather', addDays(t, 3), 'Dormancy policy · ' + idle + ' days without an invoice', { policyKind: 'dormant-revisit', dormantSince: x.last, revenue: x.rev })); ch = true;
  });
  if (ch) save();
}
function crossSellProduct(c) { const n = DB.needs.find(x => x.id === c.need); return c.product || (n && n.product) || (n && n.application ? appN(n.application) : ''); }
function crossSellFailure(c) {
  const n = DB.needs.find(x => x.id === c.need); if (!n || DB.orders.some(x => x.need === n.id && x.po)) return null;
  if (c.crossSellFailedOn) return { date: c.crossSellFailedOn, reason: c.crossSellFailureReason || 'Cross-selling did not proceed' };
  if (!/Cross-sell/i.test(n.why || '')) return null;
  const sm = DB.samples.find(x => x.need === n.id), off = DB.offers.find(x => x.need === n.id);
  if (sm && sm.result === 'Not accepted' && sm.trialOn) return { date: sm.trialOn, reason: 'Sample trial not accepted' };
  if (off && off.outcome === 'Order rejected' && off.on) return { date: off.on, reason: 'Commercial offer rejected' };
  return null;
}
function syncCrossSellRevisits() {
  let ch = false;
  DB.assessments.slice().forEach(c => {
    const a = ACC(c.account), failed = crossSellFailure(c); if (!a || a.kind !== 'existing' || !failed) return;
    if (!c.crossSellFailedOn) { c.crossSellFailedOn = failed.date; c.crossSellFailureReason = failed.reason; c.kind = 'crosssell'; ch = true; }
    const dueOn = addYears(failed.date, POLICY.revisitYears), product = crossSellProduct(c);
    if (dueOn > today() || (a.lostOn && dueOn <= a.lostOn) || c.reopenedAssessmentId || !product) return;
    const prev = CUR, prevNeed = a.activeNeedId; CUR = a.id;
    const next = startAssessment(product, c.segment || 'Existing customer', c.specText || ''), re = DB.assessments.find(z => z.id === next.assessmentId);
    Object.assign(re, { kind: 'crosssell', reopenedFrom: c.id, reviewDueOn: dueOn }); c.reopenedAssessmentId = re.id;
    DB.tasks.push(newTask(a.id, 'gather', dueOn, 'Two-year cross-selling revisit', { assessmentId: re.id, revisitFrom: c.id }));
    if (prevNeed) a.activeNeedId = prevNeed; CUR = prev; ch = true;
  });
  if (ch) save();
}
function markLost(accountId, assessmentId, date, reason) {
  const a = ACC(accountId);
  if (!canViewAccount(a) || !date || date > today() || !reason.trim() || (assessmentId === 'company' && a.lostOn)) return false;
  const eligible = DB.assessments.filter(c => c.account === accountId && !c.lostOn && !DB.orders.some(o => o.need === c.need && o.po));
  const sel = assessmentId === 'company' ? eligible : eligible.filter(c => c.id === assessmentId);
  if (assessmentId !== 'company' && !sel.length) return false;
  const at = nowISO();
  if (assessmentId === 'company') Object.assign(a, { lostOn: date, lostReason: reason, lostBy: VIEWER, lostAt: at });
  sel.forEach(c => { Object.assign(c, { lostOn: date, lostReason: reason, lostBy: VIEWER, lostAt: at }); const n = DB.needs.find(x => x.id === c.need);
    if (c.kind === 'crosssell' || /Cross-sell/i.test(n && n.why || '')) Object.assign(c, { kind: 'crosssell', crossSellFailedOn: date, crossSellFailureReason: reason, failedBy: VIEWER, failedAt: at }); });
  const ids = new Set(sel.map(c => c.id));
  (DB.tasks || []).forEach(t => {
    if (t.status !== 'open' || (assessmentId === 'company' ? t.account !== accountId : !ids.has(t.assessmentId))) return;
    if (t.type === 'startmeeting') { const m = DB.meetings.find(z => z.id === t.meetingId); if (m) Object.assign(m, { status: 'Cancelled', cancelReason: 'Marked lost: ' + reason, endedAt: at }); }
    Object.assign(t, { status: 'done', closedAt: at, closedBy: VIEWER, note: 'Marked lost: ' + reason });
  });
  save(); return true;
}
function giveAccess(accountId, to, until) {
  const a = ACC(accountId);
  if (!a || a.owner !== VIEWER || !to || to === VIEWER || to === a.owner || !until || until <= today()) return false;
  DB.shares = DB.shares.filter(s => !(s.account === accountId && s.to === to));
  DB.shares.push({ id: uid('SH-'), account: accountId, from: VIEWER, to, until, grantedAt: nowISO() }); save(); return true;
}
function revokeAccess(id) { const i = DB.shares.findIndex(s => s.id === id); if (i < 0 || DB.shares[i].from !== VIEWER) return false; DB.shares.splice(i, 1); save(); return true; }

// ---------- tasks ----------
const TT = [
  { k: 'gather', t: 'Meet client to gather information', g: 'A', scr: ['2a-1'], grps: ['u1', 'u2', 'u4'], does: '2', what: 'Their markets, products, trends, the process lines they run and the chemistry they use now.' },
  { k: 'need', t: 'Meet client to capture need', g: 'A', scr: ['2a-1'], grps: ['u3'], does: '2', what: 'The applications they run and the performance attributes they ask for.' },
  { k: 'propose', t: 'Meet client to propose products', g: 'A', scr: ['2a-2'], does: '2', what: 'Products from the range that fit the application, or a new product for Technical to develop.' },
  { k: 'punch', t: 'Punch in the need', g: 'A', scr: ['2a-3'], does: '2', what: 'Confirm the plant, target price, monthly volume and MOQ, then punch in this need.' },
  { k: 'req', t: 'Discuss detailed requirement', g: 'A', scr: ['3'], does: '3', what: 'Confirm the other chemicals used, current supplier, monthly requirement, equipment and the exact specification.' },
  { k: 'feas', t: 'Coordinate with Plant for feasibility', g: 'C', scr: ['4'], does: '4', what: 'Plant / Technical answer whether this specification is feasible, with any capacity or constraint.' },
  { k: 'comm', t: 'Coordinate on commercial offer', g: 'C', scr: ['5'], does: '5', what: 'Enter price, cost, freight, credit and exceptions, or send the offer to Management.' },
  { k: 'sample', t: 'Coordinate with Plant for sample', g: 'C', scr: ['6'], does: '6', what: 'Sample sent with its specification, then the customer\'s trial result.' },
  { k: 'po', t: 'Follow up with client for PO', g: 'C', scr: ['7'], does: '7', what: 'PO / SO in SAP, quantity, dispatch and invoicing.' },
  { k: 'fb', t: 'Coordinate with client for order feedback', g: 'C', scr: ['8'], grps: ['u8a'], does: '8', what: 'Ask how the delivered product performed on the line and record the customer\'s feedback.' },
  { k: 'norepeat', t: 'Coordinate with client for no repeat order', g: 'C', scr: ['8'], grps: ['u8b', 'u8n'], what: 'SAP shows no repeat sales order by the expected date. Check current SAP status first, then contact the customer and record why if the repeat is still missing.' },
  { k: 'startmeeting', t: 'Start meeting', g: 'C', scr: ['2a-1'], grps: [], what: 'Open the booked meeting, then record what happened and the outcome.' },
];
const TTB = Object.fromEntries(TT.map(x => [x.k, x]));
const TGN = { A: 'Assessment', C: 'Coordination and follow-up' };
const tasks = () => DB.tasks || [];
const TK = id => tasks().find(x => x.id === id);
const myTasks = () => { const ids = new Set(mine().map(a => a.id)); return tasks().filter(x => ids.has(x.account)); };
const taskDaysLate = x => -daysTo(x.due);
const tLate = x => x.status === 'open' && x.due && taskDaysLate(x) > 0;
const tToday = x => x.status === 'open' && (x.type === 'norepeat' ? !tLate(x) : x.due === today());
const newTask = (account, type, dueOn, byWho, extra = {}) => ({ id: uid('T'), account, assessmentId: (activeNeed(account) || {}).assessmentId || '', type, due: dueOn, owner: (ACC(account) || {}).owner || '', status: 'open', createdAt: nowISO(), createdBy: byWho, note: '', ...extra });
function syncTaskOwners() { let n = 0; tasks().forEach(x => { const o = (ACC(x.account) || {}).owner; if (o && x.owner !== o) { x.owner = o; n++; } }); if (n) save(); }
function taskStageReady(x) {
  const n = DB.needs.find(z => z.account === x.account && z.assessmentId === x.assessmentId) || activeNeed(x.account), p = DB.profiles.find(z => z.account === x.account) || {};
  if (!n) return false;
  const proposal = !!(p.applications || []).length && !!(p.attributes || []).length && !!n.application && !!((n.products || []).length || n.newProduct);
  const g = c => DB[c].find(z => z.need === n.id) || {}, r = g('requirements'), f = g('feasibility'), o = g('offers'), s = g('samples'), d = g('orders'), u = g('followups');
  return ({ gather: !!p.on, need: !!(p.applications || []).length && !!(p.attributes || []).length, propose: proposal, punch: proposal && !!n.punchedOn,
    req: proposal && !!n.punchedOn && !!r.enteredAt && (r.monthlyQty != null || !!r.suppliers || !!(r.equipment || []).length), feas: !!f.feasible,
    comm: commercialReady(o), sample: !!s.result && !!s.observations, po: !!d.po && !!d.poDate, fb: !!String(u.feedback || '').trim() })[x.type] ?? true;
}
function seedTasks() {
  const T = [], sop = TT.filter(x => !['norepeat', 'startmeeting'].includes(x.k));
  const at = a => { const m = doneMap(a.id), x = recs(a.id);
    if (subState(a.id, '2a-1') !== 'done') return x.p && x.p.on ? 'need' : 'gather';
    if (subState(a.id, '2a-2') !== 'done') return 'propose';
    if (subState(a.id, '2a-3') !== 'done') return 'punch';
    return !m['3'] ? 'req' : !m['4'] ? 'feas' : !m['5'] ? 'comm' : !m['6'] ? 'sample' : !m['7'] ? 'po' : !m['8'] ? 'fb' : null; };
  const closedOn = (a, k) => { const x = recs(a.id); return ({ gather: x.p && x.p.on, need: x.p && x.p.on, propose: x.n && x.n.punchedOn, punch: x.n && x.n.punchedOn, req: x.r && x.r.on, feas: x.f && x.f.on, comm: x.o && x.o.on, sample: x.s && x.s.trialOn, po: x.d && x.d.poDate }[k]) || ''; };
  DB.accounts.filter(a => status(a.id).started).forEach(a => {
    const cur = at(a), i = cur ? sop.findIndex(x => x.k === cur) : sop.length;
    sop.slice(0, i).forEach(tt => T.push({ ...newTask(a.id, tt.k, '', 'Opened from the SOP record'), status: 'done', closedOn: closedOn(a, tt.k), closedBy: a.owner, createdAt: '' }));
    if (cur) T.push({ ...newTask(a.id, cur, a.nextOn || addDays(today(), 3), 'Opened from the SOP record'), createdAt: '' });
  });
  L.executives.forEach(e => {
    const list = DB.accounts.filter(a => a.owner === e);
    [...falling(list).slice(0, 2), ...winBack(list).slice(0, 1), ...crossSell(list).slice(0, 2)].forEach((a, i) => {
      if (!T.some(x => x.account === a.id)) T.push({ ...newTask(a.id, 'gather', addDays(today(), [-2, 0, 2, 4, 9][i]), 'Suggested from SAP: ' + recLine(a)), createdAt: '' });
    });
  });
  DB.tasks = T; save();
}
function syncRepeatAlertTasks() {
  const active = new Map(DB.accounts.filter(a => a.kind !== 'new').map(repeatAlert).filter(Boolean).map(r => [r.a.id, r])); let ch = false;
  active.forEach(r => { if (tasks().some(t => t.type === 'norepeat' && t.account === r.a.id && t.repeatFor === r.repeatFor)) return;
    DB.tasks.push(newTask(r.a.id, 'norepeat', addDays(today(), 7), 'SAP repeat alert as of ' + dd(SAPTO()), { repeatFor: r.repeatFor, alertedOn: today(), sapExpectedBy: r.due })); ch = true; });
  tasks().filter(t => t.type === 'norepeat' && t.status === 'open').forEach(t => {
    const r = active.get(t.account); if (r && r.repeatFor === t.repeatFor) return;
    const u = recs(t.account).u, lost = (ACC(t.account) || {}).lostOn;
    Object.assign(t, { status: 'done', closedAt: nowISO(), closedBy: lost ? ACC(t.account).lostBy : u && u.cadenceReasonFor === t.repeatFor ? (u.updatedBy || ACC(t.account).owner) : 'SAP', note: lost ? 'Company marked lost' : u && u.cadenceReasonFor === t.repeatFor ? 'Reason recorded: ' + u.noRepeatReason : 'New sales order or refreshed SAP data' }); ch = true;
  });
  if (ch) save();
}
function syncMeetingTasks() {
  let ch = false;
  DB.meetings.forEach(m => {
    if (!ACC(m.account)) return;
    let task = tasks().find(t => t.type === 'startmeeting' && t.meetingId === m.id);
    if (m.status === 'Booked' && !task) { task = newTask(m.account, 'startmeeting', m.date, 'Booked meeting', { meetingId: m.id, assessmentId: m.assessmentId || '' }); DB.tasks.push(task); ch = true; }
    if (task && task.status === 'open' && m.status === 'Booked' && task.due !== m.date) { task.due = m.date; ch = true; }
    if (task && task.status === 'open' && m.status !== 'Booked') { Object.assign(task, { status: 'done', closedAt: m.startedAt || m.endedAt || nowISO(), closedBy: m.bookedBy }); ch = true; }
  });
  if (ch) save();
}
function closeTask(x, note, nextDue) {
  const tt = TTB[x.type], nx = ['fb', 'norepeat'].includes(tt.k) ? null : TT[TT.indexOf(tt) + 1], a = ACC(x.account);
  if (tt.k === 'startmeeting') { toast('Use Start meeting to open this booking'); return false; }
  if (tt.k === 'norepeat' && (recs(x.account).u || {}).cadenceReasonFor !== x.repeatFor) { toast('Record the customer\'s reason before closing this task'); return false; }
  if (!taskStageReady(x)) { toast('Complete this stage before closing the task'); return false; }
  Object.assign(x, { status: 'done', closedAt: nowISO(), closedBy: VIEWER, note: note || '' });
  if (nx && !tasks().some(y => y.account === x.account && y.assessmentId === x.assessmentId && y.type === nx.k && y.status === 'open')) {
    const y = newTask(x.account, nx.k, nextDue || addDays(today(), 7), 'Opened when "' + tt.t + '" was closed', { assessmentId: x.assessmentId }); DB.tasks.push(y); x.spawned = y.id;
    const n = DB.needs.find(z => z.id === a.activeNeedId); if (n && x.assessmentId === n.assessmentId) { a.nextStep = nx.t; a.nextOn = y.due; }
  }
  save(); toast(nx ? 'Closed. Next: ' + nx.t : 'Task closed'); return true;
}
function closeTaskWithReason(x, reason) {
  if (!x || x.status !== 'open' || !mine().some(a => a.id === x.account) || !reason.trim()) return false;
  const at = nowISO();
  if (x.type === 'startmeeting') { const m = DB.meetings.find(z => z.id === x.meetingId); if (m) Object.assign(m, { status: 'Cancelled', cancelReason: reason.trim(), endedAt: at }); }
  Object.assign(x, { status: 'done', closedAt: at, closedBy: VIEWER, note: reason.trim(), closedMode: 'reason' }); save(); return true;
}
