// Server sync for the CRM records.
// The app keeps working on the in-memory DB object exactly as before. save() now calls SYNC.touch():
// the records that changed since the last sync are found by diffing and sent to /api/records.
// Other people's changes are pulled every 20 seconds and merged in.
'use strict';
const API = {
  async call(method, path, body) {
    let r;
    try { r = await fetch(path, { method, credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined }); }
    catch (e) { const x = new Error('No connection'); x.status = 0; throw x; }
    let j = null; try { j = await r.json(); } catch (e) { }
    if (!r.ok) { const x = new Error((j && j.error) || `Server error ${r.status}`); x.status = r.status; throw x; }
    return j;
  },
  get: p => API.call('GET', p),
  post: (p, b) => API.call('POST', p, b || {}),
};

const SYNC_COLLS = new Set(['accounts', 'profiles', 'needs', 'requirements', 'specs', 'feasibility', 'offers', 'samples', 'orders', 'followups', 'assessments', 'tasks', 'meetings', 'shares', 'feedbackEmails', 'feedbackResponses', 'reviews']);
const NEED_KEYED = new Set(['requirements', 'feasibility', 'offers', 'samples', 'orders', 'followups']);
const SEP = '\u0001', MAX_BATCH = 3_000_000, MAX_ONE = 3_900_000;

// the key of a record inside its collection
function recKey(c, x) {
  if (x.id != null && x.id !== '') return String(x.id);
  const k = c === 'profiles' ? x.account : c === 'reviews' ? x.kind : c === 'feedbackResponses' ? x.assessmentId : NEED_KEYED.has(c) ? x.need : null;
  if (k != null && k !== '') return String(k);
  return (x._k ||= uid('k'));
}

