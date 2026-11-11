import { describe, it, expect, beforeEach } from 'vitest';
import { HardwarePaymentService } from './services/hardware-payments';
import { hardwareRouter } from './routes/hardware';
import { createSeededBusinessSql } from './test-utils/business-db';

class MockHardwareSql {
  public invoices: any[] = [];
  public payments: any[] = [];

  constructor() {
    this.invoices.push({
      id: 'inv_hw_1',
      invoice_number: 'GX/26-27/0101',
      status: 'UNPAID',
      total_paise: 157500, // ₹1,575.00
      amount_paid_paise: 0,
      balance_due_paise: 157500,
    });
  }

  exec(query: string) {
    const q = query.trim();

    if (q.startsWith('UPDATE invoices')) {
      const match = q.match(/WHERE id = '([^']+)'/);
      if (match) {
        const inv = this.invoices.find((i) => i.id === match[1]);
        if (inv) {
          inv.status = 'PAID';
          inv.amount_paid_paise = inv.total_paise;
          inv.balance_due_paise = 0;
        }
      }
      return { next: () => ({ done: true, value: undefined }) };
    }

    if (q.startsWith('INSERT INTO payments')) {
      this.payments.push({ id: 'pmt_1', status: 'RECORDED' });
      return { next: () => ({ done: true, value: undefined }) };
    }

    return { next: () => ({ done: true, value: undefined }) };
  }
}

describe('Hardware & Payment Integrations (Phase 2 Step 10)', () => {
  let sql: MockHardwareSql;
  let service: HardwarePaymentService;

  beforeEach(() => {
    sql = new MockHardwareSql();
    service = new HardwarePaymentService(sql);
  });

  it('10.3: generates dynamic NPCI UPI QR string and image URL for invoice', () => {
    const res = service.generateDynamicUpiQr({
      invoiceId: 'inv_hw_1',
      invoiceNo: 'GX/26-27/0101',
      amountPaise: 157500,
      merchantVpa: 'gexpro.retail@icici',
      merchantName: 'Gexart Central Mart',
    });

    expect(res.qrId).toBeDefined();
    expect(res.amountPaise).toBe(157500);
    expect(res.upiPayloadString).toContain('upi://pay?');
    expect(res.upiPayloadString).toContain('pa=gexpro.retail@icici');
    expect(res.upiPayloadString).toContain('am=1575.00');
    expect(res.upiPayloadString).toContain('cu=INR');
    expect(res.qrImageUrl).toContain('api.qrserver.com');
  });

  it('10.3: records UPI payments against the invoice by the amount actually received', () => {
    const db = createSeededBusinessSql();
    const now = new Date().toISOString();
    const branch = db.raw.prepare('SELECT id FROM branches WHERE is_default = 1').get() as { id: string };
    const wh = db.raw.prepare('SELECT id FROM warehouses LIMIT 1').get() as { id: string };
    const series = db.raw.prepare("SELECT id FROM document_series WHERE doc_type = 'INVOICE'").get() as { id: string };
    db.raw.prepare(`INSERT INTO parties (id, type, name, phone, state_code, created_at, updated_at) VALUES ('pty_1', 'CUSTOMER', 'Asha', '9830000001', '19', ?, ?)`).run(now, now);
    db.raw
      .prepare(
        `INSERT INTO invoices (id, series_id, invoice_no, branch_id, warehouse_id, party_id, party_name, party_state_code, date, due_date,
           subtotal_paise, total_paise, paid_amount_paise, balance_amount_paise, status, created_by_id, created_at, updated_at)
         VALUES ('inv_hw_1', ?, 'GX/26-27/0101', ?, ?, 'pty_1', 'Asha', '19', '2026-11-11', '2026-11-11', 157500, 157500, 0, 157500, 'UNPAID', 'u', ?, ?)`,
      )
      .run(series.id, branch.id, wh.id, now, now);
    const svc = new HardwarePaymentService(db);

    const part = svc.handlePaymentWebhook({ invoiceId: 'inv_hw_1', amountPaise: 57500, paymentMode: 'UPI', referenceNo: 'RRN-1' });
    expect(part.newStatus).toBe('PARTIALLY_PAID');
    const full = svc.handlePaymentWebhook({ invoiceId: 'inv_hw_1', amountPaise: 100000, paymentMode: 'UPI', referenceNo: 'RRN-2' });
    expect(full.newStatus).toBe('PAID');

    const inv = db.raw.prepare("SELECT status, paid_amount_paise, balance_amount_paise FROM invoices WHERE id = 'inv_hw_1'").get();
    expect(inv).toEqual({ status: 'PAID', paid_amount_paise: 157500, balance_amount_paise: 0 });
    expect((db.raw.prepare('SELECT COUNT(*) AS n FROM payments').get() as { n: number }).n).toBe(2);
    expect(() => svc.handlePaymentWebhook({ invoiceId: "x' OR '1'='1", amountPaise: 1, paymentMode: 'UPI' })).toThrow(/not found/);
  });

  it('10.4: pushes transaction to EDC Card Terminal (Pine Labs / Razorpay POS)', async () => {
    const req = new Request('http://localhost/terminal/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transactionId: 'tx_pos_456',
        amountPaise: 250000,
        referenceNumber: 'BILL-456',
        paymentMode: 'AUTO',
      }),
    });

    const res = await hardwareRouter.fetch(req);
    expect(res.status).toBe(200);
    const body: any = await res.json();
    expect(body.ok).toBe(true);
    expect(body.data.status).toBe('APPROVED');
    expect(body.data.cardLast4).toBe('4242');
    expect(body.data.cardNetwork).toBe('RUPAY');
    expect(body.data.rrn).toBeDefined();
  });
});

