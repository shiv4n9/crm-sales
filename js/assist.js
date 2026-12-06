/* =====================================================================
   Ask the data
   A question box that answers only from the SAP billing lines in data.js.
   There is no AI: a question is read into customers, products, families,
   salespeople and plants, a period, a measure and one of a fixed set of
   question types, and the answer is calculated from the invoice lines.
   Words it cannot place are reported back instead of being ignored, so it
   never answers a different question from the one that was asked.
   ===================================================================== */
const ASK = { open: false, msgs: [], last: null, lines: null, vx: null, viewer: null, vis: null };
const ASK_SALE = new Set(['F2', 'CBD2', 'L2']);
const AW = s => new Set(s.split(/\s+/).filter(Boolean));
const ASK_MON = { jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12 };
const ASK_NUMW = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, fifty: 50 };
const ASK_FILL = AW(`a an the of for in on at to from by with and or than then also too as is are was were be been being am do does did done
  have has had get got give show tell list display find fetch see view me my mine our ours we us i you your it its this that these those there their them they
  what whats which who whom whose when where how much many any some all each every please pls plz kindly can could would should just only about regarding
  overall total totals entire whole so far ever now currently current right ok okay hi hello hey thanks thank yes same again here number count counts
  sum altogether combined together know want need like let look looking give us nos no notes note`);
const ASK_MEAS = {
  rev: AW('revenue revenues sales sale sold sell sells selling business turnover billing billed value values amount worth rupees rs inr crore crores cr lakh lakhs lac lacs money earned earn earning earnings'),
  qty: AW('quantity quantities qty volume volumes kg kgs kilo kilos kilogram kilograms litre litres liter liters ltr ltrs units tonnes tons tonnage'),
  inv: AW('invoices invoice bills bill'),
  ord: AW('orders order'),
  fr: AW('freight transport shipping'),
  ret: AW('return returns returned credit credits'),
};
const ASK_BUY = AW('buy buys buying bought purchase purchases purchased purchasing order orders ordered ordering take takes took taking use uses using used consume consumes procure procured');
const ASK_DIM = {
  cu: AW('customer customers client clients company companies account accounts party parties buyer buyers dealer dealers distributor distributors trader traders stockist stockists'),
  pk: AW('product products item items sku skus material materials grade grades chemical chemicals'),
  c: AW('family families category categories brand brands range ranges'),
  sp: AW('salesperson salespersons salespeople salesman salesmen executive executives rep reps person persons people seller sellers'),
  plant: AW('plant plants depot depots location locations warehouse warehouses'),
  m: AW('month months monthly'),
};
const ASK_TRADER = AW('trader traders distributor distributors dealer dealers stockist stockists');
const ASK_TOP = AW('top best biggest largest highest most leading major main key strongest');
const ASK_BOT = AW('bottom lowest least smallest worst weakest');
const ASK_CMP = AW('compare compared comparing comparison vs versus change changed changes growth grow grew grown growing increase increased increasing decrease decreased decreasing decline declined declining drop dropped dropping fell fall falling rise rose rising difference diff better worse up down movement moved');
const ASK_TREND = AW('trend trends trending monthly mom timeline wise');
const ASK_SPLIT = AW('breakdown break split mix distribution share contribution wise each per');
const ASK_OWN = AW('handles handle handled handling owns own owned owner owners manages manage managed manager assigned responsible looks after incharge charge');
const ASK_NOT = AW('not never dont doesnt didnt havent hasnt without missing');
const ASK_STOP = AW('stopped stop stops quit discontinued lost anymore longer');
const ASK_LAST = AW('last latest recent recently newest');
const ASK_FIRST = AW('first earliest oldest');
const ASK_RATE = AW('rate rates price prices pricing priced avg average mean');
const ASK_SUM = AW('summary overview profile details detail info information snapshot about');
const ASK_HELP = AW('help examples example');
const ASK_TIMEW = AW('month months week weeks year years quarter quarters day days today yesterday period periods window fy financial fiscal ytd mtd half h1 h2 q1 q2 q3 q4 till until upto up through thru since before after between during within past previous prior earlier ago');
const ASK_TPRE = AW('in of since from to till until between during for before after and vs versus upto through');
const ASK_ORDERISH = AW('order orders ordered invoice invoices purchase purchases purchased bill bills billed buy bought sale sales');
const ASK_NO = [
  [/\b(profit|profits|margin|margins|cost|costs|cogs|markup)\b/, 'The billing file has selling values only, no costs, so profit and margin can’t be worked out from it.'],
  [/\b(stock|stocks|inventory)\b/, 'The billing file has no stock or inventory data.'],
  [/\b(outstanding|receivable|receivables|payment|payments|paid|unpaid|collection|collections)\b|\bcredit limit\b/, 'The billing file has no payment, collection or outstanding data.'],
  [/\b(target|targets|budget|budgets|quota)\b/, 'There are no targets or budgets in the billing file.'],
  [/\b(forecast|forecasts|predict|prediction|projection|expect|expected|estimate|next|will)\b/, 'Ask reports only what is in the billing file; it doesn’t forecast.'],
  [/\b(why|reason|reasons|because)\b/, 'The billing file shows what changed, not why. Try “how did … change” to see the change itself.'],
  [/\b(address|phone|email|mail|contact|gst|gstin|pan)\b/, 'The billing file has no contact or tax details.'],
  [/\b(discount|discounts|scheme|schemes)\b/, 'Discounts aren’t covered by Ask yet.'],
  [/\b(competitor|competitors|competition)\b|\bmarket share\b/, 'The billing file has only our own sales, nothing on competitors.'],
];
const ASK_NOWORDS = AW('will profit profits margin margins cost costs cogs markup stock stocks inventory outstanding receivable receivables payment payments paid unpaid collection collections limit target targets budget budgets quota forecast forecasts predict prediction projection expect expected estimate next why reason reasons because address phone email mail contact gst gstin pan discount discounts scheme schemes competitor competitors competition market');
const ASK_KNOWN = new Set([ASK_FILL, ...Object.values(ASK_MEAS), ASK_BUY, ...Object.values(ASK_DIM), ASK_TOP, ASK_BOT, ASK_CMP, ASK_TREND, ASK_SPLIT, ASK_OWN, ASK_NOT, ASK_STOP, ASK_LAST, ASK_FIRST, ASK_RATE, ASK_SUM, ASK_HELP, ASK_TIMEW, ASK_NOWORDS,
  AW('family wise per by did doesnt yes or no vs versus'), new Set(Object.keys(ASK_MON)), new Set(Object.keys(ASK_NUMW))].flatMap(s => [...s]));
const ASK_UNIT = { KG: 'kg', L: 'L', EA: 'ea' };
const ASK_DIMN = { cu: ['customer', 'customers'], pk: ['product', 'products'], c: ['family', 'families'], sp: ['salesperson', 'salespeople'], plant: ['plant', 'plants'], m: ['month', 'months'] };
const ASK_MEASN = { rev: 'revenue', qty: 'quantity invoiced', inv: 'sales invoices', ord: 'sales orders', fr: 'freight', ret: 'credit notes and returns', cu: 'customers', pk: 'products', c: 'families', sp: 'salespeople', plant: 'plants' };

/* ---------- the billing lines, flattened once ---------- */
function askLines() {
  if (ASK.lines) return ASK.lines;
  const out = [];
  for (const [cu, s] of Object.entries(J.sap)) for (const i of s.invoices) {
    const sale = ASK_SALE.has(i.doc);
    for (const [pk, pack, q, amt, rate, fr] of i.l) out.push({ cu, day: i.day, m: i.day.slice(0, 7), no: i.no, doc: i.doc, so: i.so, plant: i.plant, sp: i.sp, pk, pack, q, amt, rate, fr, c: prodCat(pk), sale });
  }
  return ASK.lines = out;
}
// customers the current viewer may see, same rule as the rest of the app
function askVis() { return new Set(Object.keys(J.sap).filter(id => { const a = ACC(id); return a && canViewAccount(a); })); }
const askKey = s => String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/['’]s\b/g, '').replace(/['’]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
const askNum = w => /^\d{1,3}$/.test(w || '') ? +w : (ASK_NUMW[w] || 0);
function askLev(a, b, max = 9) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let p = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const c = [i]; let lo = i;
    for (let j = 1; j <= b.length; j++) { c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); lo = Math.min(lo, c[j]); }
    if (lo > max) return max + 1; p = c;
  }
  return p[b.length];
}

