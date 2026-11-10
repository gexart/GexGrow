import { describe, it, expect } from 'vitest';
import {
  ScaleProtocolParser,
  CustomerDisplaySync,
  DevPaymentTerminal,
} from './hardware/index';

describe('Hardware Client & Peripherals (Phase 2 Step 10)', () => {
  it('10.5: parses standard continuous ASCII serial stream from weighing scales', () => {
    // Essae / Toledo format: "ST,GS,+  0.450kg\r\n"
    const parsed1 = ScaleProtocolParser.parseWeightGrams('ST,GS,+  0.450kg\r\n');
    expect(parsed1).not.toBeNull();
    expect(parsed1?.grams).toBe(450);
    expect(parsed1?.isStable).toBe(true);

    // CAS format: "WN000.450kg\r\n"
    const parsed2 = ScaleProtocolParser.parseWeightGrams('WN000.450kg\r\n');
    expect(parsed2).not.toBeNull();
    expect(parsed2?.grams).toBe(450);
    expect(parsed2?.isStable).toBe(true);

    // Grams unit: "ST,GS,+  500g\r\n"
    const parsed3 = ScaleProtocolParser.parseWeightGrams('ST,GS,+  500g\r\n');
    expect(parsed3).not.toBeNull();
    expect(parsed3?.grams).toBe(500);

    // Unstable weight: "US,GS,+  1.250kg\r\n"
    const parsed4 = ScaleProtocolParser.parseWeightGrams('US,GS,+  1.250kg\r\n');
    expect(parsed4?.grams).toBe(1250);
    expect(parsed4?.isStable).toBe(false);
  });

  it('10.2: synchronizes cart and dynamic UPI QR to customer-facing second display', () => {
    let receivedPayload: any = null;
    const unsubscribe = CustomerDisplaySync.subscribe((payload) => {
      receivedPayload = payload;
    });

    CustomerDisplaySync.publishCart({
      businessName: 'Gexart Central Mart',
      invoiceNumber: 'GX/POS1/26-27/0042',
      items: [
        { name: 'Basmati Rice 5kg', quantity: 1, ratePaise: 42000, amountPaise: 42000 },
        { name: 'Mustard Oil 1L', quantity: 2, ratePaise: 16500, amountPaise: 33000 },
      ],
      subtotalPaise: 75000,
      taxPaise: 3750,
      discountPaise: 5000,
      totalPaise: 73750,
      upiQrPayload: 'upi://pay?pa=gexpro@icici&am=737.50',
      status: 'PAYMENT_PENDING',
    });

    expect(receivedPayload).not.toBeNull();
    expect(receivedPayload.invoiceNumber).toBe('GX/POS1/26-27/0042');
    expect(receivedPayload.totalPaise).toBe(73750);
    expect(receivedPayload.items.length).toBe(2);
    expect(receivedPayload.status).toBe('PAYMENT_PENDING');

    unsubscribe();
  });

  it('10.4: simulates EDC card terminal transaction flow (Pine Labs / Razorpay POS)', async () => {
    const terminal = new DevPaymentTerminal();
    const result = await terminal.pushTransaction({
      transactionId: 'txn_term_1001',
      amountPaise: 85000,
      referenceNumber: 'INV-1001',
      paymentMode: 'CARD',
    });

    expect(result.success).toBe(true);
    expect(result.status).toBe('APPROVED');
    expect(result.cardNetwork).toBe('RUPAY');
    expect(result.cardLast4).toBe('4242');
    expect(result.authCode).toBeDefined();
  });
});

