import { q } from './_lib/db.js';
import { route, body, send, fail } from './_lib/http.js';
import { requireUser } from './_lib/auth.js';
import { COLLS, readRows, writeRows } from './_lib/store.js';

// Loads the starting CRM records (the demo set built in the browser). Sales Head only.
// Without reset it only works on an empty database; with reset it replaces everything.
export default route(['POST'], async (req, res) => {
  const u = await requireUser(req, { roles: ['head'] });
  const b = await body(req), rows = Array.isArray(b.rows) ? b.rows : fail(400, 'No records');
  for (const x of rows) if (!x || !COLLS.has(x.c) || typeof x.i !== 'string' || !x.i || !x.d || typeof x.d !== 'object') fail(400, 'Bad record');
  const [{ n }] = await q('SELECT count(*)::int AS n FROM records WHERE deleted = false');
  if (n && !b.reset) fail(409, 'The database already has CRM records');
  if (n) await q('UPDATE records SET deleted = true, version = version + 1, updated_at = clock_timestamp(), updated_by = $1 WHERE deleted = false', [u.name]);
  await writeRows(u, rows.map(x => ({ ...x, v: 0 })), { force: true });
  send(res, 200, await readRows(u, null));
});
