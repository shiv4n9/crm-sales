// Creates (or resets) a Sales Head login. Uses SETUP_KEY from crm/.env.local.
// Usage: npm run setup-admin            (live site)
//        npm run setup-admin -- http://127.0.0.1:8787   (local dev server)
import readline from 'node:readline';
import { loadEnv } from './env.mjs';

loadEnv();
const site = process.argv[2] || 'https://sales-prototype-app.vercel.app';
if (!process.env.SETUP_KEY) { console.error('SETUP_KEY is missing from crm/.env.local'); process.exit(1); }

function ask(question, hidden = false) {
  return new Promise(resolve => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) rl._writeToOutput = s => { if (s.includes(question)) rl.output.write(s); };
    rl.question(question, a => { rl.close(); if (hidden) process.stdout.write('\n'); resolve(a.trim()); });
  });
}

const email = await ask('Email: '), name = await ask('Your name: ');
const password = await ask('Password (min 8 characters, hidden): ', true), again = await ask('Repeat password: ', true);
if (password !== again) { console.error('Passwords do not match'); process.exit(1); }
const r = await fetch(site + '/api/setup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: process.env.SETUP_KEY, email, name, password }) });
const out = await r.json().catch(() => ({}));
if (!r.ok) { console.error('Failed:', out.error || r.status); process.exit(1); }
console.log(`Done. ${out.user.name} (${out.user.email}) can now sign in as Sales Head at ${site}`);
