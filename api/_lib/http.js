// Small request/response helpers that work on Vercel and on the local dev server.
import { ensureSchema } from './db.js';

export class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
export const fail = (status, msg) => { throw new HttpError(status, msg); };

const MAX_BODY = 4_200_000;

export async function body(req) {
  if (req.body !== undefined && req.body !== null && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  let raw = typeof req.body === 'string' ? req.body : Buffer.isBuffer(req.body) ? req.body.toString('utf8') : null;
  if (raw === null) {
    const chunks = []; let n = 0;
    for await (const c of req) { n += c.length; if (n > MAX_BODY) fail(413, 'Request too large'); chunks.push(c); }
    raw = Buffer.concat(chunks).toString('utf8');
  }
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { fail(400, 'Invalid JSON'); }
}

export function send(res, status, data, headers = {}) {
  const buf = Buffer.isBuffer(data) ? data : Buffer.from(JSON.stringify(data));
  res.statusCode = status;
  res.setHeader('Cache-Control', 'no-store');
  if (!headers['Content-Type']) res.setHeader('Content-Type', 'application/json; charset=utf-8');
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(buf);
}

export function cookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('='); if (i < 0) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export const isHttps = req => String(req.headers['x-forwarded-proto'] || '').split(',')[0] === 'https';

// Wraps a handler: method check, JSON-only writes (blocks cross-site form posts), schema, errors.
export function route(methods, fn) {
  return async (req, res) => {
    try {
      if (!methods.includes(req.method)) fail(405, 'Method not allowed');
      if (req.method !== 'GET' && !String(req.headers['content-type'] || '').startsWith('application/json')) fail(415, 'Send JSON');
      await ensureSchema();
      await fn(req, res);
    } catch (e) {
      if (e instanceof HttpError) return send(res, e.status, { error: e.message });
      console.error(e);
      send(res, 500, { error: 'Server error' });
    }
  };
}
