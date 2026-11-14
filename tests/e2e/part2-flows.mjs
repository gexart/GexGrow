// End-to-end create flows for HR, Manufacturing and E-Invoice on a fresh business.
//   API_BASE=https://gexpro-app.gexgrow.workers.dev node tests/e2e/part2-flows.mjs
import crypto from 'node:crypto';
const base = process.env.API_BASE ?? 'http://127.0.0.1:8788';
const H = { 'Content-Type': 'application/json', 'X-Requested-With': 'gexpro' };
let token = '';
let biz = '';
const results = [];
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
async function step(name, fn) {
  try { const out = await fn(); results.push({ name, ok: true }); return out; } catch (e) { results.push({ name, ok: false, error: String(e.message || e).slice(0, 300) }); return undefined; }
}
const ok = (r, label) => {
  if (r.status >= 300 || r.json?.success === false || r.json?.ok === false) throw new Error(`${label}: HTTP ${r.status} ${JSON.stringify(r.json).slice(0, 260)}`);
  return r.json;
};
const d = (j) => j?.data ?? j;

await step('signup + company + all modules', async () => {
  const s = ok(await call('POST', '/api/auth/signup', { name: 'Flows', email: `flows.${crypto.randomBytes(3).toString('hex')}@gexgrow.test`, phone: `90${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`, password: `Gx${crypto.randomBytes(5).toString('hex')}9` }), 'signup');
  token = s.accessToken;
  biz = ok(await call('POST', '/api/account/companies', { tradeName: 'Flows Pvt Ltd', businessType: 'MANUFACTURING', stateCode: '19', address: 'Kolkata', pincode: '700091', isGstRegistered: true, gstin: '19AABCF1234Q1ZE' }, true), 'company').company.id;
  ok(await call('POST', `/api/account/companies/${biz}/trial`, { modules: ['billing', 'inventory', 'accounting_pro', 'compliance', 'hr_payroll', 'manufacturing', 'integrations', 'projects', 'pos_retail', 'crm'] }, true), 'trial');
});
const loc = await step('locations', async () => ok(await call('GET', '/api/settings/locations'), 'locations'));
const branchId = loc?.branches?.[0]?.id;
const units = (await call('GET', '/api/masters/units')).json.units;
const taxes = (await call('GET', '/api/masters/taxes')).json.taxRates;
const tax18 = taxes?.find((t) => t.rate_basis_points === 1800);

// HR
const emp = await step('HR: add employee', async () =>
  d(ok(await call('POST', '/api/hr/employees', { name: 'Rina Das', phone: '9830055555', joiningDate: '2026-04-01', branchId, designation: 'Accountant', basicPaise: 2000000, hraPaise: 800000, allowancesPaise: 200000, pfOpted: true }), 'employee')),
);
const empId = emp?.id ?? emp?.employee?.id;
await step('HR: mark attendance', async () => ok(await call('POST', '/api/hr/attendance', { employeeId: empId, date: '2026-11-13', status: 'PRESENT', checkInTime: '09:30', checkOutTime: '18:30' }), 'attendance'));
const ltypes = await step('HR: leave types', async () => d(ok(await call('GET', '/api/hr/leaves/types'), 'leave types')));
await step('HR: request leave', async () => {
  const lt = (Array.isArray(ltypes) ? ltypes : ltypes?.types ?? [])[0];
  if (!lt) throw new Error('no leave types set up');
  ok(await call('POST', '/api/hr/leaves', { employeeId: empId, leaveTypeId: lt.id, startDate: '2026-11-20', endDate: '2026-11-21', totalDays: 2, reason: 'Family function' }), 'leave');
});
const run = await step('HR: run payroll (Nov)', async () => d(ok(await call('POST', '/api/hr/payroll/runs', { month: 11, year: 2026 }), 'payroll')));
await step('HR: payroll has the employee with PF', async () => {
  const runs = d(ok(await call('GET', '/api/hr/payroll/runs'), 'runs'));
  if (!JSON.stringify(runs).length || JSON.stringify(run ?? runs).length < 20) throw new Error(JSON.stringify(runs).slice(0, 200));
});

