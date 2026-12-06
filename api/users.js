import { q } from './_lib/db.js';
import { route, body, send, fail } from './_lib/http.js';
import { requireUser, hash, tempPassword, publicUser, ROLES } from './_lib/auth.js';
import { sapData } from './_lib/access.js';

// User accounts. Sales Head only. New accounts and resets get a one-time password
// that the person must change at first sign-in.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function checkRole(role, person) {
  if (!ROLES[role]) fail(400, 'Pick a role');
  if (role === 'exec' && !sapData().json.lookups.executives.includes(person)) fail(400, 'Pick the salesperson this login belongs to');
}

export default route(['GET', 'POST'], async (req, res) => {
  const me = await requireUser(req, { roles: ['head'] });
  if (req.method === 'GET') return send(res, 200, { users: (await q('SELECT * FROM users ORDER BY role, name')).map(publicUser) });
  const b = await body(req), id = Number(b.id);
  if (b.action === 'create') {
    const email = String(b.email || '').trim().toLowerCase(), name = String(b.name || '').trim(), role = String(b.role || ''), person = role === 'exec' ? String(b.person || '') : null;
    if (!EMAIL.test(email) || !name) fail(400, 'Give a name and a valid email');
    checkRole(role, person);
    if ((await q('SELECT 1 FROM users WHERE email = $1', [email])).length) fail(409, 'That email already has a login');
    const pw = tempPassword();
    const [u] = await q('INSERT INTO users (email, name, role, person, pass_hash, must_change) VALUES ($1, $2, $3, $4, $5, true) RETURNING *', [email, name, role, person, await hash(pw)]);
    return send(res, 200, { user: publicUser(u), tempPassword: pw });
  }
  if (!id) fail(400, 'Pick a user');
  const [t] = await q('SELECT * FROM users WHERE id = $1', [id]); if (!t) fail(404, 'No such user');
  const self = t.id === me.id;
  if (b.action === 'reset') {
    if (self) fail(400, 'Use Change password for your own account');
    const pw = tempPassword();
    const [u] = await q('UPDATE users SET pass_hash = $2, must_change = true, failed = 0, locked_until = NULL, token_ver = token_ver + 1 WHERE id = $1 RETURNING *', [id, await hash(pw)]);
    return send(res, 200, { user: publicUser(u), tempPassword: pw });
  }
  if (b.action === 'update') {
    const role = b.role != null ? String(b.role) : t.role, person = role === 'exec' ? String(b.person ?? t.person ?? '') : null;
    const active = b.active != null ? !!b.active : t.active, name = b.name != null ? String(b.name).trim() || t.name : t.name;
    if (self && (role !== 'head' || !active)) fail(400, 'You can’t remove your own Sales Head access');
    checkRole(role, person);
    const [u] = await q('UPDATE users SET role = $2, person = $3, active = $4, name = $5, token_ver = token_ver + CASE WHEN $4 = false OR role <> $2 THEN 1 ELSE 0 END WHERE id = $1 RETURNING *', [id, role, person, active, name]);
    return send(res, 200, { user: publicUser(u) });
  }
  if (b.action === 'delete') {
    if (self) fail(400, 'You can’t delete your own account');
    await q('DELETE FROM users WHERE id = $1', [id]);
    return send(res, 200, { ok: true });
  }
  fail(400, 'Unknown action');
});
