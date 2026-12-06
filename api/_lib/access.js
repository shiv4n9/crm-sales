// Who can see and change which CRM records, and the SAP data each person receives.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { q } from './db.js';

export const COLLS = new Set(['accounts', 'profiles', 'needs', 'requirements', 'specs', 'feasibility', 'offers', 'samples', 'orders',
  'followups', 'assessments', 'tasks', 'meetings', 'shares', 'feedbackEmails', 'feedbackResponses', 'reviews', '_meta']);
const BY_ACCOUNT = new Set(['profiles', 'needs', 'assessments', 'tasks', 'meetings', 'shares', 'feedbackEmails', 'feedbackResponses']);
const BY_NEED = new Set(['requirements', 'specs', 'feasibility', 'offers', 'samples', 'orders', 'followups']);
const TEAM_ONLY = new Set(['reviews', '_meta']);   // team-level records, only Sales Head / Management / Plant change them

// ---- SAP data (server/data.json, built by build_data.py) ----
let SAP = null;
export function sapData() {
  if (SAP) return SAP;
  const text = readFileSync(join(process.cwd(), 'server', 'data.json'), 'utf8');
  return (SAP = { text, json: JSON.parse(text) });
}

export const todayIST = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);

// the customer a record belongs to; needAcc resolves need-id -> account
export function accountOf(coll, d, needAcc) {
  if (!d || typeof d !== 'object') return null;
  if (coll === 'accounts') return d.id != null ? String(d.id) : null;
  if (BY_ACCOUNT.has(coll)) return d.account != null && d.account !== '' ? String(d.account) : null;
  if (BY_NEED.has(coll)) return d.need != null ? needAcc(String(d.need)) : null;
  return null;
}
export const ownerOf = (coll, d) => coll === 'tasks' && d && d.owner ? String(d.owner) : null;
export const teamOnly = coll => TEAM_ONLY.has(coll);

const unassignedNew = a => a && a.kind === 'new' && (!a.owner || a.owner === 'Unassigned');

// customers a salesperson may see: owned, shared to them (still valid), or new and unassigned
export async function visibleAccounts(person) {
  const rows = await q(`SELECT coll, id, data FROM records WHERE deleted = false AND coll IN ('accounts', 'shares')`);
  const vis = new Set(), known = new Set(), today = todayIST();
  for (const r of rows) {
    if (r.coll === 'accounts') { known.add(r.id); if (r.data.owner === person || unassignedNew(r.data)) vis.add(r.id); }
    else if (r.data.to === person && String(r.data.until || '') >= today && r.data.account) vis.add(String(r.data.account));
  }
  // SAP customers not yet in the CRM tables fall back to the SAP owner
  for (const [id, x] of Object.entries(sapData().json.sap)) if (!known.has(id) && x.owner === person) vis.add(id);
  return vis;
}
export const canCreateAccount = (person, d) => d && (d.owner === person || unassignedNew(d) || (d.kind === 'existing' && sapData().json.sap[d.id]?.owner === person));

// SAP data cut down to the customers a salesperson can see
export function sapFor(vis) {
  const J = sapData().json, pick = (o) => Object.fromEntries(Object.entries(o).filter(([id]) => vis.has(id)));
  return {
    ...J,
    sap: pick(J.sap),
    intel: { ...J.intel, ws: pick(J.intel.ws), radar: J.intel.radar.filter(r => vis.has(r.id)), wins: J.intel.wins.filter(w => vis.has(w.id)) },
  };
}