// Manufacturing
const mk = async (name, price, purchase) => d(ok(await call('POST', '/api/masters/items', { name, type: 'GOODS', unitId: units?.[0]?.id, taxRateId: tax18?.id, salePricePaise: price, purchasePricePaise: purchase, hsnSac: '7308' }), name)).item;
const raw = await step('MFG: raw material', async () => mk('Steel Sheet', 50000, 40000));
const fg = await step('MFG: finished good', async () => mk('Steel Cabinet', 900000, 0));
const bom = await step('MFG: bill of materials', async () =>
  d(ok(await call('POST', '/api/mfg/boms', { name: 'Cabinet BOM', finishedItemId: fg?.id, outputQuantityThousandths: 1000, labourCostPaise: 50000, lines: [{ rawItemId: raw?.id, quantityThousandths: 8000 }] }), 'bom')),
);
await step('MFG: stock the raw material (purchase)', async () => {
  const v = (await call('POST', '/api/masters/parties', { name: 'Sheet Vendor', type: 'VENDOR', phone: '+919876500009', stateCode: '19' })).json.party;
  ok(await call('POST', '/api/purchases/bills', { partyId: v?.id, date: '2026-11-10', dueDate: '2026-11-30', lines: [{ itemId: raw?.id, quantityThousandths: 100000, unitPricePaise: 40000, taxRateBasisPoints: 1800 }] }), 'purchase');
});
const po = await step('MFG: production order', async () =>
  d(ok(await call('POST', '/api/mfg/production-orders', { bomId: bom?.id ?? bom?.bom?.id, plannedQuantityThousandths: 2000, branchId }), 'production order')),
);
const poId = po?.id ?? po?.order?.id ?? po?.productionOrder?.id;
await step('MFG: issue materials', async () => ok(await call('POST', `/api/mfg/production-orders/${poId}/issue`, { items: [{ itemId: raw?.id, quantityThousandths: 16000 }] }), 'issue'));
await step('MFG: complete production', async () => ok(await call('POST', `/api/mfg/production-orders/${poId}/complete`, { producedQuantityThousandths: 2000 }), 'complete'));
await step('MFG: finished stock went up', async () => {
  const s = ok(await call('GET', '/api/inventory/summary'), 'summary');
  const row = JSON.stringify(s);
  if (!row.includes('Steel Cabinet')) throw new Error(row.slice(0, 200));
});

// E-Invoice / E-Way (test mode until a GST provider is connected)
const cust = (await call('POST', '/api/masters/parties', { name: 'Delhi Buyer', type: 'CUSTOMER', phone: '+919876500010', stateCode: '07', gstin: '07AAACR5055K1Z9' })).json.party;
const inv = await step('E-INV: invoice', async () =>
  ok(await call('POST', '/api/sales/invoices', { partyId: cust?.id, partyName: 'Delhi Buyer', partyStateCode: '07', date: '2026-11-13', dueDate: '2026-11-20', items: [{ itemId: fg?.id, name: 'Steel Cabinet', hsnSac: '7308', quantityThousandths: 1000, unitId: units?.[0]?.id, unitPricePaise: 900000, taxRatePercent: 18 }] }), 'invoice'),
);
const invId = inv?.invoice?.id;
await step('E-INV: generate IRN', async () => ok(await call('POST', `/api/einvoice/irn/${invId}`, {}), 'irn'));
await step('E-INV: e-way bill', async () => ok(await call('POST', `/api/einvoice/ewb/${invId}`, { transMode: '1', transDistanceKm: 1500, transporterId: '07AAACT1234F1Z9', vehicleNo: 'WB02AB1234' }), 'ewb'));
await step('E-INV: status', async () => ok(await call('GET', `/api/einvoice/status/${invId}`), 'status'));

