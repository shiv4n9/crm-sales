import { timingSafeEqual, createHash } from 'node:crypto';
import { q } from './_lib/db.js';
import { route, body, send, fail } from './_lib/http.js';
import { hash, validPassword, publicUser } from './_lib/auth.js';

// Creates or resets a Sales Head account. Needs SETUP_KEY (kept in Vercel and the local .env.local),
// so it is only usable by whoever runs scripts/setup-admin.mjs on a trusted machine.
const same = (a, b) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());

export default route(['POST'], async (req, res) => {
  const b = await body(req), k = process.env.SETUP_KEY || '';
  if (k.length < 32 || !same(String(b.key || ''), k)) fail(403, 'Wrong setup key');
  if (b.deleteEmail) {
    const out = await q('DELETE FROM users WHERE email = $1 RETURNING id', [String(b.deleteEmail).trim().toLowerCase()]);
    return send(res, 200, { deleted: out.length });
  }
  const email = String(b.email || '').trim().toLowerCase(), name = String(b.name || '').trim(), pw = String(b.password || '');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name) fail(400, 'Give a valid email and name');
  const bad = validPassword(pw); if (bad) fail(400, bad);
  const [u] = await q(`INSERT INTO users (email, name, role, person, pass_hash, must_change, active)
    VALUES ($1, $2, 'head', NULL, $3, $4, true)
    ON CONFLICT (email) DO UPDATE SET name = $2, role = 'head', person = NULL, pass_hash = $3, must_change = $4, active = true, failed = 0, locked_until = NULL, token_ver = users.token_ver + 1
    RETURNING *`, [email, name, await hash(pw), !!b.mustChange]);
  send(res, 200, { user: publicUser(u) });
});
