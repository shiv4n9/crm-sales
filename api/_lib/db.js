// Database access. Production uses Neon serverless Postgres over HTTPS (DATABASE_URL);
// the local dev server swaps in an embedded Postgres with setDriver().
import { neon } from '@neondatabase/serverless';

let driver = null;

function neonDriver() {
  const sql = neon(process.env.DATABASE_URL);
  return {
    query: (text, params = []) => sql.query(text, params),
    tx: (list) => sql.transaction(list.map(([t, p]) => sql.query(t, p || []))),
  };
}

export function setDriver(d) { driver = d; ready = null; }
const D = () => (driver ||= neonDriver());

export const q = (text, params) => D().query(text, params);
export const tx = (list) => D().tx(list);

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
     id serial PRIMARY KEY,
     email text UNIQUE NOT NULL,
     name text NOT NULL,
     role text NOT NULL CHECK (role IN ('exec', 'head', 'mgmt', 'plant')),
     person text,
     pass_hash text NOT NULL,
     must_change boolean NOT NULL DEFAULT true,
     active boolean NOT NULL DEFAULT true,
     failed int NOT NULL DEFAULT 0,
     locked_until timestamptz,
     token_ver int NOT NULL DEFAULT 0,
     created_at timestamptz NOT NULL DEFAULT now(),
     last_login timestamptz)`,
  // one row per CRM record: coll = collection name (accounts, needs, tasks, ...), id = its key
  `CREATE TABLE IF NOT EXISTS records (
     coll text NOT NULL,
     id text NOT NULL,
     account text,
     owner text,
     data jsonb NOT NULL,
     version int NOT NULL DEFAULT 1,
     deleted boolean NOT NULL DEFAULT false,
     updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
     updated_by text,
     PRIMARY KEY (coll, id))`,
  `CREATE INDEX IF NOT EXISTS records_updated ON records (updated_at)`,
  `CREATE INDEX IF NOT EXISTS records_account ON records (account)`,
];

let ready = null;
export function ensureSchema() {
  return (ready ||= (async () => { for (const s of SCHEMA) await q(s); })().catch(e => { ready = null; throw e; }));
}
