// Pages: pipeline, customers, new accounts, reviews, admin, queues, customer page, dialogs and drawer.
'use strict';
const href = (...p) => '#/' + p.map(encodeURIComponent).join('/');
const who = () => isTeam() ? (VIEWER === TEAM_HEAD ? 'Sales Head · whole team' : VIEWER + ' · whole team') : esc(VIEWER);

// ---------- account rows ----------
const LH = `<div class="lh acct"><span class="c1">Customer</span><span>Steps</span><span class="c1">Next action</span><span class="num">Revenue, recent</span><span>Buys</span><span></span></div>`;
function acctRow(a) {
  const st = status(a.id), x = SX(a.id), i = DB.accounts.indexOf(a);
  const where = a.lostOn ? 'Lost on ' + dd(a.lostOn) : a.kind === 'new' ? 'New company' : st.started ? (st.next ? 'Next: ' + STEPN[st.next] : 'All steps done') : recLine(a);
  return row(`<span class="c1 wt">${itile(a.name, i)}<span><b>${esc(nm(a))}</b><span class="sub2">${esc(x ? 'Sold-to ' + a.id : a.industry || 'New company')}${isTeam() ? ' · ' + esc(disp(a.owner)) : ''}${x && x.rec.trader ? ' · <span class="tagd">trader</span>' : ''}${a.lostOn ? ' · <span class="loss-tag">Lost</span>' : ''}</span></span></span>
    <span class="prg"><span class="meter"><i style="width:${Math.round(st.done / st.total * 100)}%"></i></span><span class="sub2">${st.done}/${st.total}</span></span>
    <span class="c1 todo">${esc(a.lostOn ? where : a.nextStep || where)}<span class="sub2">${a.lostOn ? esc(a.lostReason || '') : a.nextOn ? (st.overdue ? '<span class="late">Overdue · ' + dd(a.nextOn) + '</span>' : dd(a.nextOn)) : (a.nextStep ? where : '')}${!a.lostOn && st.waiting ? ' · waiting on ' + st.waiting : ''}</span></span>
    <span class="num">${x ? inr(x.revR) : '—'}</span><span class="tiles">${x ? buys(x).map(c => tile(c, 1)).join('') : ''}</span><span class="chev side"></span>`, { click: `data-open="${a.id}"`, cls: 'acct' });
}
function filterAccts(list) {
  const q = UI.q.toLowerCase();
  return list.filter(a => {
    const st = status(a.id);
    if (q && !a.name.toLowerCase().includes(q) && !a.id.includes(q)) return false;
    if (UI.filter === 'progress' && !st.started) return false;
    if (UI.filter === 'overdue' && !st.overdue) return false;
    if (UI.filter === 'fall' && !REC(a).fall) return false;
    if (UI.filter === 'one' && nCat(a) !== 1) return false;
    if (UI.filter === 'new' && a.kind !== 'new') return false;
    if (UI.cat && (!SX(a.id) || SX(a.id).cats[UI.cat])) return false;
    return true;
  }).sort((a, b) => (status(b.id).started - status(a.id).started) || (rev(b) - rev(a)));
}
const catSelect = () => `<select class="inp sel" id="catf"><option value="">Not buying: any</option>${CATS.map(([c, n]) => `<option value="${c}"${UI.cat === c ? ' selected' : ''}>Not buying ${esc(n)}</option>`).join('')}</select>`;

// ---------- pipeline ----------
function laneItem(a, reason, step) {
  const x = SX(a.id);
  return `<a class="li" href="${href('c', a.id, step)}">${itile(a.name, DB.accounts.indexOf(a))}<span class="lt"><span class="ln">${esc(nm(a))}${x && x.rec.trader ? ' <span class="tagd">trader</span>' : ''}</span><span class="lr2">${reason}</span></span>${x ? `<span class="tiles">${buys(x).slice(0, 4).map(c => tile(c, 1)).join('')}</span>` : '<span></span>'}<span class="chev side"></span></a>`;
}
function lane(id, ttl, rule, items, empty) {
  const n = UI.open['lane-' + id] ? 15 : 5;
  return `<div class="lane lane-${id}"><div class="lh2"><span class="h3t">${ttl}</span>${info(LNARR[id])}<span class="cnt2">${items.length}</span></div>${rule ? `<div class="rule">${rule}</div>` : ''}
    ${items.slice(0, n).join('') || `<div class="lempty">${empty}</div>`}
    ${items.length > 5 ? `<button class="lk more" data-tog="lane-${id}">${n === 5 ? 'Show ' + Math.min(10, items.length - 5) + ' more' : 'Show fewer'}</button>` : ''}</div>`;
}
function pipelinePage() {
  const list = mine().filter(a => a.kind !== 'new' || !isUnassigned(a)), D = due(list), F = falling(list), W = winBack(list), C = crossSell(list), M = traders(list), R = repeatAlerts(), prog = list.filter(a => !a.lostOn && inPlay(a));
  const rR = list.reduce((s, a) => s + revR(a), 0), rP = list.reduce((s, a) => s + ((SX(a.id) || {}).revP || 0), 0);
  const dueItems = D.map(a => { const s = status(a.id); const r = s.waiting ? 'Waiting on ' + s.waiting : s.overdue ? `<span class="late">Overdue since ${dd(a.nextOn)}</span>` : `${esc(a.nextStep || 'Next step')} · ${dd(a.nextOn)}`;
    return laneItem(a, r, ({ '2': '2a-1' }[s.next]) || s.next || '1'); });
  return `<div class="hd"><div><div class="eyebrow">${isTeam() ? who() : esc(VIEWER) + ' · ' + list.length + ' assigned companies'}</div><h1>Pipeline</h1></div></div>
   <div class="page">
   ${stats([['Revenue', inr(rR), `${RECENT().label} · ${pctS(rP, rR)} on ${PREV().label} · ${list.filter(a => revR(a) > 0).length} customers ordered`], ['Falling', F.length, 'down 30% or more', F.length ? 'warn' : '', 'data-goseg="fall"'], ['Win back', W.length, 'stopped a product', '', 'data-goseg="win"'], ['Cross-sell', C.length, 'peers buy more', '', 'data-goseg="cross"'], ['In progress', prog.length, 'a step done', '', 'data-flt-open="progress"']])}
   ${D.length ? `<div class="sech"><span class="h2">Due now</span><span class="h3">In progress, with the next step overdue, due in 7 days or waiting on someone</span></div><div class="lanes one">${lane('due', 'Due now', '', dueItems, '')}</div>` : ''}
   ${R.length ? card('repeat-alerts', 'Repeat order follow-ups', `${R.length} open task${R.length === 1 ? '' : 's'} · SAP through ${dd(SAPTO())}`, `<div class="hint">Based on the SAP file ending ${dd(SAPTO())}. The dates show how late each repeat was at that cutoff. Verify current SAP status before contacting the customer. Each task has a seven-day response window.</div>${R.map(r => row(`<span class="c1"><b>${esc(nm(r.a))}</b><span class="sub2">${esc(r.basis)} · expected ${dd(r.due)} · ${r.daysLate} day${r.daysLate === 1 ? '' : 's'} late as of ${dd(SAPTO())}</span></span><span class="sub2">Task open · act today</span>`, { click: `data-open-repeat="${r.a.id}"`, cls: 'two' })).join('')}`, true) : ''}
   <div class="sech"><span class="h2">Start here</span><span class="h3">From SAP, ${RECENT().label} against ${PREV().label}. Click a customer to open it.</span></div>
   <div class="lanes">
     ${lane('fall', 'Ask why it fell', 'Down 30% or more on the period before; most revenue lost first. Find out why before offering anything new.', F.map(a => laneItem(a, fallWhy(REC(a).fall), '2')), 'No falling customers.')}
     ${lane('win', 'Win back a product', `Still buying, but stopped a product they bought in ${PREV().label}; most revenue first.`, W.map(a => laneItem(a, winWhy(REC(a).win[0]), '2')), 'No stopped products.')}
     ${lane('cross', 'Cross-sell', 'Other customers who buy the same product also buy this; biggest accounts first.', C.map(a => laneItem(a, crossWhy(REC(a).cross[0]), '2')), 'No peer pattern strong enough.')}
   </div>
   ${M.length ? `<div class="hint">${M.length} of your customers look like traders or distributors: ${M.slice(0, 4).map(a => esc(nm(a))).join(', ')}${M.length > 4 ? ' and others' : ''}. For them, cross-selling means stocking more of the range for their own buyers.</div>` : ''}
   ${card('allcust', 'All my customers', `${list.length} · search and filter`, allList(list), UI.filter !== 'all' || !!UI.q || !!UI.cat)}
   </div>`;
}
function allList(list) {
  const rows = filterAccts(list), chip = (k, l) => `<span class="chip${UI.filter === k ? ' on' : ''}" data-flt="${k}">${l}</span>`;
  return `<div class="toolbar"><div class="chips">${chip('all', 'All')}${chip('progress', 'In progress')}${chip('overdue', 'Overdue')}${chip('fall', 'Falling')}${chip('one', 'One family')}${chip('new', 'New companies')}</div>
     <span class="sp"></span>${catSelect()}<input class="inp search" id="q" placeholder="Search customers" value="${esc(UI.q)}"></div>
   ${LH}${rows.slice(0, UI.show).map(acctRow).join('') || '<div class="hint big">No customers match.</div>'}
   ${rows.length > UI.show ? `<button class="lk more" data-more="1">Show ${Math.min(25, rows.length - UI.show)} more of ${rows.length - UI.show}</button>` : ''}`;
}

