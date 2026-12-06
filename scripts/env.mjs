// Reads crm/.env.local (KEY="value" lines) into process.env.
import { readFileSync, existsSync } from 'node:fs';
export function loadEnv(file = new URL('../.env.local', import.meta.url)) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim()); if (!m || process.env[m[1]]) continue;
    process.env[m[1]] = m[2].replace(/^"(.*)"$/, '$1');
  }
}
