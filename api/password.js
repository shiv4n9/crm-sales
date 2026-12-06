import { q } from './_lib/db.js';
import { route, body, send, fail } from './_lib/http.js';
import { requireUser, checkPw, hash, validPassword, setSession, publicUser } from './_lib/auth.js';

// change your own password; signs out other sessions
export default route(['POST'], async (req, res) => {
  const u = await requireUser(req, { allowMustChange: true });
  const b = await body(req), cur = String(b.current || ''), next = String(b.next || '');
  if (!(await checkPw(cur, u.pass_hash))) fail(400, 'Your current password is wrong');
  const bad = validPassword(next); if (bad) fail(400, bad);
  if (next === cur) fail(400, 'Choose a different password');
  const [v] = await q('UPDATE users SET pass_hash = $2, must_change = false, token_ver = token_ver + 1 WHERE id = $1 RETURNING *', [u.id, await hash(next)]);
  await setSession(req, res, v);
  send(res, 200, { user: publicUser(v) });
});
