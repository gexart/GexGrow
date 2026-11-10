import { describe, it, expect, beforeEach } from 'vitest';
import { HardwarePaymentService } from './services/hardware-payments';
import { hardwareRouter } from './routes/hardware';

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

  it('10.3: auto-marks bill paid and records payment entry on UPI webhook', () => {
    const res = service.handlePaymentWebhook({
      invoiceId: 'inv_hw_1',
      amountPaise: 157500,
      paymentMode: 'UPI',
      referenceNo: 'UPI-BANK-RRN-998877',
    });

    expect(res.success).toBe(true);
    expect(res.newStatus).toBe('PAID');

    // Verify invoice updated in DB
    const inv = sql.invoices[0];
    expect(inv.status).toBe('PAID');
    expect(inv.amount_paid_paise).toBe(157500);
    expect(inv.balance_due_paise).toBe(0);

    // Verify payment record created
    expect(sql.payments.length).toBe(1);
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

