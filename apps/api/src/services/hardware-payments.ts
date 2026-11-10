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

    // 1. Mark invoice as PAID
    this.sql.exec(`
      UPDATE invoices
      SET status = 'PAID',
          amount_paid_paise = total_paise,
          balance_due_paise = 0,
          updated_at = '${now}'
      WHERE id = '${payload.invoiceId}'
    `);

    // 2. Record payment receipt entry
    const pmtId = `pmt_upi_${newId()}`;
    this.sql.exec(`
      INSERT INTO payments (
        id, branch_id, party_id, doc_type, doc_id, doc_no,
        payment_date, payment_mode, amount_paise, reference_no, created_at, updated_at
      )
      VALUES (
        '${pmtId}', 'br_default', 'party_walk_in', 'INVOICE', '${payload.invoiceId}', 'AUTO-UPI',
        '${now.substring(0, 10)}', '${payload.paymentMode || 'UPI'}', ${payload.amountPaise},
        '${payload.referenceNo || 'UPI-REF-' + Date.now()}', '${now}', '${now}'
      )
    `);

    return {
      success: true,
      invoiceId: payload.invoiceId,
      newStatus: 'PAID',
    };
  }
}
