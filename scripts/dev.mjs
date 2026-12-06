// Local dev server: serves public/ and runs api/*.js against an embedded Postgres (PGlite)
// kept in .pglite/. Usage: npm run dev   (then open http://127.0.0.1:8787)
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { loadEnv } from './env.mjs';
import { setDriver } from '../api/_lib/db.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
loadEnv();
const pg = new PGlite(process.env.PGLITE_DIR || join(ROOT, '.pglite'));
setDriver({
  query: async (t, p = []) => (await pg.query(t, p)).rows,
  tx: list => pg.transaction(async tx => { const out = []; for (const [t, p] of list) out.push((await tx.query(t, p || [])).rows); return out; }),
});
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const handlers = {};

http.createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const m = /^\/api\/([a-z]+)$/.exec(path);
  if (m) {
    try { handlers[m[1]] ||= (await import(join(ROOT, 'api', m[1] + '.js'))).default; }
    catch { res.statusCode = 404; return res.end('{"error":"Not found"}'); }
    return handlers[m[1]](req, res);
  }
  const file = normalize(join(ROOT, 'public', path === '/' ? 'index.html' : path));
  if (!file.startsWith(join(ROOT, 'public'))) { res.statusCode = 403; return res.end(); }
  try { const b = await readFile(file); res.setHeader('Content-Type', TYPES[extname(file)] || 'application/octet-stream'); res.end(b); }
  catch { res.statusCode = 404; res.end('Not found'); }
}).listen(+(process.env.PORT || 8787), '127.0.0.1', () => console.log(`Dev server on http://127.0.0.1:${process.env.PORT || 8787}`));