// ---------- customers ----------
function customerSelectionBar(page) {
  const a = UI.selectedCustomerPage === page && mine().find(x => x.id === UI.selectedCustomer); if (!a) return '';
  const open = DB.assessments.some(c => c.account === a.id && !c.lostOn && !DB.orders.some(o => o.need === c.need && o.po));
  return `<div class="selection-bar"><span><b>Selected:</b> ${esc(nm(a))}${isSecondary(a) ? ' · <span class="shared-tag">Secondary</span>' : ''}</span><span class="sp"></span><a class="btn ghost" href="${href('c', a.id)}">Open</a>${a.owner === VIEWER && !a.lostOn ? `<button type="button" class="btn ghost" data-give-access="${esc(a.id)}">Give access</button>` : ''}${!a.lostOn || open ? `<button type="button" class="btn ghost" data-mark-lost="${esc(a.id)}">Mark company or assessment as lost</button>` : '<span class="loss-tag">Already lost</span>'}<button type="button" class="lk" data-clear-customer="1">Clear selection</button></div>`;
}
function customersPage() {
  const team = isTeam(), scope = UI.scope || 'all', visible = DB.accounts.filter(a => a.kind !== 'new' || !isUnassigned(a));
  const own = team ? [] : visible.filter(isPrimary), sec = team ? [] : visible.filter(isSecondary);
  const all = team ? mine() : (scope === 'primary' ? own : scope === 'secondary' ? sec : [...own, ...sec]);
  const seg = UI.seg || 'all', q = UI.q.toLowerCase();
  const SEG = { fall: ['Falling', falling(all)], win: ['Win back', winBack(all)], cross: ['Cross-sell', crossSell(all)], trader: ['Traders / distributors', traders(all)], new: ['Newly assigned', all.filter(a => a.kind === 'new')], lost: ['Lost', all.filter(a => a.lostOn)], all: ['All', all.slice().sort((p, r) => rev(r) - rev(p))] };
  const base = q ? all.filter(a => a.name.toLowerCase().includes(q) || a.id.includes(q)).sort((p, r) => rev(r) - rev(p)) : SEG[seg][1];
  const list = base.filter(a => team ? (!UI.owner || a.owner === UI.owner) : true), n = UI.show;
  const scopeChips = team ? '' : `<div class="toolbar"><div class="chips"><span class="chip scope${scope === 'all' ? ' on' : ''}" data-scope="all">All <span class="cn">${own.length + sec.length}</span></span><span class="chip scope${scope === 'primary' ? ' on' : ''}" data-scope="primary">Primary · assigned to me <span class="cn">${own.length}</span></span><span class="chip scope${scope === 'secondary' ? ' on' : ''}" data-scope="secondary">Secondary · shared with me <span class="cn">${sec.length}</span></span></div></div>`;
  return `<div class="hd"><div><div class="eyebrow">${team ? 'All salespeople' : 'Assigned to ' + esc(VIEWER)} · company list</div><h1>Customers</h1></div></div>
   <div class="page">${customerSelectionBar('customers')}${scopeChips}${stats(Object.entries(SEG).filter(([k]) => k !== 'all').map(([k, [l, xs]]) => [l, xs.length, { fall: 'down 30% or more', win: 'stopped a product', cross: 'peers buy more', trader: 'stock the range', new: 'no SAP history yet', lost: 'marked lost' }[k], seg === k && !q ? 'sel' : '', `data-seg="${k}"`]))}
   <div class="toolbar"><div class="chips">${Object.entries(SEG).map(([k, [l, xs]]) => `<span class="chip${seg === k && !q ? ' on' : ''}" data-seg="${k}">${l} <span class="cn">${xs.length}</span></span>`).join('')}</div><span class="sp"></span>
     ${team ? `<select class="inp sel" id="ownf"><option value="">All salespeople</option>${L.executives.map(e => `<option value="${esc(e)}"${UI.owner === e ? ' selected' : ''}>${esc(e)}</option>`).join('')}</select>` : ''}<input class="inp search" id="q" placeholder="Search ${all.length} customers" value="${esc(UI.q)}"></div>
   <div class="lh cust"><span class="c1">Customer</span><span class="num">Revenue, all</span><span class="num">Change<span class="change-note">(recent vs before)</span></span><span class="num">Assessments</span><span>Buys</span><span>Last invoice</span><span></span></div>
   ${list.slice(0, n).map(a => { const x = SX(a.id), ch = x && x.revP ? Math.round((x.revR / x.revP - 1) * 100) : null, sr = isSecondary(a) ? sharedRecordFor(a) : null;
    return row(`<span class="c1 wt"><input type="checkbox" class="customer-pick" data-select-customer="${esc(a.id)}" aria-label="Select ${esc(nm(a))}"${UI.selectedCustomerPage === 'customers' && UI.selectedCustomer === a.id ? ' checked' : ''}>${itile(a.name, DB.accounts.indexOf(a))}<span><b>${esc(nm(a))}</b><span class="sub2 customer-owner">${esc(disp(a.owner) || 'Unassigned')}${a.lostOn ? ' · <span class="loss-tag">Lost</span>' : ''}${sr ? ' · <span class="shared-tag">Secondary</span> from ' + esc(sr.from) + ' until ' + dd(sr.until) : ''}</span></span></span><span class="num">${x ? inr(x.rev) : '—'}</span><span class="num ${ch != null && ch <= -30 ? 'neg' : ''}">${ch == null ? (x && x.revR ? 'new' : '—') : (ch > 0 ? '+' : '') + ch + '%'}</span><span class="num">${DB.assessments.filter(z => z.account === a.id && !z.lostOn && !DB.orders.some(o => o.need === z.need && o.po)).length}</span><span class="tiles">${x ? buys(x).map(c => tile(c, 1)).join('') : ''}</span><span class="sub2">${x ? dd(x.last) : '—'}</span><span class="chev side"></span>`, { click: `data-open="${a.id}"`, cls: 'cust' }); }).join('') || '<div class="hint big">None.</div>'}
   ${list.length > n ? `<button class="lk more" data-more="1">Show ${Math.min(25, list.length - n)} more of ${list.length - n}</button>` : ''}</div>`;
}

// ---------- new accounts ----------
function newAccountsPage() {
  const all = DB.accounts.filter(a => a.kind === 'new' && isUnassigned(a)), q = UI.q.trim().toLowerCase(), matched = all.filter(a => !q || a.name.toLowerCase().includes(q));
  const form = UI.addAcct ? `<div class="addt"><div class="gh"><span class="gt">Add a new company</span><span class="sp"></span><button class="lk" data-add-acct="0">Cancel</button></div><div class="gr3"><div class="f"><label class="l" for="na-name">Company name *</label><input class="inp" id="na-name" maxlength="120"></div><div class="f"><label class="l" for="na-ind">Industry</label><input class="inp" id="na-ind" list="na-segs" maxlength="120"><datalist id="na-segs">${PF.segs.map(s => `<option value="${esc(s.n)}">`).join('')}</datalist></div><div class="f"><label class="l" for="na-city">City</label><input class="inp" id="na-city" maxlength="60"></div></div><button class="btn pr" data-add-acct-save="1">Add company</button></div>` : '';
  return `<div class="hd"><div><div class="eyebrow">New business · marketing</div><h1>New accounts</h1><div class="meta">Companies without an assigned executive or SAP sale history.</div></div><span class="sp"></span><button class="btn pr" data-add-acct="1">+ Add a company</button></div>
    <div class="page">${stats([['Unassigned', all.length, 'awaiting an executive'], ['Research briefs', matched.filter(a => !!NEW_BRIEFS[a.id] || a.aiBriefDemo).length, 'drafts to verify']])}${form}
    <div class="hint">Assign an executive in the company header. The company then appears in that executive's lists.</div>
    <div class="toolbar"><span class="sp"></span><input class="inp search" id="q" placeholder="Search new companies" value="${esc(UI.q)}"></div>
    <div class="sech"><span class="h2">Awaiting assignment</span><span class="h3">${matched.length} companies</span></div>
    <div class="lh newacct"><span>Company</span><span>Owner</span><span>Current stage</span><span class="new-note">Next action</span><span class="new-brief">Brief</span><span></span></div>
    ${matched.map(a => { const st = status(a.id);
      return row(`<span class="c1"><b>${esc(nm(a))}</b><span class="sub2">${esc(a.industry || 'Industry to verify')}</span></span><span>${esc(disp(a.owner || 'Unassigned'))}</span><span>${esc(st.next ? STEPN[st.next] : 'Complete')}<span class="sub2">${st.done}/${st.total} stages</span></span><span class="c1 new-note">${esc(a.nextStep || 'Assign an executive')}<span class="sub2">${a.nextOn ? dd(a.nextOn) : 'Date not set'}</span></span><span class="new-brief">${NEW_BRIEFS[a.id] || a.aiBriefDemo ? pill('p-wa', 'Draft ready') : pill('p-nu', 'Pending')}</span><span class="chev side"></span>`, { click: `data-open="${a.id}"`, cls: 'newacct' }); }).join('') || '<div class="hint big">No companies in this group.</div>'}
    </div>`;
}

