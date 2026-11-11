import { newId } from '@gexpro/shared';

export interface GenerateUpiQrInput {
  invoiceId: string;
  invoiceNo: string;
  amountPaise: number;
  merchantVpa?: string;
  merchantName?: string;
}

export interface DynamicUpiQrResult {
  qrId: string;
  invoiceId: string;
  invoiceNo: string;
  amountPaise: number;
  upiPayloadString: string;
  qrImageUrl: string;
  expiresAt: string;
}

export interface PaymentLinkInput {
  invoiceId: string;
  invoiceNo: string;
  amountPaise: number;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
}

export class HardwarePaymentService {
  constructor(private sql: any) {}

  // ==========================================
  // 1. DYNAMIC UPI QR CODE ENGINE (10.3)
  // ==========================================

  generateDynamicUpiQr(input: GenerateUpiQrInput): DynamicUpiQrResult {
    const vpa = input.merchantVpa || 'gexpro.retail@icici';
    const name = encodeURIComponent(input.merchantName || 'GexGrow Retail Mart');
    const amtRupees = (input.amountPaise / 100).toFixed(2);
    const tr = `TR${newId().substring(0, 12).toUpperCase()}`;

    // NPCI standard UPI URI format
    const upiPayloadString = `upi://pay?pa=${vpa}&pn=${name}&am=${amtRupees}&cu=INR&tn=Inv%20${encodeURIComponent(input.invoiceNo)}&tr=${tr}`;
    const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(upiPayloadString)}`;

    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString(); // 15 mins expiry

    return {
      qrId: tr,
      invoiceId: input.invoiceId,
      invoiceNo: input.invoiceNo,
      amountPaise: input.amountPaise,
      upiPayloadString,
      qrImageUrl,
      expiresAt,
    };
  }

  // ==========================================
  // 2. PAYMENT LINKS (RAZORPAY) (10.3)
  // ==========================================

  async createPaymentLink(_input: PaymentLinkInput): Promise<{ id: string; shortUrl: string; status: string }> {
    const linkId = `plink_${newId()}`;
    const shortUrl = `https://rzp.io/i/${newId().substring(0, 8)}`;

    return {
      id: linkId,
      shortUrl,
      status: 'CREATED',
    };
  }

  // ==========================================
  // 3. AUTO-MARK BILL PAID VIA UPI WEBHOOK (10.3)
  // ==========================================

  handlePaymentWebhook(payload: {
    invoiceId: string;
    amountPaise: number;
    paymentMode: string;
    referenceNo?: string;
  }): { success: boolean; invoiceId: string; newStatus: string } {
    const now = new Date().toISOString();
    const inv = this.sql
      .exec(`SELECT id, invoice_no, branch_id, party_id, total_paise, paid_amount_paise FROM invoices WHERE id = ? LIMIT 1`, String(payload.invoiceId))
      .toArray()[0] as { id: string; invoice_no: string; branch_id: string; party_id: string; total_paise: number; paid_amount_paise: number } | undefined;
    if (!inv) throw new Error('Invoice not found');
    const amount = Math.trunc(Number(payload.amountPaise) || 0);
    if (amount <= 0) throw new Error('Invalid amount');
    const paid = Math.min(Number(inv.total_paise), Number(inv.paid_amount_paise) + amount);
    const balance = Number(inv.total_paise) - paid;
    const status = balance === 0 ? 'PAID' : 'PARTIALLY_PAID';

    // 1. Update invoice by the amount actually received (never blindly mark PAID)
    this.sql.exec(
      `UPDATE invoices SET paid_amount_paise = ?, balance_amount_paise = ?, status = ?, updated_at = ? WHERE id = ?`,
      paid, balance, status, now, inv.id,
    );

    // 2. Record the receipt (money lands in the bank account ledger)
    const bank = this.sql
      .exec(`SELECT id FROM accounts WHERE subtype = 'BANK' ORDER BY is_system DESC LIMIT 1`)
      .toArray()[0] as { id: string } | undefined;
    if (!bank) throw new Error('No bank account configured');
    this.sql.exec(
      `INSERT INTO payments (id, payment_no, branch_id, party_id, type, mode, amount_paise, date, reference_no, invoice_id, account_id, created_by_id, created_at)
       VALUES (?, ?, ?, ?, 'IN', ?, ?, ?, ?, ?, ?, 'upi_webhook', ?)`,
      `pmt_upi_${newId()}`, `UPI/${newId().slice(0, 10).toUpperCase()}`, inv.branch_id, inv.party_id, String(payload.paymentMode || 'UPI'),
      amount, now.substring(0, 10), String(payload.referenceNo || `UPI-${Date.now()}`), inv.id, bank.id, now,
    );

    return {
      success: true,
      invoiceId: payload.invoiceId,
      newStatus: status,
    };
  }
}