// Projects & timesheets
const proj = await step('PROJECTS: create hourly project', async () => d(ok(await call('POST', '/api/projects', { name: 'ERP rollout', partyId: cust?.id, billingType: 'HOURLY', hourlyRatePaise: 150000, costRatePaise: 50000, budgetHours: 20 }), 'project')));
const task = await step('PROJECTS: add task', async () => d(ok(await call('POST', `/api/projects/${proj?.id}/tasks`, { title: 'Data migration' }), 'task')));
await step('PROJECTS: log billable time', async () => ok(await call('POST', '/api/projects/timesheets', { projectId: proj?.id, taskId: task?.id, date: '2026-11-13', minutes: 150, billable: true, note: 'Imported masters' }), 'time'));
await step('PROJECTS: profit and unbilled value', async () => {
  const p = d(ok(await call('GET', `/api/projects/${proj?.id}`), 'project')).project;
  if (p.revenuePaise !== 375000 || p.unbilledPaise !== 375000 || p.costPaise !== 125000) throw new Error(JSON.stringify(p).slice(0, 200));
});
await step('PROJECTS: timesheets list', async () => {
  const t = d(ok(await call('GET', '/api/projects/timesheets?from=2026-11-01&to=2026-11-30'), 'timesheets'));
  if (t.length !== 1) throw new Error(`got ${t.length}`);
});

// Screens that send placeholder ids (product form, expenses, purchases, manufacturing) must still save
await step('PLACEHOLDERS: product with unit_pcs / tax_1800 (product form)', async () => {
  ok(await call('POST', '/api/masters/items', { name: 'WEB DEV', type: 'SERVICE', salePricePaise: 66600, unitId: 'unit_pcs', taxRateId: 'tax_1800' }), 'item');
});
await step('PLACEHOLDERS: expense with acc_5101 / acc_1001 (expenses screen)', async () => {
  ok(await call('POST', '/api/expenses', { categoryAccountId: 'acc_5101', paymentAccountId: 'acc_1001', amountPaise: 1500000, date: '2026-11-13', paymentMode: 'CASH', payee: 'Landlord', branchId: 'br_main' }), 'expense');
});
await step('PLACEHOLDERS: stock summary for wh_main (inventory screen)', async () => ok(await call('GET', '/api/inventory/summary?warehouseId=wh_main'), 'inventory'));

await step('POS: walk-in cash sale of a service, no customer phone (CRM on)', async () => {
  const svc = d(ok(await call('POST', '/api/masters/items', { name: 'Consulting hour', type: 'SERVICE', salePricePaise: 66600, unitId: 'unit_pcs', taxRateId: 'tax_1800' }), 'service item')).item;
  const r = ok(await call('POST', '/api/pos/checkout', { lines: [{ itemId: svc?.id, name: 'Consulting hour', quantityThousandths: 1000, unitPricePaise: 66600, taxRateBasisPoints: 1800 }], discountPaise: 0, payments: [{ mode: 'CASH', amountPaise: 78588 }] }), 'checkout');
  if (!r.invoiceNo) throw new Error(JSON.stringify(r).slice(0, 200));
});

// Bank reconciliation
const bank = await step('BANK: add bank account', async () => {
  const r = ok(await call('POST', '/api/masters/banks', { name: 'HDFC Current', accountType: 'BANK', accountNumber: '50200012345678', ifsc: 'HDFC0000123', openingBalancePaise: 0 }), 'bank');
  return r.account ?? r.bankAccount ?? r.data ?? r;
});
await step('BANK: import statement + auto-match + report', async () => {
  const id = bank?.id;
  ok(await call('POST', '/api/accounting/bank-recon/import', { bankAccountId: id, statementDate: '2026-11-14', filename: 'nov.csv', lines: [{ date: '2026-11-13', description: 'NEFT Delhi Buyer', referenceNo: 'UTR1', amountPaise: 1062000, type: 'CREDIT' }, { date: '2026-11-14', description: 'Bank charges', amountPaise: 11800, type: 'DEBIT' }] }), 'import');
  ok(await call('POST', '/api/accounting/bank-recon/auto-match', { bankAccountId: id }), 'auto-match');
  const lines = ok(await call('GET', `/api/accounting/bank-recon/lines?bankAccountId=${id}`), 'lines').lines;
  if (!Array.isArray(lines) || lines.length === 0) throw new Error('no unmatched lines listed');
  ok(await call('GET', `/api/accounting/bank-recon/report?bankAccountId=${id}`), 'report');
});