// ---------- reviews: five analyses from SAP + SOP records ----------
const INTEL = [['ws', 'White space'], ['aff', 'Product affinity'], ['radar', 'Reorder radar'], ['score', 'Salesperson scorecard'], ['wins', 'Cross-sell wins']];
const SOPT = [['team', 'Team review'], ['tracker', 'Opportunity tracker'], ['kpi', 'Monthly KPIs'], ['assess', 'Assessment'], ['matrix', 'Purchase matrix']];
const scopeIds = () => new Set(mine().map(a => a.id));
function explain(what, how, basis) { return `<div class="explain"><div class="ex1">${what}</div><div class="ex2"><span><b>How to use it</b> ${how}</span><span><b>Basis</b> ${basis}</span></div></div>`; }
const matrixHead = last => `<div class="mrow mh"><span class="mc1">Customer</span>${ORDER.map(c => `<span class="mcell">${tile(c, 1)}</span>`).join('')}<span class="num">${last}</span></div>`;
const cellBuy = (v, mx, c) => { const al = 0.12 + 0.88 * Math.sqrt(v / mx); return `<span class="mcell"><span class="mb${al > 0.55 ? ' hi' : ''}" style="--al:${al.toFixed(2)}" title="${esc(CATN[c])}: ${inr(v)}">${inrShort(v)}</span></span>`; };
function wsPage() {
  const I = J.intel, ids = scopeIds(), rows = Object.entries(I.ws).filter(([id]) => ids.has(id) && ACC(id)).map(([id, w]) => ({ id, a: ACC(id), w, top: Math.max(...Object.values(w.cells).map(c => c.pot)) })).sort((p, q) => q.top - p.top);
  const n = UI.show, byCat = {}; rows.forEach(r => Object.entries(r.w.cells).forEach(([c, v]) => { byCat[c] = (byCat[c] || 0) + v.pot; }));
  const big = Object.entries(byCat).sort((p, q) => q[1] - p[1])[0];
  return explain('Each customer against the product families. Filled cells are what they buy; outlined cells are what they could buy, sized from comparable customers.', 'Start with the customers whose biggest gap is largest. Hover an outlined cell for the evidence; open the customer to plan the visit.', `For a family a customer does not buy: among customers with the same main family who buy it, the median share it takes, applied to this customer's revenue (capped at their revenue). At least 5 comparable customers. SAP ${dd(J.meta.dataFrom)} to ${dd(SAPTO())}.`)
    + stats([['Customers with a gap', rows.length, 'at least one sized gap'], ['Biggest gap, summed', inr(rows.reduce((s, r) => s + r.top, 0)), 'largest gap per customer'], ['Largest family gap', big ? CATN[big[0]] : '—', big ? inr(big[1]) + ' across customers' : '']])
    + `<div class="mlegend"><span><i class="lg1"></i>buys now (darker = more ₹)</span><span><i class="lg2"></i>gap, with potential ₹</span><span><i class="lg3"></i>no evidence</span></div>`
    + `<div class="matrix">${matrixHead('Biggest gap')}${rows.slice(0, n).map(r => { const x = SX(r.id), mx = Math.max(...ORDER.map(c => x.cats[c] || 0), 1);
      return `<div class="mrow" data-open="${r.id}"><span class="mc1"><b>${esc(nm(r.a))}</b><span class="sub2">${esc(disp(r.a.owner))} · ${inr(x.rev)}</span></span>${ORDER.map(c => { const v = x.cats[c] || 0, g = r.w.cells[c];
        if (v) return cellBuy(v, mx, c);
        if (g) return `<span class="mcell"><span class="mg" title="${g.n} of ${g.of} customers whose main family is ${esc(CATN[r.w.main])} also buy ${esc(CATN[c])}; median ${Math.round(g.share * 100)}% of their revenue. Potential ≈ ${inr(g.pot)}.">≈${inrShort(g.pot)}</span></span>`;
        return '<span class="mcell"><span class="me">·</span></span>'; }).join('')}<span class="num">${inr(r.top)}</span></div>`; }).join('')}</div>`
    + (rows.length > n ? `<button class="lk more" data-more="1">Show more of ${rows.length}</button>` : '');
}
function affPage() {
  const I = J.intel, heat = v => { if (v == null) return '<span class="me">—</span>'; const al = v >= 1 ? Math.min(0.9, (v - 1) / 2 * 0.85 + 0.12) : Math.min(0.55, (1 - v) * 0.6); return `<span class="mb ${v >= 1 ? 'pos' : 'neg'}${al > 0.55 ? ' hi' : ''}" style="--al:${al.toFixed(2)}">${v.toFixed(2)}</span>`; };
  const paths = I.paths.slice(0, 10), pmax = Math.max(...paths.map(p => p[2]), 1);
  const myP = new Set(mine().flatMap(a => (SX(a.id) || { invoices: [] }).invoices.flatMap(i => i.l.map(l => l[0]))));
  const rules = I.rules.filter(r => UI.affAll || myP.has(r[0])).slice(0, 20), cs = ORDER.filter(c => I.catCount[c]);
  return explain('Which product families and products are bought together, and in what order customers add them.', 'Lift above 1 means customers who buy the row family buy the column family more often than average: a natural next offer. Adoption paths show what customers added next, and how long it took.', `Customers buying at least ₹ 25,000 of a family or product in the SAP file (${I.nCust} customers). Lift = share of row buyers who also buy the column, divided by the column's share of all customers.`)
    + `<div class="two"><div class="panel"><div class="ph2">Family pairs: lift${info('For each pair of families: of customers buying the row family, the share who also buy the column family, divided by the column\'s share of all customers.')}</div><div class="sub2">Rows: customers who buy. Columns: also buy. Green above 1, grey below.</div>
      <div class="hm" style="--n:${cs.length}"><div class="hmr hmh"><span></span>${cs.map(c => `<span>${tile(c, 1)}</span>`).join('')}</div>${cs.map(x => `<div class="hmr"><span>${tile(x, 1)} <span class="sub2">${I.catCount[x] || 0}</span></span>${cs.map(y => `<span title="${x === y ? '' : `${Math.round((I.catconf[x][y] || 0) * 100)}% of ${CATN[x]} buyers also buy ${CATN[y]}`}">${heat(I.catlift[x][y])}</span>`).join('')}</div>`).join('')}</div></div>
     <div class="panel"><div class="ph2">Adoption paths${info('Customers who first bought one family and later added another within the SAP file, with the median months between the first invoice of each.')}</div><div class="sub2">Customers who added the second family after buying the first; median months to add.</div>
       ${paths.map(p => `<div class="path"><span class="pth">${tile(p[0], 1)}<span class="arr">→</span>${tile(p[1], 1)}</span><span class="pbar"><i style="width:${Math.round(p[2] / pmax * 100)}%"></i></span><span class="pn">${p[2]} customers</span><span class="sub2">${p[3]} months</span></div>`).join('') || '<div class="hint">Not enough history for adoption paths.</div>'}</div></div>`
    + `<div class="sech"><span class="h2">Product pairs</span><span class="h3">${UI.affAll ? 'All products' : 'Products ' + (isTeam() ? 'the team\'s' : 'your') + ' customers buy'} · <button class="lk" data-affall="1">${UI.affAll ? 'Show my products only' : 'Show all products'}</button></span></div>`
    + `<div class="lh rule2"><span class="c1">If a customer buys</span><span class="c1">Offer</span><span class="num">Customers</span><span class="num">Confidence</span><span class="num">Lift</span></div>`
    + (rules.map(r => row(`<span class="c1 wt">${tile(prodCat(r[0]), 1)}<span>${esc(prodName(r[0]))}<span class="sub2">${r[6]} customers buy it</span></span></span><span class="c1 wt">${tile(prodCat(r[1]), 1)}<span>${esc(prodName(r[1]))}</span></span><span class="num">${r[2]}</span><span class="num">${Math.round(r[4] * 100)}%</span><span class="num"><b>${r[5]}×</b></span>`, { cls: 'rule2' })).join('') || '<div class="hint big">No strong pair among these products.</div>');
}
function radarPage() {
  const I = J.intel, ids = scopeIds(), seg = UI.rseg || 'late', all = I.radar.filter(r => ids.has(r.id) && ACC(r.id));
  const SEGS = [['late', 'Late to reorder'], ['At risk', 'At risk'], ['Needs attention', 'Needs attention'], ['Champion', 'Champions'], ['Loyal', 'Loyal'], ['Steady', 'Steady']];
  const list = (seg === 'late' ? all.filter(r => r.late) : all.filter(r => r.seg === seg)).sort((p, q) => q.rev - p.rev), late = all.filter(r => r.late);
  return explain('Each customer\'s own ordering rhythm, and who has gone quiet against it. A customer who usually orders every 15 days and has not ordered for 60 is a warning before the revenue shows a fall.', 'Call the late customers first, biggest first; ask about their next requirement before talking about anything new. Champions are where a new family is easiest to place.', `Order days (SO dates) in the SAP file to ${dd(SAPTO())}. Usual gap = median days between orders. Late = days since the last order more than twice the usual gap and over 30 days. Segments from recency, frequency and revenue, each scored 1 to 5 (RFM).`)
    + stats([['Late to reorder', late.length, `as of ${dd(SAPTO())}`, late.length ? 'warn' : ''], ['Revenue at stake', inr(late.reduce((s, r) => s + r.rev, 0)), 'SAP-period revenue of late customers'], ['Champions', all.filter(r => r.seg === 'Champion').length, 'recent, frequent, large'], ['At risk', all.filter(r => r.seg === 'At risk').length, 'large, but not recent']])
    + `<div class="chips">${SEGS.map(([k, l]) => `<span class="chip${seg === k ? ' on' : ''}" data-rseg="${k}">${l} <span class="cn">${k === 'late' ? late.length : all.filter(r => r.seg === k).length}</span></span>`).join('')}</div>`
    + `<div class="lh rad"><span class="c1">Customer</span><span class="num">Usually orders every</span><span>Last order</span><span class="num">Days since</span><span>Against usual</span><span class="num">Revenue</span><span>Segment</span></div>`
    + (list.slice(0, UI.show).map(r => { const a = ACC(r.id); return row(`<span class="c1 wt">${itile(a.name, DB.accounts.indexOf(a))}<span><b>${esc(nm(a))}</b><span class="sub2">${esc(disp(a.owner))} · ${r.orders} order days</span></span></span><span class="num">${r.medGap} days</span><span class="sub2">${dd(r.last)}</span><span class="num">${r.since}</span><span><span class="meter wide${r.ratio > 2 ? ' bad' : ''}"><i style="width:${Math.min(100, Math.round(r.ratio / 6 * 100))}%"></i></span><span class="sub2"> ${r.ratio}×</span></span><span class="num">${inr(r.rev)}</span><span>${pill(r.seg === 'Champion' || r.seg === 'Loyal' ? 'p-ok' : r.seg === 'At risk' ? 'p-er' : r.seg === 'Needs attention' ? 'p-wa' : 'p-nu', r.seg)}</span>`, { click: `data-open="${r.id}"`, cls: 'rad' }); }).join('') || '<div class="hint big">No customers in this group.</div>')
    + (list.length > UI.show ? `<button class="lk more" data-more="1">Show more of ${list.length}</button>` : '');
}
function scorePage() {
  const I = J.intel, ids = scopeIds(), rows = Object.entries(I.score).filter(([e]) => isTeam() || e === VIEWER).sort((p, q) => q[1].revR - p[1].revR);
  const tot = rows.reduce((s, [, v]) => ({ c: s.c + v.customers, single: s.single + v.single }), { c: 0, single: 0 });
  return explain('Each salesperson\'s book, measured the way the SOP cares about: how many families each customer buys, how much white space is left, who is going quiet, and what was actually cross-sold.', 'Low families per customer with large white space means the most to gain from cross-selling. Late reorders are the first calls of the week. Wins show who is already doing it; ask them how.', `SAP billing lines ${dd(J.meta.dataFrom)} to ${dd(SAPTO())}. Customers are owned by the salesperson with the most revenue on them. White space: each customer's biggest sized gap, summed.`)
    + stats([['Customers ordering', tot.c, RECENT().label], ['Buy one family only', `${tot.single} of ${tot.c}`, Math.round(tot.single / Math.max(1, tot.c) * 100) + '% of customers'], ['Cross-sell wins', I.wins.filter(w => ids.has(w.id)).length, 'new family, recent window']])
    + `<div class="lh scr"><span class="c1">Salesperson</span><span class="num">Customers</span><span class="num">Revenue, recent</span><span class="num">Change</span><span class="num">Families per customer</span><span class="num">One family only</span><span class="num">White space</span><span class="num">Late</span><span class="num">Wins</span><span>By month</span></div>`
    + rows.map(([e, v], i) => { const ch = v.revP ? Math.round((v.revR / v.revP - 1) * 100) : null, me = e === VIEWER;
      return row(`<span class="c1 wt">${itile(e, i)}<span><b>${esc(e)}</b>${me ? '<span class="sub2">you</span>' : `<span class="sub2">${v.accounts} accounts</span>`}</span></span><span class="num">${v.customers}</span><span class="num">${inr(v.revR)}</span><span class="num ${ch != null && ch < 0 ? 'neg' : ''}">${ch == null ? '—' : (ch > 0 ? '+' : '') + ch + '%'}</span><span class="num"><b>${v.catsPer.toFixed(2)}</b></span><span class="num">${v.single} <span class="sub2">(${Math.round(v.single / Math.max(1, v.customers) * 100)}%)</span></span><span class="num">${inr(v.ws)}</span><span class="num">${v.late}</span><span class="num">${v.wins}</span><span>${spark(v.trend)}</span>`, { on: me, cls: 'scr', click: `data-viewas="${esc(e)}"` }); }).join('')
    + `<div class="hint">Click a row to view the pipeline as that salesperson.</div>`;
}
function winsPage() {
  const I = J.intel, ids = scopeIds(), ws = I.wins.filter(w => ids.has(w.id) && ACC(w.id)).sort((p, q) => q.rev - p.rev);
  const byCat = {}; ws.forEach(w => { byCat[w.cat] = (byCat[w.cat] || 0) + 1; }); const stuck = ws.filter(w => w.months >= 3).length;
  return explain('Customers who started buying a new product family in the recent window. These are real cross-sells, found in SAP whether or not anyone planned them.', 'Ask the salesperson what worked and repeat it with similar customers. A win bought in 3 or more months has stuck; one bought once is still a trial and worth a follow-up call.', `A family with at least ₹ 25,000 in ${RECENT().label}, none in ${PREV().label}, from a customer already buying another family. SAP.`)
    + stats([['Cross-sell wins', ws.length, isTeam() ? 'whole team' : 'your customers'], ['Revenue added', inr(ws.reduce((s, w) => s + w.rev, 0)), 'in the new families'], ['Stuck', `${stuck} of ${ws.length}`, 'bought in 3 or more months'], ['Most added', Object.entries(byCat).sort((p, q) => q[1] - p[1]).map(([c, n]) => CATN[c] + ' ' + n).slice(0, 2).join(', ') || '—']])
    + `<div class="lh win"><span class="c1">Customer</span><span>Was buying</span><span>Added</span><span class="num">Revenue added</span><span>First invoice</span><span class="num">Months bought</span><span>Salesperson</span></div>`
    + (ws.map(w => { const a = ACC(w.id); return row(`<span class="c1 wt">${itile(a.name, DB.accounts.indexOf(a))}<span><b>${esc(nm(a))}</b></span></span><span class="tiles">${w.from.map(c => tile(c, 1)).join('')}</span><span class="tiles">${tile(w.cat)}</span><span class="num">${inr(w.rev)}</span><span class="sub2">${dd(w.first)}</span><span class="num">${w.months >= 3 ? pill('p-ok', w.months + ' months') : pill('p-wa', w.months + (w.months > 1 ? ' months' : ' month'))}</span><span class="sub2">${esc(w.owner)}</span>`, { click: `data-open="${w.id}"`, cls: 'win' }); }).join('') || '<div class="hint big">No cross-sell wins among these customers.</div>');
}
const STG = [['2', 'Need punched in'], ['3', 'Needs captured'], ['4', 'Plant answered'], ['5', 'Offer entered'], ['6', 'Trial done'], ['7', 'PO received'], ['8', 'Repeat forecast']];
function oppOf(a) {
  const x = recs(a.id); if (!x.n || !x.n.punchedOn) return null; const m = doneMap(a.id);
  const done = ['2', '3', '4', '5', '6', '7', '8'].filter(s => m[s]), at = done.at(-1) || '2', pk = (x.n.products || [])[0], price = x.o && x.o.price, vol = x.n.volumeMonth || 0;
  const stageName = at === '8' ? 'Repeat forecast' : at === '7' ? (x.d.dispatchedOn ? 'Dispatched' : 'PO received') : at === '6' ? (x.s.result === 'Accepted' ? 'Trial accepted' : 'Trial: ' + x.s.result) : at === '5' ? 'Offer entered' : at === '4' ? 'Plant answered' : at === '3' ? 'Needs captured' : 'Need punched in';
  const waiting = x.f && !x.f.feasible && (x.f.thread || []).length ? 'Waiting on Plant' : x.o && x.o.managementRequestedAt && !commercialReady(x.o) ? 'Waiting on Management' : '';
  return { a, x, at, stageName, waiting, pk, type: /^Win/.test(x.n.why || '') ? 'Win back' : /^Cross/.test(x.n.why || '') ? 'Cross-sell' : 'Need', vol, value: vol * (price || x.n.targetPrice || 0), age: daysBetween(x.n.punchedOn, today()) };
}
const kpiMonths = () => { const t = today(), d = new Date(t.slice(0, 8) + '01T00:00:00'), out = []; for (let i = 2; i >= 0; i--) { const z = new Date(d); z.setMonth(d.getMonth() - i); out.push(isoOf(z).slice(0, 7)); } return out; };
const inM = (iso, m) => iso && iso.slice(0, 7) === m;
function reviewsPage() {
  const r = NAV.rev, list = mine();
  const tabs = `<div class="tabs2">${INTEL.map(([k, l]) => `<a class="tab2${r === k ? ' on' : ''}" href="${href('reviews', k)}">${l}</a>`).join('')}<span class="tabsep">SOP records, demo</span>${SOPT.map(([k, l]) => `<a class="tab2 demo${r === k ? ' on' : ''}" href="${href('reviews', k)}">${l}</a>`).join('')}</div>`;
  const head = sfx => `<div class="hd"><div><div class="eyebrow">${isTeam() ? who() : esc(VIEWER) + ' · my customers'}${sfx}</div><h1>Reviews</h1></div></div>${tabs}`;
  const IF = { ws: wsPage, aff: affPage, radar: radarPage, score: scorePage, wins: winsPage }[r];
  if (IF) return head(' · from SAP') + `<div class="page">${IF()}</div>`;
  const intro = { team: 'Each salesperson\'s customers in progress, for the weekly meeting.', tracker: 'Every open opportunity: what is being sold, to whom, at which step, and what happens next.', kpi: 'The SOP\'s measures, month by month, for the monthly review.', assess: 'Which customers have been assessed for cross-selling, and what was found.', matrix: 'Who buys what: customers against the product families, from SAP. Empty cells are the gaps; outlined ones are the gaps SAP points to.' }[r] || '';
  let body = `<div class="intro">${intro} <span class="demo-note">Opportunities, visits and trials are demo records on real customers; revenue and families are SAP.</span></div>`;
  if (r === 'team') {
    const people = isTeam() ? L.executives.filter(e => list.some(a => a.owner === e && status(a.id).started)) : [VIEWER];
    body += stats(people.slice(0, 6).map(e => { const xs = list.filter(a => a.owner === e), s = xs.map(a => status(a.id)); return [esc(e), `${s.filter(x => x.started).length} in progress`, `${xs.length} customers · ${s.filter(x => x.overdue).length} overdue`, s.filter(x => x.overdue).length ? 'warn' : '', '', `${esc(e)}'s customers. In progress: at least one SOP step recorded. Overdue: the next step's date has passed. Demo records.`]; }))
      + people.map(e => { const xs = list.filter(a => a.owner === e && status(a.id).started); return xs.length ? card('ex-' + e, esc(e), `${xs.length} in progress · ${xs.filter(a => status(a.id).overdue).length} overdue`, LH + xs.map(acctRow).join(''), e === VIEWER || isTeam()) : ''; }).join('')
      + `<div class="narrow">${grp('w1', 'This week\'s review', view([['By', val('wk', 'by')], ['On', val('wk', 'on', dd)], ['Note', val('wk', 'note')], ['Action', val('wk', 'action')], ['Due', val('wk', 'actionBy', dd)]]), dsel('wk', 'by', 'Reviewed by', L.reviewers) + txt('wk', 'on', 'On', { type: 'date' }) + txt('wk', 'note', 'Review note', { area: 1 }) + txt('wk', 'action', 'Action agreed') + txt('wk', 'actionBy', 'By', { type: 'date' }))}</div>`;
  }
  if (r === 'tracker') {
    const ops = list.map(oppOf).filter(Boolean), sel = UI.stg || '', cnt = s => ops.filter(o => o.at === s).length;
    body += `<div class="funnel">${STG.map(([s, l]) => `<button class="fs${sel === s ? ' on' : ''}" data-stg="${s}"><span class="fn">${cnt(s)}</span><span class="fl">${l}${info(FNARR[s])}</span></button>`).join('<span class="farrow">›</span>')}</div>`
      + stats([['Open opportunities', ops.filter(o => o.at < '7').length, 'before a PO'], ['Value a month', inr(ops.filter(o => o.at < '7').reduce((s, o) => s + o.value, 0)), 'volume × price per unit'], ['Waiting on Plant or Management', ops.filter(o => o.waiting).length, '', ops.filter(o => o.waiting).length ? 'warn' : ''], ['Won', ops.filter(o => o.at >= '7').length, 'PO received']])
      + `<div class="lh opp"><span class="c1">Customer</span><span class="c1">Opportunity</span><span>Step</span><span class="num">Qty a month</span><span class="num">Value a month</span><span class="c1">Next action</span><span class="num">Age</span></div>`
      + (ops.filter(o => !sel || o.at === sel).sort((p, q) => p.at.localeCompare(q.at) || q.value - p.value).map(o => { const st = status(o.a.id);
        return row(`<span class="c1 wt">${itile(o.a.name, DB.accounts.indexOf(o.a))}<span><b>${esc(nm(o.a))}</b><span class="sub2">${esc(disp(o.a.owner))}</span></span></span><span class="c1 wt">${o.pk ? tile(prodCat(o.pk), 1) : ''}<span>${o.pk ? esc(prodName(o.pk)) : '—'}<span class="sub2">${o.type}</span></span></span><span>${o.at >= '7' ? pill('p-ok', o.stageName) : o.waiting ? pill('p-wa', o.waiting) : pill('p-nu', o.stageName)}</span><span class="num">${o.vol ? nf(o.vol) : '—'}</span><span class="num">${o.value ? inr(o.value) : '—'}</span><span class="c1 todo">${esc(o.a.nextStep || '—')}<span class="sub2">${st.overdue ? '<span class="late">Overdue · ' + dd(o.a.nextOn) + '</span>' : dd(o.a.nextOn)}</span></span><span class="num sub2">${o.age} days</span>`, { click: `data-open="${o.a.id}"`, cls: 'opp' }); }).join('') || '<div class="hint big">No opportunities at this step.</div>')
      + (() => { const log = []; ops.forEach(o => { const x = o.x, c = nm(o.a);
        (x.f ? x.f.thread || [] : []).forEach(m => log.push([m.on, c, m.who, 'Feasibility: ' + m.text])); (x.o ? x.o.thread || [] : []).forEach(m => log.push([m.on, c, m.who, 'Commercial: ' + m.text]));
        log.push([x.n.punchedOn, c, disp(o.a.owner), 'Need punched in: ' + (o.pk ? prodName(o.pk) : '')]); if (x.s && x.s.trialOn) log.push([x.s.trialOn, c, disp(o.a.owner), 'Trial: ' + x.s.result]); if (x.d && x.d.poDate) log.push([x.d.poDate, c, disp(o.a.owner), 'PO received, ' + nf(x.d.qty)]); });
        log.sort((a, b) => a[0] < b[0] ? 1 : -1);
        return card('log', 'Action log', `${log.length} entries · latest ${log[0] ? dd(log[0][0]) : '—'}`, log.slice(0, 60).map(([d, c, w, t]) => row(`<span class="sub2">${dd(d)}</span><span class="c1">${esc(t)}<span class="sub2">${esc(c)} · ${esc(w)}</span></span>`, { cls: 'log' })).join('')); })();
  }
  if (r === 'kpi') {
    const X = list.map(a => ({ a, ...recs(a.id) })), MS = kpiMonths();
    const m = mo => { const cum = X.filter(x => x.p && x.p.on && x.p.on.slice(0, 7) <= mo).length, trials = X.filter(x => x.s && inM(x.s.trialOn, mo)), pos = X.filter(x => x.d && inM(x.d.poDate, mo));
      return { pf: X.filter(x => x.p && inM(x.p.on, mo)).length, cov: Math.round(cum / Math.max(1, list.length) * 1000) / 10, need: X.filter(x => x.n && inM(x.n.punchedOn, mo)).length, trials: trials.length, acc: trials.filter(x => x.s.result === 'Accepted').length,
        offers: X.filter(x => x.o && inM(x.o.on, mo) && x.o.outcome === 'Order approved').length, pos: pos.length, q: pos.reduce((s, x) => s + (x.d.qty || 0), 0), rev: pos.reduce((s, x) => s + (x.d.qty || 0) * (x.o.price || 0), 0), mar: pos.reduce((s, x) => s + (x.d.qty || 0) * ((x.o.price || 0) - (x.o.cost || 0)), 0),
        rep: X.filter(x => x.u && x.u.feedback && x.d && inM(x.d.dispatchedOn, mo)).length }; };
    const M = MS.map(m), cur = M[2], prev = M[1], pm = MON[+MS[1].slice(5) - 1], cm = MON[+MS[2].slice(5) - 1];
    const delta = (a, b) => a === b ? '' : (a > b ? 'up ' : 'down ') + Math.round(Math.abs(a - b) * 10) / 10 + ' on ' + pm;
    const ROWS = [['Customer coverage', 'share of customers assessed (cumulative)', v => v.cov + '%'], ['Customers assessed', 'met and assessed in the month', v => v.pf], ['Qualified opportunities', 'needs punched in', v => v.need], ['Offers approved', 'commercial step', v => v.offers], ['Trial success', 'accepted / completed', v => v.trials ? `${v.acc} of ${v.trials}` : '—'], ['Cross-selling conversion', 'POs from the SOP', v => v.pos], ['Additional volume', 'quantity on those POs', v => v.q ? nf(v.q) : '—'], ['Additional revenue', 'volume × price', v => v.rev ? inr(v.rev) : '—'], ['Additional margin', 'volume × (price − cost)', v => v.mar ? inr(v.mar) : '—'], ['Repeat-order rate', 'dispatched orders with feedback', v => v.rep], ['Briefing coverage', 'per launch note', () => '—'], ['Approved deck usage', 'per launch note', () => '—']];
    body += stats([[`Coverage, ${cm}`, cur.cov + '%', delta(cur.cov, prev.cov) ? delta(cur.cov, prev.cov) + ' pts' : '', '', '', KNARR['Customer coverage']], [`Opportunities, ${cm}`, cur.need, delta(cur.need, prev.need), '', '', KNARR['Qualified opportunities']], [`Conversions, ${cm}`, cur.pos, delta(cur.pos, prev.pos), '', '', KNARR['Cross-selling conversion']], [`Additional qty, ${cm}`, cur.q ? nf(cur.q) : '—', 'SOP POs', '', '', KNARR['Additional volume']]])
      + `<div class="kgrid"><div class="kh"><span>SOP measure</span>${MS.map(mo => `<span class="num">${mlab(mo)}</span>`).join('')}</div>${ROWS.map(([l, s, f]) => `<div class="kr"><span class="c1"><span class="krl">${l}${info(KNARR[l])}</span><span class="sub2">${s}</span></span>${M.map(v => `<span class="num">${f(v)}</span>`).join('')}</div>`).join('')}</div>`
      + `<div class="hint">Briefing coverage and deck usage count from launch notes, which are not in the CRM yet.</div>`
      + `<div class="narrow">${grp('mo1', 'Corrective actions', view([['By', val('mo', 'by')], ['On', val('mo', 'on', dd)], ['Actions', val('mo', 'action')], ['Due', val('mo', 'actionBy', dd)]]), dsel('mo', 'by', 'Reviewed by', L.reviewers) + txt('mo', 'on', 'On', { type: 'date' }) + txt('mo', 'action', 'Corrective actions', { area: 1 }) + txt('mo', 'actionBy', 'By', { type: 'date' }))}</div>`;
  }
  if (r === 'assess') {
    const xs = list.filter(a => SX(a.id)).sort((a, b) => rev(b) - rev(a)), f = UI.asf || 'all', done = xs.filter(a => { const p = recs(a.id).p; return p && p.on; });
    const rows = f === 'done' ? done : f === 'todo' ? xs.filter(a => !done.includes(a)) : xs;
    body += stats([['Assessed', `${done.length} of ${xs.length}`, Math.round(done.length / Math.max(1, xs.length) * 100) + '% coverage'], ['With a need', xs.filter(a => recs(a.id).n && recs(a.id).n.punchedOn).length, 'qualified'], ['Falling, not yet assessed', xs.filter(a => REC(a).fall && !done.includes(a)).length, 'start with these', 'warn']])
      + `<div class="chips">${[['all', 'All'], ['done', 'Assessed'], ['todo', 'Not assessed']].map(([k, l]) => `<span class="chip${f === k ? ' on' : ''}" data-asf="${k}">${l}</span>`).join('')}</div>`
      + `<div class="lh asr2"><span class="c1">Customer</span><span>Buys</span><span class="c1">SAP signal</span><span>Assessed</span><span class="c1">Finding</span><span>Need</span></div>`
      + rows.slice(0, UI.show).map(a => { const z = recs(a.id), x = SX(a.id), p = z.p && z.p.on ? z.p : null, o = oppOf(a);
        const finding = o ? esc(o.type + ': ' + (o.pk ? prodName(o.pk) : '')) : p ? esc(p.competitorNote || (p.competitor === 'Yes' ? 'Buys from a competitor' : 'Reason not recorded')) : '';
        return row(`<span class="c1 wt">${itile(a.name, DB.accounts.indexOf(a))}<span><b>${esc(nm(a))}</b><span class="sub2">${esc(disp(a.owner))}</span></span></span><span class="tiles">${buys(x).map(c => tile(c, 1)).join('')}</span><span class="c1 sub2">${esc(recLine(a))}</span><span>${p ? pill('p-ok', dd(p.on)) : pill('p-nu', 'Not yet')}</span><span class="c1 sub2">${finding || '—'}</span><span>${o ? pill(o.at >= '7' ? 'p-ok' : 'p-nu', o.stageName) : '—'}</span>`, { click: `data-open="${a.id}"`, cls: 'asr2' }); }).join('')
      + (rows.length > UI.show ? `<button class="lk more" data-more="1">Show more of ${rows.length}</button>` : '');
  }
  if (r === 'matrix') {
    const xs = list.filter(a => SX(a.id)).sort((a, b) => rev(b) - rev(a)), n = UI.show, mx = Math.max(...xs.map(a => Math.max(...ORDER.map(c => SX(a.id).cats[c] || 0))), 1);
    const sugg = a => { const r2 = REC(a), s = {}; (r2.cross || []).forEach(c => { s[prodCat(c[0])] ||= 'peers: ' + prodName(c[0]); }); (r2.win || []).forEach(w => { if (!SX(a.id).cats[prodCat(w[0])]) s[prodCat(w[0])] = 'stopped: ' + prodName(w[0]); }); return s; };
    body += `<div class="mlegend"><span><i class="lg1"></i>buys (darker = more ₹)</span><span><i class="lg2"></i>gap SAP points to</span><span><i class="lg3"></i>not buying</span></div>`
      + `<div class="matrix">${matrixHead('Revenue')}${xs.slice(0, n).map(a => { const x = SX(a.id), s = sugg(a);
        return `<div class="mrow" data-open="${a.id}"><span class="mc1"><b>${esc(nm(a))}</b><span class="sub2">${esc(disp(a.owner))}</span></span>${ORDER.map(c => { const v = x.cats[c] || 0; if (v) return cellBuy(v, mx, c);
          return s[c] ? `<span class="mcell"><span class="mg" title="${esc(s[c])}">${esc(s[c].split(':')[0])}</span></span>` : '<span class="mcell"><span class="me">·</span></span>'; }).join('')}<span class="num">${inr(x.rev)}</span></div>`; }).join('')}</div>`
      + (xs.length > n ? `<button class="lk more" data-more="1">Show more of ${xs.length}</button>` : '') + `<div class="hint">Revenue by family, SAP ${dd(J.meta.dataFrom)} to ${dd(SAPTO())}. Outlined cells: the customer does not buy the family, and SAP shows peers buying it or the customer stopping it. Click a row to open the customer.</div>`;
  }
  return head('') + `<div class="page">${body}</div>`;
}

