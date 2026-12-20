import fs from 'node:fs';
import { GoogleAuth } from 'google-auth-library';
const sa = JSON.parse(fs.readFileSync('/tmp/sa1.json','utf8'));
const keep = sa.private_key_id;
const auth = new GoogleAuth({ credentials: sa, scopes: ['https://www.googleapis.com/auth/cloud-platform'] });
const client = await auth.getClient();
const tok = await client.getAccessToken();
const H = { Authorization: 'Bearer ' + (tok.token || tok) };
const base = `https://iam.googleapis.com/v1/projects/${sa.project_id}/serviceAccounts/${encodeURIComponent(sa.client_email)}/keys`;
const r = await fetch(base, { headers: H });
const j = await r.json();
if (!j.keys) { console.log('list-failed', JSON.stringify(j).slice(0,200)); process.exit(1); }
const rows = j.keys.map(k => ({ id: k.name.split('/').pop(), created: k.validAfterTime, type: k.keyType }));
console.log('keep:', keep.slice(0,10)+'…', 'total:', rows.length);
for (const k of rows) console.log(' key', k.id.slice(0,10)+'…', k.created, k.type, k.id===keep ? 'KEEP' : 'extra');
const extras = rows.filter(k => k.id !== keep && k.type === 'USER_MANAGED');
for (const k of extras) {
  const d = await fetch(`${base}/${k.id}`, { method: 'DELETE', headers: H });
  console.log('delete', k.id.slice(0,10)+'…', d.status);
}
const r2 = await fetch(base, { headers: H });
const j2 = await r2.json();
console.log('remaining:', (j2.keys||[]).map(k=>k.name.split('/').pop().slice(0,10)+'…').join(', '));