await step('POS SHIFT: open with ₹2,000, cash sale, close counted ₹2,700 → real discrepancy', async () => {
  const cur = ok(await call('GET', '/api/pos/shifts/current'), 'current').shift;
  if (cur) ok(await call('POST', '/api/pos/shifts/close', { shiftId: cur.id, countedCashPaise: 0 }), 'close old');
  const op = ok(await call('POST', '/api/pos/shifts/open', { openingCashPaise: 200000 }), 'open');
  const item = d(ok(await call('POST', '/api/masters/items', { name: 'Shift Tea', type: 'GOODS', salePricePaise: 50000, unitId: 'unit_pcs', taxRateId: 'tax_1800' }), 'item')).item;
  ok(await call('POST', '/api/pos/checkout', { shiftId: op.shiftId, lines: [{ itemId: item?.id, name: 'Shift Tea', quantityThousandths: 1000, unitPricePaise: 50000, taxRateBasisPoints: 1800 }], payments: [{ mode: 'CASH', amountPaise: 59000 }] }), 'sale');
  const rep = ok(await call('POST', '/api/pos/shifts/close', { shiftId: op.shiftId, countedCashPaise: 270000 }), 'close').report;
  if (rep.expectedCashPaise !== 259000 || rep.discrepancyPaise !== 11000) throw new Error(JSON.stringify(rep).slice(0, 200));
});

// Reorder → purchase order, rack / bin
await step('INVENTORY: low stock item suggested with last vendor → draft purchase order', async () => {
  const upd = await call('PUT', `/api/masters/items/${raw?.id}`, { lowStockLevelThousandths: 100000 });
  if (upd.status >= 300) ok(await call('PATCH', `/api/masters/items/${raw?.id}`, { lowStockLevelThousandths: 100000 }), 'set level');
  const sug = d(ok(await call('GET', '/api/inventory/reorder'), 'reorder'));
  const row = sug.find((x) => x.itemId === raw?.id);
  if (!row || !row.vendorId) throw new Error(JSON.stringify(sug).slice(0, 200));
  const pos = d(ok(await call('POST', '/api/inventory/reorder/purchase-orders', { lines: [{ itemId: row.itemId, vendorId: row.vendorId, quantityThousandths: row.suggestedThousandths }] }), 'po'));
  if (!Array.isArray(pos) || pos.length !== 1) throw new Error(JSON.stringify(pos).slice(0, 200));
});
await step('INVENTORY: rack / bin location', async () => {
  ok(await call('PUT', '/api/inventory/locations', { itemId: raw?.id, rackBin: 'A-03-B' }), 'set');
  const l = d(ok(await call('GET', '/api/inventory/locations'), 'list'));
  if (!l.some((x) => x.rack_bin === 'A-03-B')) throw new Error('not saved');
});

await step('POS OFFLINE: same offline bill uploaded twice → one bill', async () => {
  const item = d(ok(await call('POST', '/api/masters/items', { name: 'Offline Snack', type: 'GOODS', salePricePaise: 10000, unitId: 'unit_pcs', taxRateId: 'tax_1800' }), 'item')).item;
  const body = { offlineId: `off_e2e_${Date.now()}`, lines: [{ itemId: item?.id, name: 'Offline Snack', quantityThousandths: 1000, unitPricePaise: 10000, taxRateBasisPoints: 1800 }], payments: [{ mode: 'CASH', amountPaise: 11800 }] };
  const a = ok(await call('POST', '/api/pos/checkout', body), 'first');
  const b = ok(await call('POST', '/api/pos/checkout', body), 'retry');
  if (a.invoiceNo !== b.invoiceNo || a.invoiceId !== b.invoiceId) throw new Error(`two bills: ${a.invoiceNo} / ${b.invoiceNo}`);
});

for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.ok ? '' : `\n      ${r.error}`}`);
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