// ---------- admin and queues ----------
const MODEL = {
  accounts: ['Every customer as a CRM account: SAP sold-to parties plus new companies', '0, 1, 9'], profiles: ['Understanding of the customer (2a-1)', '2a-1'], needs: ['A need punched in at 2a-3: attributes, application, target price, volume and MOQ', '2a-2, 2a-3'],
  requirements: ['What the executive gets from the customer at step 3', '3'], specs: ['Specification, versioned. Step 3 writes v1; edits at the sample or the PO write a new version', '3, 6, 7'], feasibility: ['Plant / Technical answer, with messages until consensus', '4'],
  offers: ['Commercial offer: Marketing proposes, Management fills when asked', '5'], samples: ['Sample against a spec version, QA checks, dispatch and the customer\'s trial feedback', '6'], orders: ['PO and its execution, synced from SAP billing lines', '7'],
  followups: ['After use: feedback and repeat forecast', '8'], assessments: ['One ID per assessment cycle; previous cycles stay in history', '2a-3'], tasks: ['Task manager over the SOP', 'all'], meetings: ['Booked meetings, transcripts, recordings and outcomes', 'all'],
  shares: ['Time-bound secondary access to an account', 'all'], feedbackEmails: ['Post-invoice feedback email drafts', '7'], feedbackResponses: ['Customer feedback form responses', '8'], reviews: ['Weekly and monthly review entries', '9'],
};
function adminPage() {
  return `<div class="hd"><div><div class="eyebrow">Admin</div><h1>Data model</h1></div><span class="sp"></span><button class="btn" id="dl2">Download CRM data (JSON)</button></div><div class="page split">
  <section class="col see">${stats([['Record types', Object.keys(MODEL).length], ['Records', Object.keys(MODEL).reduce((s, k) => s + (DB[k] || []).length, 0)], ['Customers in SAP', Object.keys(J.sap).length]])}
   ${Object.entries(MODEL).map(([k, [d, s]]) => row(`<span class="c1"><b>${k}</b><span class="sub2">${esc(d)}</span></span><span class="sub2">step ${esc(s)}</span><span class="num">${(DB[k] || []).length}</span><span class="chev side"></span>`, { click: `data-drawer="rec:${k}"`, cls: 'mdl' })).join('')}</section>
  <section class="col fill">${card('lk', 'Dropdown lists', Object.keys(L).length + ' lists', view(Object.entries(L).map(([k, v]) => [esc(k), (Array.isArray(v) ? v.length : Object.keys(v).length) + ' values'])), true)}
   ${card('ref', 'Reference data', 'SAP and the demo portfolio, read-only', view([['Source file', esc(J.meta.source)], ['Billing lines', nf(J.meta.lines) + ' (' + nf(J.meta.salesLines) + ' used)'], ['Period', dd(J.meta.dataFrom) + ' to ' + dd(SAPTO())], ['Comparison', PREV().label + ' vs ' + RECENT().label], ['Products', nf(Object.keys(PRODS).length)], ['Salespeople', J.people.length], ['Rule', esc(J.meta.note)], ['Portfolio', esc(PF.note)]]), true)}
   ${card('pol', 'Policies', 'auto-close, dormancy, revisit', view([['Silence auto-close', POLICY.silenceDays + ' days without activity closes an open assessment'], ['Auto-reopen', POLICY.autoReopen ? 'New activity reopens it' : 'Off'], ['Dormancy', `No invoice for ${POLICY.dormancyDays} days and at least ${inr(POLICY.dormancyFloor)} billed opens a revisit task`], ['Cross-sell revisit', POLICY.revisitYears + ' years after an unsuccessful attempt']]), true)}</section></div>`;
}
function managementPage() {
  const reqs = DB.offers.filter(o => o.managementRequestedAt).map(o => { const n = DB.needs.find(x => x.id === o.need), a = n && ACC(n.account); return n && a ? { o, n, a } : null; }).filter(Boolean).sort((x, y) => y.o.managementRequestedAt.localeCompare(x.o.managementRequestedAt));
  const pending = reqs.filter(x => !commercialReady(x.o));
  return `<div class="hd"><div><div class="eyebrow">Management · queue</div><h1>Commercial requests</h1><div class="meta">Executives send an offer here only when they want Management to fill it.</div></div></div>
    <div class="page">${stats([['To fill', pending.length], ['Offer details entered', reqs.length - pending.length]])}
    ${reqs.length ? `<div class="lh q4"><span class="c1">Customer</span><span>Owner</span><span>Requested</span><span>Status</span></div>${reqs.map(({ o, n, a }) => row(`<span class="c1"><b>${esc(nm(a))}</b><span class="sub2">${esc(n.id)} · ${esc((n.products || []).map(prodName).join(', '))}</span></span><span>${esc(disp(a.owner))}</span><span>${dd(o.managementRequestedAt.slice(0, 10))}</span><span>${commercialReady(o) ? pill('p-ok', 'Details entered') : pill('p-wa', 'To fill')}</span>`, { cls: 'q4', click: `data-open-step="${esc(a.id)}" data-need="${esc(n.id)}" data-step="5"` })).join('')}` : '<div class="hint big">No offer has been sent to Management. Executives may fill offers themselves.</div>'}</div>`;
}
function plantPage() {
  const items = DB.needs.filter(n => n.punchedOn).map(n => ({ n, a: ACC(n.account), f: DB.feasibility.find(x => x.need === n.id), o: DB.offers.find(x => x.need === n.id), s: DB.samples.find(x => x.need === n.id) })).filter(x => x.a && !x.a.lostOn);
  const feas = items.filter(x => x.f && !x.f.feasible && ((x.f.thread || []).length || DB.requirements.some(r => r.need === x.n.id && r.enteredAt)));
  const smp = items.filter(x => x.f && x.f.feasible && x.f.feasible !== 'No' && commercialReady(x.o) && !(x.s.dispatchDate || x.s.sentOn));
  const rowOf = (x, step, label) => row(`<span class="c1"><b>${esc(nm(x.a))}</b><span class="sub2">${esc(x.n.id)} · ${esc((x.n.products || []).map(prodName).join(', ') || 'new product')}</span></span><span>${esc(disp(x.a.owner))}</span><span>${dd(x.n.punchedOn)}</span><span>${pill('p-wa', label)}</span>`, { cls: 'q4', click: `data-open-step="${esc(x.a.id)}" data-need="${esc(x.n.id)}" data-step="${step}"` });
  return `<div class="hd"><div><div class="eyebrow">Plant / Technical · queue</div><h1>Plant requests</h1><div class="meta">Feasibility answers and samples Marketing is waiting for.</div></div></div>
    <div class="page">${stats([['Feasibility to answer', feas.length], ['Samples to dispatch', smp.length]])}
    <div class="sech"><span class="h2">Feasibility</span></div>${feas.length ? `<div class="lh q4"><span class="c1">Customer · need</span><span>Owner</span><span>Punched in</span><span>Status</span></div>` + feas.map(x => rowOf(x, '4', 'Answer feasibility')).join('') : '<div class="hint big">Nothing to answer.</div>'}
    <div class="sech"><span class="h2">Samples</span></div>${smp.length ? `<div class="lh q4"><span class="c1">Customer · need</span><span>Owner</span><span>Punched in</span><span>Status</span></div>` + smp.map(x => rowOf(x, '6', 'QA and dispatch')).join('') : '<div class="hint big">No sample waiting.</div>'}</div>`;
}
function feedbackPage() {
  const c = DB.assessments.find(x => x.id === NAV.assessment), a = c && ACC(c.account), d = c && DB.feedbackEmails.find(x => x.assessmentId === c.id);
  if (!a || !d) return '<div class="page"><div class="hint big">Feedback form not found.</div></div>';
  const resp = DB.feedbackResponses.find(x => x.assessmentId === c.id);
  return `<div class="page narrowpage"><div class="eyebrow">Customer feedback · form preview</div><h1>${esc(nm(a))}</h1>
  <div class="hint">Assessment ${esc(c.id)} · ${d.status === 'scheduled' ? 'planned invoice' : 'invoiced'} ${dd(d.invoicedOn)}. Responses are stored only in this browser.</div>
    <div class="f"><label class="l" for="feedback-text">How did the product perform on your line?</label><textarea class="inp" id="feedback-text" rows="4" placeholder="Finish, consumption, bath stability, anything else">${esc(resp ? resp.text : '')}</textarea></div>
    <button class="btn pr" id="feedback-submit">Save feedback</button>${resp ? `<div class="hint">Saved ${when(resp.at)}</div>` : ''}</div>`;
}