const SYNC = {
  snap: new Map(),      // key -> { v: server version, s: JSON last saved }
  blocked: new Map(),   // key -> JSON the server refused (not the user's customer)
  since: null, timer: 0, busy: false, again: false, retry: 0, lastUser: 0, paused: false, pendingRender: false, state: 'saved',

  flat() {
    const m = new Map();
    for (const [k, v] of Object.entries(DB)) {
      if (Array.isArray(v) && SYNC_COLLS.has(k)) { for (const x of v) if (x && typeof x === 'object') { const i = recKey(k, x); m.set(k + SEP + i, { c: k, i, o: x }); } }
      else if (v !== undefined) m.set('_meta' + SEP + k, { c: '_meta', i: k, o: { v } });
    }
    return m;
  },

  // replace the local records with what the server sent
  load(res) {
    DB = emptyDB(); SYNC.snap.clear();
    const meta = {};
    for (const r of res.rows) {
      if (!r.d) continue;
      if (r.c === '_meta') meta[r.i] = r.d.v;
      else (DB[r.c] ||= []).push(r.d);
      SYNC.snap.set(r.c + SEP + r.i, { v: r.v, s: JSON.stringify(r.d) });
    }
    Object.assign(DB, meta);
    SYNC.since = res.now;
  },
  rowsOf() { return [...SYNC.flat().values()].map(r => ({ c: r.c, i: r.i, d: r.o })); },

  touch() {
    if (SYNC.paused) return;
    SYNC.status(SYNC.state === 'offline' ? 'offline' : 'saving');
    clearTimeout(SYNC.timer); SYNC.timer = setTimeout(SYNC.flush, 400);
  },

  async flush() {
    if (SYNC.paused) return;
    if (SYNC.busy) { SYNC.again = true; return; }
    const cur = SYNC.flat(), ops = [];
    for (const [k, r] of cur) {
      const s = JSON.stringify(r.o), p = SYNC.snap.get(k);
      if ((!p || p.s !== s) && SYNC.blocked.get(k) !== s) ops.push({ k, c: r.c, i: r.i, v: p ? p.v : 0, d: r.o, s });
    }
    for (const [k, p] of SYNC.snap) if (!cur.has(k) && SYNC.blocked.get(k) !== null) { const [c, i] = k.split(SEP); ops.push({ k, c, i, v: p.v, d: null, s: null }); }
    if (!ops.length) return SYNC.status('saved');
    SYNC.busy = true; SYNC.status('saving');
    const byUser = Date.now() - SYNC.lastUser < 5000;
    try {
      const batches = [[]]; let size = 0;
      for (const o of ops) {
        const n = o.s ? o.s.length : 50;
        if (n > MAX_ONE) { SYNC.blocked.set(o.k, o.s); toast('That record is too large to save (photos over ~3 MB in total). Remove a photo and try again.'); continue; }
        if (size + n > MAX_BATCH && batches[batches.length - 1].length) { batches.push([]); size = 0; }
        batches[batches.length - 1].push(o); size += n;
      }
      const conflicts = [], rejected = [];
      for (const b of batches) {
        if (!b.length) continue;
        const res = await API.post('/api/records', { ops: b.map(o => ({ c: o.c, i: o.i, v: o.v, d: o.d })) });
        const byKey = new Map(b.map(o => [o.k, o]));
        for (const s of res.saved) { const o = byKey.get(s.c + SEP + s.i); if (!o) continue; if (o.d === null) SYNC.snap.delete(o.k); else SYNC.snap.set(o.k, { v: s.v, s: o.s }); }
        for (const r of res.rejected) { const o = byKey.get(r.c + SEP + r.i); if (o) { SYNC.blocked.set(o.k, o.s); rejected.push(r); } }
        conflicts.push(...res.conflicts);
      }
      if (byUser && conflicts.length) { const c = conflicts[0]; toast(`${c.by || 'Someone'} changed this at the same time; your version was saved over theirs.`); }
      if (byUser && rejected.length) toast('Some changes were not saved: they belong to customers you don’t handle.');
      SYNC.retry = 0; SYNC.status('saved');
    } catch (e) {
      if (e.status === 401) { SYNC.status('offline'); AUTH.expired(); }
      else if (e.status && e.status < 500 && ![408, 429].includes(e.status)) { SYNC.status('error'); toast('Could not save: ' + e.message); }
      else { SYNC.status('offline'); SYNC.retry = Math.min(SYNC.retry + 1, 6); clearTimeout(SYNC.timer); SYNC.timer = setTimeout(SYNC.flush, 2000 * 2 ** SYNC.retry); }
    } finally {
      SYNC.busy = false;
      if (SYNC.again) { SYNC.again = false; SYNC.touch(); }
    }
  },

  // merge in what others changed since the last pull
  async pull() {
    if (SYNC.busy || SYNC.paused || document.hidden || !SYNC.since) return;
    let res;
    try { res = await API.get('/api/records?since=' + encodeURIComponent(new Date(Date.parse(SYNC.since) - 5000).toISOString())); }
    catch (e) { if (e.status === 401) AUTH.expired(); return; }
    const cur = SYNC.flat(); let changed = 0;
    for (const r of res.rows) {
      const k = r.c + SEP + r.i, p = SYNC.snap.get(k);
      if (p && r.v <= p.v) continue;
      const local = cur.get(k);
      if (local && p && JSON.stringify(local.o) !== p.s) continue;   // the user's unsaved edit wins
      SYNC.apply(r, local); changed++;
    }
    SYNC.since = res.now;
    if (changed) SYNC.safeRender();
  },
  apply(r, local) {
    const k = r.c + SEP + r.i;
    if (r.c === '_meta') { if (r.d) DB[r.i] = r.d.v; }
    else {
      const arr = (DB[r.c] ||= []), at = local ? arr.indexOf(local.o) : -1;
      if (!r.d) { if (at >= 0) arr.splice(at, 1); }
      else if (at >= 0) arr[at] = r.d; else arr.push(r.d);
    }
    if (r.d) SYNC.snap.set(k, { v: r.v, s: JSON.stringify(r.d) }); else SYNC.snap.delete(k);
    SYNC.blocked.delete(k);
  },
  editing() {
    const a = document.activeElement;
    return !!(a && a.closest && a.closest('input, textarea, select') && a.closest('#main, #dialogs, #drawer'))
      || Object.values(UI.edit || {}).some(Boolean) || !!UI.drawer || !!document.querySelector('#dialogs .overlay');
  },
  safeRender() {
    if (SYNC.editing()) { SYNC.pendingRender = true; return; }
    SYNC.pendingRender = false; render();
  },

  status(s) {
    SYNC.state = s;
    const el = document.getElementById('sync'); if (!el) return;
    el.dataset.state = s;
    el.textContent = { saved: 'Saved', saving: 'Saving…', offline: 'Offline · retrying', error: 'Not saved' }[s];
    el.title = s === 'saved' ? 'All changes are saved to the server' : s === 'offline' ? 'Changes are kept here and will be sent when the connection is back' : '';
  },

  start() {
    const mark = () => { SYNC.lastUser = Date.now(); };
    ['click', 'input', 'change', 'keydown'].forEach(e => document.addEventListener(e, mark, true));
    document.addEventListener('focusout', () => setTimeout(() => { if (SYNC.pendingRender && !SYNC.editing()) SYNC.safeRender(); }, 300));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) SYNC.pull(); });
    window.addEventListener('online', () => SYNC.touch());
    window.addEventListener('beforeunload', e => { if (SYNC.state === 'saving' || SYNC.state === 'offline') { e.preventDefault(); e.returnValue = ''; } });
    setInterval(SYNC.pull, 20000);
    SYNC.status('saved');
  },
};
