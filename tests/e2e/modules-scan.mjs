// Scan: every read endpoint of the Part 2 modules on a fresh business. Prints anything that is not 2xx/4xx-by-design.
//   API_BASE=https://gexpro-app.gexgrow.workers.dev node tests/e2e/modules-scan.mjs
import crypto from 'node:crypto';
const base = process.env.API_BASE ?? 'http://127.0.0.1:8788';
const H = { 'Content-Type': 'application/json', 'X-Requested-With': 'gexpro' };
let token = '';
let biz = '';
async function call(method, path, body, noBiz = false) {
  const headers = { ...H };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (biz && !noBiz) headers['X-Business-Id'] = biz;
  const r = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 200) }; }
  return { status: r.status, json };
}
const s = await call('POST', '/api/auth/signup', { name: 'Scan', email: `scan.${crypto.randomBytes(3).toString('hex')}@gexgrow.test`, phone: `91${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`, password: `Gx${crypto.randomBytes(5).toString('hex')}9` });
token = s.json.accessToken;
const c = await call('POST', '/api/account/companies', { tradeName: 'Scan Traders', businessType: 'MANUFACTURING', stateCode: '19', address: 'Kolkata', pincode: '700091' }, true);
biz = c.json.company.id;
await call('POST', `/api/account/companies/${biz}/trial`, { modules: ['billing', 'inventory', 'accounting_pro', 'compliance', 'projects', 'hr_payroll', 'manufacturing', 'multi_branch', 'integrations', 'crm', 'pos_retail', 'restaurant'] }, true);
// Some data so GST / stock / reports run over real rows
const units = (await call('GET', '/api/masters/units')).json;
const taxes = (await call('GET', '/api/masters/taxes')).json;
const unit = (units.units ?? units.data ?? units)[0];
const tax18 = (taxes.taxRates ?? []).find((t) => t.rateBasisPoints === 1800 || t.rate_basis_points === 1800);
const cust = (await call('POST', '/api/masters/parties', { name: 'Kolkata Buyer', type: 'CUSTOMER', phone: '+919876500003', stateCode: '19', gstin: '19AAACK1234A1Z5' })).json.party;
const vend = (await call('POST', '/api/masters/parties', { name: 'Steel Vendor', type: 'VENDOR', phone: '+919876500004', stateCode: '19' })).json.party;
const item = (await call('POST', '/api/masters/items', { name: 'Steel Rod', type: 'GOODS', unitId: unit?.id, taxRateId: tax18?.id, salePricePaise: 100000, purchasePricePaise: 70000, hsnSac: '7214' })).json.item;
const pb = await call('POST', '/api/purchases/bills', { partyId: vend?.id, date: '2026-11-10', dueDate: '2026-11-30', lines: [{ itemId: item?.id, quantityThousandths: 10000, unitPricePaise: 70000, taxRateBasisPoints: 1800 }] });
if (pb.status >= 300) console.log('purchase bill', pb.status, JSON.stringify(pb.json).slice(0, 200));
const iv = await call('POST', '/api/sales/invoices', { partyId: cust?.id, partyName: 'Kolkata Buyer', partyStateCode: '19', date: '2026-11-13', dueDate: '2026-11-20', items: [{ itemId: item?.id, name: 'Steel Rod', hsnSac: '7214', quantityThousandths: 2000, unitId: item?.unitId, unitPricePaise: 100000, taxRatePercent: 18 }] });
if (iv.status >= 300) console.log('invoice', iv.status, JSON.stringify(iv.json).slice(0, 200));
const from = '2026-04-01';
const to = '2027-03-31';
const paths = [
  '/api/inventory/summary', '/api/inventory/low-stock', '/api/inventory/batches',
  '/api/accounting/accounts', '/api/accounting/trial-balance', '/api/accounting/period-lock', '/api/accounting/cheques', `/api/accounting/tds/report?from=${from}&to=${to}`,
  '/api/accounting/gst/gstr-1?month=2026-11', '/api/accounting/gst/gstr-3b?month=2026-11', `/api/accounting/tally-xml?from=${from}&to=${to}`,
  '/api/accounting/cost-centres', '/api/accounting/fixed-assets', '/api/accounting/inventory-valuation', '/api/accounting/bank-recon/report',
  `/api/reports/profit-loss?from=${from}&to=${to}`, `/api/reports/balance-sheet?asOf=${to}`, `/api/reports/gstr1?from=${from}&to=${to}`, '/api/reports/aging',
  '/api/expenses', '/api/expenses/summary',
  '/api/hr/employees', '/api/hr/attendance', '/api/hr/leaves/types', '/api/hr/payroll/runs',
  '/api/mfg/boms', '/api/mfg/production-orders', '/api/mfg/job-work', '/api/mfg/mrp-lite', '/api/mfg/food-costing', '/api/mfg/menu-engineering',
  '/api/projects', '/api/projects/timesheets',
  '/api/masters/parties', '/api/masters/items', '/api/masters/taxes', '/api/masters/units',
  '/api/notifications',
];
const bad = [];
for (const p of paths) {
  const r = await call('GET', p);
  const tag = r.status >= 500 ? 'CRASH' : r.status === 404 ? 'MISSING' : r.status >= 400 ? `HTTP ${r.status}` : 'ok';
  if (tag !== 'ok') bad.push(`${tag.padEnd(9)} ${p}  ${JSON.stringify(r.json).slice(0, 140)}`);
}
console.log(bad.length ? bad.join('\n') : 'all ok');
console.log(`\n${paths.length - bad.length}/${paths.length} ok`);