/* ---------- names that can be recognised ---------- */
function askVocab() {
  if (ASK.vx) return ASK.vx;
  const M = new Map(), names = { cu: [], pk: [], sp: [] };
  const add = (k, t, id, weak) => { if (!k || k.length < 2) return; const a = M.get(k) || []; if (!a.some(x => x.t === t && x.id === id && x.weak === weak)) a.push({ t, id, weak }); M.set(k, a); };
  const LEGAL = AW('ltd limited pvt private co company corp corporation inc llp plc pte llc the');
  for (const [id, s] of Object.entries(J.sap)) {
    const full = askKey(s.name.replace(/\(.*?\)/g, ' ')); let core = full.filter(w => !LEGAL.has(w));
    if (core[0] === 'm' && core[1] === 's') core = core.slice(2);
    const sig = core.filter(w => w.length > 1);
    add(id, 'cu', id, false); add(full.join(''), 'cu', id, false); add(core.join(''), 'cu', id, false);
    const fullP = askKey(s.name); add(fullP.join(''), 'cu', id, false); add(fullP.filter(w => !LEGAL.has(w)).join(''), 'cu', id, false);
    for (let n = 2; n <= sig.length; n++) add(sig.slice(0, n).join(''), 'cu', id, false);
    if (sig.length === 1) add(sig[0], 'cu', id, false); else if (sig[0] && sig[0].length >= 4) add(sig[0], 'cu', id, true);
    names.cu.push([id, (sig.length ? sig : full).join(''), sig.length ? sig : full]);
  }
  const CODE = {}; J.cats.forEach(([c, n]) => { CODE[n.toLowerCase()] = c; });
  for (const pk of Object.keys(J.products)) {
    const t = askKey(pk), t2 = askKey(pk.replace(/\(.*?\)/g, ' '));
    add(t.join(''), 'pk', pk, false); add(t2.join(''), 'pk', pk, t2.join('') !== t.join(''));
    if (t.length >= 2 && /\d/.test(t[1])) {
      add(t.slice(1).join(''), 'pk', pk, true); add(t2.slice(1).join(''), 'pk', pk, true);
      if (CODE[t[0]]) add(CODE[t[0]].toLowerCase() + t.slice(1).join(''), 'pk', pk, true);
    }
    names.pk.push([pk, t.join(''), t]);
  }
  J.cats.forEach(([c, n]) => { if (c !== 'OT') add(n.toLowerCase().replace(/[^a-z0-9]/g, ''), 'c', c, false); });
  const sps = new Set([...J.people, ...askLines().map(l => l.sp).filter(Boolean)]);
  for (const p of sps) { const t = askKey(p.replace(/\(.*?\)/g, ' ')); add(t.join(''), 'sp', p, false); add(askKey(p).join(''), 'sp', p, false); t.forEach(w => { if (w.length >= 4) add(w, 'sp', p, true); }); names.sp.push([p, t.join(''), t]); }
  new Set(askLines().map(l => l.plant)).forEach(p => p && add(p.toLowerCase(), 'plant', p, false));
  for (const [cu, s] of Object.entries(J.sap)) s.invoices.forEach((i, k) => { const id = cu + '|' + k; add(String(i.no).toLowerCase(), 'inv', id, false); if (i.bill) add(String(i.bill).toLowerCase(), 'inv', id, false); if (i.so) add(String(i.so).toLowerCase(), 'inv', id, false); });
  return ASK.vx = { M, names };
}
/* ---------- reading a question ---------- */
function askTok(text) {
  const dates = [], ph = d => { dates.push(d); return ` xdt${dates.length - 1}x `; };
  let s = ' ' + String(text || '') + ' ';
  s = s.replace(/(\d{4})-(\d{1,2})-(\d{1,2})/g, (_, y, m, d) => ph(`${y}-${pad2(m)}-${pad2(d)}`));
  s = s.replace(/(\d{1,2})[./-](\d{1,2})[./-](\d{4})/g, (_, d, m, y) => ph(`${y}-${pad2(m)}-${pad2(d)}`));
  s = s.replace(/['’]s\b/gi, '').replace(/['’]/g, '');
  s = s.replace(/\b(freight|transport|shipping)\s+(cost|costs|charges?|expenses?)\b/gi, '$1');
  s = s.replace(/\b((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*)\s*[-–—]\s*((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*)/gi, '$1 to $2');
  s = s.replace(/&/g, ' and ');
  const raw = s.split(/[^A-Za-z0-9]+/).filter(Boolean);
  return { raw, tk: raw.map(w => w.toLowerCase()), dates };
}
const askValidDate = d => /^\d{4}-\d\d-\d\d$/.test(d) && isoOf(new Date(d + 'T00:00:00')) === d;

function askMatch(tk, raw, used) {
  const { M } = askVocab(), hits = [];
  for (let n = Math.min(16, tk.length); n >= 1; n--) for (let i = 0; i + n <= tk.length; i++) {
    if (used.slice(i, i + n).some(Boolean)) continue;
    if (n === 1 && (ASK_KNOWN.has(tk[i]) || /^\d{1,4}$/.test(tk[i]) || /^xdt\d+x$/.test(tk[i]))) continue;
    let c = M.get(tk.slice(i, i + n).join('')); if (!c) continue;
    const strong = c.filter(x => !x.weak); if (strong.length) c = strong;
    const opts = [...new Map(c.map(x => [x.t + '|' + x.id, x])).values()];
    for (let k = i; k < i + n; k++) used[k] = true;
    hits.push({ i, n, opts, types: new Set(opts.map(x => x.t)) });
  }
  const CODES = new Set(J.cats.map(([c]) => c).filter(c => c !== 'OT'));
  raw.forEach((w, i) => {
    const fam = tk[i + 1] === 'family' || tk[i + 1] === 'families';
    if (!used[i] && CODES.has(w.toUpperCase()) && (w === w.toUpperCase() || fam)) { used[i] = true; hits.push({ i, n: 1, opts: [{ t: 'c', id: w.toUpperCase() }], types: new Set(['c']) }); }
  });
  return hits.sort((a, b) => a.i - b.i);
}

// periods: months, quarters, financial years, dates, relative phrases and ranges
function askTime(tk, used, dates) {
  const T = new Date(), ty = T.getFullYear(), tm = T.getMonth() + 1, fy0 = tm >= 4 ? ty : ty - 1;
  const D0 = J.meta.dataFrom, D1 = J.meta.dataTo;
  const mr = (y, m) => ({ from: `${y}-${pad2(m)}-01`, to: isoOf(new Date(y, m, 0)), label: `${MON[m - 1]} ${y}` });
  const yr = w => /^20[1-3]\d$/.test(w || '') ? +w : 0;
  const unit = w => ({ month: 'm', months: 'm', quarter: 'q', quarters: 'q', year: 'y', years: 'y', fy: 'y', week: 'w', weeks: 'w', day: 'd', days: 'd' })[w];
  const isMon = i => { const w = tk[i]; if (!(w in ASK_MON)) return false; return w !== 'may' || !!(yr(tk[i + 1]) || ASK_TPRE.has(tk[i - 1] || '')); };
  const fyR = endY => ({ from: `${endY - 1}-04-01`, to: `${endY}-03-31`, label: `FY ${endY - 1}–${String(endY).slice(2)}` });
  const qR = (fs, q) => { const m0 = 4 + (q - 1) * 3, y = m0 > 12 ? fs + 1 : fs, m = (m0 - 1) % 12 + 1; return { from: `${y}-${pad2(m)}-01`, to: isoOf(new Date(y, m + 2, 0)), label: `Q${q} FY ${fs}–${String(fs + 1).slice(2)}` }; };
  const fyTok = i => {
    const w = tk[i] || ''; let m;
    if ((m = /^fy(\d{2}|\d{4})$/.exec(w))) { const a = +m[1]; return [fyR(a < 100 ? 2000 + a : a), 1]; }
    if (w === 'fy' || ((w === 'financial' || w === 'fiscal') && tk[i + 1] === 'year')) {
      const k = w === 'fy' ? i + 1 : i + 2, a = tk[k] || '', b = tk[k + 1] || '';
      if (/^\d{4}$/.test(a) && /^\d{2}$/.test(b)) return [fyR(+a + 1), k - i + 2];
      if (/^\d{2}$/.test(a) && /^\d{2}$/.test(b)) return [fyR(2000 + +b), k - i + 2];
      if (/^\d{2}$/.test(a)) return [fyR(2000 + +a), k - i + 1];
      if (/^\d{4}$/.test(a)) return [fyR(+a), k - i + 1];
      return [fyR(fy0 + 1), k - i];
    }
    return null;
  };
  const rel = (u, k) => {
    if (u === 'm') { const a = new Date(ty, tm - 1 - (k || 0), 1), b = new Date(ty, tm - (k ? 1 : 0), 0); const ra = mr(a.getFullYear(), a.getMonth() + 1), rb = mr(b.getFullYear(), b.getMonth() + 1); return { from: ra.from, to: rb.to, label: ra.label === rb.label ? ra.label : `${ra.label} – ${rb.label}` }; }
    if (u === 'q') { const cq = Math.floor(((tm - 4 + 12) % 12) / 3) + 1; let q = cq - (k || 0), fs = fy0; while (q < 1) { q += 4; fs--; } const a = qR(fs, q); if (!k || k === 1) return a; let qe = cq - 1, fe = fy0; if (qe < 1) { qe = 4; fe--; } const b = qR(fe, qe); return { from: a.from, to: b.to, label: `${a.label} – ${b.label}` }; }
    if (u === 'y') { if (!k) return fyR(fy0 + 1); const a = fyR(fy0 + 1 - k), b = fyR(fy0); return { from: a.from, to: b.to, label: k === 1 ? a.label : `${a.label} – ${b.label}` }; }
    if (u === 'w') { const dow = (T.getDay() + 6) % 7, mon = addDays(today(), -dow); if (!k) return { from: mon, to: today(), label: 'this week' }; return { from: addDays(mon, -7 * k), to: addDays(mon, -1), label: k === 1 ? 'last week' : `last ${k} weeks` }; }
    if (!k) return { from: today(), to: today(), label: 'today' };
    return { from: addDays(today(), -k), to: addDays(today(), -1), label: `last ${k} days` };
  };
  const win = (w, label) => ({ from: w.from, to: w.to, label: label || w.label });
  const point = i => {
    const w = tk[i], nx = tk[i + 1] || '', nx2 = tk[i + 2] || ''; let m;
    if (!w || used[i]) return null;
    if ((m = /^xdt(\d+)x$/.exec(w))) { const d = dates[+m[1]]; return [askValidDate(d) ? { from: d, to: d, label: dd(d) } : { bad: d }, 1]; }
    if (isMon(i)) { const mo = ASK_MON[w]; if (yr(nx)) return [mr(yr(nx), mo), 2]; return [mr(mo <= tm ? ty : ty - 1, mo), 1]; }
    if ((m = /^q([1-4])$/.exec(w))) { const f = fyTok(i + 1); return f ? [qR(+f[0].from.slice(0, 4), +m[1]), 1 + f[1]] : [qR(fy0, +m[1]), 1]; }
    if ((m = /^h([12])$/.exec(w)) || ((w === 'first' || w === 'second') && nx === 'half')) {
      const h = m ? +m[1] : w === 'first' ? 1 : 2, a = qR(fy0, h === 1 ? 1 : 3), b = qR(fy0, h === 1 ? 2 : 4);
      return [{ from: a.from, to: b.to, label: `H${h} FY ${fy0}–${String(fy0 + 1).slice(2)}` }, m ? 1 : 2];
    }
    const f = fyTok(i); if (f) return f;
    if (yr(w)) return [{ from: `${w}-01-01`, to: `${w}-12-31`, label: w }, 1];
    if (w === 'today') return [rel('d', 0), 1];
    if (w === 'yesterday') { const d = addDays(today(), -1); return [{ from: d, to: d, label: 'yesterday' }, 1]; }
    if (w === 'ytd') return [{ from: `${fy0}-04-01`, to: today(), label: 'FY to date' }, 1];
    if (w === 'mtd') return [{ from: `${ty}-${pad2(tm)}-01`, to: today(), label: 'this month to date' }, 1];
    if ((w === 'this' || w === 'current') && unit(nx)) return [rel(unit(nx), 0), 2];
    if (['last', 'past', 'previous', 'prior'].includes(w)) {
      const num = askNum(nx);
      if (num && unit(nx2)) return [rel(unit(nx2), num), 3];
      if (unit(nx)) return [rel(unit(nx), 1), 2];
      if (w !== 'last' && w !== 'past' && ['period', 'window'].includes(nx)) return [win(J.meta.prev), 2];
    }
    if (w === 'earlier' && ['period', 'window'].includes(nx)) return [win(J.meta.prev), 2];
    if ((w === 'recent' || w === 'recently') && !ASK_ORDERISH.has(nx) && !ASK_ORDERISH.has(tk[i - 1] || '')) {
      if (askNum(nx) && unit(nx2)) return [win(J.meta.recent), 3];
      if (['period', 'window', 'months'].includes(nx)) return [win(J.meta.recent), 2];
      if (tk[i - 1] !== 'most') return [win(J.meta.recent), 1];
    }
    return null;
  };
  const periods = []; let i = 0;
  while (i < tk.length) {
    if (used[i]) { i++; continue; }
    const w = tk[i]; let pre = null, j = i;
    if (['between', 'from', 'since', 'after', 'before', 'till', 'until', 'upto', 'through', 'thru', 'during'].includes(w)) { pre = w; j = i + 1; }
    else if (w === 'up' && tk[i + 1] === 'to') { pre = 'until'; j = i + 2; }
    const A = point(j);
    if (!A) { i++; continue; }
    let [p, n] = A, end = j + n;
    const c = tk[end];
    if (!p.bad && (['to', 'till', 'until', 'through', 'thru'].includes(c) || (c === 'and' && pre === 'between'))) {
      const B = point(end + 1);
      if (B && !B[0].bad) { p = { from: p.from, to: B[0].to, label: `${p.label} – ${B[0].label}` }; end = end + 1 + B[1]; if (pre === 'between' || pre === 'from') pre = null; }
    }
    if (!p.bad) {
      if (pre === 'since' || pre === 'from') p = { from: p.from, to: today() > D1 ? today() : D1, label: `since ${p.label}` };
      else if (pre === 'after') p = { from: addDays(p.to, 1), to: today() > D1 ? today() : D1, label: `after ${p.label}` };
      else if (pre === 'before') p = { from: D0 < p.from ? D0 : p.from, to: addDays(p.from, -1), label: `before ${p.label}` };
      else if (['till', 'until', 'upto', 'through', 'thru'].includes(pre)) p = { from: D0 < p.from ? D0 : p.from, to: p.to, label: `up to ${p.label}` };
    }
    for (let k = i; k < end; k++) used[k] = true;
    periods.push(p); i = end;
  }
  return periods;
}

// a misspelt ordinary word ("revnue", "custmers") is corrected only when one known word is clearly closest
function askFix(w) {
  if (w.length < 4 || /\d/.test(w)) return null;
  const lim = w.length >= 7 ? 2 : 1; let best = null, bd = 9, tie = false;
  for (const k of ASK_KNOWN) { if (k.length < 3) continue; const d = askLev(w, k, lim); if (d < bd) { bd = d; best = k; tie = false; } else if (d === bd) tie = true; }
  return bd <= lim && !tie ? best : null;
}

function askParse(text) {
  const { raw, tk, dates } = askTok(text), used = tk.map(() => false), notes = [];
  const Q = { cu: [], pk: [], c: [], sp: [], plant: [], inv: [], trader: false, periods: [], N: 0, dims: [], W: new Set(), rest: [], amb: [], unknown: [], notes, raw, tk, text: String(text || '').trim() };
  // "this customer" means the customer page that is open
  for (let i = 0; i + 1 < tk.length; i++) if ((tk[i] === 'this' || tk[i] === 'current') && ASK_DIM.cu.has(tk[i + 1]) && !ASK_TRADER.has(tk[i + 1])) {
    if (NAV.page === 'acct' && NAV.acc && J.sap[NAV.acc]) { Q.cu.push(NAV.acc); used[i] = used[i + 1] = true; notes.push('“this customer” = the customer page that is open'); }
  }
  for (const h of askMatch(tk, raw, used)) {
    const t = h.opts[0].t;
    if (h.types.size === 1 && (h.opts.length === 1 || t === 'inv')) Q[t].push(...h.opts.map(o => o.id));
    else Q.amb.push(h);
  }
  tk.forEach((w, i) => {
    if (used[i] || ASK_KNOWN.has(w) || /^\d+$/.test(w) || /^xdt\d+x$/.test(w) || /^(q[1-4]|h[12]|fy\d{2,4})$/.test(w)) return;
    const f = askFix(w); if (f) { notes.push(`read “${raw[i]}” as “${f}”`); tk[i] = f; }
  });
  Q.periods = askTime(tk, used, dates);
  tk.forEach((w, i) => {
    if (used[i]) return;
    const n = askNum(w);
    if (n && n <= 500) {
      const near = [tk[i - 1], tk[i + 1]].some(x => x && (ASK_TOP.has(x) || ASK_BOT.has(x) || ASK_LAST.has(x) || ASK_FIRST.has(x) || Object.values(ASK_DIM).some(s => s.has(x))));
      if (near && !Q.N) { Q.N = n; return; }
    }
    if (ASK_KNOWN.has(w) && !n) { Q.rest.push(w); Q.W.add(w); for (const [d, s] of Object.entries(ASK_DIM)) if (s.has(w) && !Q.dims.includes(d)) Q.dims.push(d); if (ASK_TRADER.has(w)) Q.trader = true; return; }
    Q.unknown.push(i);
  });
  for (const k of ['cu', 'pk', 'c', 'sp', 'plant', 'inv']) Q[k] = [...new Set(Q[k])];
  // "sales person(s)" names a dimension, not the revenue measure
  if (/\bsales (person|persons|people|man|men|executive|executives|rep|reps|team)\b/.test(tk.join(' ')) && !Q.dims.includes('sp')) Q.dims.push('sp');
  return Q;
}
/* ---------- calculation helpers ---------- */
const askWhole = () => ({ from: J.meta.dataFrom, to: J.meta.dataTo, label: 'the whole SAP file', whole: true });
const askPs = Q => Q.periods.length ? Q.periods : [askWhole()];
const askIn = (l, Ps) => !Ps || Ps.some(P => l.day >= P.from && l.day <= P.to);
function askSel(Q, Ps, drop = []) {
  const v = ASK.vis, f = k => !drop.includes(k) && Q[k].length ? new Set(Q[k]) : null;
  const cu = f('cu'), pk = f('pk'), c = f('c'), sp = f('sp'), pl = f('plant'), tr = Q.trader && !drop.includes('trader');
  return askLines().filter(l => v.has(l.cu) && (!cu || cu.has(l.cu)) && (!pk || pk.has(l.pk)) && (!c || c.has(l.c)) && (!sp || sp.has(l.sp)) && (!pl || pl.has(l.plant)) && (!tr || J.sap[l.cu].trader) && askIn(l, Ps));
}
const askGkey = { cu: l => l.cu, pk: l => l.pk, c: l => l.c, sp: l => l.sp || '—', plant: l => l.plant || '—', m: l => l.m };
function askVal(ls, m) {
  if (m === 'rev') return ls.reduce((s, l) => s + l.amt, 0);
  if (m === 'fr') return ls.reduce((s, l) => s + l.fr, 0);
  if (m === 'ret') return -ls.filter(l => !l.sale).reduce((s, l) => s + l.amt, 0);
  const S = ls.filter(l => l.sale);
  if (m === 'qty') return S.reduce((s, l) => s + l.q, 0);
  if (m === 'inv') return new Set(S.map(l => l.no)).size;
  if (m === 'ord') return new Set(S.map(l => l.so).filter(Boolean)).size;
  return new Set(S.map(askGkey[m])).size;
}
const askUnits = ls => [...new Set(ls.filter(l => l.sale).map(l => prodUnit(l.pk) || '?'))];
const askU = u => ASK_UNIT[u] || (u || '').toLowerCase() || 'units';
function askQtyText(ls) {
  const by = {}; ls.filter(l => l.sale).forEach(l => { const u = prodUnit(l.pk) || '?'; by[u] = (by[u] || 0) + l.q; });
  const e = Object.entries(by).sort((a, b) => b[1] - a[1]); return e.length ? e.map(([u, v]) => `${nf(v, 2)} ${askU(u)}`).join(' + ') : '0';
}
function askFmt(m, v, ls) {
  if (m === 'rev' || m === 'fr' || m === 'ret') return `<span title="${esc(rs(v))}">${inr(v)}</span>`;
  if (m === 'qty') { const u = ls ? askUnits(ls) : []; return u.length === 1 ? `${nf(v, 2)} ${askU(u[0])}` : nf(v, 2); }
  return nf(v);
}
function askGroup(ls, dim, m) {
  const g = new Map(); ls.forEach(l => { const k = askGkey[dim](l); (g.get(k) || g.set(k, []).get(k)).push(l); });
  return [...g.entries()].map(([k, a]) => ({ k, v: askVal(a, m), ls: a }));
}
const askNk = n => askKey(String(n).replace(/\(.*?\)/g, ' ')).join('');
function askDupNames() { if (ASK.dup) return ASK.dup; const c = {}; Object.values(J.sap).forEach(x => { const k = askNk(x.name); c[k] = (c[k] || 0) + 1; }); return ASK.dup = new Set(Object.values(J.sap).map(x => x.name).filter(n => c[askNk(n)] > 1)); }
const askCuName = k => { const n = (J.sap[k] || {}).name || k; return askDupNames().has(n) ? `${n} · ${k}` : n; };
const askName = (dim, k) => dim === 'cu' ? askCuName(k) : dim === 'c' ? CATN[k] || k : dim === 'm' ? mlab(k) : k;
const askLabel = (dim, k) => dim === 'cu' ? `<a class="ask-a" href="#/c/${encodeURIComponent(k)}">${esc(askName(dim, k))}</a>` : dim === 'c' ? `${tile(k, true)} ${esc(CATN[k] || k)}` : esc(askName(dim, k));
function askTable(head, rows, num = [], foot) {
  const td = (c, i, t = 'td') => `<${t}${num.includes(i) ? ' class="n"' : ''}>${c}</${t}>`;
  return `<div class="ask-tw"><table class="ask-t"><thead><tr>${head.map((h, i) => td(h, i, 'th')).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => td(c, i)).join('')}</tr>`).join('')}${foot ? `<tr class="tot">${foot.map((c, i) => td(c, i)).join('')}</tr>` : ''}</tbody></table></div>`;
}
const askPct = (v, t) => t ? Math.round(v / t * 1000) / 10 + '%' : '—';
const askBar = (v, mx) => `<i class="ask-bar" style="--w:${mx > 0 ? Math.max(1, Math.round(Math.max(0, v) / mx * 100)) : 0}%"></i>`;
const askPLabel = P => P.whole ? `whole file · ${dd(P.from)}–${dd(P.to)}` : P.from === P.to ? dd(P.from) : P.label.includes(dd(P.from)) && P.label.includes(dd(P.to)) ? P.label : `${P.label} · ${dd(P.from)}–${dd(P.to)}`;
function askPNote(P) {
  const D0 = J.meta.dataFrom, D1 = J.meta.dataTo, a = P.from > D0 ? P.from : D0, b = P.to < D1 ? P.to : D1;
  if (a > b) return { none: `The SAP file covers ${dd(D0)} to ${dd(D1)}, so it has no billing data for ${P.label}${P.from === P.to ? '' : ` (${dd(P.from)}–${dd(P.to)})`}.` };
  if (P.from < D0 || P.to > D1) return { part: `The SAP file only covers ${dd(a)}–${dd(b)} of ${P.label}.` };
  return null;
}
function askRead(Q, Ps, extra = []) {
  const t = [];
  Q.cu.forEach(id => t.push(['Customer', askCuName(id)])); Q.pk.forEach(p => t.push(['Product', p])); Q.c.forEach(c => t.push(['Family', CATN[c]]));
  Q.sp.forEach(p => t.push(['Salesperson on invoice', p])); Q.plant.forEach(p => t.push(['Plant', p])); if (Q.trader) t.push(['Customers', 'traders / distributors']);
  (Ps || []).forEach(P => t.push(['Period', askPLabel(P)]));
  extra.forEach(x => t.push(x));
  t.push(['Scope', isTeam() ? `all ${ASK.vis.size} customers` : `${disp(VIEWER)}’s ${ASK.vis.size} customers`]);
  Q.notes.forEach(n => t.push(['Note', n]));
  return `<div class="ask-read">${t.map(([k, v]) => `<span><i>${esc(k)}</i>${esc(v)}</span>`).join('')}</div>`;
}
const ASK_MNOTE = { rev: 'revenue = invoice value net of credit notes and returns', qty: 'quantity = what was invoiced on sales invoices', inv: 'counting sales invoices (F2, CBD2, L2)', ord: 'counting sales orders on sales invoices', fr: 'freight as billed on the lines', ret: 'credit notes (G2) and returns (CBRE), shown as a positive amount' };
const askBasis = (n, more) => `<div class="ask-basis">Calculated from ${nf(n)} billing line${n === 1 ? '' : 's'} in ${esc(J.meta.source)}${more ? ' · ' + more : ''}.</div>`;
const askChips = qs => qs.length ? `<div class="ask-sugg">${qs.map(q => { const [l, v] = Array.isArray(q) ? q : [q, q]; return `<button type="button" class="ask-chip" data-ask-q="${esc(v)}">${esc(l)}</button>`; }).join('')}</div>` : '';
const askEnt = Q => Q.cu.length + Q.pk.length + Q.c.length + Q.sp.length + Q.plant.length > 0;
const askMulti = Q => ['cu', 'pk', 'c', 'sp', 'plant'].find(k => Q[k].length > 1);
const askYesNo = Q => /^(does|did|has|have|is|was|were|do)\b/.test(Q.tk[0] || '') ;
const askShort = (dim, k) => askName(dim, k);
/* ---------- answers ---------- */
function askTotal(Q) {
  const m = Q.meas || 'rev', Ps = askPs(Q), mk = askMulti(Q);
  if (Ps.length > 1 || mk) {
    const rows = [], parts = mk ? Q[mk].map(k => ({ lab: askLabel(mk, k), Q: { ...Q, [mk]: [k] }, Ps })) : Ps.map(P => ({ lab: esc(P.label), Q, Ps: [P] }));
    let n = 0; const vals = parts.map(p => { const ls = askSel(p.Q, p.Ps); n += ls.length; return { p, ls, v: askVal(ls, m) }; });
    const all = mk ? askSel(Q, Ps) : vals.flatMap(x => x.ls), tot = askVal(all, m), mx = Math.max(...vals.map(x => x.v), 0);
    if (m === 'qty' && askUnits(all).length > 1) return askMixed(Q, Ps, all);
    vals.forEach(x => rows.push([x.p.lab + askBar(x.v, mx), askFmt(m, x.v, x.ls), ['rev', 'qty'].includes(m) ? askPct(x.v, tot) : '']));
    const lead = `${titleCase(ASK_MEASN[m]).replace(/^./, c => c.toUpperCase())} for each ${mk ? ASK_DIMN[mk][0] : 'period'}, ${mk ? Ps.map(P => P.label).join(' and ') : 'side by side'}:`;
    return askRead(Q, Ps) + `<p>${lead}</p>` + askTable([mk ? ASK_DIMN[mk][0] : 'Period', ASK_MEASN[m], 'Share'], rows, [1, 2], ['Total', askFmt(m, tot, all), mk && ['rev', 'qty'].includes(m) ? '' : '']) + askBasis(n, ASK_MNOTE[m] || '');
  }
  const P = Ps[0], pn = askPNote(P); if (pn && pn.none) return askRead(Q, Ps) + `<p>${pn.none}</p>`;
  const ls = askSel(Q, Ps);
  if (m === 'qty' && askUnits(ls).length > 1) return askMixed(Q, Ps, ls);
  const v = askVal(ls, m), yn = askYesNo(Q), sales = ls.filter(l => l.sale);
  if (!ls.length || (m !== 'ret' && !sales.length && v === 0)) return askRead(Q, Ps) + `<p>${yn ? '<b>No.</b> ' : ''}There are no billing lines matching this in ${esc(P.label)}.</p>` + (pn ? `<p class="ask-note">${pn.part}</p>` : '') + askChips(askNext(Q));
  const facts = [];
  const pl = (n, a, b) => [nf(n), n === 1 ? a : b];
  if (m !== 'inv') facts.push(pl(askVal(ls, 'inv'), 'sales invoice', 'sales invoices'));
  if (Q.cu.length !== 1) facts.push(pl(askVal(ls, 'cu'), 'customer', 'customers'));
  if (Q.pk.length !== 1) facts.push(pl(askVal(ls, 'pk'), 'product', 'products'));
  if (Q.pk.length === 1 && m !== 'qty') facts.push([askQtyText(ls), 'invoiced']);
  const ret = askVal(ls, 'ret'); if (m === 'rev' && ret > 0) facts.push([inr(ret), 'credit notes / returns already deducted']);
  const dates = sales.map(l => l.day).sort(); if (dates.length) facts.push(dates[0] === dates[dates.length - 1] ? [dd(dates[0]), 'invoice date'] : [`${dd(dates[0])} – ${dd(dates[dates.length - 1])}`, 'first to last invoice']);
  return askRead(Q, Ps) + (yn ? `<p><b>${v > 0 ? 'Yes.' : 'No.'}</b></p>` : '') + `<div class="ask-big">${askFmt(m, v, ls)}</div><p class="ask-sub">${esc(ASK_MEASN[m])}${m === 'rev' ? ` · exactly ${rs(v)}` : ''} · ${esc(P.label)}</p>`
    + `<div class="ask-facts">${facts.map(([a, b]) => `<span><b>${a}</b> ${esc(b)}</span>`).join('')}</div>` + (pn ? `<p class="ask-note">${pn.part}</p>` : '') + askBasis(ls.length, ASK_MNOTE[m]) + askChips(askNext(Q));
}
function askMixed(Q, Ps, ls) {
  return askRead(Q, Ps) + `<p>These lines are in different units, and kilograms, litres and pieces can’t be added together. By unit: <b>${askQtyText(ls)}</b>.</p><p class="ask-note">Name one product for a single quantity.</p>` + askBasis(ls.length, ASK_MNOTE.qty);
}

function askRank(Q, dim, dir, N, m, all) {
  const Ps = askPs(Q); for (const P of Ps) { const pn = askPNote(P); if (pn && pn.none) return askRead(Q, Ps) + `<p>${pn.none}</p>`; }
  const ls = askSel(Q, Ps); m = m || 'rev';
  if (!ls.length) return askRead(Q, Ps) + `<p>There are no billing lines matching this in ${esc(Ps.map(P => P.label).join(' and '))}.</p>` + askChips(askNext(Q));
  if (m === 'qty' && askUnits(ls).length > 1 && dim !== 'pk') return askMixed(Q, Ps, ls);
  let g = askGroup(ls, dim, m);
  if (dim === 'm') {
    const months = J.meta.months.filter(x => Ps.some(P => x >= P.from.slice(0, 7) && x <= P.to.slice(0, 7)));
    const by = new Map(g.map(x => [x.k, x])); g = months.map(k => by.get(k) || { k, v: 0, ls: [] });
    const tot = askVal(ls, m), mx = Math.max(...g.map(x => x.v), 0), hi = [...g].sort((a, b) => b.v - a.v)[0], lo = [...g].sort((a, b) => a.v - b.v)[0];
    const rows = g.map(x => [esc(mlab(x.k)) + askBar(x.v, mx), askFmt(m, x.v, x.ls), x.v && ['rev'].includes(m) ? nf(askVal(x.ls, 'inv')) : x.ls.length ? nf(askVal(x.ls, 'inv')) : '0']);
    return askRead(Q, Ps) + `<p>${esc(titleCase(ASK_MEASN[m]))} by month. Highest in <b>${esc(mlab(hi.k))}</b> (${askFmt(m, hi.v, hi.ls)}), lowest in <b>${esc(mlab(lo.k))}</b> (${askFmt(m, lo.v, lo.ls)}).</p>`
      + askTable(['Month', ASK_MEASN[m], 'Invoices'], rows, [1, 2], ['Total', askFmt(m, tot, ls), nf(askVal(ls, 'inv'))]) + askBasis(ls.length, ASK_MNOTE[m] || '') + askChips(askNext(Q, 'm'));
  }
  if (dir === 'bottom') g = g.filter(x => x.v > 0).sort((a, b) => a.v - b.v || String(a.k).localeCompare(String(b.k)));
  else g = g.filter(x => x.v !== 0).sort((a, b) => b.v - a.v || String(a.k).localeCompare(String(b.k)));
  const mixed = m === 'qty' && askUnits(ls).length > 1, tot = askVal(ls, m), cnt = g.length, lim = N || (all ? 30 : 10), shown = g.slice(0, lim), mx = Math.max(...g.map(x => x.v), 0), money = ['rev', 'fr', 'ret'].includes(m), share = money || (m === 'qty' && !mixed);
  const lastD = x => dd(x.ls.filter(l => l.sale).map(l => l.day).sort().pop());
  const extra = dim === 'cu' ? ['Last invoice', lastD] : (dim === 'pk' || dim === 'c') && Q.cu.length === 1 ? ['Last bought', lastD] : dim === 'pk' || dim === 'c' || dim === 'sp' || dim === 'plant' ? ['Customers', x => nf(askVal(x.ls, 'cu'))] : null;
  const unitCol = m === 'qty' && dim === 'pk';
  const rows = shown.map((x, i) => [String(i + 1), askLabel(dim, x.k) + askBar(x.v, mx), askFmt(m, x.v, unitCol ? x.ls : ls), share ? askPct(x.v, tot) : '', extra ? extra[1](x) : '']);
  const what = ASK_DIMN[dim][1], f = shown[0];
  const lead = !f ? `Nothing to rank.` : dir === 'bottom'
    ? `The ${shown.length} ${shown.length === 1 ? ASK_DIMN[dim][0] : what} with the lowest ${esc(ASK_MEASN[m])}${money ? ' (above zero)' : ''}: <b>${esc(askShort(dim, f.k))}</b> is lowest at ${askFmt(m, f.v, unitCol ? f.ls : ls)}.`
    : `${all ? `${cnt} ${cnt === 1 ? ASK_DIMN[dim][0] : what}` : `Top ${shown.length} ${shown.length === 1 ? ASK_DIMN[dim][0] : what}`} by ${esc(ASK_MEASN[m])}: <b>${esc(askShort(dim, f.k))}</b> leads with ${askFmt(m, f.v, unitCol ? f.ls : ls)}${share && tot > 0 ? ` (${askPct(f.v, tot)} of the total)` : ''}.`;
  const more = cnt > shown.length ? `<p class="ask-note">Showing ${shown.length} of ${cnt} ${what}.</p>` : '';
  const warn = unitCol && mixed ? `<p class="ask-note">Units differ between products (kg, L, ea), so this order is by the number only.</p>` : '';
  return askRead(Q, Ps) + `<p>${lead}</p>` + askTable(['#', ASK_DIMN[dim][0], ASK_MEASN[m], share ? 'Share' : '', extra ? extra[0] : ''], rows, [2, 3, 4], ['', 'Total', mixed ? '—' : askFmt(m, tot, ls), share ? '100%' : '', ''])
    + more + warn + askBasis(ls.length, ASK_MNOTE[m] || '') + askChips(askNext(Q, dim, shown[0] && shown[0].k));
}
function askCompare(Q) {
  const m = Q.meas || 'rev';
  if (askMulti(Q) && Q.periods.length < 2) return askTotal(Q);
  let A, B, how = '';
  if (Q.periods.length >= 2) [A, B] = Q.periods;
  else if (Q.periods.length === 1) {
    B = Q.periods[0];
    const whole = B.from.endsWith('-01') && B.to === isoOf(new Date(+B.to.slice(0, 4), +B.to.slice(5, 7), 0));
    if (whole) { const n = (+B.to.slice(0, 4) - +B.from.slice(0, 4)) * 12 + (+B.to.slice(5, 7) - +B.from.slice(5, 7)) + 1, a = new Date(+B.from.slice(0, 4), +B.from.slice(5, 7) - 1 - n, 1), b = new Date(+B.from.slice(0, 4), +B.from.slice(5, 7) - 1, 0); A = { from: isoOf(a), to: isoOf(b), label: n === 1 ? mlab(isoOf(a)) : `${mlab(isoOf(a))} – ${mlab(isoOf(b))}` }; }
    else { const len = daysBetween(B.from, B.to) + 1; A = { from: addDays(B.from, -len), to: addDays(B.from, -1), label: `the ${len} days before` }; }
    how = 'against the same length of time just before';
  } else { A = { ...J.meta.prev }; B = { ...J.meta.recent }; how = 'the app’s two comparison windows'; }
  for (const P of [A, B]) { const pn = askPNote(P); if (pn && pn.none) return askRead(Q, [A, B]) + `<p>${pn.none}</p>`; }
  const la = askSel(Q, [A]), lb = askSel(Q, [B]);
  if (m === 'qty' && askUnits([...la, ...lb]).length > 1) return askMixed(Q, [A, B], [...la, ...lb]);
  const va = askVal(la, m), vb = askVal(lb, m), d = vb - va, money = ['rev', 'fr', 'ret'].includes(m);
  const dir = d > 0 ? 'up' : d < 0 ? 'down' : 'unchanged';
  let lead = `${esc(ASK_MEASN[m]).replace(/^./, c => c.toUpperCase())} went from <b>${askFmt(m, va, la)}</b> in ${esc(A.label)} to <b>${askFmt(m, vb, lb)}</b> in ${esc(B.label)}`;
  lead += d === 0 ? ', unchanged.' : `: <span class="${d > 0 ? 'ask-pos' : 'ask-neg'}">${dir} ${askFmt(m, Math.abs(d), [...la, ...lb])}${va ? ` (${pctS(va, vb)})` : ''}</span>.`;
  let movers = '';
  if (money || m === 'qty') {
    const dim = Q.cu.length === 1 ? 'pk' : 'cu', ga = new Map(askGroup(la, dim, m).map(x => [x.k, x.v])), gb = new Map(askGroup(lb, dim, m).map(x => [x.k, x.v]));
    const ch = [...new Set([...ga.keys(), ...gb.keys()])].map(k => ({ k, a: ga.get(k) || 0, b: gb.get(k) || 0 })).map(x => ({ ...x, d: x.b - x.a })).filter(x => x.d);
    const up = ch.filter(x => x.d > 0).sort((p, q) => q.d - p.d).slice(0, 5), dn = ch.filter(x => x.d < 0).sort((p, q) => p.d - q.d).slice(0, 5);
    const r = x => [askLabel(dim, x.k), askFmt(m, x.a, la), askFmt(m, x.b, lb), `<span class="${x.d > 0 ? 'ask-pos' : 'ask-neg'}">${x.d > 0 ? '+' : '−'}${askFmt(m, Math.abs(x.d), la)}</span>`];
    if (up.length || dn.length) movers = `<p class="ask-h3">Biggest moves by ${ASK_DIMN[dim][0]}</p>` + askTable([ASK_DIMN[dim][0], A.label, B.label, 'Change'], [...up, ...dn].map(r), [1, 2, 3]);
  }
  return askRead(Q, [A, B], how ? [['Compared', how]] : []) + `<p>${lead}</p>` + movers + askBasis(la.length + lb.length, ASK_MNOTE[m] || '') + askChips(askNext(Q));
}

function askLastFirst(Q, first) {
  const Ps = Q.periods.length ? Q.periods : null, ls = askSel(Q, Ps).filter(l => l.sale);
  if (!ls.length) return askRead(Q, Ps || [askWhole()]) + `<p>There are no sales invoices matching this${Ps ? ' in ' + esc(Ps.map(P => P.label).join(' and ')) : ' in the SAP file'}.</p>` + askChips(askNext(Q));
  const inv = new Map(); ls.forEach(l => { const k = l.no; (inv.get(k) || inv.set(k, { no: l.no, day: l.day, cu: l.cu, so: l.so, plant: l.plant, sp: l.sp, ls: [] }).get(k)).ls.push(l); });
  const all = [...inv.values()].sort((a, b) => first ? a.day.localeCompare(b.day) || a.no.localeCompare(b.no) : b.day.localeCompare(a.day) || b.no.localeCompare(a.no));
  const N = Math.min(Q.N || 1, 20), pick = all.slice(0, N), x = pick[0], D1 = J.meta.dataTo, D0 = J.meta.dataFrom;
  const what = Q.pk.length || Q.c.length ? [...Q.pk, ...Q.c.map(c => CATN[c])].join(', ') : 'anything';
  let lead = N === 1
    ? `${first ? 'First' : 'Last'} invoice${what !== 'anything' ? ` for ${esc(what)}` : ''}: <b>${dd(x.day)}</b>, invoice ${esc(x.no)} to ${askLabel('cu', x.cu)}, ${askFmt('rev', askVal(x.ls, 'rev'))}.`
    : `The ${first ? 'first' : 'last'} ${pick.length} invoices${what !== 'anything' ? ` for ${esc(what)}` : ''}:`;
  if (N === 1 && !first) { const g = daysBetween(x.day, D1); lead += g ? ` That is ${g} day${g === 1 ? '' : 's'} before the SAP file ends (${dd(D1)}).` : ` That is the last day in the SAP file.`; }
  if (N === 1 && first) lead += ` The file starts ${dd(D0)}, so earlier orders are not visible here.`;
  const rows = N === 1 ? x.ls.map(l => [esc(l.pk), esc(l.pack || ''), `${nf(l.q, 2)} ${askU(prodUnit(l.pk))}`, rs2(l.rate), askFmt('rev', l.amt)]) : pick.map(v => [dd(v.day), esc(v.no), askLabel('cu', v.cu), esc(v.ls.map(l => l.pk).join(', ')), askFmt('rev', askVal(v.ls, 'rev'))]);
  const head = N === 1 ? ['Product', 'Pack', 'Quantity', 'Rate', 'Value'] : ['Date', 'Invoice', 'Customer', 'Products', 'Value'];
  return askRead(Q, Ps || [askWhole()]) + `<p>${lead}</p>` + askTable(head, rows, N === 1 ? [2, 3, 4] : [4]) + askBasis(ls.length, `${all.length} matching sales invoice${all.length === 1 ? '' : 's'} in total`) + askChips(askNext(Q));
}

function askNonBuy(Q, stopped) {
  const tgt = Q.pk.length || Q.c.length, tq = { ...Q, cu: [], pk: Q.pk, c: Q.c }, base = { ...Q, pk: [], c: [] };
  const tname = [...Q.pk, ...Q.c.map(c => CATN[c])].join(' or ');
  if (stopped) {
    const A = J.meta.prev, B = J.meta.recent, rd = [['Bought in', `${A.label} · ${dd(A.from)}–${dd(A.to)}`], ['Not in', `${B.label} · ${dd(B.from)}–${dd(B.to)}`]];
    if (tgt) {
      const la = askSel(Q, [A]).filter(l => l.sale), lb = askSel(Q, [B]).filter(l => l.sale), now = new Set(lb.map(l => l.cu));
      const g = askGroup(la, 'cu', 'rev').filter(x => !now.has(x.k) && x.v > 0).sort((a, b) => b.v - a.v);
      const rows = g.slice(0, Q.N || 15).map(x => [askLabel('cu', x.k), askFmt('rev', x.v), dd(x.ls.map(l => l.day).sort().pop())]);
      return askRead({ ...Q, periods: [] }, null, rd) + `<p><b>${g.length}</b> customer${g.length === 1 ? '' : 's'} bought ${esc(tname)} in ${esc(A.label)} but not in ${esc(B.label)}${g.length ? ', biggest first' : ''}.</p>`
        + (rows.length ? askTable(['Customer', `Bought in ${A.label}`, 'Last bought'], rows, [1, 2]) : '') + askBasis(la.length + lb.length, 'sales invoices only') + askChips(askNext(Q));
    }
    if (Q.cu.length) {
      const la = askSel(Q, [A]).filter(l => l.sale), lb = askSel(Q, [B]).filter(l => l.sale), now = new Set(lb.map(l => l.pk));
      const g = askGroup(la, 'pk', 'rev').filter(x => !now.has(x.k) && x.v > 0).sort((a, b) => b.v - a.v);
      const rows = g.slice(0, Q.N || 20).map(x => [esc(x.k), `${tile(prodCat(x.k), true)}`, askFmt('rev', x.v), dd(x.ls.map(l => l.day).sort().pop())]);
      return askRead({ ...Q, periods: [] }, null, rd) + `<p><b>${g.length}</b> product${g.length === 1 ? '' : 's'} bought in ${esc(A.label)} but not in ${esc(B.label)}.</p>`
        + (rows.length ? askTable(['Product', 'Family', `Bought in ${A.label}`, 'Last bought'], rows, [2, 3]) : '') + askBasis(la.length + lb.length, 'sales invoices only') + askChips(askNext(Q));
    }
    return askUnclear(Q, 'Name a product, a family or a customer, e.g. “which customers stopped buying Getsal”.');
  }
  const Ps = askPs(Q); for (const P of Ps) { const pn = askPNote(P); if (pn && pn.none) return askRead(Q, Ps) + `<p>${pn.none}</p>`; }
  if (!tgt && Q.cu.length === 1 && (Q.dims.includes('c') || Q.dims.includes('pk'))) {
    const ls = askSel(Q, Ps).filter(l => l.sale), have = new Set(ls.map(l => l.c)), miss = J.cats.map(([c]) => c).filter(c => c !== 'OT' && !have.has(c));
    const peers = askSel({ ...base, cu: [] }, Ps).filter(l => l.sale), pc = askGroup(peers, 'c', 'cu');
    const rows = miss.map(c => [askLabel('c', c), nf((pc.find(x => x.k === c) || { v: 0 }).v)]);
    return askRead(Q, Ps) + `<p>${askLabel('cu', Q.cu[0])} has no invoices for <b>${miss.length}</b> of the ${J.cats.length - 1} families in ${esc(Ps.map(P => P.label).join(' and '))}.</p>`
      + (rows.length ? askTable(['Family not bought', `Customers in scope who did buy it`], rows, [1]) : '') + askBasis(ls.length + peers.length, 'sales invoices only') + askChips(askNext(Q));
  }
  if (!tgt) return askUnclear(Q, 'Name a product or family, e.g. “which customers don’t buy Getsal”.');
  const act = askSel(base, Ps).filter(l => l.sale), buy = new Set(askSel(Q.cu.length ? { ...Q, cu: [] } : Q, Ps).filter(l => l.sale).map(l => l.cu));
  if (Q.cu.length) {
    const rows = Q.cu.map(id => { const v = askVal(askSel({ ...Q, cu: [id] }, Ps), 'rev'); return [askLabel('cu', id), buy.has(id) ? `Yes · ${askFmt('rev', v)}` : 'No']; });
    const one = Q.cu.length === 1;
    return askRead(Q, Ps) + `<p>${one ? (buy.has(Q.cu[0]) ? `<b>It does.</b> ${askLabel('cu', Q.cu[0])} bought ${esc(tname)} worth ${askFmt('rev', askVal(askSel(Q, Ps), 'rev'))} in ${esc(Ps.map(P => P.label).join(' and '))}.` : `<b>Correct, it doesn’t.</b> ${askLabel('cu', Q.cu[0])} has no ${esc(tname)} invoices in ${esc(Ps.map(P => P.label).join(' and '))}.`) : `Did they buy ${esc(tname)}?`}</p>` + (one ? '' : askTable(['Customer', 'Bought'], rows)) + askBasis(act.length, 'sales invoices only') + askChips(askNext(Q));
  }
  const g = askGroup(act, 'cu', 'rev').filter(x => !buy.has(x.k) && x.v > 0).sort((a, b) => b.v - a.v), active = new Set(act.map(l => l.cu)).size;
  const rows = g.slice(0, Q.N || 15).map(x => [askLabel('cu', x.k), askFmt('rev', x.v), (buys(J.sap[x.k]) || []).map(c => tile(c, true)).join('')]);
  return askRead(Q, Ps) + `<p><b>${g.length} of ${active}</b> customers who ordered in ${esc(Ps.map(P => P.label).join(' and '))} bought no ${esc(tname)}. Biggest first:</p>`
    + (rows.length ? askTable(['Customer', 'Their revenue in the period', 'Families they buy'], rows, [1]) : '') + (g.length > rows.length ? `<p class="ask-note">Showing ${rows.length} of ${g.length}.</p>` : '')
    + askBasis(act.length, `“customers who ordered” = customers with a sales invoice in the period`) + askChips(askNext(Q));
}

function askRate(Q) {
  if (Q.pk.length !== 1) {
    let eg = '';
    if (Q.c.length) { const t = askGroup(askSel(Q, null).filter(l => l.sale), 'pk', 'rev').sort((a, b) => b.v - a.v)[0]; if (t) eg = t.k; }
    return askUnclear(Q, `Rates are per product and units differ between products, so name exactly one product${eg ? `, e.g. “average rate of ${eg}”` : ''}.`, eg ? [`Average rate of ${eg}`] : []);
  }
  const Ps = askPs(Q), pk = Q.pk[0], u = askU(prodUnit(pk));
  for (const P of Ps) { const pn = askPNote(P); if (pn && pn.none) return askRead(Q, Ps) + `<p>${pn.none}</p>`; }
  const ls = askSel(Q, Ps).filter(l => l.sale && l.q > 0 && l.rate > 0).sort((a, b) => a.day.localeCompare(b.day) || a.no.localeCompare(b.no));
  if (!ls.length) return askRead(Q, Ps) + `<p>${esc(pk)} has no sales invoice lines with a rate matching this in ${esc(Ps.map(P => P.label).join(' and '))}.</p>` + askChips(askNext(Q));
  const q = ls.reduce((s, l) => s + l.q, 0), avg = ls.reduce((s, l) => s + l.rate * l.q, 0) / q, rates = ls.map(l => l.rate), last = ls[ls.length - 1];
  const lo = Math.min(...rates), hi = Math.max(...rates);
  const lead = `Average rate of <b>${esc(pk)}</b>: <b>${rs2(Math.round(avg * 100) / 100)} per ${u}</b>, weighted by quantity over ${ls.length} invoice line${ls.length === 1 ? '' : 's'}${lo !== hi ? `, ranging ${rs2(lo)} to ${rs2(hi)}` : ''}. Last billed at <b>${rs2(last.rate)}</b> on ${dd(last.day)} to ${askLabel('cu', last.cu)}.`;
  let tbl;
  if (Q.cu.length) tbl = askTable(['Date', 'Invoice', 'Quantity', 'Rate'], ls.slice(-15).reverse().map(l => [dd(l.day), esc(l.no), `${nf(l.q, 2)} ${u}`, rs2(l.rate)]), [2, 3]);
  else {
    const g = askGroup(ls, 'cu', 'qty').sort((a, b) => b.v - a.v).slice(0, 10);
    tbl = askTable(['Customer', 'Quantity', 'Avg rate', 'Last rate'], g.map(x => { const qq = x.ls.reduce((s, l) => s + l.q, 0), a = x.ls.reduce((s, l) => s + l.rate * l.q, 0) / qq, lr = x.ls[x.ls.length - 1]; return [askLabel('cu', x.k), `${nf(qq, 2)} ${u}`, rs2(Math.round(a * 100) / 100), `${rs2(lr.rate)} · ${dd(lr.day)}`]; }), [1, 2, 3]);
  }
  return askRead(Q, Ps) + `<p>${lead}</p>` + tbl + askBasis(ls.length, 'rate = SAP rate on sales invoice lines') + askChips(askNext(Q));
}

function askOwner(Q) {
  const out = Q.cu.map(id => {
    const a = ACC(id), sap = J.sap[id], g = askGroup(askSel({ ...Q, cu: [id], pk: [], c: [], sp: [], plant: [] }, null), 'sp', 'rev').sort((x, y) => y.v - x.v), tot = g.reduce((s, x) => s + x.v, 0);
    const crm = a ? disp(a.owner) : '—';
    let p = `${askLabel('cu', id)} is handled by <b>${esc(crm)}</b> in the CRM.`;
    if (sap && sap.owner && a && a.owner !== sap.owner) p += ` In SAP, most of its billing is under ${esc(sap.owner)}.`;
    return `<p>${p}</p>` + (g.length ? askTable(['Salesperson on invoices', 'Revenue', 'Share'], g.map(x => [esc(x.k), askFmt('rev', x.v), askPct(x.v, tot)]), [1, 2]) : '');
  }).join('');
  return askRead({ ...Q, periods: [] }, null) + out + askBasis(askSel({ ...Q, pk: [], c: [], sp: [], plant: [] }, null).length, 'CRM owner from the CRM; salespeople as recorded on each invoice') + askChips(askNext(Q));
}

function askCount(Q) {
  const Ps = askPs(Q); for (const P of Ps) { const pn = askPNote(P); if (pn && pn.none) return askRead(Q, Ps) + `<p>${pn.none}</p>`; }
  const W = Q.W, what = W.has('invoices') || W.has('invoice') || W.has('bills') || W.has('bill') ? 'inv' : W.has('orders') || W.has('order') ? 'ord' : Q.dims.find(d => d !== 'm') || 'cu';
  const ls = askSel(Q, Ps), n = askVal(ls, what), nm = ASK_MEASN[what];
  let list = '';
  if (['cu', 'pk', 'c', 'sp', 'plant'].includes(what) && n) {
    const g = askGroup(ls.filter(l => l.sale), what, 'rev').sort((a, b) => b.v - a.v);
    list = `<p class="ask-note">Largest by revenue: ${g.slice(0, 5).map(x => askLabel(what, x.k)).join(', ')}${g.length > 5 ? ` and ${g.length - 5} more` : ''}.</p>`;
  }
  return askRead(Q, Ps) + `<div class="ask-big">${nf(n)}</div><p class="ask-sub">${esc(nm)}${['inv', 'ord'].includes(what) ? '' : ' with a sales invoice'} · ${esc(Ps.map(P => P.label).join(' and '))}</p>` + list + askBasis(ls.length, 'counted on sales invoices') + askChips(['cu', 'pk', 'c', 'sp', 'plant'].includes(what) ? [`List the ${ASK_DIMN[what][1]}${askAbout(Q)}`] : askNext(Q));
}

function askSummary(Q) {
  const Ps = askPs(Q), P = Ps[0], pn = askPNote(P); if (pn && pn.none) return askRead(Q, Ps) + `<p>${pn.none}</p>`;
  const ls = askSel(Q, Ps); if (!ls.length) return askRead(Q, Ps) + `<p>There are no billing lines for this in ${esc(P.label)}.</p>`;
  const R = J.meta.recent, V = J.meta.prev, rr = askVal(ls.filter(l => askIn(l, [R])), 'rev'), rp = askVal(ls.filter(l => askIn(l, [V])), 'rev'), days = ls.filter(l => l.sale).map(l => l.day).sort();
  const facts = [[inr(askVal(ls, 'rev')), 'revenue'], [nf(askVal(ls, 'inv')), 'sales invoices'], [`${dd(days[0])} – ${dd(days[days.length - 1])}`, 'first to last invoice']];
  if (P.whole) facts.push([`${inr(rp)} → ${inr(rr)}`, `${V.label} → ${R.label} (${pctS(rp, rr)})`]);
  let title = '', parts = [];
  const top = (dim, n = 5) => askGroup(ls, dim, 'rev').filter(x => x.v > 0).sort((a, b) => b.v - a.v).slice(0, n);
  const tbl = (dim, n) => { const t = top(dim, n), tot = askVal(ls, 'rev'); return t.length ? `<p class="ask-h3">Top ${ASK_DIMN[dim][1]}</p>` + askTable([ASK_DIMN[dim][0], 'Revenue', 'Share'], t.map(x => [askLabel(dim, x.k), askFmt('rev', x.v), askPct(x.v, tot)]), [1, 2]) : ''; };
  if (Q.cu.length === 1) {
    const id = Q.cu[0], a = ACC(id); title = askLabel('cu', id);
    facts.push([esc(a ? disp(a.owner) : '—'), 'owner in the CRM'], [String(askVal(ls, 'pk')), 'products'], (n => [String(n), n === 1 ? 'plant shipping' : 'plants shipping'])(new Set(ls.map(l => l.plant)).size));
    parts = [`<p>Families bought: ${[...new Set(ls.filter(l => l.sale).map(l => l.c))].sort((x, y) => ORDER.indexOf(x) - ORDER.indexOf(y)).map(c => tile(c, true)).join(' ')}</p>`, tbl('pk', 5)];
  } else if (Q.pk.length === 1) {
    title = `<b>${esc(Q.pk[0])}</b> ${tile(prodCat(Q.pk[0]), true)}`; facts.push([askQtyText(ls), 'invoiced'], [nf(askVal(ls, 'cu')), 'customers']); parts = [tbl('cu', 5)];
  } else if (Q.c.length === 1) {
    title = askLabel('c', Q.c[0]); facts.push([nf(askVal(ls, 'pk')), 'products'], [nf(askVal(ls, 'cu')), 'customers']); parts = [tbl('pk', 5), tbl('cu', 5)];
  } else if (Q.sp.length === 1) {
    title = `<b>${esc(Q.sp[0])}</b> (salesperson on invoices)`; facts.push([nf(askVal(ls, 'cu')), 'customers']); parts = [tbl('cu', 5), tbl('c', 6)];
  } else if (Q.plant.length === 1) {
    title = `Plant <b>${esc(Q.plant[0])}</b>`; facts.push([nf(askVal(ls, 'cu')), 'customers']); parts = [tbl('cu', 5), tbl('pk', 5)];
  } else return askTotal(Q);
  return askRead(Q, Ps) + `<p>${title}</p><div class="ask-facts">${facts.map(([a, b]) => `<span><b>${a}</b> ${esc(b)}</span>`).join('')}</div>` + parts.join('') + askBasis(ls.length, ASK_MNOTE.rev) + askChips(askNext(Q));
}

function askInvoice(Q) {
  const out = []; let n = 0;
  for (const ref of Q.inv) {
    const [cu, k] = ref.split('|'), i = J.sap[cu].invoices[+k];
    if (!ASK.vis.has(cu)) { out.push(`<p>Invoice ${esc(i.no)} belongs to a customer outside your list, so it isn’t shown.</p>`); continue; }
    n += i.l.length;
    const tot = i.l.reduce((s, l) => s + l[3], 0);
    out.push(`<p><b>${esc(J.meta.docNames[i.doc] || i.doc)} ${esc(i.no)}</b> · ${dd(i.day)} · ${askLabel('cu', cu)} · ${askFmt('rev', tot)}</p><div class="ask-facts"><span><b>${esc(i.so || '—')}</b> sales order${i.soDay ? ` of ${dd(i.soDay)}` : ''}</span><span><b>${esc(i.plant || '—')}</b> plant</span><span><b>${esc(i.sp || '—')}</b> salesperson</span>${i.dlDay ? `<span><b>${dd(i.dlDay)}</b> delivery</span>` : ''}</div>`
      + askTable(['Product', 'Pack', 'Quantity', 'Rate', 'Value'], i.l.map(([pk, pack, q, amt, rate]) => [esc(pk), esc(pack || ''), `${nf(q, 2)} ${askU(prodUnit(pk))}`, rs2(rate), askFmt('rev', amt)]), [2, 3, 4]));
  }
  return askRead({ ...Q, periods: [] }, null) + out.join('') + (n ? askBasis(n, 'invoice, bill or sales order number looked up directly') : '');
}
/* ---------- refusing, clarifying and suggesting ---------- */
function askAbout(Q) {
  const p = [];
  if (Q.cu.length === 1) p.push(` for ${askQName(Q.cu[0])}`);
  if (Q.pk.length === 1) p.push(` buying ${Q.pk[0]}`); else if (Q.c.length === 1) p.push(` buying ${CATN[Q.c[0]]}`);
  if (Q.sp.length === 1) p.push(` billed by ${Q.sp[0]}`);
  if (Q.periods.length === 1 && !Q.periods[0].whole) p.push(` in ${Q.periods[0].label.replace(/ – /g, ' to ')}`);
  return p.join('');
}
const askQName = id => askDupNames().has(J.sap[id].name) ? id : J.sap[id].name;
function askNext(Q, dim, k) {
  const s = [], cu = Q.cu.length === 1 ? askQName(Q.cu[0]) : null, pk = Q.pk.length === 1 ? Q.pk[0] : null, fam = Q.c.length === 1 ? CATN[Q.c[0]] : null;
  if (cu) { if (dim !== 'm') s.push(`Monthly revenue of ${cu}`); if (dim !== 'pk') s.push(`What does ${cu} buy?`); s.push(`Last order of ${cu}`); s.push(`Which families doesn’t ${cu} buy?`); }
  else if (pk) { s.push(`Average rate of ${pk}`, `Top customers for ${pk}`, `Monthly quantity of ${pk}`); }
  else if (fam) { s.push(`Top products in ${fam}`, `Which customers don’t buy ${fam}?`, `Which customers stopped buying ${fam}?`); }
  else if (dim === 'cu' && k) s.push(`What does ${askQName(k)} buy?`, `Monthly revenue of ${askQName(k)}`);
  else s.push('Revenue by family', 'Monthly revenue trend', `Compare ${J.meta.prev.label} vs ${J.meta.recent.label}`);
  return s.slice(0, 3);
}
function askExamples() {
  const Q0 = { cu: [], pk: [], c: [], sp: [], plant: [], trader: false }, ls = askSel(Q0, null);
  const tc = askGroup(ls, 'cu', 'rev').sort((a, b) => b.v - a.v)[0], tp = askGroup(ls, 'pk', 'rev').sort((a, b) => b.v - a.v)[0], tf = askGroup(ls, 'c', 'rev').sort((a, b) => b.v - a.v);
  const fam = tf.length > 1 ? CATN[tf[1].k] : tf.length ? CATN[tf[0].k] : 'Getsal';
  const ex = [`Top 10 customers in ${J.meta.recent.label}`, 'Revenue by family', 'Monthly revenue trend', `Compare ${J.meta.prev.label} vs ${J.meta.recent.label}`, `Which customers don’t buy ${fam}?`];
  if (tc) ex.push(`What does ${askQName(tc.k)} buy?`, `When did ${askQName(tc.k)} last order?`);
  if (tp) ex.push(`Average rate of ${tp.k}`);
  if (NAV.page === 'acct' && NAV.acc && ASK.vis.has(NAV.acc)) ex.unshift('What does this customer buy?', 'Monthly revenue of this customer');
  return ex;
}
function askHelp(intro) {
  return `<p>${intro || 'I answer only from the SAP billing lines (BillingLines.xlsx), for the customers you can see. I calculate every number; if I can’t read a question exactly, I say so instead of guessing.'}</p>
  <p class="ask-note">I can do totals (revenue, quantity, invoices, orders, freight, returns), top or bottom lists, breakdowns by customer, product, family, salesperson, plant or month, period comparisons, last or first orders, who doesn’t buy or stopped buying something, product rates, who handles a customer, and invoice, bill or order numbers. Periods can be months, ranges, quarters, FY, “last 3 months” and so on.</p>` + askChips(askExamples());
}
function askUnclear(Q, why, extra = []) {
  return askRead(Q, askPs(Q)) + `<p>${why}</p>` + askChips([...extra, ...askNext(Q)].slice(0, 4));
}
function askSuggestFor(span) {
  const s = span.join(''), { names } = askVocab(), out = [];
  const sim = (a, b) => { const d = askLev(a, b, 4); return d > 4 ? 0 : 1 - d / Math.max(a.length, b.length); };
  const score = (k, toks) => Math.max(sim(s, k), s.length >= 4 && k.length > s.length ? sim(s, k.slice(0, s.length)) * 0.95 : 0, s.length >= 4 ? Math.max(0, ...toks.filter(w => w.length >= 4).map(w => sim(s, w) * 0.92)) : 0);
  names.cu.forEach(([id, k, t]) => { if (ASK.vis.has(id)) out.push({ t: 'cu', v: J.sap[id].name, toks: t, sc: score(k, t) }); });
  names.pk.forEach(([pk, k, t]) => out.push({ t: 'pk', v: pk, toks: t, sc: score(k, t) }));
  names.sp.forEach(([p, k, t]) => out.push({ t: 'sp', v: p, toks: t, sc: score(k, t) }));
  J.cats.forEach(([c, n]) => c !== 'OT' && out.push({ t: 'c', v: n, toks: [n.toLowerCase()], sc: score(n.toLowerCase(), [n.toLowerCase()]) }));
  return out.filter(x => x.sc >= 0.75).sort((a, b) => b.sc - a.sc || a.v.localeCompare(b.v)).slice(0, 4);
}
const askReplace = (Q, i, n, by) => [...Q.raw.slice(0, i), by, ...Q.raw.slice(i + n)].join(' ');

/* ---------- deciding what was asked ---------- */
function askIntent(Q) {
  const W = Q.W, h = s => [...W].some(w => s.has(w));
  if (Q.inv.length) return ['invoice'];
  if (Q.cu.length && (h(ASK_OWN) || (W.has('who') && Q.dims[0] === 'sp'))) return ['owner'];
  if ((h(ASK_NOT) || h(ASK_STOP)) && (h(ASK_BUY) || Q.pk.length || Q.c.length || h(ASK_STOP))) return ['nonbuy', h(ASK_STOP)];
  if ((h(ASK_LAST) || h(ASK_FIRST) || W.has('when')) && (h(ASK_BUY) || h(ASK_MEAS.inv) || W.has('sale') || W.has('sold') || W.has('billed') || W.has('when'))) return ['lastfirst', h(ASK_FIRST) && !h(ASK_LAST)];
  if (h(ASK_RATE)) return ['rate'];
  if (h(ASK_CMP) || (Q.periods.length >= 2 && (W.has('vs') || W.has('versus')))) return ['compare'];
  if (W.has('how') && W.has('many') || W.has('number') || W.has('count')) return ['count'];
  if (h(ASK_TREND) && (Q.dims.includes('m') || W.has('monthly') || W.has('trend') || W.has('trends') || W.has('trending') || W.has('mom') || W.has('timeline'))) return ['rank', 'm', 'top', true];
  if (Q.dims.includes('m') && (W.has('by') || W.has('per') || W.has('each') || W.has('every') || W.has('wise') || W.has('monthly'))) return ['rank', 'm', 'top', true];
  if (h(ASK_TOP) || h(ASK_BOT)) return ['rank', null, h(ASK_BOT) && !h(ASK_TOP) ? 'bottom' : 'top', false];
  if (h(ASK_SPLIT) && Q.dims.length) return ['rank', null, 'top', true];
  if (Q.dims.length && (W.has('which') || W.has('who') || W.has('what') || W.has('list') || W.has('show') || W.has('all') || h(ASK_BUY) || W.has('by'))) return ['rank', null, 'top', true];
  if (W.has('who') && h(ASK_BUY)) return ['rank', 'cu', 'top', true];
  if (W.has('what') && h(ASK_BUY) && Q.cu.length) return ['rank', 'pk', 'top', true];
  if (h(ASK_MEAS.rev) || Q.meas || h(ASK_BUY) || W.has('much') || h(ASK_MEAS.inv) || h(ASK_MEAS.ord)) return ['total'];
  if (askEnt(Q) && [...W].every(w => ASK_FILL.has(w) || ASK_SUM.has(w))) return ['summary'];
  return ['unclear'];
}
function askRankDims(Q, given) {
  let dim = given || Q.dims.find(d => d !== 'm' || given === 'm') || null, m = Q.meas || 'rev';
  const ds = Q.dims.filter(d => d !== 'm');
  if (!dim) dim = Q.cu.length === 1 ? 'pk' : 'cu';
  if (dim === 'cu' && Q.cu.length === 1) dim = 'pk';
  if (ds.length >= 2 && ds[0] === dim) m = ds[1];
  const W = Q.W;
  if ((W.has('invoices') || W.has('invoice') || W.has('bills')) && !Q.meas) m = 'inv';
  if ((W.has('orders') && (W.has('most') || W.has('number'))) && !Q.meas) m = 'ord';
  return [dim, m];
}

function askAnswer(text) {
  ASK.vis = askVis();
  const Q = askParse(text);
  if (!Q.tk.length) return askHelp();
  const restStr = Q.rest.join(' ');
  if (Q.unknown.length) {
    const spans = []; Q.unknown.forEach(i => { const s = spans[spans.length - 1]; if (s && s.i + s.n === i) s.n++; else spans.push({ i, n: 1 }); });
    const words = spans.map(s => Q.raw.slice(s.i, s.i + s.n).join(' '));
    const sug = []; spans.forEach(s => askSuggestFor(Q.tk.slice(s.i, s.i + s.n)).forEach(x => { let a = s.i, b = s.i + s.n; const tok = new Set(x.toks); while (a > 0 && tok.has(Q.tk[a - 1])) a--; while (b < Q.tk.length && tok.has(Q.tk[b])) b++; sug.push(askReplace(Q, a, b - a, x.v)); }));
    const hidden = spans.some(s => { const k = Q.tk.slice(s.i, s.i + s.n).join(''), c = askVocab().M.get(k); return c && c.some(x => x.t === 'cu' && !ASK.vis.has(x.id)); });
    return `<p>I couldn’t place ${words.map(w => `“<b>${esc(w)}</b>”`).join(', ')} as a customer, product, family, salesperson, plant, period or a question word I know, so I won’t guess.</p>`
      + (hidden ? `<p class="ask-note">That customer isn’t in your list as ${esc(disp(VIEWER))}.</p>` : '')
      + (sug.length ? `<p class="ask-note">Did you mean:</p>` + askChips([...new Set(sug)].slice(0, 4)) : `<p class="ask-note">Try one of these:</p>` + askChips(askExamples().slice(0, 4)));
  }
  for (const [re, msg] of ASK_NO) if (re.test(restStr)) return `<p>${msg}</p><p class="ask-note">Here’s what I can answer instead:</p>` + askChips(askNext(Q));
  if (Q.amb.length) {
    const h = Q.amb[0], what = Q.raw.slice(h.i, h.i + h.n).join(' ');
    const opts = h.opts.filter(o => o.t !== 'cu' || ASK.vis.has(o.id)).slice(0, 8);
    const nm = o => o.t === 'cu' ? J.sap[o.id].name : o.t === 'c' ? CATN[o.id] : o.id;
    if (!opts.length) return `<p>“${esc(what)}” matches only customers outside your list as ${esc(disp(VIEWER))}.</p>`;
    const cus = opts.filter(o => o.t === 'cu'), same = cus.length > 1 && cus.length === opts.length && new Set(cus.map(o => askNk(J.sap[o.id].name))).size === 1;
    const chips = opts.map(o => o.t === 'cu' ? [askCuName(o.id) + (same ? ` · ${inr(J.sap[o.id].rev)} billed` : ''), askReplace(Q, h.i, h.n, askDupNames().has(J.sap[o.id].name) ? o.id : nm(o))] : askReplace(Q, h.i, h.n, nm(o)));
    if (cus.length > 1 && cus.length === opts.length) chips.push([`All ${cus.length} of them together`, askReplace(Q, h.i, h.n, cus.map(o => o.id).join(' and '))]);
    return `<p>“<b>${esc(what)}</b>” matches more than one ${[...h.types].map(t => ({ cu: 'customer', pk: 'product', sp: 'salesperson', c: 'family', plant: 'plant' })[t]).join(' / ')}${same ? ' (separate sold-to accounts with the same name)' : ''}. Which one?</p>` + askChips(chips);
  }
  for (const id of Q.cu) if (!ASK.vis.has(id)) return `<p>${esc(J.sap[id].name)} isn’t one of the customers you can see as ${esc(disp(VIEWER))}. Switch “Viewing as” to its owner or to Sales Head to ask about it.</p>`;
  if (!isTeam() && Q.sp.some(p => p !== VIEWER)) return `<p>As ${esc(disp(VIEWER))} you can see only your own customers, so I can’t report on ${esc(Q.sp.filter(p => p !== VIEWER).join(', '))}. Switch “Viewing as” to Sales Head for the whole team.</p>`;
  for (const P of Q.periods) if (P.bad) return `<p>“${esc(P.bad)}” isn’t a valid date.</p>`;
  if (!askEnt(Q) && !Q.periods.length && Q.rest.length && Q.rest.every(w => ASK_HELP.has(w) || ASK_FILL.has(w))) return askHelp();
  Q.meas = [...Q.W].some(w => ASK_MEAS.qty.has(w)) ? 'qty' : [...Q.W].some(w => ASK_MEAS.fr.has(w)) ? 'fr' : [...Q.W].some(w => ASK_MEAS.ret.has(w)) ? 'ret' : null;
  let I = askIntent(Q);
  // follow-ups: “and in July?”, “what about Getsal?”
  const L = ASK.last, t0 = Q.tk[0], t1 = Q.tk[1];
  const cue = ['and', 'also', 'then', 'same'].includes(t0) || ((t0 === 'what' || t0 === 'how') && t1 === 'about') || ['it', 'its', 'them', 'their', 'they', 'those'].some(w => Q.W.has(w));
  const bare = !askEnt(Q) && Q.periods.length > 0 && Q.rest.every(w => ASK_FILL.has(w) || ASK_TPRE.has(w));
  if (L && L.I[0] !== 'invoice' && (cue || bare) && (I[0] === 'unclear' || I[0] === 'summary' || (I[0] === 'total' && !askEnt(Q)))) {
    const kinds = ['cu', 'pk', 'c', 'sp', 'plant'];
    if (askEnt(Q)) kinds.forEach(k => { if (!Q[k].length && !(k === 'pk' && Q.c.length) && !(k === 'c' && Q.pk.length)) Q[k] = [...L.Q[k]]; });
    else kinds.forEach(k => { Q[k] = [...L.Q[k]]; });
    Q.trader = Q.trader || L.Q.trader;
    if (!Q.periods.length) Q.periods = L.Q.periods;
    if (!Q.meas) Q.meas = L.Q.meas;
    if (!Q.N) Q.N = L.Q.N;
    if (!Q.dims.length) Q.dims = [...L.Q.dims];
    I = L.I; if (askEnt(L.Q) || L.Q.periods.length) Q.notes.push('continuing from the previous question');
  }
  if (I[0] === 'unclear') return askUnclear(Q, askEnt(Q) || Q.periods.length ? 'I recognised the parts highlighted above but not what to calculate from them.' : 'I couldn’t tell what to calculate.', askExamples().slice(0, 2));
  ASK.last = { Q, I };
  switch (I[0]) {
    case 'invoice': return askInvoice(Q);
    case 'owner': return askOwner(Q);
    case 'nonbuy': return askNonBuy(Q, I[1]);
    case 'lastfirst': return askLastFirst(Q, I[1]);
    case 'rate': return askRate(Q);
    case 'compare': return askCompare(Q);
    case 'count': return askCount(Q);
    case 'rank': { const [dim, m] = askRankDims(Q, I[1]); return askRank(Q, dim, I[2], Q.N, m, I[3]); }
    case 'summary': return askSummary(Q);
    default: return askTotal(Q);
  }
}
/* ---------- the panel ---------- */
function askRender() {
  const log = document.getElementById('ask-log'); if (!log) return;
  log.innerHTML = ASK.msgs.map(m => m.who === 'me' ? `<div class="ask-m me"><div>${esc(m.text)}</div></div>` : m.who === 'sys' ? `<div class="ask-sys">${esc(m.text)}</div>` : `<div class="ask-m bot">${m.html}</div>`).join('');
  const me = log.querySelectorAll('.ask-m.me'), q = me[me.length - 1];
  log.scrollTop = q ? Math.max(0, q.offsetTop - 12) : log.scrollHeight;
}
function askSay(text) {
  text = String(text || '').trim().slice(0, 300); if (!text) return;
  if (ASK.viewer !== VIEWER) { if (ASK.viewer) ASK.msgs.push({ who: 'sys', text: `Now viewing as ${disp(VIEWER)}` }); ASK.viewer = VIEWER; ASK.last = null; }
  ASK.msgs.push({ who: 'me', text });
  let html;
  try { html = askAnswer(text); } catch (e) { console.error(e); html = '<p>Something went wrong while calculating that, so I won’t guess. Please rephrase it or try one of the examples.</p>'; }
  ASK.msgs.push({ who: 'bot', html });
  if (ASK.msgs.length > 80) ASK.msgs.splice(0, ASK.msgs.length - 80);
  askRender();
}
function askOpen(on) {
  const p = document.getElementById('ask'), b = document.getElementById('ask-fab'); if (!p) return;
  ASK.open = on; p.hidden = !on; document.body.classList.toggle('ask-open', on); b.setAttribute('aria-expanded', on);
  if (on) {
    if (ASK.viewer !== VIEWER) { if (ASK.viewer) ASK.msgs.push({ who: 'sys', text: `Now viewing as ${disp(VIEWER)}` }); ASK.viewer = VIEWER; ASK.last = null; }
    if (!ASK.msgs.length) { ASK.vis = askVis(); ASK.msgs.push({ who: 'bot', html: askHelp() }); }
    askRender(); setTimeout(() => document.getElementById('ask-q').focus(), 50);
  } else b.focus();
}
function askWire() {
  if (!window.CRM_DATA || !document.getElementById('ask')) return;
  const p = document.getElementById('ask'), f = document.getElementById('ask-f'), q = document.getElementById('ask-q');
  document.getElementById('ask-fab').addEventListener('click', () => askOpen(!ASK.open));
  p.addEventListener('click', ev => {
    const c = ev.target.closest('[data-ask-q]'); if (c) { askSay(c.dataset.askQ); return; }
    if (ev.target.closest('[data-ask-close]')) return askOpen(false);
    if (ev.target.closest('.ask-a') && mobile()) askOpen(false);
  });
  p.addEventListener('keydown', ev => { if (ev.key === 'Escape') { ev.stopPropagation(); askOpen(false); } });
  f.addEventListener('submit', ev => { ev.preventDefault(); const t = q.value; q.value = ''; askSay(t); });
}
document.addEventListener('DOMContentLoaded', askWire);
