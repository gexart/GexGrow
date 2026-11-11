import { describe, it, expect } from 'vitest';
import { PartyService } from './services/party';
import { ItemService } from './services/item';
import { createSeededBusinessSql } from './test-utils/business-db';
import { InvoiceService } from './services/invoice';
import { BankService } from './services/bank';

function splitSqlValues(str: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === "'") {
      inQuotes = !inQuotes;
      current += ch;
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current) result.push(current.trim());
  return result;
}

// In-memory mock SQLite engine to simulate Cloudflare DO ctx.storage.sql
describe('Step 6: Masters (Parties, Items, Units, Taxes, Banks, Import) — AGENTS.md §3 & §4', () => {
  const mockSql = createSeededBusinessSql();
  const partyService = new PartyService(mockSql);
  const itemService = new ItemService(mockSql);
  const secret = 'aes-bank-encryption-key-for-business-do-master-test';
  const bankService = new BankService(mockSql, secret);

  it('1. creates Party with GSTIN checksum validation and retrieves details', () => {
    // Valid GSTIN for West Bengal
    const customer = partyService.create({
      name: 'Rohan Banerjee',
      company: 'Banerjee Retailers',
      phone: '+919830022222',
      gstin: '19AABCU9603R1ZK',
      stateCode: '19',
      billingAddress: '55 Gariahat Road, Kolkata',
      openingBalancePaise: 500000, // ₹5,000.00
      openingBalanceType: 'RECEIVE',
    });

    expect(customer.id).toMatch(/^pty_/);
    expect(customer.name).toBe('Rohan Banerjee');
    expect(customer.gstin).toBe('19AABCU9603R1ZK');
    expect(customer.pan).toBe('AABCU9603R');
    expect(customer.stateCode).toBe('19');

    // Attempt invalid GSTIN checksum
    expect(() => {
      partyService.create({
        name: 'Invalid Party',
        phone: '+919830033333',
        gstin: '19AABCU9603R1ZX', // Wrong checksum
        stateCode: '19',
      });
    }).toThrow('Invalid GSTIN');
  });

  it('2. computes Party Ledger and running outstanding balance', () => {
    // Real invoice (₹11,800) and a real ₹10,000 UPI payment through the billing service
    const party0 = partyService.list().parties[0]!;
    const branch = mockSql.raw.prepare('SELECT id FROM branches WHERE is_default = 1').get() as { id: string };
    const wh = mockSql.raw.prepare('SELECT id FROM warehouses LIMIT 1').get() as { id: string };
    const now = new Date().toISOString();
    mockSql.raw
      .prepare(`INSERT INTO items (id, name, type, unit_id, tax_rate_id, sale_price_paise, is_active, created_at, updated_at) VALUES ('itm_l', 'Paint', 'GOODS', 'unit_pcs', 'tax_18', 1000000, 1, ?, ?)`)
      .run(now, now);
    const invoices = new InvoiceService(mockSql);
    const inv = invoices.createInvoice({
      branchId: branch.id,
      warehouseId: wh.id,
      partyId: party0.id,
      partyName: party0.name,
      partyStateCode: '19',
      date: '2026-04-05',
      dueDate: '2026-04-20',
      items: [{ itemId: 'itm_l', name: 'Paint', hsnSac: '3208', quantityThousandths: 1000, unitId: 'unit_pcs', unitPricePaise: 1000000, taxRatePercent: 18 }],
      createdById: 'u1',
    });
    invoices.recordPayment({ invoiceId: String(inv.invoice.id), amountPaise: 1000000, paymentMode: 'UPI', branchId: branch.id, date: '2026-04-06', createdById: 'u1' });

    const party = partyService.list().parties[0];
    expect(party).toBeDefined();

    const ledger = partyService.getLedger(party!.id);
    expect(ledger.entries.length).toBe(2);
    expect(ledger.entries[0]?.type).toBe('INVOICE');
    expect(ledger.entries[0]?.debitPaise).toBe(1180000);
    expect(ledger.entries[1]?.type).toBe('PAYMENT_RECEIVED');
    expect(ledger.entries[1]?.creditPaise).toBe(1000000);

    // Opening 5,000 + 11,800 invoice - 10,000 payment = 6,800
    expect(ledger.currentOutstandingPaise).toBe(680000);
  });

  it('3. encrypts Bank Account number via AES-256-GCM and stores last 4 digits', async () => {
    const account = await bankService.create({
      name: 'HDFC Current Account',
      accountType: 'BANK',
      accountNumber: '50100987654321',
      ifsc: 'HDFC0000123',
      branch: 'Park Street',
      upiId: 'gexpro@okhdfcbank',
      isDefault: true,
    });

    expect(account.id).toMatch(/^bnk_/);
    expect(account.last4).toBe('4321');
    expect(account.maskedAccountNumber).toBe('•••• 4321');

    // Reveal decrypted account number with secret
    const decrypted = await bankService.revealAccountNumber(account.id);
    expect(decrypted).toBe('50100987654321');
  });

  it('4. searches items by barcode, SKU, and name in < 150 ms', () => {
    // Seed items
    itemService.create({
      name: 'Amul Butter 500g',
      sku: 'SKU-AMUL-500',
      barcode: '8901262010054',
      hsnSac: '0405',
      unitId: 'unit_pcs',
      salePricePaise: 27500, // ₹275.00
      taxRateId: 'tax_18',
    });

    itemService.create({
      name: 'Parle-G Gold Biscuit 1kg',
      sku: 'SKU-PARLE-1KG',
      barcode: '8901719101014',
      hsnSac: '1905',
      unitId: 'unit_pcs',
      salePricePaise: 12000, // ₹120.00
      taxRateId: 'tax_18',
    });

    // 1. Search by Barcode
    const startBarcode = performance.now();
    const barcodeResults = itemService.search('8901262010054');
    const elapsedBarcode = performance.now() - startBarcode;

    expect(barcodeResults.length).toBeGreaterThan(0);
    expect(barcodeResults[0]?.name).toBe('Amul Butter 500g');
    expect(elapsedBarcode).toBeLessThan(150); // Under 150ms requirement

    // 2. Search by SKU
    const startSku = performance.now();
    const skuResults = itemService.search('SKU-PARLE-1KG');
    const elapsedSku = performance.now() - startSku;

    expect(skuResults.length).toBeGreaterThan(0);
    expect(skuResults[0]?.name).toBe('Parle-G Gold Biscuit 1kg');
    expect(elapsedSku).toBeLessThan(150); // Under 150ms requirement

    // 3. Search by Name Prefix
    const startName = performance.now();
    const nameResults = itemService.search('Amul');
    const elapsedName = performance.now() - startName;

    expect(nameResults.length).toBeGreaterThan(0);
    expect(elapsedName).toBeLessThan(150); // Under 150ms requirement
  });

  it('5. imports 1,000 items in < 10 seconds (Performance Benchmark)', () => {
    const itemsToImport: any[] = [];
    for (let i = 1; i <= 1000; i++) {
      itemsToImport.push({
        name: `Grocery Product Batch ${i}`,
        type: 'GOODS',
        sku: `SKU-BULK-${i.toString().padStart(4, '0')}`,
        barcode: `8909999${i.toString().padStart(6, '0')}`,
        hsnSac: '2106',
        unitId: 'unit_pcs',
        salePricePaise: 10000 + i * 10,
        purchasePricePaise: 8000 + i * 10,
        taxRateId: 'tax_18',
        openingStockThousandths: 10000,
      });
    }

    const startTime = performance.now();
    const result = itemService.bulkInsert(itemsToImport);
    const durationMs = performance.now() - startTime;

    expect(result.insertedCount).toBe(1000);
    expect(durationMs).toBeLessThan(10000); // Must be strictly under 10 seconds

    console.log(`[Benchmark Proof] 1,000 items imported in ${durationMs.toFixed(2)} ms (Threshold: < 10,000 ms)`);
  });
});
