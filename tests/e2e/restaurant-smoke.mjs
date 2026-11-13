// Run against the local dev server:  pnpm --filter @gexpro/api dev   then   node tests/e2e/restaurant-smoke.mjs
// End-to-end Restaurant run on the LOCAL dev server (real D1 + Durable Object SQLite), on a fresh account.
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

await step('signup + restaurant company + trial', async () => {
  const s = ok(await call('POST', '/api/auth/signup', { name: 'Cafe Owner', email: `cafe.${crypto.randomBytes(3).toString('hex')}@gexgrow.test`, phone: `97${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`, password: `Gx${crypto.randomBytes(5).toString('hex')}9` }), 'signup');
  token = s.accessToken;
  const c = ok(await call('POST', '/api/account/companies', { tradeName: 'E2E Cafe', businessType: 'RESTAURANT', stateCode: '19', address: 'Park Street, Kolkata', pincode: '700016' }, { noBiz: true }), 'company');
  biz = c.company.id;
  ok(await call('POST', `/api/account/companies/${biz}/trial`, { modules: ['restaurant', 'online_orders', 'inventory'] }, { noBiz: true }), 'trial');
});
const tables = await step('first open creates Main Hall with 10 tables', async () => {
  const j = ok(await call('GET', '/api/restaurant/tables'), 'tables');
  const all = j.floors.flatMap((f) => f.tables);
  if (all.length !== 10) throw new Error(`tables ${all.length}`);
  return all;
});
const cat = await step('create menu category', async () => ok(await call('POST', '/api/restaurant/categories', { name: 'Main Course' }), 'category'));
const dish = await step('create dish (product created automatically)', async () =>
  ok(await call('POST', '/api/restaurant/menu-items', { categoryId: cat?.id, name: 'Paneer Butter Masala', pricePaise: 28000, isVeg: true, station: 'Kitchen', taxRateBasisPoints: 500 }), 'menu item'),
);
await step('menu lists the dish', async () => {
  const j = ok(await call('GET', '/api/restaurant/menu'), 'menu');
  const items = (j.categories ?? []).flatMap((c) => c.items ?? []);
  if (!items.some((i) => i.name === 'Paneer Butter Masala')) throw new Error('dish not on menu');
});
const order = await step('open order on T1', async () => ok(await call('POST', '/api/restaurant/orders/open', { tableId: tables?.[0]?.id, orderType: 'DINE_IN', guestCount: 2 }), 'open'));
const orderId = order?.id ?? order?.orderId ?? order?.order?.id;
await step('send KOT', async () =>
  ok(await call('POST', '/api/restaurant/kot/send', { orderId, tableId: tables?.[0]?.id, items: [{ menuItemId: dish?.id, name: 'Paneer Butter Masala', quantityThousandths: 2000, unitPricePaise: 28000, station: 'Kitchen' }] }), 'kot'),
);
await step('kitchen display shows the KOT', async () => {
  const j = ok(await call('GET', '/api/restaurant/kds'), 'kds');
  const list = j.kots ?? j.tickets ?? j.data ?? j;
  if (!JSON.stringify(list).includes('Paneer')) throw new Error('KOT not on KDS');
});
await step('print bill', async () => ok(await call('POST', `/api/restaurant/orders/${orderId}/print-bill`, {}), 'print bill'));
await step('settle bill', async () => {
  const j = ok(await call('POST', `/api/restaurant/orders/${orderId}/settle`, { payments: [{ mode: 'UPI', amountPaise: 61740 }] }), 'settle');
  if (!j.billNo && !j.data?.billNo) throw new Error(`no bill number: ${JSON.stringify(j).slice(0, 200)}`);
});
await step('table is vacant again', async () => {
  const j = ok(await call('GET', '/api/restaurant/tables'), 'tables');
  const t1 = j.floors.flatMap((f) => f.tables).find((t) => t.id === tables?.[0]?.id);
  if (t1?.status !== 'VACANT') throw new Error(`T1 is ${t1?.status}`);
});
await step('day close shows the sale', async () => {
  const j = ok(await call('GET', '/api/restaurant/reports/day-close'), 'day close');
  if (!(j.totalSalesPaise > 0)) throw new Error(`day close ${JSON.stringify(j).slice(0, 200)}`);
});
await step('books balance', async () => {
  const j = ok(await call('GET', '/api/accounting/trial-balance'), 'tb');
  const diff = j.differencePaise ?? j.trialBalance?.differencePaise ?? j.data?.differencePaise;
  if (diff !== undefined && diff !== 0) throw new Error(`difference ${diff}`);
});
const qr = await step('table QR session', async () => {
  const loc = ok(await call('GET', '/api/settings/locations'), 'locations');
  return ok(await call('POST', '/api/online-orders/table-qr', { branchId: loc.branches[0].id, tableId: tables?.[1]?.id }), 'qr').data;
});
await step('guest orders from the table QR (creates a KOT)', async () =>
  ok(await call('POST', '/api/online-orders/table-qr/order', { sessionToken: qr?.sessionToken ?? qr?.token, items: [{ id: dish?.id, name: 'Paneer Butter Masala', quantity: 1, ratePaise: 28000 }] }), 'qr order'),
);
await step('online orders list', async () => ok(await call('GET', '/api/online-orders/orders'), 'online orders'));
await step('Swiggy/Zomato screen works without a branch id (real branch picked)', async () => {
  ok(await call('GET', '/api/online-orders/config'), 'config');
  ok(await call('GET', '/api/online-orders/menu-mappings'), 'mappings');
  ok(await call('GET', '/api/online-orders/reconciliation'), 'recon');
  ok(await call('POST', '/api/online-orders/menu-mappings', { itemId: dish?.id, platform: 'SWIGGY', pricePaise: 32000, isAvailable: true }), 'price override');
  ok(await call('POST', '/api/online-orders/table-qr', { tableId: tables?.[2]?.id }), 'table qr without branch');
});
await step('a stale/fake branch id falls back to the real branch', async () => {
  const loc = ok(await call('GET', '/api/settings/locations'), 'locations');
  const j = ok(await call('POST', '/api/online-orders/menu-mappings', { branchId: 'branch_main', itemId: dish?.id, platform: 'SWIGGY', pricePaise: 33000 }), 'mapping');
  if (j.data.branchId !== loc.branches[0].id) throw new Error(`saved under ${j.data.branchId}`);
  const list = ok(await call('GET', '/api/online-orders/menu-mappings?platform=SWIGGY'), 'list');
  if (list.data.length !== 1 || list.data[0].price_paise !== 33000) throw new Error(`expected one updated price, got ${JSON.stringify(list.data).slice(0, 200)}`);
});
await step('kitchen: item ready + KOT served is saved and leaves the screen', async () => {
  const kds = ok(await call('GET', '/api/restaurant/kds'), 'kds');
  const kot = kds.orders[0];
  if (!kot) throw new Error('no KOT on screen');
  ok(await call('POST', '/api/restaurant/kot/item-status', { kotItemId: kot.items[0].id, status: 'READY' }), 'item ready');
  ok(await call('POST', '/api/restaurant/kot/status', { kotId: kot.id, status: 'SERVED' }), 'served');
  const after = ok(await call('GET', '/api/restaurant/kds'), 'kds again');
  if (after.orders.some((o) => o.id === kot.id)) throw new Error('served KOT still on screen');
  const bad = await call('POST', '/api/restaurant/kot/status', { kotId: kot.id, status: 'BOGUS' });
  if (bad.status !== 400) throw new Error(`bad status gave ${bad.status}`);
});

for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.ok ? '' : `\n      ${r.error}`}`);
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
