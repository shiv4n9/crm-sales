// Demo CRM records on real SAP customers, seeded relative to today so the demo stays current.
'use strict';
const NEW_COMPANIES = [
  { id: 'NEW-101', name: 'Shakti Auto Components Pvt Ltd', industry: 'Automotive components · Pune', city: 'Pune' },
  { id: 'NEW-102', name: 'Precision Fasteners India', industry: 'Fasteners and hardware · Ludhiana', city: 'Ludhiana' },
  { id: 'NEW-103', name: 'Sunrise Sanitary Fittings', industry: 'Sanitaryware and fittings · Jamnagar', city: 'Jamnagar' },
  { id: 'NEW-104', name: 'Coolair Appliances Ltd', industry: 'Appliances and white goods · Greater Noida', city: 'Greater Noida' },
  { id: 'NEW-105', name: 'Bharat Wire Products', industry: 'Steel wire and tube · Raipur', city: 'Raipur' },
  { id: 'NEW-106', name: 'Metro Electroplaters', industry: 'Job-shop electroplating · Faridabad', city: 'Faridabad' },
  { id: 'NEW-107', name: 'Volt Switchgear Components', industry: 'Electronics and electricals · Vadodara', city: 'Vadodara', ownerIdx: 0 },
  { id: 'NEW-108', name: 'Deccan Galvanisers', industry: 'Hot-dip galvanising · Hyderabad', city: 'Hyderabad', ownerIdx: 1 },
];
// Saved example research briefs (illustrative, fictional companies).
const NEW_BRIEFS = {
  'NEW-101': {
    date: 'demo', identity: 'Shakti Auto Components Pvt Ltd · Chakan, Pune · Tier-2 supplier of brackets, pressed parts and fasteners to two-wheeler OEMs (illustrative)',
    kpis: ['About 400 employees (example figure)', '3 plating lines reported: 2 barrel zinc, 1 rack nickel-chrome (example)', 'IATF 16949 certified (example)'],
    segments: 'Pressed and machined auto parts · zinc and zinc-nickel plated fasteners · decorative nickel-chrome trims',
    customers: 'Two-wheeler OEMs and their Tier-1 suppliers in Maharashtra (illustrative).',
    fit: 'Trivalent passivation and alkaline zinc are likely needs as OEMs move away from hexavalent chrome. Ask about salt-spray targets and the current passivate supplier.',
    operations: 'In-house barrel zinc plating with an effluent treatment plant; nickel-chrome trims on one rack line (illustrative).',
    supply: 'No chemical supplier named. Ask who approves bath chemistry changes: plant head or the OEM quality team.',
    products: 'Brackets · fasteners · pressed parts · decorative trims',
    sources: [['Example company website'], ['Example trade directory listing'], ['Example certification registry']],
  },
  'NEW-102': {
    date: 'demo', identity: 'Precision Fasteners India · Focal Point, Ludhiana · bolts, nuts and washers for construction and auto replacement (illustrative)',
    kpis: ['Export share about 30% (example)', '2 barrel plating lines (example)', 'Zinc flake coating under evaluation (example)'],
    segments: 'Construction fasteners · auto replacement fasteners · hardware',
    customers: 'Hardware distributors in North India and export buyers in the Middle East (illustrative).',
    fit: 'Acid zinc with blue and yellow trivalent passivates is the likely core; cleaners and pickling inhibitors are adjacent sells.',
    operations: 'Barrel zinc plating, pickling and an older ETP (illustrative).',
    supply: 'Likely buys commodity chemicals locally. Ask about bath life and rejection rates.',
    products: 'Bolts · nuts · washers · anchors',
    sources: [['Example company website'], ['Example exporter listing']],
  },
};
function briefFromRecords(a) {
  const x = SX(a.id), n = a.name.toLowerCase(), cats = x ? buys(x).map(c => CATN[c]) : [];
  const theme = /auto|motor|component/.test(n) ? { seg: 'Automotive components', fit: 'Zinc, zinc-nickel and trivalent passivation for parts; pretreatment for painted parts.' }
    : /fasten|bolt|screw|hardware/.test(n) ? { seg: 'Fasteners and hardware', fit: 'Acid or alkaline zinc with passivates and sealers.' }
      : /sanit|fitting|bath|tap/.test(n) ? { seg: 'Sanitaryware and fittings', fit: 'Bright nickel and decorative chrome, brass and cleaners.' }
        : /wire|tube|steel|galva/.test(n) ? { seg: 'Steel wire and tube', fit: 'Pickling, fluxes, copper or zinc coating and corrosion inhibitors.' }
          : /trad|agenc|sales|distribut|enterprise|chemical/.test(n) ? { seg: 'Chemical trading and distribution', fit: 'Stocking more of the range for job-shop platers in the territory.' }
            : { seg: 'Surface finishing', fit: 'Cleaners, plating additives and post-treatment, depending on the lines run.' };
  return {
    date: 'demo', intro: 'AI web search mockup · illustrative findings for ' + a.name + '. No live search ran; SAP figures below are labelled separately.',
    identity: `${a.name} · ${a.city || (x ? 'sold-to ' + a.id : 'location to verify')} · example web profile: ${theme.seg}`,
    kpis: x ? [`SAP: ${inr(x.rev)} billed ${dd(J.meta.dataFrom)} to ${dd(SAPTO())}`, `SAP: last invoice ${dd(x.last)}`, 'Example web finding: product range and markets in the sections below'] : ['No SAP sale history', 'Example web finding: product range and markets in the sections below'],
    segments: theme.seg, customers: 'Example: domestic OEMs, replacement market and export buyers.',
    fit: `${cats.length ? 'SAP: buys ' + cats.join(', ') + '. ' : ''}Example web finding: ${theme.fit}`,
    operations: 'Illustrative profile: plating or pretreatment lines with an effluent treatment plant.',
    supply: 'Ask who approves chemistry changes and how bath performance is measured.',
    products: theme.seg, sources: [['Example company website profile'], ['Example product catalogue'], ['Example trade directory listing']],
  };
}

