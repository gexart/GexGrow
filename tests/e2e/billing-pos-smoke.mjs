// Run against the local dev server:  pnpm --filter @gexpro/api dev   then   node tests/e2e/billing-pos-smoke.mjs
// End-to-end Billing smoke test against the LOCAL dev server (real D1 + Durable Object SQLite).
// Creates its own fresh account so it never touches the owner's demo account.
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
const expectOk = (r, label) => {
  if (r.status >= 300) throw new Error(`${label}: HTTP ${r.status} ${JSON.stringify(r.json).slice(0, 300)}`);
  return r.json;
};

const email = `e2e.${crypto.randomBytes(3).toString('hex')}@gexgrow.test`;
const phone = `98${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;

await step('signup', async () => {
  const j = expectOk(await call('POST', '/api/auth/signup', { name: 'E2E Owner', email, phone, password: `Gx${crypto.randomBytes(5).toString('hex')}9` }), 'signup');
  token = j.accessToken;
});
await step('create company + trial', async () => {
  const c = expectOk(await call('POST', '/api/account/companies', { tradeName: 'E2E Traders', businessType: 'RETAIL', stateCode: '19', address: 'Kolkata', pincode: '700001', phone }, { noBiz: true }), 'company');
  biz = c.company.id;
  expectOk(await call('POST', `/api/account/companies/${biz}/trial`, { modules: ['inventory', 'pos_retail', 'restaurant', 'accounting_pro', 'crm'] }, { noBiz: true }), 'trial');
});
const branches = await step('list branches', async () => expectOk(await call('GET', '/api/settings/locations'), 'branches').branches);
const branchId = branches?.[0]?.id;
const taxes = await step('list taxes', async () => expectOk(await call('GET', '/api/masters/taxes'), 'taxes').taxRates);
const units = await step('list units', async () => expectOk(await call('GET', '/api/masters/units'), 'units').units);
const tax18 = taxes?.find((t) => t.rate_basis_points === 1800);
const unit = units?.[0];

const customer = await step('create customer (Maharashtra, inter-state)', async () =>
  expectOk(await call('POST', '/api/masters/parties', { name: 'Mumbai Buyer', type: 'CUSTOMER', phone: '+919876500002', stateCode: '27', billingAddress: 'Andheri, Mumbai' }), 'party').party,
);
const localCustomer = await step('create customer (West Bengal)', async () =>
  expectOk(await call('POST', '/api/masters/parties', { name: 'Kolkata Buyer', type: 'CUSTOMER', phone: '+919876500003', stateCode: '19' }), 'party').party,
);
const item = await step('create product', async () =>
  expectOk(await call('POST', '/api/masters/items', { name: 'Steel Rod', type: 'GOODS', unitId: unit?.id, taxRateId: tax18?.id, salePricePaise: 100000, purchasePricePaise: 70000, hsnSac: '7214' }), 'item').item,
);
const line = (q = 2) => ({ itemId: item?.id, name: 'Steel Rod', hsnSac: '7214', quantityThousandths: q * 1000, unitId: item?.unitId, unitPricePaise: 100000, taxRatePercent: 18 });

const inv = await step('create invoice (IGST, partly paid)', async () =>
  expectOk(
    await call('POST', '/api/sales/invoices', {
      branchId, partyId: customer?.id, partyName: 'Mumbai Buyer', partyStateCode: '27', date: '2026-11-13', dueDate: '2026-11-20',
      paymentMode: 'UPI', paidAmountPaise: 100000, items: [line(2)], shippingAddress: 'Godown 4, Bhiwandi', signatoryName: 'E2E Owner',
    }),
    'invoice',
  ).invoice,
);
await step('invoice has IGST total 2360.00 and balance 1360.00', async () => {
  const j = expectOk(await call('GET', `/api/sales/invoices/${inv.id}`), 'get invoice').invoice;
  if (j.total_paise !== 236000) throw new Error(`total ${j.total_paise}`);
  if (j.balance_amount_paise !== 136000) throw new Error(`balance ${j.balance_amount_paise}`);
  if (!j.seller?.name) throw new Error('no seller on invoice');
  if (j.shipping_address !== 'Godown 4, Bhiwandi') throw new Error('shipping missing');
});
await step('record payment on invoice', async () =>
  expectOk(await call('POST', `/api/sales/invoices/${inv.id}/payments`, { amountPaise: 36000, paymentMode: 'CASH', branchId, date: '2026-11-13' }), 'payment'),
);
await step('credit note on invoice', async () =>
  expectOk(await call('POST', `/api/sales/invoices/${inv.id}/credit-note`, { branchId, date: '2026-11-13', reason: 'Damaged rod', totalAmountPaise: 10000 }), 'credit note'),
);
await step('invoice list with counts + period', async () => {
  const j = expectOk(await call('GET', '/api/sales/invoices?startDate=2026-11-01&endDate=2026-11-30'), 'list');
  if (!j.counts || j.counts.ALL < 1) throw new Error(`counts ${JSON.stringify(j.counts)}`);
});
await step('payments received list', async () => {
  const j = expectOk(await call('GET', '/api/payments?type=IN'), 'payments');
  if (j.totalPaise < 136000) throw new Error(`payments total ${j.totalPaise}`);
});
const qt = await step('create quotation (CGST+SGST)', async () =>
  expectOk(
    await call('POST', '/api/documents', {
      docType: 'QUOTATION', branchId, partyId: localCustomer?.id, date: '2026-11-13', validUntil: '2026-11-28',
      lines: [{ itemId: item?.id, name: 'Steel Rod', hsnSac: '7214', unitId: item?.unitId, quantityThousandths: 5000, unitPricePaise: 100000, taxRateBasisPoints: 1800 }],
    }),
    'quotation',
  ).document,
);
const so = await step('quotation -> sales order', async () => expectOk(await call('POST', `/api/documents/${qt.id}/convert`, { target: 'SALES_ORDER' }), 'convert').result);
await step('sales order -> invoice', async () => expectOk(await call('POST', `/api/documents/${so.id}/convert`, { target: 'INVOICE' }), 'convert'));
const vendor = await step('create vendor', async () =>
  expectOk(await call('POST', '/api/masters/parties', { name: 'Steel Supplier', type: 'VENDOR', phone: '+919876500004', stateCode: '19' }), 'vendor').party,
);
const po = await step('purchase order', async () =>
  expectOk(
    await call('POST', '/api/documents', {
      docType: 'PURCHASE_ORDER', branchId, partyId: vendor?.id, date: '2026-11-13',
      lines: [{ itemId: item?.id, name: 'Steel Rod', unitId: item?.unitId, quantityThousandths: 10000, unitPricePaise: 70000, taxRateBasisPoints: 1800 }],
    }),
    'po',
  ).document,
);
await step('purchase order -> purchase bill', async () => expectOk(await call('POST', `/api/documents/${po.id}/convert`, { target: 'PURCHASE_BILL' }), 'po->bill'));
await step('purchase bills list', async () => expectOk(await call('GET', '/api/purchases/bills'), 'bills'));
await step('expense', async () => {
  const acc = expectOk(await call('GET', '/api/accounting/accounts'), 'accounts');
  const list = acc.accounts ?? acc.data ?? [];
  const rent = list.find((a) => a.type === 'EXPENSE');
  const cash = list.find((a) => a.code === '1001');
  if (!rent || !cash) throw new Error('no expense / cash account');
  return expectOk(await call('POST', '/api/expenses', { branchId, categoryAccountId: rent.id, paymentAccountId: cash.id, amountPaise: 500000, date: '2026-11-13', description: 'Shop rent' }), 'expense');
});
await step('numbering settings', async () => expectOk(await call('GET', '/api/settings/numbering'), 'numbering'));
await step('save billing settings (preferences + template)', async () =>
  expectOk(await call('PUT', '/api/settings/billing', { preferences: { defaultCreditDays: 30 }, template: { id: 'modern-navy' } }), 'billing settings'),
);
await step('company profile save', async () =>
  expectOk(
    await call('PUT', `/api/account/companies/${biz}/profile`, { tradeName: 'E2E Mart', legalName: 'E2E Traders', businessType: 'RETAIL', stateCode: '19', address: 'New Town', pincode: '700156', phone }, { noBiz: true }),
    'profile',
  ),
);
await step('support ticket', async () =>
  expectOk(await call('POST', `/api/account/companies/${biz}/support`, { subject: 'E2E test ticket', message: 'Automated end-to-end check, please ignore.' }, { noBiz: true }), 'ticket'),
);
await step('reports: trial balance balances', async () => {
  const r = await call('GET', '/api/accounting/trial-balance');
  const j = expectOk(r, 'trial balance');
  const diff = j.differencePaise ?? j.trialBalance?.differencePaise ?? j.data?.differencePaise;
  if (diff !== undefined && diff !== 0) throw new Error(`trial balance difference ${diff}`);
});
await step('GSTR-1 report', async () => expectOk(await call('GET', '/api/reports/gstr1?period=2026-11'), 'gstr1'));
await step('P&L report', async () => expectOk(await call('GET', '/api/reports/profit-loss?startDate=2026-04-01&endDate=2027-03-31'), 'pnl'));

await step('POS: create offers', async () =>
  expectOk(await call('PUT', '/api/pos/offers', { offers: [
    { id: 'p10', name: '10% off', kind: 'PERCENT_BILL', percentBp: 1000 },
    { id: 'c100', name: 'Coupon 100', kind: 'FLAT_BILL', amountPaise: 10000, couponCode: 'SAVE100' },
  ] }), 'offers'),
);
await step('POS: quote shows best offer', async () => {
  const q = expectOk(await call('POST', '/api/pos/quote', { lines: [{ itemId: item.id, quantityThousandths: 3000, unitPricePaise: 100000 }], couponCode: 'SAVE100' }), 'quote');
  if (q.offer?.offerId !== 'p10') throw new Error(`expected 10% (₹300) to beat ₹100 coupon, got ${JSON.stringify(q.offer)}`);
});
await step('POS: checkout saves the sale with the offer', async () => {
  const r = expectOk(await call('POST', '/api/pos/checkout', {
    customerPhone: '9876500009', customerName: 'Counter Customer',
    lines: [{ itemId: item.id, name: 'Steel Rod', quantityThousandths: 3000, unitPricePaise: 100000, taxRateBasisPoints: 1800 }],
    payments: [{ mode: 'CASH', amountPaise: 270000 }],
  }), 'checkout');
  if (r.totalPaise !== 270000) throw new Error(`total ${r.totalPaise}`);
  if (!r.invoiceNo) throw new Error('no bill number');
});
await step('POS: bill history + summary', async () => {
  const b = expectOk(await call('GET', '/api/pos/bills'), 'bills');
  if (b.totalCount < 1) throw new Error('no POS bills');
  const s2 = expectOk(await call('GET', '/api/pos/summary'), 'summary').summary;
  if (s2.salesPaise !== 270000) throw new Error(`summary sales ${s2.salesPaise}`);
});
await step('books still balance after POS', async () => {
  const j = expectOk(await call('GET', '/api/accounting/trial-balance'), 'tb');
  const diff = j.differencePaise ?? j.trialBalance?.differencePaise ?? j.data?.differencePaise;
  if (diff !== undefined && diff !== 0) throw new Error(`difference ${diff}`);
});

for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.ok ? '' : `\n      ${r.error}`}`);
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
