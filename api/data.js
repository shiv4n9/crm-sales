import { gzipSync } from 'node:zlib';
import { route, send } from './_lib/http.js';
import { requireUser, isTeamRole } from './_lib/auth.js';
import { sapData, sapFor, visibleAccounts } from './_lib/access.js';

// SAP billing data. Team roles get all of it; a salesperson gets only the customers they can see.
let fullGz = null;

export default route(['GET'], async (req, res) => {
  const u = await requireUser(req);
  const gz = /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''));
  let text;
  if (isTeamRole(u)) {
    text = sapData().text;
    if (gz) return send(res, 200, (fullGz ||= gzipSync(text)), { 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' });
  } else text = JSON.stringify(sapFor(await visibleAccounts(u.person)));
  if (gz) return send(res, 200, gzipSync(text), { 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' });
  send(res, 200, Buffer.from(text));
});
