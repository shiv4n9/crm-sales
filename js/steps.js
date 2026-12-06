// Customer SOP steps: each has see() (left, read) and fill() (right, entries).
'use strict';
const histMode = () => UI.historyView === 'assessment' && UI.histAcc === CUR;
ENT.smpQa = () => { const s = by('samples'); return s.qa ||= {}; };
const EQUIP_APPS = {
  'Rack plating line': ['p1', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9', 'p12', 'p13', 'p14', 'p15'], 'Barrel plating line': ['p1', 'p2', 'p5', 'p6', 'p9', 'p12', 'p13', 'p14', 'p16'],
  'Continuous strip / wire line': ['p5', 'p6', 'p7', 'p12', 'p14', 'p17'], 'Spray pretreatment': ['p10', 'p11', 'p12'], 'Dip pretreatment': ['p10', 'p11', 'p12', 'p14'],
  'Powder coating': ['p10', 'p11', 'p12'], 'Wet paint / CED': ['p10', 'p12'], 'Effluent treatment plant': [], 'Hot-dip galvanising': ['p14', 'p16', 'p17'],
};
const MARK = { B: 'sold for this', S: 'fits by name', R: 'family rule' }, MRANK = { B: 0, S: 1, R: 2 };
const appsForEquip = () => { const ids = new Set((PROF().equipment || []).flatMap(e => EQUIP_APPS[e] || [])); return PF.apps.filter(a => ids.has(a.id)); };
function suggest(appId) {
  const want = new Set(PROF().attributes || []), bought = new Set(invLines(CUR).map(l => l.pk));
  return Object.values(PRODS).map(y => { const m = (y.ap.find(([a]) => a === appId) || [])[1]; if (!m) return null; return { y, m, hit: y.a.filter(a => want.has(a)), bought: bought.has(y.n) }; }).filter(Boolean)
    .sort((a, b) => (b.bought - a.bought) || b.hit.length - a.hit.length || MRANK[a.m] - MRANK[b.m] || b.y.rev - a.y.rev);
}
function uncovered(appId) { const want = PROF().attributes || [], have = new Set(suggest(appId).flatMap(x => x.hit)); return want.filter(a => !have.has(a)); }
const specView = s => view([['Product', s.product ? pl(s.product) : ''], ['Form', esc(s.form)], ['Pack', esc(s.pack)], ['Concentration / make-up', esc(s.conc)], ['Operating temperature', esc(s.temp)], ['End use', esc(s.endUse)]]);
const specFields = (e, ro) => dsel(e, 'form', 'Form', L.forms, { ro }) + `<div class="gr">${dsel(e, 'pack', 'Pack', L.packs, { ro })}${txt(e, 'temp', 'Operating temperature', { ro })}</div>` + txt(e, 'conc', 'Concentration / make-up', { ro });
const VOL = n => n.volumeMonth ? `${nf(n.volumeMonth)} ${unitOfNeed(n)} a month${n.from ? ' from ' + dd(n.from) : ''}` : '';
const unitOfNeed = n => (UNIT[prodUnit((n.products || [])[0])] || 'kg/L');
const margin = o => o.price && o.cost ? `${rs2(o.price - o.cost)} per unit, ${((o.price - o.cost) / o.price * 100).toFixed(1)}%` : '<span class="muted">shows when price and cost are typed</span>';

// ---------- sale window (step 1) ----------
function salesWindow() {
  const k = UI.salesKind || 'all', to = SAPTO(), m0 = to.slice(0, 8) + '01';
  if (k === 'custom') return { kind: k, from: UI.salesFrom || J.meta.dataFrom, to: UI.salesTo || to, label: 'Custom range' };
  if (k === 'week') return { kind: k, from: addDays(to, -6), to, label: 'Last week' };
  if (k === 'month') return { kind: k, from: m0, to, label: 'Last month' };
  if (k === 'quarter') { const d = new Date(m0 + 'T00:00:00'); d.setMonth(d.getMonth() - 2); return { kind: k, from: isoOf(d), to, label: 'Last quarter' }; }
  if (k === 'recent') return { kind: k, from: RECENT().from, to, label: 'Recent 4 months' };
  return { kind: 'all', from: J.meta.dataFrom, to, label: 'Whole SAP file' };
}
function salesWindowChips() {
  const W = salesWindow(), kinds = [['week', 'Last week'], ['month', 'Last month'], ['quarter', 'Last quarter'], ['recent', 'Recent 4 months'], ['all', 'All data'], ['custom', 'Custom']];
  return `<div class="sales-window"><div class="chips">${kinds.map(([k, l]) => `<span class="chip${W.kind === k ? ' on' : ''}" data-sales-kind="${k}">${l}</span>`).join('')}</div>`
    + (W.kind === 'custom' ? `<div class="toolbar"><label class="sub2">From <input type="date" class="inp" id="sales-from" value="${esc(W.from)}" min="${J.meta.dataFrom}" max="${esc(SAPTO())}"></label><label class="sub2">To <input type="date" class="inp" id="sales-to" value="${esc(W.to)}" min="${J.meta.dataFrom}" max="${esc(SAPTO())}"></label><button type="button" class="btn ghost" data-sales-apply="1">Apply</button></div>`
      : `<div class="sub2">${esc(W.label)} · ${dd(W.from)} to ${dd(W.to)} · SAP file ends ${dd(SAPTO())}</div>`) + `</div>`;
}
const qtyMix = lines => { const by = {}; lines.forEach(l => { const u = prodUnit(l.pk) || 'units'; by[u] = (by[u] || 0) + l.q; }); return Object.entries(by).sort((a, b) => b[1] - a[1]).map(([u, q]) => qty(q, u)).join(' · ') || '—'; };

// ---------- step 2 helpers ----------
function changeCard(x) {
  const c = x && x.chg; if (!c || !(c.t[0] || c.t[1])) return '';
  const [rp, rn, qp, qn] = c.t, ratep = qp ? rp / qp : 0, raten = qn ? rn / qn : 0, fell = rn < rp;
  const qEff = (qn - qp) * ratep, pEff = qn ? (raten - ratep) * qn : 0, Ld = v => (v < 0 ? '−' : '+') + inr(Math.abs(v));
  const mv = (lab, sub, p, n) => row(`<span class="c1">${lab}${sub ? `<span class="sub2">${sub}</span>` : ''}</span><span class="num">${inr(p)}</span><span class="num">${inr(n)}</span><span class="num ${n < p ? 'neg' : ''}">${pctS(p, n)}</span>`, { cls: 'chg' });
  const head = t => `<div class="lh chg"><span class="c1">${t}</span><span class="num">${PREV().label}</span><span class="num">${RECENT().label}</span><span class="num">Change</span></div>`;
  const cats = Object.entries(c.cat).sort((a, b) => Math.abs(b[1][1] - b[1][0]) - Math.abs(a[1][1] - a[1][0]));
  const body = view([['Revenue', `${inr(rp)} to ${inr(rn)} (${pctS(rp, rn)})`], ['Quantity', `${nf(qp)} to ${nf(qn)} units (${pctS(qp, qn)})`], ['Average rate', `${rs2(ratep)} to ${qn ? rs2(raten) : '—'} per unit`],
    ['Revenue change from', `quantity ${Ld(qEff)} · rate ${Ld(pEff)}`], ['Invoices', `${c.inv[0]} to ${c.inv[1]} · months with an order ${c.mo[0]} to ${c.mo[1]}`]])
    + `<div class="dh">By family</div>` + head('Family') + cats.map(([d, v]) => mv(`<span class="wt">${tile(d, 1)} ${esc(CATN[d] || d)}</span>`, '', v[0], v[1])).join('')
    + `<div class="dh">Products that moved most</div>` + head('Product') + c.prod.map(([k, p, n]) => mv(esc(prodName(k)), esc(CATN[prodCat(k)]), p, n)).join('')
    + (c.loc.length ? `<div class="dh">Delivery locations</div>` + head('Ship-to') + c.loc.map(([k, p, n]) => mv(esc(k), '', p, n)).join('') : '')
    + `<div class="hint">SAP shows where the change is. Why it happened comes from the customer: record it on the right.</div>`;
  return card('why', fell ? 'Where the fall came from' : 'What changed on the period before', `${inr(rp)} to ${inr(rn)} · ${pctS(rp, rn)}`, body, fell);
}
function reasonGrp() {
  const a = A(), e = 'acc:' + a.id, c = SX().chg, fell = c && c.t[1] < c.t[0];
  return grp('dr', fell ? 'Why it fell, from the customer' : 'Change on the period before, from the customer',
    view([['Reasons', val(e, 'declineReasons')], ['Detail', val(e, 'declineNote')], ['Recorded', a.declineAt ? when(a.declineAt, a.declineBy) : '']]),
    msel(e, 'declineReasons', 'Reasons the customer gives', L.declineReasons) + txt(e, 'declineNote', 'Detail: what they said, which product or line', { area: 1 }), { startEdit: fell && !(a.declineReasons || []).length });
}

// ---------- AI demo helpers ----------
function newBrief(a) {
  const b = NEW_BRIEFS[a.id] || briefFromRecords(a);
  if (!a.aiBriefDemo) return `<div class="hint big">In the live CRM, AI will search the public web for company identity, products, customers, operations and fit with the range, then show sources and gaps. Click below to load mockup results; this button does not run a live search.</div><button class="btn pr full" data-ai-brief="1">Search web with AI (demo)</button>`;
  const lines = s => String(s || '').split(/\s*·\s*|(?<=[.!?])\s+(?=[A-Z])/).map(x => x.trim()).filter(Boolean);
  const item = (t, body) => card('brief-' + t.toLowerCase().replace(/[^a-z]+/g, '-'), t, 'Open section', `<div class="brief-value"><ul class="brief-list">${lines(body).map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`);
  return `<div class="brief-intro">${esc(b.intro || 'AI web search mockup · saved illustrative research example. Select a section to read its findings and sources.')}</div><div class="brief-sections">`
    + item('Identity', b.identity) + card('brief-kpis', 'Key figures', 'Open section', `<div class="brief-value"><ul class="brief-list">${b.kpis.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`)
    + item('Business segments', b.segments) + item('Customers and markets', b.customers) + item('Fit with our range', b.fit) + item('Operations', b.operations)
    + item('Chemistry and suppliers', b.supply) + item('Product families', b.products)
    + card('brief-sources', 'Research sources', 'Open section', `<div class="brief-value brief-sources"><ul class="brief-list">${b.sources.map(([l, u]) => `<li>${u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(l)}</a>` : esc(l) + ' (mock source; no live page opened)'}</li>`).join('')}</ul></div>`) + `</div>`;
}
function fillBusinessWithAIDemo() {
  const p = PROF(), x = SX(), cats = x ? buys(x).map(c => CATN[c]) : [];
  p.markets = 'Demo AI draft: domestic OEMs and replacement market; verify with the customer';
  p.productLines = cats.length ? ['Plated / treated components', 'Uses ' + cats.slice(0, 3).join(', ')] : ['Surface-finished components'];
  p.trends = 'Demo AI draft: moving to trivalent and cyanide-free chemistry; verify';
  p.aiDemo = true; p.aiDemoAt = nowISO(); stampSave(p); save(); toast('AI demo draft filled'); render();
}

// ---------- the steps ----------
const SCREENS = [
  { id: '0', g: '0', t: 'AI company brief', who: 'AI research preview', sop: 'Prepare a company brief from available evidence before contact. Review its sources and gaps. The brief is optional and does not change the status of later SOP stages.', see() { return newBrief(A()); }, fill() { return ''; }, next: 'Open history' },
  {
    id: '1', g: '1', t: 'Sale history', who: 'Sales MIS prepares, the executive reads', sop: 'SAP sale history appears automatically. A company with no SAP history may continue to the next stage.',
    see() {
      if (histMode()) return assessmentHistoryView(A());
      if (!SX()) return `<div class="hint big">No SAP sale history for this company yet. This stage needs no entry; continue to Gaps and need, or review Assessment history above.</div>`;
      const x = SX(), W = salesWindow(), wl = `${dd(W.from)} to ${dd(W.to)}`, inW = d => d >= W.from && d <= W.to;
      const all = invLines(), ln = all.filter(l => inW(l.day)), sl = ln.filter(l => !['G2', 'CBRE'].includes(l.doc));
      const prods = group(ln, l => l.pk), fams = group(ln, l => l.c);
      const months = J.meta.months.filter(m => m >= W.from.slice(0, 7) && m <= W.to.slice(0, 7));
      const famRows = fams.map(c => {
        const id = 'fam-' + c.key, o = isOpen(id, false), ps = prods.filter(g => g.c === c.key);
        return row(`<span class="c1 wt">${tile(c.key)}<span><b>${esc(CATN[c.key])}</b><span class="sub2">${ps.length} product${ps.length === 1 ? '' : 's'}</span></span></span><span class="metric num"><b>${inr(c.a)}</b><span class="sub2">${qtyMix(ln.filter(l => l.c === c.key))}</span></span><span class="activity"><span class="metric"><b>${c.inv.size} invoices</b><span class="sub2">${c.mo.size} of ${months.length} months</span></span><span class="chev${o ? ' up' : ''}"></span></span>`, { click: `data-tog="${id}"`, on: o, cls: 'product-history' })
          + (o ? `<div class="nest">${ps.map(g => row(`<span class="c1"><b>${esc(prodName(g.key))}</b><span class="sub2">${esc([...g.packs].join(', ') || 'no pack size')}</span></span><span class="metric num"><b>${inr(g.a)}</b><span class="sub2">${qty(g.q, g.u)} · ${g.q ? rs2(g.a / g.q) + '/' + (UNIT[g.u] || 'unit') : ''}</span></span><span class="metric"><b>${g.inv.size} invoices · ${g.mo.size}/${months.length} months</b><span class="sub2">Last invoice ${dd(g.last)} · ${drawerBtn('prod:' + g.key, 'Product')}</span></span>`, { cls: 'product-history' })).join('')}</div>` : '');
      }).join('');
      const invW = x.invoices.filter(i => inW(i.day)), revW = ln.reduce((s, l) => s + l.amt, 0), sos = new Set(sl.map(l => l.so).filter(Boolean));
      const lead = invW.filter(i => i.soDay && !['G2', 'CBRE'].includes(i.doc)).map(i => daysBetween(i.soDay, i.day));
      const soBy = {}, invBy = {}; invW.forEach(i => { const amt = i.l.reduce((s, l) => s + l[3], 0); invBy[i.day.slice(0, 7)] = (invBy[i.day.slice(0, 7)] || 0) + amt; if (i.soDay && i.soDay >= W.from) soBy[i.soDay.slice(0, 7)] = (soBy[i.soDay.slice(0, 7)] || 0) + amt; });
      const freightW = sl.reduce((s, l) => s + l.fr, 0), was = ORDER.filter(c => !fams.some(f => f.key === c) && x.cats[c] > 0);
      return salesWindowChips() + stats([['Revenue', inr(revW), wl], ['Quantity', qtyMix(sl), 'invoiced, by unit'], ['No. of SOs', sos.size, 'invoiced in the window'], ['No. of invoices', invW.length, `${wl}${x.last ? ' · last ' + dd(x.last) : ''}`],
        ['Avg order value', sos.size ? inr(revW / sos.size) : '—', 'revenue ÷ SOs'], ['SO to invoice', lead.length ? Math.round(median(lead)) + ' days' : '—', 'median, SO date to invoice'], ['Freight charged', inr(freightW), 'on these invoices'], ['Families', `${fams.length} of ${ORDER.length}`, (fams.map(f => CATN[f.key]).join(', ') || 'none') + (was.length ? ' · ' + was.map(c => CATN[c]).join(', ') + ' outside window' : '')]])
        + `<div class="hint">SAP figures are filled automatically from the billing lines; Marketing does not enter them. Credit notes and returns are netted off; cancelled lines are excluded.</div>`
        + barChart('Sale history, ₹ by month', [{ name: 'Sales orders (SO date)', cls: 'bp', v: soBy }, { name: 'Invoiced (invoice date)', cls: 'bi', v: invBy }], months, { info: 'Two series: Sales orders — value of SO lines by the month the SO was created. Invoiced — value by invoice month. An SO created late in a month is often invoiced the next month, so the two bars need not match.', note: `${dd(W.from)} to ${dd(W.to)}. Both series from the SAP billing lines.` })
        + card('history-products', 'Products purchased', `${wl} · ${fams.length} families · ${prods.length} products`, `<div class="purchase-history"><div class="lh product-history"><span class="c1">Family · product</span><span class="num">Revenue · quantity</span><span>Invoices · months bought</span></div>${famRows || '<div class="hint big">No invoices in the chosen window.</div>'}<div class="hint">Click a family to see its products. Margin needs the cost per unit, which the billing lines do not hold.</div></div>`, true)
        + proposalHistory(A().id)
        + card('invoices', 'Invoices', `${invW.length} documents · ${wl}`, invW.length ? `<div class="lh inv"><span class="c1">Invoice · SO</span><span>Date</span><span>Type</span><span class="num">Lines</span><span class="num">Amount</span></div><div class="scroll">${invW.slice().reverse().map(i => row(`<span class="c1"><b>${esc(i.no)}</b><span class="sub2">SO ${esc(i.so || '—')}${i.soDay ? ' · ' + dd(i.soDay) : ''} · ${esc(i.plant)}</span></span><span class="sub2">${dd(i.day)}</span><span>${pill(['G2', 'CBRE'].includes(i.doc) ? 'p-wa' : 'p-nu', J.meta.docNames[i.doc] || i.doc)}</span><span class="num">${i.l.length}</span><span class="num">${rs(i.l.reduce((s, l) => s + l[3], 0))}</span>`, { cls: 'inv', click: `data-drawer="inv:${esc(i.no)}"` })).join('')}</div>` : '<div class="hint big">No invoices in the window.</div>')
        + card('ships', 'Delivery locations', `${x.ships.length} ship-to part${x.ships.length === 1 ? 'y' : 'ies'}`, x.ships.map(([no, n2, v]) => row(`<span class="c1"><b>${esc(n2)}</b><span class="sub2">Ship-to ${esc(no)}</span></span><span class="num">${inr(v)}</span>`)).join(''))
        + card('hist', 'By family and month', 'Revenue in ₹', tbl(['Family', ...J.meta.months.map(m => MON[+m.slice(5) - 1])], ORDER.filter(c => x.cats[c]).map(c => `<tr><td>${tile(c, 1)} ${esc(CATN[c])}</td>${J.meta.months.map(m => { const v = all.filter(l => l.c === c && l.day.startsWith(m)).reduce((s, l) => s + l.amt, 0); return `<td class="num">${v ? inrShort(v) : ''}</td>`; }).join('')}</tr>`)) + `<div class="hint">SAP file ${dd(J.meta.dataFrom)} to ${dd(SAPTO())}. L = lakh, Cr = crore.</div>`)
        + card('complaints', 'Complaints', 'SAP feed pending', `<div class="hint big">No complaints feed yet. Once wired, this lists this customer's complaints for the selected window with status, and closed complaints update automatically from SAP.</div>`);
    },
    fill() { return !SX() ? '<div class="hint big">Nothing to fill without SAP sale history. Continue to the next stage.</div>' : grp('g1', 'Next step', view([['What', val('acc', 'nextStep')], ['By', val('acc', 'nextOn', dd)]]), txt('acc', 'nextStep', 'What') + txt('acc', 'nextOn', 'By', { type: 'date' })) + `<div class="hint">Nothing comes from the customer at this step.</div>`; },
    next: 'Take the gaps into the meeting',
  },
  {
    id: '2', g: '2', t: 'Product gaps', who: 'Salesperson', sop: 'Identify customers buying only part of the range and validate likely demand from their applications.',
    see() {
      if (!SX()) return `<div class="hint big">No SAP sale history for this company yet. Explore its applications and chemistry needs in 2a-1; product gaps can be measured after its first order.</div>`;
      const g = gaps(), c = s => g.filter(x => x.st === s), x = SX(), r = x.rec || {}, blocks = [changeCard(x)].filter(Boolean);
      if (r.fall) blocks.push(card('rf', 'Ask why it fell', r.fall.revR > 0 ? `down ${-r.fall.pct}%` : 'no order recently', `<div class="why">${fallWhy(r.fall)}</div>` + r.fall.dropped.map(d => row(`<span class="c1 wt">${tile(prodCat(d[0]))}<span>${esc(prodName(d[0]))}<span class="sub2">${inr(d[1])} in ${PREV().label}, ${inr(d[2])} in ${RECENT().label}</span></span></span>`)).join('') + `<div class="hint">Find out the reason before offering anything new: price, quality, a competitor, or less business at the customer.</div>`, true));
      if (r.win) blocks.push(card('rw', 'Win back a product', r.win.length + (r.win.length > 1 ? ' products' : ' product'), r.win.map(w => row(`<span class="c1 wt">${tile(prodCat(w[0]))}<span>${esc(prodName(w[0]))}<span class="sub2">${inr(w[1])} in ${PREV().label}; last invoice ${dd(w[2])}; none since</span></span></span>${drawerBtn('prod:' + w[0], 'Product')}`)).join(''), true));
      if (r.cross) blocks.push(card('rc', 'Cross-sell: what similar customers buy', r.cross.length + ' suggestion' + (r.cross.length > 1 ? 's' : ''), r.cross.map(q => row(`<span class="c1 wt">${tile(prodCat(q[0]))}<span>${esc(prodName(q[0]))}<span class="sub2">${crossWhy(q)} (${Math.round(q[1] * 100)}%)</span></span></span>${drawerBtn('prod:' + q[0], 'Product')}`)).join('') + `<div class="hint">Similar customers are those buying at least ₹ 25,000 of the same product in the SAP file.</div>`, true));
      if (r.trader) blocks.push(`<div class="flag">This looks like a trader or distributor. Cross-selling here means stocking more of the range for their own buyers, with the platers they serve in mind.</div>`);
      if (!blocks.length) blocks.push(`<div class="hint big">SAP shows no fall, no stopped product and no strong peer pattern for this customer. Ask in the meeting (2a-1) what else they run.</div>`);
      return stats([['Revenue, recent', inr(x.revR), `${RECENT().label} · ${x.revP ? (x.revR >= x.revP ? 'up ' : 'down ') + Math.abs(Math.round((x.revR / x.revP - 1) * 100)) + '% on ' + PREV().label : 'new in the window'}`], ['Buying now', c('bought').length, c('bought').map(z => z.c).join(', ') || '—'], ['Stopped', c('stopped').length, c('stopped').map(z => z.c).join(', ') || '—'], ['Never bought', c('never').length, 'in the SAP file']])
        + blocks.join('') + card('cats', 'Families, bought and not bought', `${c('bought').length} buying · ${c('stopped').length} stopped · ${c('never').length} never`, g.map(z => row(`<span class="c1 wt">${tile(z.c)}<span>${esc(CATN[z.c])}</span></span>${z.st === 'bought' ? pill('p-ok', 'Buying') : z.st === 'stopped' ? pill('p-wa', 'Stopped ' + dd(z.last)) : pill('p-nu', 'Never')}`)).join(''));
    },
    fill() { return SX() ? (SX().chg ? reasonGrp() : '') + `<div class="hint big">The gaps come from SAP. The meeting in 2a-1 finds out which have demand.</div>` : `<div class="hint big">There is no SAP sale history to compare. Use 2a-1 to learn what this company runs and needs.</div>`; },
    next: 'Understand the customer\'s business',
  },
  {
    id: '2a-1', g: '2', t: 'Understand the customer', who: 'Regional Executive, in the meeting', sop: 'Understand the segment the customer works in, in detail, with the performance attributes he needs: replacing a hazardous chemistry, cutting consumption, or meeting an OEM specification.',
    see() {
      const p = PROF(), hasEq = (p.equipment || []).length > 0, apps = hasEq ? appsForEquip() : PF.apps, chosen = p.applications || [], showAll = isOpen('apps-all', false), list = showAll ? apps : apps.filter(a => chosen.includes(a.id));
      return (A().kind === 'new' ? `<div class="hint big">This company has no SAP sale history. Confirm its applications and needs with the customer; equipment is optional.</div>` : '')
        + stats([['Equipment', (p.equipment || []).length], ['Applications possible', apps.length, hasEq ? 'from that equipment' : 'full catalogue'], ['Runs', chosen.length], ['Attributes asked', (p.attributes || []).length]])
        + `<div class="lh"><span class="c1">Applications${showAll ? '' : ' the customer runs'}</span><span></span><button class="lk" data-tog="apps-all">${showAll ? 'Show picked only' : 'Show all ' + apps.length}</button></div>`
        + (list.map(a => { const id = 'app-' + a.id, o = isOpen(id, chosen.includes(a.id) && !showAll);
          return row(`<span class="c1"><b>${esc(a.n)}</b><span class="sub2">${esc(segBy[a.s])} · ${a.fam.map(c => CATN[c]).join(', ')}</span></span>${chosen.includes(a.id) ? pill('p-nu', 'Runs') : ''}<span class="chev${o ? ' up' : ''}"></span>`, { click: `data-tog="${id}"`, on: o })
            + (o ? `<div class="nest pad">${a.aa.map(x => `<span class="attr${(p.attributes || []).includes(x) ? ' hit' : ''}">${esc(an(x))}</span>`).join('')}</div>` : ''); }).join('') || `<div class="hint big">Pick the applications the customer runs on the right.</div>`)
        + `<div class="hint">${esc(PF.note)}</div>`;
    },
    fill() {
      const p = PROF(), chosen = p.applications || [], hasEq = (p.equipment || []).length > 0, appOpts = hasEq ? appsForEquip() : PF.apps;
      const attrOpts = chosen.length ? [...new Set(chosen.flatMap(id => appBy[id].aa))].map(a => [a, an(a)]) : Object.keys(PF.attrs).map(a => [a, an(a)]).sort((a, b) => a[1].localeCompare(b[1]));
      const det = (e, k) => { const ms = ent(e)[k === 'equipmentDetail' && e === 'req' ? 'equipment' : 'equipment'] || [], opts = ms.flatMap(m => L.equipmentDetail[m] || []); return opts.length ? msel(e, 'equipmentDetail', 'Equipment detail', [...new Set(opts)]) : '<div class="hint">Pick the equipment first; its detail options then show here.</div>'; };
      return (TASKTYPE === 'need' ? '' : `<div class="hint">Public business details are prepared by AI. This button fills an illustrative draft; it does not search the web.</div><button class="btn pr full" data-ai-profile="1">Fill business profile with AI (demo)</button>`)
        + grp('u1', 'Their business · AI draft', view([['Markets', val('prof', 'markets')], ['Products', val('prof', 'productLines')], ['Trends', val('prof', 'trends')], ['Source', p.aiMeetingId ? 'AI demo · meeting transcript' : p.aiDemo ? 'AI demo · illustrative draft' : p.markets || p.trends ? 'Entered earlier' : 'Awaiting AI lookup']]), '', { ro: true })
        + grp('u2', 'Process lines and chemistry in use', view([['Equipment', val('prof', 'equipment')], ['Detail', val('prof', 'equipmentDetail')], ['Substrates', val('prof', 'substrates')], ['Other chemicals', val('prof', 'otherChem')], ['Our families in use', val('prof', 'families', v => v.map(c => CATN[c] || c).map(esc).join(', '))], ['Competitor', val('prof', 'competitor') + (p.competitor === 'Yes' && p.competitorNote ? ' · ' + esc(p.competitorNote) : '')]]),
          msel('prof', 'equipment', 'Equipment they run', L.equipment) + det('prof') + msel('prof', 'substrates', 'Substrates', L.substrates) + msel('prof', 'otherChem', 'Other chemicals used', L.otherChem) + msel('prof', 'families', 'Our product families in use', CATS.map(c => [c[0], c[1]])) + dsel('prof', 'competitor', 'Buys from a competitor', L.yesNoUnknown) + (p.competitor === 'Yes' ? txt('prof', 'competitorNote', 'Which supplier, for what') : ''))
        + grp('u3', 'Applications and attributes', view([['Applications', val('prof', 'applications', v => v.map(appN).map(esc).join(', '))], ['Attributes', val('prof', 'attributes', v => v.map(an).map(esc).join(', '))]]),
          msel('prof', 'applications', 'Applications the customer runs', appOpts.map(a => [a.id, a.n])) + (hasEq ? '' : '<div class="hint">Big customers often don\'t share their lines. Pick the applications directly; equipment stays optional.</div>') + msel('prof', 'attributes', 'Attributes the customer asked for', attrOpts) + (chosen.length ? '' : '<div class="hint">Showing all attributes until an application is picked.</div>'))
        + grp('u4', 'Meeting', view([['Met on', val('prof', 'on', dd)]]), txt('prof', 'on', 'Met on', { type: 'date', max: today() }))
        + enteredGrp('u5', PROF());
    },
    next: 'See which products fit',
  },
  {
    id: '2a-2', g: '2', t: 'Propose a product', who: 'Regional Executive', sop: 'Propose a product from the range that fits the application, or a new product for Technical to develop.',
    see() {
      const n = NEED(); if (!n.application) return `<div class="hint big">${n.product ? `Assessment for <b>${esc(n.product)}</b> in ${esc(n.segment || '')}${n.specText ? ' · ' + esc(n.specText) : ''}. ` : ''}Choose the matching application on the right to see products that fit.</div>`;
      const s0 = suggest(n.application), s = s0.filter(x => n.products.includes(x.y.n)).concat(s0.filter(x => !n.products.includes(x.y.n))), m = isOpen('plist-all', false) ? s.length : 8, P = (PROF().attributes || []).length, ready = subState(CUR, '2a-1') === 'done';
      const u = uncovered(n.application);
      return stats([['Application', esc(appN(n.application))], ['Products that fit', s.length, 'portfolio marks'], [ready ? 'Proposed' : 'Selected', n.products.length + (n.newProduct ? 1 : 0), n.newProduct ? 'including 1 new product' : '']])
        + (!ready ? '<div class="hint big">A product is selected. Complete the 2a-1 meeting and capture the requested attributes before this proposal is complete.</div>' : '')
        + (u.length ? `<div class="gapbox"><div class="gapt">No product for ${esc(appN(n.application))} is marked for ${u.length === 1 ? 'this attribute' : 'these ' + u.length + ' attributes'}${info(CNARR['pd-gap'])}</div><div>${u.map(a => `<span class="attr miss">${esc(an(a))}</span>`).join('')}</div><div class="sub2">They go to Technical with the need.</div></div>` : '')
        + `<div class="lh"><span class="c1">Product</span><span class="num">Attributes matched${info(`Of the ${P} attributes the customer asked for, how many the portfolio marks on this product. Products this customer bought before come first.`)}</span><span>This customer</span><span></span></div>`
        + s.slice(0, m).map(x => { const on = n.products.includes(x.y.n);
          return row(`<span class="c1 wt">${tile(x.y.c)}<span><b>${esc(x.y.n)}</b><span class="sub2">${MARK[x.m]} · ${inr(x.y.rev)} sold · ${x.y.cust} customers</span></span></span><span class="num"><span class="meter"><i style="width:${Math.round(x.hit.length / Math.max(P, 1) * 100)}%"></i></span>${x.hit.length}/${P}</span><span>${x.bought ? pill('p-nu', 'Bought before') : ''}</span><span class="acts"><button class="btn sm${on ? ' pr' : ''}" data-prop="${esc(x.y.n)}">${on ? (ready ? 'Proposed' : 'Selected') : (ready ? 'Propose' : 'Select')}</button>${drawerBtn('prod:' + x.y.n)}</span>`, { on }); }).join('')
        + (s.length > 8 ? `<button class="lk more" data-tog="plist-all">${isOpen('plist-all', false) ? 'Show top 8' : 'Show all ' + s.length}</button>` : '')
        + `<div class="hint">${ready ? 'Proposed' : 'Selected'} products first, then products this customer bought before, then by attributes matched.</div>`;
    },
    fill() {
      const n = NEED();
      return grp('p1', 'Proposal', view([['Assessment', esc(n.product)], ['Segment', esc(n.segment)], ['Specification asked', esc(n.specText)], ['Application', n.application ? esc(appN(n.application)) : ''], ['Products', val('need', 'products', v => v.map(pl).join(', '))], ['Why', val('need', 'why')]]),
        dsel('need', 'application', 'Application', PF.apps.map(a => [a.id, a.n])) + txt('need', 'why', 'Why these', { area: 1 }), { startEdit: !n.application }) + `<div class="hint">Propose products from the list on the left.</div>`
        + (n.newProduct ? grp('np', 'New product', view([['Family', n.newProduct.family ? esc(CATN[n.newProduct.family]) : ''], ['Form', val('newp', 'form')], ['Pack', val('newp', 'pack')], ['Attributes', val('newp', 'attributes', v => v.map(an).map(esc).join(', '))], ['What and why', val('newp', 'note')], ['Proposed', when(n.newProduct.proposedAt, n.newProduct.proposedBy)]]),
          dsel('newp', 'family', 'Family', CATS.map(c => [c[0], c[1]])) + `<div class="gr">${dsel('newp', 'form', 'Form', L.forms)}${dsel('newp', 'pack', 'Pack', L.packs)}</div>` + msel('newp', 'attributes', 'Attributes the customer asked for', (PROF().attributes || []).map(a => [a, an(a)])) + txt('newp', 'note', 'What it is and why the customer needs it', { area: 1 }) + `<button class="lk" id="dropnp">Remove the new product</button>`, { badge: pill('p-nu', 'Technical develops'), startEdit: !n.newProduct.family })
          : `<button class="btn full" id="newprod">+ Propose a new product</button><div class="hint">For a product not in the range yet. It goes to Technical with the need, to develop.</div>`)
        + enteredGrp('p2', NEED());
    },
    next: 'Punch in the need',
  },
  {
    id: '2a-3', g: '2', t: 'Punch in the need', who: 'Regional Executive, then Technical', sop: 'On exact requirements the need goes to Technical and a sample is processed.',
    see() {
      const n = NEED(), p = PROF(), u = n.application ? uncovered(n.application) : [];
      return stats([['A · Attributes', (p.attributes || []).length, 'from 2a-1'], ['B · Application', n.application ? esc(appN(n.application)) : '—'], ['C · Target price', n.targetPrice ? rs2(n.targetPrice) + '/' + unitOfNeed(n) : '—', n.targetPrice ? '' : 'not entered'], ['D · Volume / MOQ', n.volumeMonth ? nf(n.volumeMonth) + ' ' + unitOfNeed(n) + '/mo' : '—', n.moq ? 'MOQ ' + nf(n.moq) + ' ' + unitOfNeed(n) : '']])
        + ((p.attributes || []).length ? card('need-attrs', 'A · Attributes', p.attributes.length + ' picked', p.attributes.map(a => `<span class="attr hit">${esc(an(a))}</span>`).join('')) : '')
        + (u.length ? card('pd-gap', 'For Technical: attributes no product covers', u.length + (u.length > 1 ? ' attributes' : ' attribute'), u.map(a => `<span class="attr miss">${esc(an(a))}</span>`).join(''), true) : '')
        + grp('pd', 'Technical', view([['Sample', val('need', 'techSample')], ['Ready by', val('need', 'techReadyBy', dd)]]), '', { badge: pill('p-nu', 'Technical / Plant fills'), ro: true });
    },
    fill() {
      const n = NEED(), U = unitOfNeed(n);
      return `<div class="status-line"><b>${esc(n.assessmentId || '')}</b> · ${n.punchedOn ? pill('p-ok', n.id + ' punched in') + ` <span class="stamp">${n.punchedAt ? when(n.punchedAt, n.punchedBy) : dd(n.punchedOn)}</span>` : pill('p-nu', 'Not punched in')}</div>`
        + grp('n1', 'Need', view([['Plant', val('need', 'plant')], ['C · Target price', val('need', 'targetPrice', v => rs2(v) + ' per ' + U)], ['D · Volume', VOL(n)], ['D · MOQ', val('need', 'moq', v => nf(v) + ' ' + U)], ['Note to Technical', val('need', 'pdNote')]]),
          dsel('need', 'plant', 'Delivery plant', plants()) + txt('need', 'targetPrice', `C · Target price, ₹ per ${U}`, { type: 'number' }) + `<div class="gr">${txt('need', 'volumeMonth', `D · Volume, ${U} a month`, { type: 'number' })}${txt('need', 'from', 'From', { type: 'date' })}</div>` + txt('need', 'moq', `D · MOQ, ${U}`, { type: 'number' }) + txt('need', 'pdNote', 'Note to Technical', { area: 1 }), { startEdit: !n.punchedOn })
        + `<div class="grp"><div class="gh"><span class="gt">Reference photos (optional)</span>${(n.refPhotos || []).length ? pill('p-ok', n.refPhotos.length + ' attached') : ''}<span class="sp"></span></div><div class="gb">${photos('need', 'refPhotos')}</div></div>`
        + (n.punchedOn ? '' : `<button class="btn pr full" id="punch">Punch in need</button>`);
    },
    next: 'Discuss the full needs',
  },
  {
    id: '3', g: '3', t: 'Discuss needs', who: 'Marketing Executive', sop: 'Other chemicals used, current suppliers, monthly requirement, equipment, product, form, pack, concentration, operating temperature and end use.',
    see() {
      const n = NEED(), p = PROF();
      return stats([['Need', n.punchedOn ? n.id : 'not punched'], ['Application', n.application ? esc(appN(n.application)) : '—'], ['Product proposed', n.products.map(k => esc(prodName(k))).join(', ') || '—'], ['Volume', n.volumeMonth ? nf(n.volumeMonth) + ' ' + unitOfNeed(n) + '/mo' : '—']])
        + card('from2a1', 'From the meeting (2a-1)', esc((p.equipment || []).join(', ') || 'not entered'), view([['Equipment', esc((p.equipment || []).join(', '))], ['Other chemicals', esc((p.otherChem || []).join(', '))], ['Competitor', esc(p.competitor + (p.competitor === 'Yes' ? ': ' + p.competitorNote : ''))]]));
    },
    fill() {
      const n = NEED(), p = PROF(), s = specs()[0];
      const det = () => { const ms = ent('req').equipment || [], opts = ms.flatMap(m => L.equipmentDetail[m] || []); return opts.length ? msel('req', 'equipmentDetail', 'Equipment detail', [...new Set(opts)]) : '<div class="hint">Pick the equipment first; its detail options then show here.</div>'; };
      return grp('r1', 'Chemistry in use and suppliers', view([['Other chemicals', val('req', 'otherChem')], ['Current suppliers', val('req', 'suppliers')], ['Monthly requirement', val('req', 'monthlyQty', v => nf(v) + ' ' + unitOfNeed(n))]]),
        msel('req', 'otherChem', 'Other chemicals used', L.otherChem) + txt('req', 'suppliers', 'Current suppliers', { from: ['2a-1', p.competitorNote] }) + txt('req', 'monthlyQty', `Monthly requirement, ${unitOfNeed(n)}`, { type: 'number', from: ['the need', n.volumeMonth] }))
        + grp('r2', 'Equipment', view([['Equipment', val('req', 'equipment')], ['Detail', val('req', 'equipmentDetail')]]), msel('req', 'equipment', 'Equipment', L.equipment, { from: ['2a-1', p.equipment] }) + det())
        + grp('r3', 'Specification', specView(s), (n.products.length ? dsel('s1', 'product', 'Product', n.products.map(k => [k, prodName(k)]), { from: ['the need', n.products[0]] }) : '') + specFields('s1') + dsel('s1', 'endUse', 'End use', PF.apps.map(a => a.n), { from: ['the need', appN(n.application)] }), { badge: `<span class="ver">v${s.v}</span>` })
        + (TASKTYPE === 'req' ? '' : `<div class="grp"><div class="gh"><span class="gt">Reference photos (optional)</span>${(n.refPhotos || []).length ? pill('p-ok', n.refPhotos.length + ' attached') : ''}<span class="sp"></span><span class="sub2">Shared with 'Punch in the need'</span></div><div class="gb">${photos('need', 'refPhotos')}</div></div>`)
        + enteredGrp('r4', by('requirements'));
    },
    next: 'Send to Plant',
  },
  {
    id: '4', g: '4', t: 'Feasibility', who: 'Plant / Technical (QA and PPC)', plant: true, sop: 'Plant and Technical confirm whether the specified product can be made and supplied. Capacity and constraints are recorded when relevant.',
    see() {
      const f = by('feasibility'), s = SPEC(f.spec), n = NEED();
      return stats([['Plant answer', f.feasible ? pill(f.feasible === 'No' ? 'p-er' : 'p-ok', f.feasible) : pill('p-nu', 'Awaiting Plant')], ['MOQ', n.moq ? nf(n.moq) + ' ' + unitOfNeed(n) : '—'], ['Volume asked', n.volumeMonth ? nf(n.volumeMonth) + ' ' + unitOfNeed(n) + '/mo' : '—', n.from ? 'from ' + dd(n.from) : '']])
        + `<div class="grp"><div class="gh"><span class="gt">Specification</span><span class="ver">v${s.v}</span><span class="sp"></span>${drawerBtn('spec:' + s.id, 'Full spec')}</div><div class="gb">${view([['Product', s.product ? pl(s.product) : ''], ['Form · pack', esc([s.form, s.pack].filter(Boolean).join(' · '))]])}</div></div>`
        + (n.pdNote ? card('pdnote', 'Note to Technical', '', esc(n.pdNote)) : '')
        + ((n.refPhotos || []).length ? card('feas-refp', 'Reference photos from Marketing', n.refPhotos.length + ' attached', photoRow(n.refPhotos, { ro: true }), true) : '');
    },
    fill() {
      const f = by('feasibility'), P = VIEWER === PLANT, n = NEED();
      return (P ? `<div class="hint big">You are viewing as Plant. Fill the feasibility answer; Marketing sees it at once.</div>` : `<div class="hint big">Plant (QA and PPC) fills feasibility. Marketing can read the answer here and message Plant below. Switch "Viewing as" to Plant to answer.</div>`)
        + grp('f1', '1 · Feasibility · Plant fills', view([['Feasible', val('feas', 'feasible')], ['Available by', val('feas', 'availableBy', dd)]]), dsel('feas', 'feasible', 'Feasible', L.feasible) + txt('feas', 'availableBy', 'Available by', { type: 'date' }), { ro: !P, startEdit: P && !f.feasible })
        + grp('f2', '2 · Capacity (optional) · Plant fills', view([['Capacity', f.capacityMonth ? nf(f.capacityMonth) + ' ' + unitOfNeed(n) + ' a month' + (f.capacityFrom ? ' from ' + dd(f.capacityFrom) : '') : '']]), `<div class="gr">${txt('feas', 'capacityMonth', 'Capacity a month', { type: 'number' })}${txt('feas', 'capacityFrom', 'From', { type: 'date' })}</div>`, { ro: !P })
        + grp('f3', '3 · Constraints (optional) · Plant fills', view([['Constraints', val('feas', 'constraints')]]), txt('feas', 'constraints', 'Constraints: pack, batch size, raw material', { area: 1 }), { ro: !P })
        + threadCard('feas', P ? ['Plant'] : ['Marketing']) + enteredGrp('f4', f);
    },
    next: 'Open commercial offer',
  },
  {
    id: '5', g: '5', t: 'Commercial offer', who: 'Executive or Management', sop: 'The executive may fill the offer directly or send it to Management. Management fills both offer sections when requested; the executive can still edit them.',
    see() {
      const o = by('offers'), n = NEED(), lr = n.products.map(k => [k, lastRate(k)]).filter(z => z[1]);
      return stats([['A · Price', o.price ? rs2(o.price) : '—', o.price ? 'per ' + unitOfNeed(n) : 'not entered'], ['B · Cost', o.cost ? rs2(o.cost) : '—', o.cost ? 'per ' + unitOfNeed(n) : 'not entered'], ['C · Price less cost', o.price && o.cost ? rs2(o.price - o.cost) : '—', o.price && o.cost ? ((o.price - o.cost) / o.price * 100).toFixed(1) + '%' : 'needs A and B'], ['Status', o.managementRequestedAt ? pill(commercialReady(o) ? 'p-ok' : 'p-wa', commercialReady(o) ? 'Offer details entered' : 'Sent to Management') : pill(commercialReady(o) ? 'p-ok' : 'p-nu', commercialReady(o) ? 'Offer details entered' : 'Awaiting offer details')]])
        + view([['D · Freight', esc(o.freight)], ['E · Credit', esc(o.credit)], ['F · Exceptions', esc(o.exceptions)]])
        + card('ref', 'For reference', 'last rate paid, target, volume', view([['Customer\'s target', n.targetPrice ? rs2(n.targetPrice) + '/' + unitOfNeed(n) : ''], ['Last rate for this product', lr.map(([k, r]) => `${rs2(r.r)}/${UNIT[r.u] || 'unit'} on ${dd(r.day)} (SAP)`).join('; ')], ['Volume', VOL(n)]]));
    },
    fill() {
      const o = by('offers'), U = unitOfNeed(NEED());
      return `<div class="hint">${o.managementRequestedAt ? 'Sent to Management. Both offer sections can still be filled here.' : 'Fill both offer sections here, or use Send to Management above.'}</div>`
        + grp('c1', 'Marketing proposes', view([['Price', val('off', 'price', v => rs2(v) + ' per ' + U)], ['Freight', val('off', 'freight')], ['Credit', val('off', 'credit')], ['Exceptions', val('off', 'exceptions')]]),
          txt('off', 'price', `Price, ₹ per ${U}`, { type: 'number', rr: 1 }) + dsel('off', 'freight', 'Freight', L.freight) + dsel('off', 'credit', 'Credit', L.credit) + txt('off', 'exceptions', 'Commercial exceptions'))
        + grp('c2', 'Commercial', view([['Cost', val('off', 'cost', v => rs2(v) + ' per ' + U)], ['Margin', margin(o)]]), txt('off', 'cost', `Cost, ₹ per ${U} (from costing)`, { type: 'number', rr: 1 }))
        + threadCard('off', VIEWER === MGMT ? ['Management'] : ['Marketing'])
        + grp('c3', 'Order status · SAP fills', view([['PO / SO', by('orders').po ? esc(by('orders').po) : 'Awaiting SAP'], ['PO date', val('ord', 'poDate', dd)]]), '', { ro: true })
        + enteredGrp('c4', o);
    },
    next: 'Send the sample',
  },
  {
    id: '6', g: '6', t: 'Sample and trial', who: 'Plant prepares the sample; Marketing records customer feedback', sop: 'Plant records sample QA checks, then dispatches the identified sample. Marketing records the customer\'s trial feedback and acceptance.',
    see() {
      const o = by('offers'), n = NEED(), sm = by('samples');
      return stats([['Offer', outcomePill(o.outcome)], ['Sample from Technical', esc(n.techSample || '—'), n.techReadyBy ? 'ready ' + dd(n.techReadyBy) : ''], ['Trial', sm.result ? (sm.result === 'Accepted' ? pill('p-ok', 'Accepted') : pill('p-wa', sm.result)) : '—', sm.trialOn ? dd(sm.trialOn) : '']])
        + card('spech', 'Specification versions', specs().length + (specs().length > 1 ? ' versions' : ' version'), specs().map(s => row(`<span class="ver">v${s.v}</span><span class="c1">${esc(s.source)}<span class="sub2">${dd(s.on)}${s.pack ? ' · ' + esc(s.pack) : ''}</span></span>${drawerBtn('spec:' + s.id, 'Open')}`)).join(''))
        + ((n.refPhotos || []).length ? card('smp-refp', 'Reference photos from Marketing', n.refPhotos.length + ' attached', photoRow(n.refPhotos, { ro: true }), true) : '');
    },
    fill() {
      const sm = by('samples'), s = SPEC(sm.spec), P = VIEWER === PLANT, qa = sm.qa || {}, attrs = [...new Set([...(PROF().attributes || []).map(an), ...Object.keys(qa)])];
      const qaTable = `<table class="qa-table"><thead><tr><th>Attribute</th><th>Result from Plant</th></tr></thead><tbody>${attrs.map(a => `<tr><td>${esc(a)}</td><td>${pill(qa[a] === 'pass' ? 'p-ok' : qa[a] === 'fail' ? 'p-er' : 'p-nu', qa[a] || 'pending')}</td></tr>`).join('') || '<tr><td colspan="2">No attributes captured in 2a-1.</td></tr>'}</tbody></table>`;
      return card('sample-spec', 'Sample specification', `v${s.v}${sm.locked ? ' · locked' : ''}`, (sm.locked || !canEdit(A()) ? specView(s) : specFields('smpSpec')) + `<button class="lk" id="lock">${sm.locked ? 'Unlock the sample spec' : 'Lock the sample spec'}</button><div class="hint">Changing the spec here saves a new version; earlier versions stay as they were.</div>`, true)
        + (P ? grp('sqa', '1 · QA checks · Plant', qaTable + view([['Completed on', val('smp', 'qcDoneOn', dd)]]), attrs.map(a => dsel('smpQa', a, a, ['pass', 'fail', 'pending'])).join('') + txt('smp', 'qcDoneOn', 'Completed on', { type: 'date' }), { startEdit: !sm.qcDoneOn })
          + grp('sdis', '2 · Sample dispatch · Plant', view([['Dispatch date', val('smp', 'dispatchDate', dd)], ['Batch / lot', val('smp', 'batch')], ['Quantity', val('smp', 'qtySample')], ['Courier', val('smp', 'carrier')], ['Sample ID', val('smp', 'sampleId')], ['As produced', val('smp', 'producedSpecVariance')]]),
            txt('smp', 'dispatchDate', 'Dispatch date', { type: 'date' }) + `<div class="gr">${txt('smp', 'batch', 'Batch / lot')}${txt('smp', 'qtySample', 'Quantity', { type: 'number' })}</div><div class="gr">${txt('smp', 'carrier', 'Courier / transport')}${txt('smp', 'sampleId', 'Sample ID')}</div>` + txt('smp', 'producedSpecVariance', 'Specification as produced'), { startEdit: !sm.dispatchDate })
          : card('sample-qa', '1 · QA checks · Plant', sm.qcDoneOn ? 'Completed ' + dd(sm.qcDoneOn) : 'Awaiting Plant', qaTable + view([['Completed on', sm.qcDoneOn ? dd(sm.qcDoneOn) : '']]))
          + card('sample-dispatch', '2 · Sample dispatch · Plant', sm.dispatchDate || sm.sentOn ? dd(sm.dispatchDate || sm.sentOn) : 'Awaiting Plant', view([['Dispatch date', sm.dispatchDate ? dd(sm.dispatchDate) : ''], ['Batch / lot', esc(sm.batch || '')], ['Quantity', sm.qtySample != null ? esc(sm.qtySample) : ''], ['Courier', esc(sm.carrier || '')], ['Sample ID', esc(sm.sampleId || '')]])))
        + grp('s6b', 'Customer\'s feedback', view([['Trial', val('smp', 'trialOn', dd)], ['Observations', val('smp', 'observations')], ['Result', val('smp', 'result')], ['Acceptance (mail or phone)', val('smp', 'writtenAcceptance')]]),
          txt('smp', 'trialOn', 'Trial on', { type: 'date' }) + txt('smp', 'observations', 'Trial observations', { area: 1 }) + dsel('smp', 'result', 'Result', L.trialResults) + txt('smp', 'writtenAcceptance', 'Acceptance — mail from the plant head, or "Call from X on <date>"', { ph: 'e.g., Call from Mr Shah, 5 Dec' }), { startEdit: !sm.result && !P, ro: P })
        + enteredGrp('s6c', sm);
    },
    next: 'Record the PO',
  },
  {
    id: '7', g: '7', t: 'PO and order', who: 'SAP / Sales Operations', sop: 'PO, SO, quantity, plant, dispatch and invoicing come from SAP. When SAP shows the proposed product invoiced after the need was punched, the order fills itself.',
    see() {
      const d = by('orders'), off = by('offers'), n = NEED();
      return stats([['Qty ordered', d.qty ? nf(d.qty) + ' ' + unitOfNeed(n) : '—'], ['Plant', esc(d.plant || '—')], ['Dispatched', d.dispatchedOn ? pill('p-ok', dd(d.dispatchedOn)) : pill('p-nu', 'Not yet')], ['Invoiced', d.invoicedOn ? pill('p-ok', dd(d.invoicedOn)) : pill('p-nu', 'Not yet')]])
        + card('terms', 'Approved terms', [off.credit, off.freight].filter(Boolean).map(esc).join(' · ') || 'not entered', view([['Price', off.price ? rs2(off.price) + '/' + unitOfNeed(n) : ''], ['Freight', esc(off.freight)], ['Credit', esc(off.credit)]]));
    },
    fill() {
      const d = by('orders'), s = SPEC(d.spec), sm = by('samples'), man = d.manual && !d.sapSync, U = unitOfNeed(NEED());
      return `<div class="hint big">${d.sapSync ? 'Filled from SAP: the proposed product was invoiced to this customer after the need was punched in.' : 'SAP fills the order automatically when the proposed product is invoiced. If the order is not in this SAP file yet, enter it manually.'}</div>`
        + grp('o1', 'Purchase order · SAP fills', view([['PO / SO number', val('ord', 'po')], ['PO date', val('ord', 'poDate', dd)], ['Quantity', val('ord', 'qty', v => nf(v) + ' ' + U)], ['Plant', val('ord', 'plant')], ['SO in SAP', val('ord', 'so')], ['Invoice', val('ord', 'invNo')], ['Source', d.sapSync ? 'SAP billing lines' : man ? 'Entered manually' : 'Awaiting SAP']]),
          txt('ord', 'po', 'PO number') + txt('ord', 'poDate', 'PO date', { type: 'date' }) + `<div class="gr">${txt('ord', 'qty', `Quantity, ${U}`, { type: 'number' })}${dsel('ord', 'plant', 'Plant', plants())}</div>` + txt('ord', 'so', 'SO in SAP'), { ro: !man, badge: d.sapSync ? pill('p-ok', 'SAP') : '' })
        + (!d.sapSync && !d.manual && canEdit(A()) ? `<button class="btn full" id="manual-po">Enter the order manually</button>` : '')
        + (TASKTYPE === 'po' ? '' : grp('o2', 'Specification on the order · from sample', specView(s) + `<div class="hint">${d.spec === sm.spec ? 'Same as the approved sample.' : 'Changed from the sample\'s v' + SPEC(sm.spec).v + '.'}</div>`, '', { badge: `<span class="ver">v${s.v}</span>`, ro: true }))
        + grp('o3', 'Dispatch and invoicing · SAP fills', view([['Dispatched', val('ord', 'dispatchedOn', dd)], ['Invoiced', val('ord', 'invoicedOn', dd)]]), txt('ord', 'dispatchedOn', 'Dispatched on', { type: 'date' }) + txt('ord', 'invoicedOn', 'Invoiced on', { type: 'date' }), { ro: !man })
        + (TASKTYPE === 'po' ? '' : feedbackEmailCard(NEED())) + enteredGrp('o4', d);
    },
    next: 'Follow up after use',
  },
  {
    id: '8', g: '8', t: 'Feedback and repeat', who: 'Marketing Executive', sop: 'Follow up after the customer runs the product, close complaints, obtain a repeat-order forecast and update the cross-selling register.',
    see() {
      const d = by('orders'), u = by('followups'), n = NEED(), nd = n.products.length ? prodCat(n.products[0]) : null, x = SX(), buying = x ? buys(x) : [];
      const sos = (x ? x.invoices : []).filter(i => i.so && !['G2', 'CBRE'].includes(i.doc)).sort((a, b) => (a.soDay || a.day).localeCompare(b.soDay || b.day)), f0 = sos[0], l0 = sos.at(-1);
      const f0q = f0 ? sos.filter(i => i.so === f0.so).reduce((s, i) => s + i.l.reduce((t, l) => t + l[3], 0), 0) : 0;
      const miss = repeatAlert(A());
      return (miss && !u.noRepeatReason ? `<div class="flag"><b>Repeat order follow-up needed.</b> ${esc(miss.basis)} indicated a repeat by ${dd(miss.due)}. No new SO appears in this SAP file through ${dd(SAPTO())}. Verify current SAP status, then approach the customer if it is still missing.</div>` : '')
        + (u.noRepeatReason ? `<div class="flag">Repeat follow-up logged on ${u.noRepeatAnsweredOn ? dd(u.noRepeatAnsweredOn) : '—'}: <b>${esc(u.noRepeatReason)}</b>${u.noRepeatNote ? ' · ' + esc(u.noRepeatNote) : ''}</div>` : '')
        + stats([['First SAP order', f0 ? dd(f0.soDay || f0.day) : 'No SAP order', f0q ? inr(f0q) : 'Customer purchase history'], ['Latest SAP order', l0 ? dd(l0.soDay || l0.day) : 'No SAP order', 'File through ' + dd(SAPTO())], ['Assessment PO', d.poDate ? dd(d.poDate) : 'Awaiting SAP', d.qty ? nf(d.qty) + ' ' + unitOfNeed(n) : d.poDate ? 'Quantity not entered' : 'No PO for this need'], ['Repeat forecast', u.repeatOn ? dd(u.repeatOn) : 'Marketing to enter', u.repeatQty ? nf(u.repeatQty) + ' ' + unitOfNeed(n) : (u.repeatOn ? 'Quantity not entered' : 'No average available')], ['Repeat status', u.sapRepeatOn ? pill('p-ok', 'SAP: received ' + dd(u.sapRepeatOn)) : u.noRepeatReason ? pill('p-wa', 'Reason: ' + u.noRepeatReason) : miss ? pill('p-er', 'Follow up') : (u.repeatOn ? pill('p-nu', 'Awaiting SAP') : pill('p-nu', 'No forecast'))], ['Families bought', buying.length + (nd && d.poDate && !buying.includes(nd) ? 1 : 0), 'with the new order']])
        + card('reg', 'Cross-selling register', 'from SAP and the PO', ORDER.filter(c => buying.includes(c) || c === nd).map(c => row(`<span class="c1 wt">${tile(c)}<span>${esc(CATN[c])}</span></span>${buying.includes(c) ? pill('p-ok', 'Buying') : d.poDate ? pill('p-ok', 'Ordered ' + dd(d.poDate)) : pill('p-nu', 'Proposed')}`)).join('') || '<div class="hint">Nothing yet.</div>', true)
        + `<div class="hint">Complaints for this customer are listed under <a href="${href('c', CUR, '1')}">History</a>.</div>`;
    },
    fill() {
      const u = by('followups'), cad = repeatCadence(), miss = !!repeatAlert(A()), ro = !canEdit(A()), U = unitOfNeed(NEED());
      const reasons = ['Product issue', 'Price', 'Moved to another supplier', 'No requirement right now', 'Needs a visit', 'Other'];
      const fc = grp('u8b', 'Repeat order forecast', view([['Expected date', val('fup', 'repeatOn', dd)], ['Expected quantity', val('fup', 'repeatQty', v => nf(v) + ' ' + U)], ['Source', esc(u.forecastSource || 'Executive entry')]]), `<div class="gr">${txt('fup', 'repeatOn', 'Expected order date', { type: 'date' })}${txt('fup', 'repeatQty', `Expected quantity, ${U}`, { type: 'number' })}</div>`, { ro, startEdit: !u.repeatOn });
      const nr = grp('u8n', 'Why no repeat · ask the customer', view([['Reason', val('fup', 'noRepeatReason')], ['Note', val('fup', 'noRepeatNote')], ['Logged', val('fup', 'noRepeatAnsweredOn', dd)]]), dsel('fup', 'noRepeatReason', 'Reason', reasons) + txt('fup', 'noRepeatNote', 'Note', { area: 1 }), { badge: u.noRepeatReason ? pill('p-ok', 'Logged') : pill('p-er', 'Pending'), startEdit: !u.noRepeatReason, ro });
      if (TASKTYPE === 'fb') return grp('u8a', 'Feedback after use', view([['Feedback', val('fup', 'feedback')]]), txt('fup', 'feedback', 'Feedback', { area: 1 }));
      if (TASKTYPE === 'norepeat') return fc + nr;
      return grp('u8sap', 'Repeat order · SAP fills', view([['Received on', u.sapRepeatOn ? dd(u.sapRepeatOn) : ''], ['Quantity', u.sapRepeatQty ? nf(u.sapRepeatQty) + ' ' + U : ''], ['Source', u.sapRepeatOn ? 'SAP billing lines' : 'Awaiting SAP']]), '', { ro: true })
        + grp('u8a', 'Feedback after use', view([['Feedback', val('fup', 'feedback')]]), txt('fup', 'feedback', 'Feedback', { area: 1 }))
        + (cad ? `<div class="hint big"><b>SAP estimate: about ${cad.days} days between orders of the same product.</b> The expected date and average order quantity are filled below. ${cad.used} of ${cad.total} order gaps were used; unusually long gaps were excluded. The assigned executive can edit the estimate.</div>` : '<div class="hint">Not enough repeat sales orders to calculate a forecast. The assigned executive can enter the expected date and quantity.</div>')
        + fc + (miss || u.noRepeatReason ? nr : '') + enteredGrp('u8c', u);
    },
    next: '',
  },
];
const TABN = { '0': 'Brief', '1': 'History', '2': 'Gaps and need', '3': 'Needs', '4': 'Feasibility', '5': 'Commercial', '6': 'Sample', '7': 'PO', '8': 'Repeat' };
const stepsFor = () => SCREENS;