function emptyDB() {
  return { seededOn: today(), accounts: [], profiles: [], needs: [], requirements: [], specs: [], feasibility: [], offers: [], samples: [], orders: [], followups: [], assessments: [], tasks: null, meetings: [], shares: [], feedbackEmails: [], feedbackResponses: [], reviews: [] };
}
function migrate() {
  const d = emptyDB(); Object.keys(d).forEach(k => { if (DB[k] === undefined) DB[k] = d[k]; });
  // accounts added to SAP after the browser copy was saved
  const have = new Set(DB.accounts.map(a => a.id));
  Object.entries(J.sap).forEach(([id, x]) => { if (!have.has(id)) DB.accounts.push({ id, kind: 'existing', name: x.name, owner: x.owner }); });
}
function seedDemo() {
  DB = emptyDB();
  Object.entries(J.sap).sort((a, b) => b[1].rev - a[1].rev).forEach(([id, x]) => DB.accounts.push({ id, kind: 'existing', name: x.name, owner: x.owner }));
  NEW_COMPANIES.forEach(c => DB.accounts.push({ id: c.id, kind: 'new', name: c.name, industry: c.industry, city: c.city, owner: c.ownerIdx != null ? J.people[c.ownerIdx] : 'Unassigned', demo: true, nextStep: c.ownerIdx != null ? 'First meeting' : '', nextOn: c.ownerIdx != null ? addDays(today(), 3) : '' }));
  const execs = J.people.slice(0, 6), used = new Set(); let k = 0;
  // journeys that reached a PO: real cross-sell wins found in SAP
  J.intel.wins.filter(w => execs.includes(w.owner)).sort((a, b) => b.rev - a.rev).forEach(w => {
    if (used.has(w.id) || used.size >= 5) return;
    const x = J.sap[w.id], inv = x.invoices.find(i => i.so && i.l.some(l => prodCat(l[0]) === w.cat)); if (!inv) return;
    const pk = inv.l.find(l => prodCat(l[0]) === w.cat)[0];
    used.add(w.id); seedJourney(ACC(w.id), pk, `Cross-sell: add ${CATN[w.cat]} to ${w.from.map(c => CATN[c]).join(', ')}`, used.size % 2 ? 9 : 8, k++, inv);
  });
  execs.forEach((e, ei) => {
    DB.accounts.filter(a => a.owner === e && a.kind === 'existing' && !used.has(a.id) && !SELFN.test(a.name)).filter(a => { const r = REC(a); return r.cross || r.win || r.fall; })
      .sort((p, q) => rev(q) - rev(p)).slice(0, 5).forEach((a, i) => {
        const r = REC(a), lvl = [1, 2, 3, 4, 5, 6, 7, 4, 2, 5][(ei * 5 + i) % 10];
        const pk = r.cross ? r.cross[0][0] : r.win ? r.win[0][0] : r.fall.dropped[0] && r.fall.dropped[0][0];
        if (!pk) return;
        const why = r.cross ? 'Cross-sell: ' + crossWhy(r.cross[0]) : r.win ? 'Win back: ' + winWhy(r.win[0]) : 'Recover: ' + fallWhy(r.fall);
        used.add(a.id); seedJourney(a, pk, why.replace(/<[^>]+>/g, ''), lvl, k++, null);
      });
  });
  const T = today();
  DB.reviews = [
    { kind: 'weekly', by: 'Sales Head', on: addDays(T, -3), note: 'Went through falling accounts and open feasibility requests. Two samples waiting on Plant.', action: 'Each executive to visit their top falling customer this week', actionBy: addDays(T, 4) },
    { kind: 'monthly', by: 'Sales Head', on: T.slice(0, 8) + '01', note: '', action: 'Raise assessment coverage on accounts above ₹ 10 L; close stale opportunities with a reason', actionBy: addDays(T, 20) },
  ];
  save();
}
function seedJourney(a, pk, why, level, k, anchorInv) {
  if (!a || !PRODS[pk]) return;
  const T = today(), id = a.id, x = SX(id), exec = a.owner, c = DB.assessments.filter(z => z.account === id).length + 1;
  const aid = `A-${id}-${c}`, nid = `N-${id}-${c}`, sid = `S-${id}-${c}-1`;
  blankRecords(id, nid, aid, sid);
  const cat = prodCat(pk), app = PF.apps.find(p => p.fam.includes(cat) && (PRODS[pk].ap || []).some(m => m[0] === p.id)) || PF.apps.find(p => p.fam.includes(cat)) || PF.apps[0];
  const anchor = anchorInv ? (anchorInv.soDay || anchorInv.day) : null;
  const start = anchor ? addDays(anchor, -40) : addDays(T, -(level * 4 + 8 + k % 4));
  const D = i => { const d = addDays(start, i * 4); return anchor ? (i >= 8 ? [addDays(anchorInv.day, 9), addDays(T, -1)].sort()[0] : d) : (d < T ? d : addDays(T, -1)); };
  const iso = (day, h = 10) => `${day}T${pad2(h)}:${pad2(10 + k % 40)}:00.000Z`;
  const stamp = (o, day) => { o.enteredAt = iso(day); o.enteredBy = exec; o.updatedAt = iso(day, 11); o.updatedBy = exec; };
  DB.assessments.push({ id: aid, account: id, need: nid, startedOn: start, createdAt: iso(start, 9), createdBy: exec, topic: app.n, product: app.n, segment: segBy[app.s], demo: true, kind: /^Cross/.test(why) ? 'crosssell' : '' });
  a.activeNeedId = nid;
  let p = DB.profiles.find(z => z.account === id);
  if (!p) { p = { account: id, markets: '', productLines: [], trends: '', equipment: [], equipmentDetail: [], substrates: [], otherChem: [], families: [], competitor: '', competitorNote: '', applications: [], attributes: [], on: '' }; DB.profiles.push(p); }
  const g = coll => DB[coll].find(z => z.need === nid), n = DB.needs.find(z => z.id === nid), rq = g('requirements'), s = DB.specs.find(z => z.id === sid), f = g('feasibility'), o = g('offers'), sm = g('samples'), u = g('followups');
  const rate = (lastRate(pk, id) || {}).r || Math.max(60, Math.round(PRODS[pk].rev / Math.max(1, PRODS[pk].qty)));
  const eq = [['Barrel plating line', 'Effluent treatment plant'], ['Rack plating line', 'Barrel plating line'], ['Dip pretreatment', 'Powder coating'], ['Continuous strip / wire line']][k % 4];
  if (level >= 1) { Object.assign(p, { on: D(0), markets: ['Domestic OEMs and replacement market', 'Two-wheeler and tractor OEMs', 'Export and domestic hardware'][k % 3], productLines: ['Plated components'], trends: 'Moving to trivalent and cyanide-free chemistry', equipment: eq, substrates: ['Mild steel', k % 2 ? 'Zinc die-cast' : 'Brass'], otherChem: ['Acids', 'Caustic / alkalis'], families: buys(x), competitor: k % 2 ? 'Yes' : 'Not known', competitorNote: k % 2 ? 'Buys part of the line from another supplier' : '' }); stamp(p, D(0)); }
  if (level >= 2) { p.applications = [app.id]; p.attributes = app.aa.slice(0, 2); Object.assign(n, { application: app.id, products: [pk], why, product: app.n, segment: segBy[app.s] }); stamp(n, D(1)); }
  if (level >= 3) { Object.assign(n, { plant: (x.invoices.at(-1) || {}).plant || L.plants[0], targetPrice: Math.round(rate * 0.95), volumeMonth: [120, 250, 400, 600, 900][k % 5], from: addDays(D(2), 30), moq: [30, 60, 100][k % 3], pdNote: 'Customer wants the same finish at lower consumption; share TDS and bath make-up.', punchedOn: D(2), punchedAt: iso(D(2), 12), punchedBy: exec, techSample: 'Lab sample from regular batch', techReadyBy: addDays(D(2), 10) }); n.updatedAt = iso(D(2), 12); }
  if (level >= 4) {
    Object.assign(rq, { otherChem: ['Acids', 'Metal salts (commodity)'], suppliers: p.competitorNote || 'Local supplier', monthlyQty: n.volumeMonth, equipment: [...p.equipment], equipmentDetail: [], on: D(3) }); stamp(rq, D(3));
    Object.assign(s, { product: pk, conc: 'As per TDS', pack: PRODS[pk].packs[0] || '30 KG', temp: 'Room temperature', form: /POWDER/i.test(PRODS[pk].g) ? 'Powder' : 'Liquid', endUse: app.n, on: D(3) });
    f.thread = [{ who: 'Marketing', on: D(3), text: `Please confirm feasibility and supply from ${n.plant}.` }];
  }
  if (level >= 5) { Object.assign(f, { feasible: k % 4 === 0 ? 'Yes, with changes' : 'Yes', availableBy: addDays(D(4), 10), capacityMonth: n.volumeMonth * 3, capacityFrom: addDays(D(4), 7), constraints: k % 4 === 0 ? 'Pack size 30 kg only for the first order' : '', on: D(4) }); f.thread.push({ who: 'Plant', on: D(4), text: 'Feasible from the regular batch. Can supply from next week.' }); stamp(f, D(4)); }
  if (level === 5 && k % 2) { o.managementRequestedAt = iso(D(4), 13); o.managementRequestedBy = exec; o.thread = [{ who: 'Marketing', on: D(4), text: 'Offer sent to Management for price and terms.' }]; o.updatedAt = iso(D(4), 13); }
  if (level >= 6) { Object.assign(o, { price: Math.round(rate), cost: Math.round(rate * 0.71), freight: L.freight[k % 3], credit: L.credit[1 + k % 3], exceptions: '', outcome: 'Order approved', on: D(5), quoteNo: 'Q-' + (2600 + k) }); stamp(o, D(5)); }
  if (level >= 7) { Object.assign(sm, { sampleId: 'SMP-' + (500 + k), qtySample: 5, sentOn: D(5), dispatchDate: D(5), batch: 'B' + (7100 + k), carrier: 'Courier', qa: Object.fromEntries(app.aa.slice(0, 2).map(z => [an(z), 'pass'])), qcDoneOn: D(5), locked: true, trialOn: D(6), observations: 'Trial on the customer line; finish and bath stability acceptable.', result: 'Accepted', writtenAcceptance: 'Mail from production manager, ' + dd(D(6)) }); stamp(sm, D(6)); }
  if (level >= 9) { u.feedback = 'Running well on the line; customer satisfied with finish and consumption.'; stamp(u, D(8)); }
  const nextT = [null, 'Meet client to capture need', 'Punch in the need', 'Discuss detailed requirement', 'Coordinate with Plant for feasibility', 'Coordinate on commercial offer', 'Coordinate with Plant for sample', 'Follow up with client for PO', 'Coordinate with client for order feedback', null][level];
  if (nextT) { a.nextStep = nextT; a.nextOn = addDays(T, [-4, -1, 0, 2, 5, 9, 3][k % 7]); }
}
// a booked meeting today for every executive, so each sees how meetings work
function seedDemoMeetings() {
  let ch = false; const T = today();
  L.executives.forEach((owner, i) => {
    const has = DB.meetings.some(m => m.status === 'Booked' && m.date === T && (ACC(m.account) || {}).owner === owner);
    const id = 'M-demo-' + owner.replace(/[^a-z0-9]+/gi, '-').toLowerCase() + '-' + T;
    if (has || DB.meetings.some(m => m.id === id)) return;
    const a = DB.accounts.find(x => x.owner === owner && x.kind === 'existing' && !x.lostOn && DB.assessments.some(z => z.account === x.id)) || DB.accounts.find(x => x.owner === owner && x.kind === 'existing' && !x.lostOn);
    if (!a) return;
    const z = DB.assessments.find(q => q.account === a.id);
    DB.meetings.push({ id, account: a.id, date: T, time: `${pad2(11 + i % 6)}:30`, duration: 45, initiatedBy: 'We reached out', nextStep: z ? 'Their requirement' : 'Check-in', where: i % 3 ? 'Phone' : 'In person', location: i % 3 ? 'Phone call' : 'Customer office', mapsUrl: '', customerPeople: a.reached || 'Plant head', ourTeam: disp(owner), assessmentId: z ? z.id : '', note: 'Discuss the next requirement', status: 'Booked', bookedAt: nowISO(), bookedBy: owner, demo: true });
    ch = true;
  });
  if (ch) save();
}
