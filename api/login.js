import { q } from './_lib/db.js';
import { route, body, send, fail } from './_lib/http.js';
import { checkPw, burn, setSession, publicUser } from './_lib/auth.js';

const MAX_TRIES = 8, LOCK_MIN = 15;

export default route(['POST'], async (req, res) => {
  const b = await body(req), email = String(b.email || '').trim().toLowerCase(), pw = String(b.password || '');
  if (!email || !pw) fail(400, 'Enter your email and password');
  const [u] = await q('SELECT * FROM users WHERE email = $1', [email]);
  if (!u || !u.active) { await burn(pw); fail(401, 'Wrong email or password'); }
  if (u.locked_until && new Date(u.locked_until) > new Date()) {
    const m = Math.ceil((new Date(u.locked_until) - new Date()) / 60000);
    fail(429, `Too many wrong attempts. Try again in ${m} minute${m === 1 ? '' : 's'}.`);
  }
  if (!(await checkPw(pw, u.pass_hash))) {
    const n = u.failed + 1;
    if (n >= MAX_TRIES) {
      await q(`UPDATE users SET failed = 0, locked_until = now() + interval '${LOCK_MIN} minutes' WHERE id = $1`, [u.id]);
      fail(429, `Too many wrong attempts. Try again in ${LOCK_MIN} minutes.`);
    }
    await q('UPDATE users SET failed = $2 WHERE id = $1', [u.id, n]);
    fail(401, 'Wrong email or password');
  }
  const [v] = await q('UPDATE users SET failed = 0, locked_until = NULL, last_login = now() WHERE id = $1 RETURNING *', [u.id]);
  await setSession(req, res, v);
  send(res, 200, { user: publicUser(v) });
});
