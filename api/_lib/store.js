// Reading and writing CRM records with per-role access rules.
import { q } from './db.js';
import { isTeamRole } from './auth.js';
import { COLLS, accountOf, ownerOf, teamOnly, visibleAccounts, canCreateAccount } from './access.js';

export { COLLS };

// stable JSON so {a,b} and {b,a} compare equal (jsonb reorders keys)
export const canon = v => Array.isArray(v) ? `[${v.map(canon).join(',')}]`
  : v && typeof v === 'object' ? `{${Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',')}}` : JSON.stringify(v ?? null);
export const rowOut = r => ({ c: r.coll, i: r.id, v: r.version, d: r.deleted ? null : r.data, by: r.updated_by, at: r.updated_at });

const visFilter = `(coll IN ('reviews', '_meta') OR account = ANY($2::text[]) OR (coll = 'tasks' AND owner = $3))`;

export async function readRows(u, since) {
  const [{ now }] = await q('SELECT clock_timestamp() AS now');
  const where = since ? 'updated_at > $1::timestamptz' : '($1::text IS NULL AND deleted = false)';
  const rows = isTeamRole(u)
    ? await q(`SELECT * FROM records WHERE ${where}`, [since || null])
    : await q(`SELECT * FROM records WHERE ${where} AND ${visFilter}`, [since || null, [...await visibleAccounts(u.person)], u.person]);
  return { now, rows: rows.map(rowOut) };
}

// resolve need-id -> account from this batch first, then the database
async function needResolver(items) {
  const map = new Map();
  for (const x of items) if (x.c === 'needs' && x.d && x.d.account) map.set(String(x.i), String(x.d.account));
  const want = [...new Set(items.filter(x => x.d && x.d.need != null && !map.has(String(x.d.need))).map(x => String(x.d.need)))];
  if (want.length) for (const r of await q(`SELECT id, account FROM records WHERE coll = 'needs' AND id = ANY($1::text[])`, [want])) map.set(r.id, r.account);
  return id => map.get(id) || null;
}

export async function writeRows(u, items, { force = false } = {}) {
  const keyOf = x => x.c + '\u0001' + x.i;
  const dedup = new Map(); for (const x of items) dedup.set(keyOf(x), x);
  items = [...dedup.values()];
  const exist = new Map();
  if (items.length) for (const r of await q(`SELECT * FROM records WHERE (coll, id) IN (SELECT * FROM unnest($1::text[], $2::text[]))`, [items.map(x => x.c), items.map(x => x.i)])) exist.set(r.coll + '\u0001' + r.id, r);
  const needAcc = await needResolver(items);
  const team = isTeamRole(u), person = u.person;
  const vis = team ? null : await visibleAccounts(person);
  const saved = [], conflicts = [], rejected = [], writes = [];
  // accounts first, so a company created in this batch can take its first records in the same batch
  items.sort((a, b) => (b.c === 'accounts') - (a.c === 'accounts'));
  for (const x of items) {
    const ex = exist.get(keyOf(x)), live = ex && !ex.deleted, del = x.d === null;
    const acc = del ? (ex && ex.account) : accountOf(x.c, x.d, needAcc), own = del ? (ex && ex.owner) : ownerOf(x.c, x.d);
    if (!team) {
      const mine = (a, o) => (a && vis.has(a)) || (!a && x.c === 'tasks' && o === person);
      let ok = !teamOnly(x.c);
      if (ok && live) ok = mine(ex.account, ex.owner) && (del || x.c === 'accounts' || mine(acc, own));
      else if (ok && !del) ok = x.c === 'accounts' ? (vis.has(x.i) || canCreateAccount(person, x.d)) : mine(acc, own);
      if (!ok) { rejected.push({ c: x.c, i: x.i, why: 'Not one of your customers' }); continue; }
      if (x.c === 'accounts' && !del && (x.d.owner === person || canCreateAccount(person, x.d))) vis.add(x.i);
    }
    if (del ? !live : (live && canon(ex.data) === canon(x.d))) { saved.push({ c: x.c, i: x.i, v: ex ? ex.version : 0 }); continue; }
    if (!force && live && Number(x.v || 0) !== ex.version) conflicts.push({ c: x.c, i: x.i, by: ex.updated_by, at: ex.updated_at });
    writes.push({ c: x.c, i: x.i, a: acc || null, o: own || null, d: del ? ex.data : x.d, del });
  }
  if (writes.length) {
    const out = await q(`INSERT INTO records (coll, id, account, owner, data, deleted, updated_by)
      SELECT x.c, x.i, x.a, x.o, x.d, x.del, $2 FROM jsonb_to_recordset($1::jsonb) AS x(c text, i text, a text, o text, d jsonb, del boolean)
      ON CONFLICT (coll, id) DO UPDATE SET account = EXCLUDED.account, owner = EXCLUDED.owner, data = EXCLUDED.data, deleted = EXCLUDED.deleted,
        updated_by = EXCLUDED.updated_by, version = records.version + 1, updated_at = clock_timestamp()
      RETURNING coll, id, version`, [JSON.stringify(writes), u.name]);
    for (const r of out) saved.push({ c: r.coll, i: r.id, v: r.version });
  }
  return { saved, conflicts, rejected };
}

