import { route, send } from './_lib/http.js';
import { currentUser, publicUser } from './_lib/auth.js';

export default route(['GET'], async (req, res) => {
  const u = await currentUser(req);
  send(res, 200, { user: u ? publicUser(u) : null });
});