// ---------- customer page ----------
function proposalHistory(id) {
  const cycles = DB.assessments.filter(x => x.account === id).slice().reverse();
  const rows = cycles.map(c => {
    const n = DB.needs.find(x => x.id === c.need); if (!n) return '';
    const g = coll => DB[coll].find(x => x.need === n.id) || {}, f = g('feasibility'), o = g('offers'), s = g('samples'), d = g('orders'), failed = crossSellFailure(c);
    const prop = (n.products || []).map(k => esc(prodName(k))).join(', ') + (n.newProduct ? ((n.products || []).length ? ', ' : '') + 'New product for Technical' : '');
    return `<div class="ph-cycle"><div class="ph-head"><b>${esc(c.id)}</b><span>${c.lostOn ? '<span class="loss-tag">Lost</span> · ' : ''}${c.autoClosedOn ? 'Auto-closed ' + dd(c.autoClosedOn) + ' · ' : ''}Need ${n.punchedOn ? dd(n.punchedOn) : 'not punched in'}</span></div>
      ${failed ? `<div class="ph-field"><span>Cross-selling attempt</span><b>Unsuccessful ${dd(failed.date)} · revisit ${dd(addYears(failed.date, POLICY.revisitYears))}${c.reopenedAssessmentId ? ' · reopened as ' + esc(c.reopenedAssessmentId) : ''}</b><span class="sub2">${esc(failed.reason)}</span></div>` : c.reopenedFrom ? `<div class="ph-field"><span>Two-year revisit</span><b>Reopened from ${esc(c.reopenedFrom)}</b></div>` : ''}
      <div class="ph-field"><span>Product proposed</span><b>${prop || '—'}</b></div>
      <div class="ph-grid"><div class="ph-field"><span>Plant answer</span><b>${esc(f.feasible || 'Awaiting Plant')}</b></div><div class="ph-field"><span>Commercial offer</span><b>${commercialReady(o) ? 'Details entered' : 'Pending'}</b></div><div class="ph-field"><span>Trial result</span><b>${esc(s.result || '—')}</b></div><div class="ph-field"><span>PO / qty / date</span><b>${esc(d.po || '—')}${d.qty ? ' · ' + nf(d.qty) : ''}${d.poDate ? ' · ' + dd(d.poDate) : ''}</b></div></div></div>`;
  });
  return card('proposal-history', 'Proposal history', `${cycles.length} assessment cycle${cycles.length === 1 ? '' : 's'}`, rows.length ? rows.join('') : '<div class="hint">No assessments recorded.</div>', true);
}
function assessmentHistoryView(a) {
  const ms = DB.meetings.filter(m => m.account === a.id).slice().sort((x, y) => (y.date + y.time).localeCompare(x.date + x.time));
  const entries = ms.map(m => { const linked = DB.assessments.find(z => z.id === m.assessmentId), task = tasks().find(t => t.meetingId === m.id), pts = (m.pointers || []).map(p => `<li>${esc(p)}</li>`).join('');
    const body = view([['Status', esc(m.status)], ['When', `${dd(m.date)} · ${esc(m.time)} IST`], ['Purpose', esc(m.nextStep)], ['People', esc([m.customerPeople, m.ourTeam].filter(Boolean).join(' · '))], ['Assessment', linked ? esc(linked.product || linked.topic || linked.id) : 'General customer meeting'], ['Outcome', esc(m.outcome)]])
      + (pts ? `<div class="dh">Meeting pointers</div><ul class="meeting-pointers">${pts}</ul>` : '<div class="hint">Meeting pointers appear after the transcript is summarised.</div>') + (m.summary ? `<div class="dh">Summary</div><div class="note">${esc(m.summary)}</div>` : '') + (m.transcript ? `<div class="dh">Transcript</div><div class="note">${esc(m.transcript)}</div>` : '')
      + (task ? `<button class="lk" data-meeting-task="${esc(task.id)}">${m.status === 'Booked' ? 'Open meeting task' : 'Open meeting record'}</button>` : '');
    return card('mh-' + m.id, `${dd(m.date)} · ${esc(m.nextStep)}`, `${esc(m.status)}${m.demo ? ' · Demo' : ''}${linked ? ' · ' + esc(linked.product || linked.id) : ''}`, body); }).join('');
  return `<div class="hint big">Every booked meeting for ${esc(nm(a))} appears below. Open one to read its pointers, summary and transcript.</div>${entries || '<div class="hint big">No meetings booked yet.</div>'}`;
}
function feedbackEmailCard(n) {
  const dr = DB.feedbackEmails.find(x => x.need === n.id), d = DB.orders.find(x => x.need === n.id) || {}, a = ACC(n.account), sch = dr && dr.status === 'scheduled';
  return card('feedback-email', 'Post-invoice feedback email', dr ? (sch ? 'Preview · invoice date ' + dd(dr.invoicedOn) : 'Draft ready · invoice ' + dd(dr.invoicedOn)) : 'Appears when an invoice date is known',
    dr ? `<div class="hint">${sch ? 'The invoice date is in the future; the draft is scheduled. ' : ''}${dr.to ? 'Recipient: ' + esc(dr.to) : 'Recipient missing: the customer email is not in the billing lines.'} This prototype does not send email.</div>
      <div class="f"><label class="l">Order</label><div>${esc(nm(a))}${d.plant ? ' · ' + esc(d.plant) : ''}${d.qty ? ' · ' + nf(d.qty) : ''}${d.poDate ? ' · PO date ' + dd(d.poDate) : ''}${d.so ? ' · SO ' + esc(d.so) : ''}</div></div>
      <div class="f"><label class="l">Subject</label><div>Feedback on your order${d.so ? ' · SO ' + esc(d.so) : ''}</div></div>
      <div class="f"><label class="l">Body</label><div>Thank you for your order. Please tell us how the product performed on your line and when you may need the next order. <a href="${href('feedback', dr.assessmentId)}">Feedback form preview</a></div></div>` : '<div class="hint">Enter or sync the invoice date to prepare the feedback email draft.</div>', true);
}
function assessmentStage(n) {
  const c = DB.assessments.find(x => x.need === n.id);
  if (c && c.lostOn) return 'Lost'; if (c && crossSellFailure(c)) return 'Cross-sell unsuccessful'; if (c && c.autoClosedOn) return 'Auto-closed'; if (c && c.reopenedFrom) return 'Two-year revisit';
  const g = coll => DB[coll].find(x => x.need === n.id) || {}, d = g('orders'), s = g('samples'), o = g('offers'), f = g('feasibility');
  return d.po ? 'PO received' : s.result ? 'Sample trial' : o.price != null ? 'Commercial' : f.feasible ? 'Feasibility answered' : n.punchedOn ? 'Need punched' : n.application || (n.products || []).length ? 'Need in progress' : n.product ? 'Product identified' : 'New discussion';
}
function assessmentPanel(a) {
  const all = DB.assessments.filter(x => x.account === a.id).sort((x, y) => (y.createdAt || y.startedOn || '').localeCompare(x.createdAt || x.startedOn || ''));
  const rows = all.map(z => { const n = DB.needs.find(x => x.id === z.need); if (!n) return '';
    const cur = n.id === a.activeNeedId, msgs = ((DB.feasibility.find(x => x.need === n.id) || {}).thread || []).length + ((DB.offers.find(x => x.need === n.id) || {}).thread || []).length;
    const topic = z.topic || (n.newProduct && n.newProduct.note) || (n.application ? appN(n.application) : 'Existing discussion'), failed = crossSellFailure(z), canMark = canEdit(a) && !z.lostOn && !failed && !DB.orders.some(o => o.need === n.id && o.po);
    const review = z.lostOn ? `<span class="sub2"><span class="loss-tag">Lost ${dd(z.lostOn)}</span> · ${esc(z.lostReason || '')}${failed ? ' · revisit ' + dd(addYears(failed.date, POLICY.revisitYears)) : ''}</span>` : failed ? `<span class="sub2">Unsuccessful ${dd(failed.date)} · revisit ${dd(addYears(failed.date, POLICY.revisitYears))}${z.reopenedAssessmentId ? ' · reopened as ' + esc(z.reopenedAssessmentId) : ''} · ${esc(failed.reason)}</span>` : z.autoClosedOn ? `<span class="sub2">Auto-closed ${dd(z.autoClosedOn)} after ${z.autoCloseIdleDays} days of silence; any new entry reopens it</span>` : z.reopenedFrom ? `<span class="sub2">Reopened after two years from ${esc(z.reopenedFrom)}</span>` : '';
    const form = UI.failureForm === z.id ? `<div class="assessment-form"><div class="gr"><div class="f"><label class="l" for="cross-failed-on">When did this attempt fail? *</label><input class="inp" type="date" id="cross-failed-on" max="${today()}" value="${today()}"></div><div class="f"><label class="l" for="cross-failed-reason">Why did it not proceed? *</label><input class="inp" id="cross-failed-reason" maxlength="200" placeholder="e.g., Sample did not meet the need"></div></div><div class="hint">A new assessment and follow-up task open ${POLICY.revisitYears} years after this date.</div><button class="btn pr" data-cross-fail-save="${esc(z.id)}">Save unsuccessful attempt</button> <button class="btn ghost" data-cross-fail-cancel="1">Cancel</button></div>` : '';
    return `<div class="assessment-item"><button type="button" class="assessment-row${cur ? ' current' : ''}" data-assessment-open="${esc(n.id)}"><span><b>${esc(topic)}</b><span class="sub2">${z.segment ? esc(z.segment) + ' · ' : ''}${esc(z.id)}${cur ? ' · currently open' : ''}${msgs ? ' · ' + msgs + ' messages' : ''}</span></span><span>${esc(assessmentStage(n))}</span><span class="sub2 assessment-date">${dd(z.startedOn || (z.createdAt || '').slice(0, 10))}</span></button>${review || canMark || form ? `<div class="assessment-review">${review}${canMark ? `<button type="button" class="lk" data-cross-fail="${esc(z.id)}">Mark cross-selling unsuccessful</button>` : ''}${form}</div>` : ''}</div>`; }).join('');
  const form = UI.newAssessmentForm ? `<div class="assessment-form"><div class="gr"><div class="f"><label class="l" for="assessment-product">Which application or product? *</label><input class="inp" id="assessment-product" list="assessment-products" maxlength="160" placeholder="e.g., Trivalent passivation"><datalist id="assessment-products">${PF.apps.map(x => `<option value="${esc(x.n)}"></option>`).join('')}</datalist></div><div class="f"><label class="l" for="assessment-segment">Which segment? *</label><input class="inp" id="assessment-segment" list="assessment-segments" maxlength="120" placeholder="e.g., Fasteners and hardware"><datalist id="assessment-segments">${PF.segs.map(x => `<option value="${esc(x.n)}"></option>`).join('')}</datalist></div></div><div class="f"><label class="l" for="assessment-spec">Specification (optional)</label><input class="inp" id="assessment-spec" maxlength="200" placeholder="e.g., 72 h salt spray, blue finish"></div><div class="gr"><button class="btn pr" data-assessment-create="1">Open assessment</button><button class="btn ghost" data-assessment-cancel="1">Cancel</button></div><div class="hint">Each assessment keeps its own need, Plant answer, offer and sample.</div></div>` : '';
  return card('assessments-' + a.id, 'Assessments', `${all.length} discussion${all.length === 1 ? '' : 's'} · open any in parallel`, `<div class="assessment-list">${rows || '<div class="hint">No assessment yet. One opens when you start the steps below.</div>'}</div><div class="hint">An unsuccessful cross-selling attempt reopens as a new assessment ${POLICY.revisitYears} years after its failure date, with a follow-up task.</div>${form}`, UI.newAssessmentForm);
}
function meetingPanel(a) {
  const booked = DB.meetings.filter(m => m.account === a.id).sort((x, y) => (x.date + x.time).localeCompare(y.date + y.time));
  if (!booked.length && !UI.meetingForm) return '';
  const up = booked.find(m => m.date >= today() && m.status === 'Booked');
  const saved = booked.map(m => { const linked = DB.assessments.find(z => z.id === m.assessmentId), task = tasks().find(t => t.meetingId === m.id);
    return `<div class="meeting-entry"><b>${dd(m.date)} · ${esc(m.time)} IST · ${esc(m.duration)} min</b><span class="sub2">${esc(m.nextStep)} · ${esc(m.where)}${m.location ? ' · ' + esc(m.location) : ''}${linked ? ' · ' + esc(linked.product || linked.id) : ''} · ${esc(m.status)}${m.demo ? ' · Demo' : ''}</span>${m.mapsUrl ? `<a class="lk" href="${esc(m.mapsUrl)}" target="_blank" rel="noopener noreferrer">Map</a>` : ''}${task ? `<button class="lk" data-meeting-task="${esc(task.id)}">${m.status === 'Booked' ? 'Open start-meeting task' : 'Open meeting record'}</button>` : ''}</div>`; }).join('');
  const opts = v => v.map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join('');
  const form = UI.meetingForm ? `<div class="meeting-form">
    <div class="f"><label class="l" for="meeting-say">Say it</label><textarea class="inp" id="meeting-say" rows="2" placeholder="Try: Tomorrow at 3 PM for 45 minutes, in person at their office, with Mr Sharma, to pitch a new product."></textarea><div class="meeting-actions"><button type="button" class="btn ghost" id="meeting-voice">🎙 Speak and autofill</button><button type="button" class="btn ghost" id="meeting-parse">Fill from text</button><span class="hint">Check the filled fields before booking.</span></div></div>
    <div><div class="gt">When</div><div class="meeting-fields"><div class="f"><label class="l" for="meeting-date">Date *</label><input class="inp" type="date" id="meeting-date" min="${today()}"></div><div class="f"><label class="l" for="meeting-time">Time (IST) *</label><input class="inp" type="time" id="meeting-time"></div><div class="f"><label class="l" for="meeting-duration">Duration</label><select class="inp" id="meeting-duration">${[30, 45, 60, 90, 120].map(v => `<option value="${v}"${v === 30 ? ' selected' : ''}>${v} min</option>`).join('')}</select></div></div></div>
    <div><div class="gt">Why</div><div class="meeting-fields"><div class="f"><label class="l" for="meeting-initiated">Who initiated it?</label><select class="inp" id="meeting-initiated">${opts(['We reached out', 'They called us'])}</select></div><div class="f"><label class="l" for="meeting-next">Next step</label><select class="inp" id="meeting-next">${opts(['Contact', 'Check-in', 'Pitch something new', 'Their requirement'])}</select></div></div></div>
    <div><div class="gt">Where</div><div class="meeting-fields"><div class="f"><label class="l" for="meeting-where">Meeting type</label><select class="inp" id="meeting-where">${opts(['In person', 'Phone', 'Video'])}</select></div><div class="f"><label class="l" for="meeting-location">Location</label><input class="inp" id="meeting-location" placeholder="Office, phone or video link"></div><div class="f"><label class="l" for="meeting-map">Google Maps link (optional)</label><input class="inp" id="meeting-map" type="url" placeholder="https://maps.google.com/..."></div></div></div>
    <div><div class="gt">People</div><div class="meeting-fields"><div class="f"><label class="l" for="meeting-customer">Customer people</label><input class="inp" id="meeting-customer" value="${esc(a.reached || '')}" placeholder="Names or roles"></div><div class="f"><label class="l" for="meeting-team">Our team</label><input class="inp" id="meeting-team" value="${esc(disp(a.owner))}"></div><div class="f"><label class="l" for="meeting-assessment">Assessment (optional)</label><select class="inp" id="meeting-assessment"><option value="">General customer meeting</option>${DB.assessments.filter(z => z.account === a.id).map(z => `<option value="${esc(z.id)}"${z.need === a.activeNeedId ? ' selected' : ''}>${esc(z.product || z.topic || z.id)}</option>`).join('')}</select></div></div></div>
    <div class="meeting-actions"><button type="button" class="btn pr" data-meeting-save="1">Book meeting</button><button type="button" class="btn ghost" data-meeting-cancel="1">Cancel</button><span class="hint">Saved in this browser only; no calendar invites are sent.</span></div></div>` : '';
  return card('meetings-' + a.id, 'Meetings', `${booked.length} booked${up ? ' · next ' + dd(up.date) : ''}`, saved + form, UI.meetingForm);
}
function accountPage() {
  const a = A(), x = SX(), dm = doneMap(a.id), im = doingMap(a.id), newU = a.kind === 'new' && isUnassigned(a), home = newU ? '#/new-accounts' : '#/pipeline', homeLabel = newU ? 'New accounts' : 'Pipeline';
  const steps = SCREENS, s = steps.find(z => z.id === NAV.scr) || steps[1], idx = steps.indexOf(s), groups = [...new Set(steps.map(z => z.g))]; CURS = s.id;
  const pct = Math.round(STEPS.filter(g => dm[g]).length / STEPS.length * 100);
  const tabs = `<div class="steptabs" style="--p:${pct}%" title="${pct}% of the SOP done">${groups.map(g => { const first = steps.find(z => z.g === g), cur = s.g === g, st = dm[g] ? 'done' : im[g] ? 'doing' : ''; return `<a class="stab${cur ? ' on' : ''}${st ? ' ' + st : ''}" href="${href('c', a.id, first.id)}"><span class="sn">${st === 'done' ? '✓' : st === 'doing' ? '•' : g}</span>${TABN[g]}</a>`; }).join('')}</div>`;
  const subs = steps.filter(z => z.g === s.g), subt = subs.length > 1 ? `<div class="subtabs">${subs.map(z => { const st = subState(a.id, z.id); return `<a class="${z === s ? 'on' : ''}${st ? ' ' + st : ''}" href="${href('c', a.id, z.id)}">${st ? `<span class="sg">${st === 'done' ? '✓' : '•'}</span>` : ''}${esc(z.id)} · ${esc(z.t)}</a>`; }).join('')}</div>` : '';
  const fillHead = s.plant ? 'Plant / Technical confirm' : s.g === '5' ? 'Offer details · executive or Management' : 'From the customer';
  const offer = s.g === '5' ? by('offers') : null;
  const mgmtAct = offer && VIEWER !== MGMT ? (offer.managementRequestedAt ? `<span class="who">Sent to Management ${dd(offer.managementRequestedAt.slice(0, 10))}</span>` : `<button class="btn pr" id="send-management"${by('feasibility').feasible ? '' : ' disabled title="Wait for Plant to answer feasibility"'}>Send to Management</button>`) : '';
  const nxt = steps[idx + 1], prv = steps[idx - 1];
  document.getElementById('foot').innerHTML = `<span>${prv ? `<a class="btn ghost" href="${href('c', a.id, prv.id)}">← ${esc(prv.t)}</a>` : `<a class="btn ghost" href="${home}">← ${homeLabel}</a>`}</span><span>${nxt ? `<a class="btn pr" href="${href('c', a.id, nxt.id)}">${esc(s.next || nxt.t)} →</a>` : `<a class="btn pr" href="${home}">Back to ${homeLabel.toLowerCase()}</a>`}</span>`;
  const sr = sharedRecordFor(a), hv = s.id === '1' && histMode();
  return `<div class="crumb"><a href="${home}">${homeLabel}</a><span>/</span>${esc(nm(a))}</div>
   <div class="hd acct-hd"><div><h1>${esc(nm(a))}</h1><div class="meta">${x ? `Sold-to ${esc(a.id)} · ${inr(x.rev)} billed · ${inr(x.revR)} in ${RECENT().label} · ch ${x.ch}` : esc(a.industry || 'New company')} <span class="tiles">${x ? buys(x).map(c => tile(c, 1)).join('') : ''}</span></div></div>
     <span class="sp"></span><div class="hd-acts"><button class="btn task-book" id="book-meeting"${newU ? ' disabled title="Assign an executive before booking a meeting"' : ''}>Book a meeting</button><button class="btn ghost" id="new-assessment">+ New assessment</button>${a.owner === VIEWER && !a.lostOn ? `<button class="btn ghost" data-give-access="${esc(a.id)}">Give access</button>` : ''}<button class="btn ghost" data-mark-lost="${esc(a.id)}">Mark lost</button><div class="ownsel">${dsel('acc:' + a.id, 'owner', 'Owner', [['Unassigned', 'Unassigned'], ...L.executives.map(e => [e, e])], { ro: !(isTeam() || a.owner === VIEWER || newU) })}</div></div></div>
   ${newU ? '<div class="hint">Assign an executive above to start meetings and tasks for this company.</div>' : ''}
   ${a.lostOn ? `<div class="hint"><span class="loss-tag">Company lost ${dd(a.lostOn)}</span> · ${esc(a.lostReason || '')}. Open a new assessment if discussion resumes.</div>` : ''}
   ${sr ? `<div class="hint"><span class="shared-tag">Secondary access</span> shared by ${esc(sr.from)} until ${dd(sr.until)}. You can act on this account until then.</div>` : ''}
   ${a.owner === VIEWER && sharesOutActive(a.id).length ? `<div class="hint"><span class="shared-tag">Shared access</span> · ${sharesOutActive(a.id).map(z => `${esc(z.to)} until ${dd(z.until)} <button type="button" class="lk" data-revoke-share="${esc(z.id)}">revoke</button>`).join(' · ')}</div>` : ''}
   ${meetingPanel(a)}${assessmentPanel(a)}
   ${tabs}${subt}
   ${s.id === '1' ? `<div class="history-switch"><button type="button" class="${hv ? '' : 'on'}" data-history-view="purchase">Sale history</button><button type="button" class="${hv ? 'on' : ''}" data-history-view="assessment">Assessment history</button></div>` : ''}
   <div class="steph"><span class="h2">${esc(hv ? 'Assessment history' : s.t)}</span>${mgmtAct}<span class="who">${esc(hv ? 'Marketing Executive' : s.who)}</span><span class="sp"></span><button class="lk" data-tog="sop">${isOpen('sop', false) ? 'Hide SOP' : 'SOP'}</button></div>
   ${isOpen('sop', false) ? `<div class="sopbox">${esc(hv ? 'Review the company\'s booked meetings, transcripts, summaries, pointers and assessment cycles.' : s.sop)}</div>` : ''}
   <div class="split${s.id === '0' ? ' brief-layout' : s.g === '1' ? ' wide' : ''}"><section class="col see">${s.see()}</section>${s.id === '0' ? '' : `<section class="col fill"><div class="colh">${fillHead}</div>${s.fill()}</section>`}</div>`;
}

