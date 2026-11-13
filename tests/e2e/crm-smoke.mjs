// Run against the local dev server:  pnpm --filter @gexpro/api dev   then   node tests/e2e/crm-smoke.mjs
// End-to-end CRM run on the LOCAL dev server (real D1 + Durable Object SQLite), on a fresh account.
import crypto from 'node:crypto';
const base = process.env.API_BASE ?? 'http://127.0.0.1:8788';
const H = { 'Content-Type': 'application/json', 'X-Requested-With': 'gexpro' };
let token = '';
let biz = '';
const results = [];
async function call(method, path, body, opts = {}) {
  const headers = { ...H };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (biz && !opts.noBiz) headers['X-Business-Id'] = biz;
  const r = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 300) }; }
  return { status: r.status, json };
}
async function step(name, fn) {
  try {
    const out = await fn();
    results.push({ name, ok: true });
    return out;
  } catch (e) {
    results.push({ name, ok: false, error: String(e.message || e).slice(0, 400) });
    return undefined;
  }
}
const ok = (r, label) => {
  if (r.status >= 300 || r.json?.success === false) throw new Error(`${label}: HTTP ${r.status} ${JSON.stringify(r.json).slice(0, 300)}`);
  return r.json;
};
const data = (j) => j.data ?? j;

await step('signup + company + CRM trial', async () => {
  const s = ok(await call('POST', '/api/auth/signup', { name: 'Sales Owner', email: `crm.${crypto.randomBytes(3).toString('hex')}@gexgrow.test`, phone: `96${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`, password: `Gx${crypto.randomBytes(5).toString('hex')}9` }), 'signup');
  token = s.accessToken;
  const c = ok(await call('POST', '/api/account/companies', { tradeName: 'E2E Traders', businessType: 'WHOLESALE', stateCode: '19', address: 'Salt Lake, Kolkata', pincode: '700091' }, { noBiz: true }), 'company');
  biz = c.company.id;
  ok(await call('POST', `/api/account/companies/${biz}/trial`, { modules: ['crm'] }, { noBiz: true }), 'trial');
});
await step('dashboard on an empty CRM', async () => ok(await call('GET', '/api/crm/dashboard'), 'dashboard'));
const lead = await step('create lead', async () =>
  data(ok(await call('POST', '/api/crm/leads', { name: 'Amit Roy', company: 'Roy Steel', phone: '9830012345', email: 'amit@roysteel.test', source: 'INDIAMART', estimatedValuePaise: 15000000 }), 'lead')),
);
await step('lead list + search', async () => {
  const j = data(ok(await call('GET', '/api/crm/leads?search=Roy'), 'leads'));
  if (!JSON.stringify(j).includes('Amit Roy')) throw new Error('lead not found by search');
});
await step('bad phone refused', async () => {
  const r = await call('POST', '/api/crm/leads', { name: 'X', phone: '12' });
  if (r.status !== 400) throw new Error(`got ${r.status}`);
});
const deal = await step('create deal from lead', async () =>
  data(ok(await call('POST', '/api/crm/deals', { title: 'Roy Steel – 50 MT', leadId: lead?.id, valuePaise: 15000000, probabilityPercent: 40, expectedCloseDate: '2026-12-15' }), 'deal')),
);
await step('move deal through stages', async () => {
  ok(await call('PATCH', `/api/crm/deals/${deal?.id}/stage`, { stage: 'PROPOSAL_SENT' }), 'proposal');
  const j = data(ok(await call('GET', '/api/crm/deals'), 'deals'));
  const d = (Array.isArray(j) ? j : j.deals ?? []).find((x) => x.id === deal?.id);
  if (!d) throw new Error('deal missing');
  if (d.stage !== 'PROPOSAL_SENT' || d.probability_percent !== 60) throw new Error(`stage ${d.stage} ${d.probability_percent}`);
});
await step('bad stage refused', async () => {
  const r = await call('PATCH', `/api/crm/deals/${deal?.id}/stage`, { stage: 'NONSENSE' });
  if (r.status !== 400) throw new Error(`got ${r.status}`);
});
const act = await step('follow-up task', async () =>
  data(ok(await call('POST', '/api/crm/activities', { leadId: lead?.id, dealId: deal?.id, type: 'CALL', subject: 'Call about rates', dueDate: '2026-11-20' }), 'activity')),
);
await step('complete follow-up', async () => ok(await call('POST', `/api/crm/activities/${act?.id}/complete`, {}), 'complete'));
await step('activities list', async () => ok(await call('GET', '/api/crm/activities'), 'activities'));
const party = await step('convert lead to customer', async () => data(ok(await call('POST', `/api/crm/leads/${lead?.id}/convert`, {}), 'convert')));
await step('converted customer is in the shared customer list', async () => {
  const j = ok(await call('GET', '/api/masters/parties?type=CUSTOMER'), 'parties');
  if (!JSON.stringify(j).includes('Roy')) throw new Error(`customer missing: ${JSON.stringify(party).slice(0, 200)}`);
});
await step('deal won', async () => ok(await call('PATCH', `/api/crm/deals/${deal?.id}/stage`, { stage: 'WON' }), 'won'));
await step('dashboard reflects pipeline', async () => {
  const j = data(ok(await call('GET', '/api/crm/dashboard'), 'dashboard'));
  if (!JSON.stringify(j).match(/[1-9]/)) throw new Error(`empty dashboard ${JSON.stringify(j).slice(0, 200)}`);
});
await step('forecast: won value + win rate', async () => {
  const lost = data(ok(await call('POST', '/api/crm/deals', { title: 'Small order', valuePaise: 500000, expectedCloseDate: '2026-12-20' }), 'deal 2'));
  ok(await call('PATCH', `/api/crm/deals/${lost.id}/stage`, { stage: 'LOST', lostReason: 'Price too high' }), 'lost');
  const open = data(ok(await call('POST', '/api/crm/deals', { title: 'Big order', valuePaise: 1000000, expectedCloseDate: '2027-01-10' }), 'deal 3'));
  ok(await call('PATCH', `/api/crm/deals/${open.id}/stage`, { stage: 'NEGOTIATION' }), 'negotiation');
  const f = data(ok(await call('GET', '/api/crm/forecast'), 'forecast'));
  if (f.winRatePercent !== 50) throw new Error(`win rate ${f.winRatePercent}`);
  if (f.lostReasons[0]?.reason !== 'Price too high') throw new Error('lost reason missing');
  const jan = f.months.find((m) => m.month === '2027-01');
  if (jan?.weightedPaise !== 800000) throw new Error(`weighted ${JSON.stringify(jan)}`);
});
await step('edit deal value / close date', async () => {
  ok(await call('PATCH', `/api/crm/deals/${deal?.id}`, { valuePaise: 16000000, notes: 'Agreed 2% discount' }), 'edit deal');
});
const ticket = await step('support ticket with SLA', async () => {
  const t = data(ok(await call('POST', '/api/crm/tickets', { subject: 'Wrong item delivered', partyId: party?.partyId, priority: 'URGENT', channel: 'WHATSAPP' }), 'ticket'));
  if (!/^TKT-\d{5}$/.test(t.ticketNo)) throw new Error(`ticket no ${t.ticketNo}`);
  const hours = (new Date(t.dueAt).getTime() - Date.now()) / 3600000;
  if (hours < 3.9 || hours > 4.1) throw new Error(`urgent due in ${hours}h`);
  return t;
});
await step('ticket note + resolve', async () => {
  ok(await call('POST', `/api/crm/tickets/${ticket?.id}/notes`, { body: 'Replacement dispatched' }), 'note');
  const t = data(ok(await call('PATCH', `/api/crm/tickets/${ticket?.id}`, { status: 'RESOLVED', resolution: 'Replaced' }), 'resolve'));
  if (t.status !== 'RESOLVED' || t.notes.length !== 1 || !t.resolved_at) throw new Error(JSON.stringify(t).slice(0, 200));
  const active = data(ok(await call('GET', '/api/crm/tickets?status=ACTIVE'), 'active'));
  if (active.length !== 0) throw new Error('resolved ticket still active');
});
await step('ticket needs a customer or contact', async () => {
  const r = await call('POST', '/api/crm/tickets', { subject: 'x' });
  if (r.status !== 400) throw new Error(`got ${r.status}`);
});
await step('campaign without WhatsApp account: prepared, not faked as sent', async () => {
  const c = data(ok(await call('POST', '/api/crm/campaigns', { name: 'Diwali offer', channel: 'WHATSAPP', messageContent: 'Hi {name}, 10% off this week' }), 'campaign'));
  const t = data(ok(await call('POST', `/api/crm/campaigns/${c.id}/trigger`, {}), 'trigger'));
  if (!t.manual || t.status !== 'READY' || t.sentCount !== 0) throw new Error(JSON.stringify(t).slice(0, 200));
  if (t.manualLinks.length !== 1 || !t.manualLinks[0].url.startsWith('https://wa.me/919830012345?text=Hi%20Amit')) throw new Error(JSON.stringify(t.manualLinks).slice(0, 200));
});
await step('feedback submit + list', async () => {
  ok(await call('POST', '/api/crm/feedback', { customerName: 'Amit Roy', rating: 5, comment: 'Fast delivery' }), 'feedback');
  const j = data(ok(await call('GET', '/api/crm/feedback'), 'feedback list'));
  if (!JSON.stringify(j).includes('Amit')) throw new Error('feedback missing');
});
await step('opt-out', async () => ok(await call('POST', '/api/crm/opt-out', { phone: '9830012345' }), 'opt-out'));
await step('opted-out customer is skipped next time', async () => {
  const c = data(ok(await call('POST', '/api/crm/campaigns', { name: 'Again', messageContent: 'Hello' }), 'campaign'));
  const t = data(ok(await call('POST', `/api/crm/campaigns/${c.id}/trigger`, {}), 'trigger'));
  if (t.totalRecipients !== 0) throw new Error(`sent to ${t.totalRecipients}`);
});
await step('Google review link is the business own (none until set)', async () => {
  const before = data(ok(await call('POST', '/api/crm/feedback', { customerName: 'A', rating: 5 }), 'fb'));
  if (before.googleReviewUrl !== null) throw new Error(`fake link ${before.googleReviewUrl}`);
  ok(await call('PUT', '/api/crm/settings', { googleReviewUrl: 'https://g.page/r/e2e-traders/review' }), 'settings');
  const after = data(ok(await call('POST', '/api/crm/feedback', { customerName: 'B', rating: 5 }), 'fb2'));
  if (after.googleReviewUrl !== 'https://g.page/r/e2e-traders/review') throw new Error('link not used');
});

await step('loyalty rules saved', async () => {
  const p = data(ok(await call('PUT', '/api/crm/loyalty/program', { pointsPerHundredRupees: 10, paisePerPointRedemption: 25, minRedeemPoints: 50, maxRedeemPercentage: 30 }), 'rules'));
  if (p.points_per_hundred_rupees !== 10 || p.paise_per_point_redemption !== 25) throw new Error(JSON.stringify(p));
});
await step('gift card: secure code, listed, value checked', async () => {
  const g = data(ok(await call('POST', '/api/crm/gift-cards', { initialBalancePaise: 100000, partyId: party?.partyId }), 'gift card'));
  if (!/^GC-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(g.code)) throw new Error(`code ${g.code}`);
  const list = data(ok(await call('GET', '/api/crm/gift-cards'), 'list'));
  if (!list.some((x) => x.code === g.code && x.party_name)) throw new Error('not listed');
  const bad = await call('POST', '/api/crm/gift-cards', { initialBalancePaise: 0 });
  if (bad.status !== 400) throw new Error(`zero value gave ${bad.status}`);
});

for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.ok ? '' : `\n      ${r.error}`}`);
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
