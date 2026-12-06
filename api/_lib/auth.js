// Sessions (signed cookie), password hashing and roles.
import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import { randomInt } from 'node:crypto';
import { q } from './db.js';
import { cookies, fail, isHttps } from './http.js';

const COOKIE = 'crm_s';
const DAYS = 7;
const key = () => {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) fail(500, 'AUTH_SECRET is not configured');
  return new TextEncoder().encode(s);
};

export const ROLES = { exec: 'Salesperson', head: 'Sales Head', mgmt: 'Management', plant: 'Plant / Technical' };
// the name the front end uses for "Viewing as"
export const viewerOf = u => u.role === 'exec' ? u.person : u.role === 'head' ? 'Sales Head' : u.role === 'mgmt' ? 'Management' : 'Plant';
export const isTeamRole = u => u.role !== 'exec';

export const hash = pw => bcrypt.hash(pw, 10);
export const checkPw = (pw, h) => bcrypt.compare(pw, h);
// spends the same time as a real check when the email is unknown
let dummy = null;
export const burn = async pw => bcrypt.compare(String(pw || ''), dummy ||= await bcrypt.hash('not-a-user', 10));

export function validPassword(pw) {
  if (typeof pw !== 'string' || pw.length < 8) return 'Use at least 8 characters';
  if (pw.length > 200) return 'Too long';
  return '';
}

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
export const tempPassword = () => Array.from({ length: 12 }, () => ALPHA[randomInt(ALPHA.length)]).join('');

export async function setSession(req, res, u) {
  const jwt = await new SignJWT({ uid: u.id, tv: u.token_ver }).setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt().setExpirationTime(`${DAYS}d`).sign(key());
  res.setHeader('Set-Cookie', `${COOKIE}=${jwt}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${DAYS * 86400}${isHttps(req) ? '; Secure' : ''}`);
}
export function clearSession(req, res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${isHttps(req) ? '; Secure' : ''}`);
}

export async function currentUser(req) {
  const t = cookies(req)[COOKIE]; if (!t) return null;
  let p; try { ({ payload: p } = await jwtVerify(t, key(), { algorithms: ['HS256'] })); } catch { return null; }
  const [u] = await q('SELECT * FROM users WHERE id = $1', [p.uid]);
  return u && u.active && u.token_ver === p.tv ? u : null;
}

export async function requireUser(req, { roles, allowMustChange = false } = {}) {
  const u = await currentUser(req);
  if (!u) fail(401, 'Please sign in');
  if (u.must_change && !allowMustChange) fail(403, 'Change your password first');
  if (roles && !roles.includes(u.role)) fail(403, 'Not allowed for your role');
  return u;
}

export const publicUser = u => ({
  id: u.id, email: u.email, name: u.name, role: u.role, roleName: ROLES[u.role], person: u.person || '',
  viewer: viewerOf(u), mustChange: u.must_change, active: u.active, lastLogin: u.last_login, createdAt: u.created_at,
});