// ---------- dialogs ----------
function lossDialog() {
  if (!UI.lossOpen) return ''; const a = DB.accounts.find(x => x.id === UI.lossCompany && canViewAccount(x)); if (!a) return '';
  const el = DB.assessments.filter(c => c.account === a.id && !c.lostOn && !DB.orders.some(o => o.need === c.need && o.po)), sel = el.some(c => c.id === UI.lossAssessment) ? UI.lossAssessment : '';
  const ch = [...(!a.lostOn ? [`<option value="company"${sel ? '' : ' selected'}>Whole company (all open assessments)</option>`] : []), ...el.map(c => `<option value="${esc(c.id)}"${c.id === sel ? ' selected' : ''}>Assessment: ${esc(c.product || c.topic || c.id)} · ${esc(c.id)}</option>`)];
  return `<div class="overlay"><div class="dialog" role="dialog" aria-modal="true" aria-labelledby="loss-title"><h2 id="loss-title">Mark lost</h2><div class="hint">Select the whole company or just one assessment. Other assessments stay open when you select only one.</div>
    <div class="f"><span class="l">Company</span><div class="note">${esc(nm(a))}</div><input type="hidden" id="loss-company" value="${esc(a.id)}"></div>
    <div class="f"><label class="l" for="loss-scope">What was lost? *</label><select class="inp" id="loss-scope">${ch.join('')}</select>${ch.length ? '' : '<div class="hint">No open assessment to mark lost.</div>'}</div>
    <div class="f"><label class="l" for="loss-date">Date lost *</label><input class="inp" id="loss-date" type="date" max="${today()}" value="${today()}"></div>
    <div class="f"><label class="l" for="loss-reason">Why was it lost? *</label><textarea class="inp" id="loss-reason" rows="3" maxlength="500" placeholder="e.g., Price, product fit, timing or competitor"></textarea></div>
    <div class="hint">A lost cross-selling assessment reopens for review after ${POLICY.revisitYears} years. Past orders stay in sale history.</div>
    <div class="dialog-actions"><button type="button" class="btn ghost" data-loss-cancel="1">Cancel</button><button type="button" class="btn pr" data-loss-save="1"${ch.length ? '' : ' disabled'}>Save as lost</button></div></div></div>`;
}
function giveAccessDialog() {
  if (!UI.giveOpen) return ''; const a = ACC(UI.giveCompany); if (!a || a.owner !== VIEWER) return '';
  const active = new Set(sharesOutActive(a.id).map(s => s.to)), opts = L.executives.filter(e => e !== a.owner && !active.has(e));
  return `<div class="overlay"><div class="dialog" role="dialog" aria-modal="true" aria-labelledby="give-title"><h2 id="give-title">Give access</h2><div class="hint">Share this account with another executive for a set duration. It appears in their Customers as a <b>secondary</b> account and disappears after the end date. You stay the primary owner.</div>
    <div class="f"><span class="l">Account</span><div class="note">${esc(nm(a))}</div><input type="hidden" id="give-company" value="${esc(a.id)}"></div>
    <div class="f"><label class="l" for="give-to">Give access to *</label><select class="inp" id="give-to">${opts.map(e => `<option value="${esc(e)}">${esc(e)}</option>`).join('') || '<option value="">No other executive available</option>'}</select></div>
    <div class="f"><label class="l" for="give-until">Share until *</label><input class="inp" id="give-until" type="date" min="${addDays(today(), 1)}" value="${addDays(today(), 30)}"></div>
    ${active.size ? `<div class="hint">Already shared with: ${[...active].map(esc).join(', ')}.</div>` : ''}
    <div class="dialog-actions"><button type="button" class="btn ghost" data-give-cancel="1">Cancel</button><button type="button" class="btn pr" data-give-save="1"${opts.length ? '' : ' disabled'}>Give access</button></div></div></div>`;
}
function taskCloseDialog() {
  const x = UI.closeTaskId && TK(UI.closeTaskId); if (!x || x.status !== 'open') return ''; const a = ACC(x.account);
  return `<div class="overlay"><div class="dialog" role="dialog" aria-modal="true" aria-labelledby="tc-title"><h2 id="tc-title">Close task with reason</h2><div class="hint">${esc(TTB[x.type].t)} · ${esc(nm(a))}. This closes the task now and does not open the next SOP step.</div><div class="f"><label class="l" for="task-close-reason">Why are you closing it? *</label><textarea class="inp" id="task-close-reason" rows="3" maxlength="500" placeholder="e.g., Customer declined, no longer relevant, or handled another way"></textarea></div><div class="dialog-actions"><button type="button" class="btn ghost" data-task-close-cancel="1">Cancel</button><button type="button" class="btn pr" data-task-close-save="1">Close task</button></div></div></div>`;
}
function repeatPopup() {
  const al = L.executives.includes(VIEWER) ? repeatAlerts() : [];
  if (!al.length || UI.repeatPopClosed[VIEWER] || NAV.page === 'feedback') return '';
  return `<div class="overlay"><div class="dialog wide" role="dialog" aria-modal="true" aria-label="Repeat order follow-up"><div class="dialog-head"><h2>${al.length} open repeat task${al.length === 1 ? '' : 's'}</h2><button class="lk" data-repeat-dismiss="1">Close</button></div><p>Based on SAP through ${dd(SAPTO())}. Each repeat below was late at that cutoff and has an open task in Today. Verify current SAP status before contacting the customer. The task moves to Overdue if untouched for seven days.</p>${al.slice(0, 5).map(r => row(`<span class="c1"><b>${esc(nm(r.a))}</b><span class="sub2">${esc(r.basis)} · expected ${dd(r.due)} · ${r.daysLate} day${r.daysLate === 1 ? '' : 's'} late as of ${dd(SAPTO())}</span></span><span class="sub2">Task open · act today</span>`, { click: `data-open-repeat="${r.a.id}"`, cls: 'two' })).join('')}${al.length > 5 ? `<p>And ${al.length - 5} more.</p>` : ''}<div class="dialog-actions"><button class="btn pr" data-repeat-review="1">Review repeat tasks</button></div></div></div>`;
}

