import { route, body, send, fail } from './_lib/http.js';
import { requireUser } from './_lib/auth.js';
import { COLLS, readRows, writeRows } from './_lib/store.js';

export default route(['GET', 'POST'], async (req, res) => {
  const u = await requireUser(req);
  if (req.method === 'GET') {
    const since = new URL(req.url, 'http://x').searchParams.get('since');
    if (since && Number.isNaN(Date.parse(since))) fail(400, 'Bad since');
    return send(res, 200, await readRows(u, since));
  }
  const b = await body(req), ops = Array.isArray(b.ops) ? b.ops : fail(400, 'No changes sent');
  if (ops.length > 3000) fail(413, 'Too many changes at once');
  for (const x of ops) {
    if (!x || !COLLS.has(x.c) || typeof x.i !== 'string' || !x.i || x.i.length > 200) fail(400, 'Bad record');
    if (x.d !== null && (typeof x.d !== 'object' || Array.isArray(x.d))) fail(400, 'Bad record');
  }
  send(res, 200, await writeRows(u, ops));
});
