// Run against the local dev server:  pnpm --filter @gexpro/api dev   then   node tests/e2e/platform-smoke.mjs
import crypto from 'node:crypto';
const base = process.env.API_BASE ?? 'http://127.0.0.1:8788';
let token = '';
let biz = '';
const results = [];
async function call(method, path, body, opts = {}) {
  const headers = { 'Content-Type': 'application/json', 'X-Requested-With': 'gexpro' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (biz && !opts.noBiz) headers['X-Business-Id'] = biz;
  const r = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 300) }; }
  return { status: r.status, json };
}
async function step(name, fn) {
  try { const out = await fn(); results.push({ name, ok: true }); return out; } catch (e) { results.push({ name, ok: false, error: String(e.message || e).slice(0, 400) }); return undefined; }
}
const ok = (r, label) => {
  if (r.status >= 300 || r.json?.ok === false) throw new Error(`${label}: HTTP ${r.status} ${JSON.stringify(r.json).slice(0, 300)}`);
  return r.json.data ?? r.json;
};

await step('signup + company', async () => {
  const s = ok(await call('POST', '/api/auth/signup', { name: 'Owner', email: `plat.${crypto.randomBytes(3).toString('hex')}@gexgrow.test`, phone: `95${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`, password: `Gx${crypto.randomBytes(5).toString('hex')}9` }), 'signup');
  token = s.accessToken;
  const c = ok(await call('POST', '/api/account/companies', { tradeName: 'E2E Platform', businessType: 'RETAIL', stateCode: '19', address: 'Kolkata', pincode: '700091' }, { noBiz: true }), 'company');
  biz = c.company.id;
  ok(await call('POST', `/api/account/companies/${biz}/trial`, { modules: ['billing', 'integrations'] }, { noBiz: true }), 'trial');
});
await step('Ask GexGrow on a new business: no invented numbers', async () => {
  const a = ok(await call('POST', '/api/platform/ai/ask', { question: 'How much did I sell this month?' }), 'ask');
  if (a.answer !== 'No sales recorded this month yet.') throw new Error(a.answer);
  const b = ok(await call('POST', '/api/platform/ai/ask', { question: 'Which items are low on stock?' }), 'ask stock');
  if (/Amul|Darjeeling/.test(b.answer)) throw new Error(b.answer);
});
await step('approval rule + request (owner)', async () => {
  ok(await call('POST', '/api/platform/approvals/rules', { ruleType: 'PURCHASE_ABOVE', thresholdValue: 5000000 }), 'rule');
  const r = ok(await call('POST', '/api/platform/approvals/evaluate', { entityType: 'PURCHASE', entityId: 'pb_x', value: 6000000 }), 'evaluate');
  if (!r.requiresApproval) throw new Error('no approval needed');
  const self = await call('POST', '/api/platform/approvals/action', { requestId: r.requestId, action: 'APPROVE' });
  if (self.status !== 400) throw new Error(`self-approve gave ${self.status}`);
  const list = ok(await call('GET', '/api/platform/approvals/requests'), 'list');
  if (list.length !== 1) throw new Error(`pending ${list.length}`);
});
await step('custom field on a customer', async () => {
  const p = await call('POST', '/api/masters/parties', { type: 'CUSTOMER', name: 'Asha', phone: '9830011111', stateCode: '19' });
  const partyId = p.json?.party?.id ?? p.json?.id ?? p.json?.data?.id;
  if (!partyId) throw new Error(`party: ${JSON.stringify(p.json).slice(0, 200)}`);
  ok(await call('POST', '/api/platform/custom-fields/define', { entityType: 'PARTY', fieldKey: 'route', fieldLabel: 'Route', fieldType: 'SELECT', options: ['North', 'South'] }), 'define');
  const v = ok(await call('POST', '/api/platform/custom-fields/values', { entityType: 'PARTY', entityId: partyId, values: { route: 'North' } }), 'values');
  if (v.route?.value !== 'North') throw new Error(JSON.stringify(v));
  const badV = await call('POST', '/api/platform/custom-fields/values', { entityType: 'PARTY', entityId: partyId, values: { route: 'East' } });
  if (badV.status !== 400) throw new Error(`bad choice gave ${badV.status}`);
});
await step('API key create / list / revoke', async () => {
  const k = ok(await call('POST', '/api/platform/keys/create', { name: 'Sync', scopes: ['read:invoices'] }), 'create');
  const list = ok(await call('GET', '/api/platform/keys'), 'list');
  if (JSON.stringify(list).includes(k.apiKey)) throw new Error('secret listed');
  ok(await call('DELETE', `/api/platform/keys/${k.id}`), 'revoke');
});
await step('import preview of an empty file says so', async () => {
  const p = ok(await call('POST', '/api/platform/migrate/preview', { source: 'TALLY', fileContent: '' }), 'preview');
  if (p.summary.itemsCount !== 0) throw new Error(JSON.stringify(p.summary));
});

await step('webhooks: add (secret shown once), list hides secret, http and local URLs refused, delete', async () => {
  const w = ok(await call('POST', '/api/platform/webhooks', { url: 'https://example.com/gexgrow-hook', events: ['invoice.created', 'lead.created'] }), 'add');
  if (!w.secret?.startsWith('whsec_')) throw new Error('no secret');
  const list = ok(await call('GET', '/api/platform/webhooks'), 'list');
  if (JSON.stringify(list).includes(w.secret)) throw new Error('secret listed');
  const bad = await call('POST', '/api/platform/webhooks', { url: 'http://localhost/x', events: ['invoice.created'] });
  if (bad.status !== 400) throw new Error(`local url gave ${bad.status}`);
  ok(await call('DELETE', `/api/platform/webhooks/${w.id}`), 'delete');
});

for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.ok ? '' : `\n      ${r.error}`}`);
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