// ---------- drawer ----------
function drawer(key) {
  const t = key.slice(0, key.indexOf(':')), id = key.slice(key.indexOf(':') + 1);
  if (t === 'inv') { const i = SX().invoices.find(z => z.no === id); if (!i) return ['', ''];
    const ship = (SX().ships.find(s => s[0] === i.ship) || [])[1];
    return ['Invoice ' + esc(i.no), view([['Type', esc(J.meta.docNames[i.doc] || i.doc)], ['Date', dd(i.day)], ['Bill no.', esc(i.bill)], ['SO', esc(i.so || '—') + (i.soDay ? ' · ' + dd(i.soDay) : '')], ['Delivery', esc(i.dl) + (i.dlDay ? ' · ' + dd(i.dlDay) : '')], ['Ship-to', esc(ship || i.ship)], ['Plant', esc(i.plant)], ['Salesperson', esc(i.sp)]])
      + `<div class="dh">Lines</div>` + i.l.map(([pk, pack, q, amt, rate, fr]) => row(`<span class="c1 wt">${tile(prodCat(pk))}<span>${esc(prodName(pk))}<span class="sub2">${esc(pack)} · ${qty(q, prodUnit(pk))} @ ${rs2(rate)}${fr ? ' · freight ' + rs(fr) : ''}</span></span></span><span class="num">${rs(amt)}</span>`)).join('')
      + `<div class="dh">Total</div><div class="num big">${rs(i.l.reduce((s, l) => s + l[3], 0))}</div>`]; }
  if (t === 'prod') { const y = PRODS[id]; if (!y) return ['', '']; const mine2 = CUR ? invLines(CUR).filter(l => l.pk === id) : [], lr = CUR ? lastRate(id) : null, want = new Set(CUR && PROF() ? PROF().attributes || [] : []);
    return [esc(y.n), view([['Family', esc(CATN[y.c])], ['Material group', esc(y.g)], ['Packs', esc(y.packs.join(', ') || '—')], ['Material codes', esc(y.mat.join(', '))], ['Sold, all customers', `${inr(y.rev)} · ${qty(y.qty, y.u)} · ${y.cust} customers`], ['This customer bought', mine2.length ? `${inr(mine2.reduce((s, l) => s + l.amt, 0))} · ${qty(mine2.reduce((s, l) => s + l.q, 0), y.u)} · last ${dd(mine2.map(l => l.day).sort().at(-1))}` : 'Not in the SAP file'], ['Last rate to this customer', lr ? rs2(lr.r) + '/' + (UNIT[lr.u] || 'unit') + ' on ' + dd(lr.day) : '']])
      + `<div class="dh">Attributes (demo portfolio)</div>${y.a.map(a => `<span class="attr${want.has(a) ? ' hit' : ''}">${esc(an(a))}</span>`).join('')}`
      + `<div class="dh">Applications (demo portfolio)</div>${y.ap.map(([a, m]) => row(`<span class="c1">${esc(appN(a))}</span><span class="sub2">${MARK[m] || m}</span>`)).join('') || '<div class="hint">None marked.</div>'}<div class="hint">${esc(PF.note)}</div>`]; }
  if (t === 'spec') { const s = SPEC(id); return s ? ['Specification v' + s.v, `<div class="hint">${esc(s.source)}, ${dd(s.on)}</div>${specView(s)}`] : ['', '']; }
  if (t === 'rec') { const rr = DB[id] || [], r = rr.find(z => z.demo || z.enteredAt) || rr[0], m = MODEL[id] || ['', ''];
    return [id, `<div class="hint">${esc(m[0])}. Written at step ${esc(m[1])}. ${rr.length} records; showing one example.</div>` + (r ? Object.entries(r).map(([f, v]) => row(`<span class="c1"><b>${esc(f)}</b></span><span class="small dv">${v == null || v === '' ? '<span class="empty-v">empty</span>' : esc((typeof v === 'object' ? JSON.stringify(v) : String(v)).slice(0, 160))}</span>`, { cls: 'two' })).join('') : '<div class="hint">No records yet.</div>')]; }
  return ['', ''];
}
