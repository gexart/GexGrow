import { describe, it, expect } from 'vitest';
import { PartyService } from './services/party';
import { ItemService } from './services/item';
import { createSeededBusinessSql } from './test-utils/business-db';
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
class MockSqliteStorage {
  private tables = new Map<string, any[]>();

  constructor() {
    this.tables.set('parties', []);
    this.tables.set('items', []);
    this.tables.set('bank_accounts', []);
    this.tables.set('invoices', []);
    this.tables.set('payments', []);
    this.tables.set('units', []);
    this.tables.set('tax_rates', []);
  }

  exec(statement: string): { next: () => { done: boolean; value?: any } } {
    const trimmed = statement.trim();

    // 1. INSERT INTO items
    if (trimmed.startsWith('INSERT INTO items')) {
      const match = trimmed.match(/VALUES\s*\((.*)\)/s);
      if (match && match[1]) {
        const parts = splitSqlValues(match[1]);
        const id = parts[0]?.replace(/'/g, '');
        const name = parts[1]?.replace(/'/g, '');
        const type = parts[2]?.replace(/'/g, '');
        const sku = parts[5] === 'NULL' ? null : parts[5]?.replace(/'/g, '');
        const barcode = parts[6] === 'NULL' ? null : parts[6]?.replace(/'/g, '');
        const hsn = parts[7]?.replace(/'/g, '');
        const unitId = parts[8]?.replace(/'/g, '');
        const salePrice = parseInt(parts[11] || '0', 10);
        const purchasePrice = parseInt(parts[12] || '0', 10);
        const taxRateId = parts[16]?.replace(/'/g, '');

        const item = {
          id,
          name,
          type,
          sku,
          barcode,
          hsn_sac: hsn,
          unit_id: unitId,
          sale_price_paise: salePrice,
          purchase_price_paise: purchasePrice,
          tax_rate_id: taxRateId,
          price_includes_tax: 0,
          is_active: 1,
          show_in_pos: 1,
          show_in_restaurant: 0,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          deleted_at: null,
        };
        this.tables.get('items')!.push(item);
      }
      return { next: () => ({ done: true }) };
    }

    // 2. INSERT INTO parties
    if (trimmed.startsWith('INSERT INTO parties')) {
      const match = trimmed.match(/VALUES\s*\((.*)\)/s);
      if (match && match[1]) {
        const parts = splitSqlValues(match[1]);
        const id = parts[0]?.replace(/'/g, '');
        const type = parts[1]?.replace(/'/g, '');
        const name = parts[2]?.replace(/'/g, '');
        const company = parts[3] === 'NULL' ? null : parts[3]?.replace(/'/g, '');
        const phone = parts[4]?.replace(/'/g, '');
        const email = parts[5] === 'NULL' ? null : parts[5]?.replace(/'/g, '');
        const gstin = parts[6] === 'NULL' ? null : parts[6]?.replace(/'/g, '');
        const pan = parts[7] === 'NULL' ? null : parts[7]?.replace(/'/g, '');
        const billingAddress = parts[8] === 'NULL' ? null : parts[8]?.replace(/'/g, '');
        const shippingAddress = parts[9] === 'NULL' ? null : parts[9]?.replace(/'/g, '');
        const stateCode = parts[10]?.replace(/'/g, '');
        const creditLimit = parseInt(parts[11] || '0', 10);
        const creditDays = parseInt(parts[12] || '0', 10);
        const openingBal = parseInt(parts[13] || '0', 10);
        const openingType = parts[14]?.replace(/'/g, '');

        const party = {
          id,
          type,
          name,
          company,
          phone,
          email,
          gstin,
          pan,
          billing_address: billingAddress,
          shipping_address: shippingAddress,
          state_code: stateCode,
          credit_limit_paise: creditLimit,
          credit_days: creditDays,
          opening_balance_paise: openingBal,
          opening_balance_type: openingType,
          loyalty_points: 0,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          deleted_at: null,
        };
        this.tables.get('parties')!.push(party);
      }
      return { next: () => ({ done: true }) };
    }

    // 3. INSERT INTO bank_accounts
    if (trimmed.startsWith('INSERT INTO bank_accounts')) {
      const match = trimmed.match(/VALUES\s*\((.*)\)/s);
      if (match && match[1]) {
        const parts = splitSqlValues(match[1]);
        const id = parts[0]?.replace(/'/g, '');
        const name = parts[1]?.replace(/'/g, '');
        const type = parts[2]?.replace(/'/g, '');
        const encAcc = parts[3] === 'NULL' ? null : parts[3]?.replace(/'/g, '');
        const last4 = parts[4] === 'NULL' ? null : parts[4]?.replace(/'/g, '');
        const ifsc = parts[5] === 'NULL' ? null : parts[5]?.replace(/'/g, '');

        const bnk = {
          id,
          name,
          account_type: type,
          account_number_encrypted: encAcc,
          last_4: last4,
          ifsc,
          opening_balance_paise: 0,
          current_balance_paise: 0,
          is_default: 1,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          deleted_at: null,
        };
        this.tables.get('bank_accounts')!.push(bnk);
      }
      return { next: () => ({ done: true }) };
    }

    // 4. SELECT count(*) FROM items
    if (trimmed.includes('SELECT count(*) as total FROM items')) {
      const count = this.tables.get('items')!.filter((i) => !i.deleted_at).length;
      let returned = false;
      return {
        next: () => {
          if (!returned) {
            returned = true;
            return { done: false, value: { total: count } };
          }
          return { done: true };
        },
      };
    }

    // 5. SELECT * FROM items WHERE barcode or sku or name
    if (trimmed.startsWith('SELECT * FROM items')) {
      let filtered = this.tables.get('items')!.filter((i) => !i.deleted_at);

      if (trimmed.includes("barcode = '") || trimmed.includes("sku = '") || trimmed.includes("lower(name) LIKE")) {
        const queryMatch = trimmed.match(/barcode = '([^']+)'/);
        const skuMatch = trimmed.match(/sku = '([^']+)'/);
        const nameMatch = trimmed.match(/lower\(name\) LIKE '([^'%]+)/);

        const target = (queryMatch ? queryMatch[1] : skuMatch ? skuMatch[1] : nameMatch ? nameMatch[1] : '').toLowerCase();

        filtered = filtered.filter(
          (i) =>
            (i.barcode && i.barcode.toLowerCase() === target) ||
            (i.sku && i.sku.toLowerCase() === target) ||
            (i.name && i.name.toLowerCase().includes(target)),
        );
      }

      let idx = 0;
      return {
        next: () => {
          if (idx < filtered.length) {
            return { done: false, value: filtered[idx++] };
          }
          return { done: true };
        },
      };
    }

    // 6. SELECT * FROM parties
    if (trimmed.startsWith('SELECT * FROM parties')) {
      const matchId = trimmed.match(/id = '([^']+)'/);
      let list = this.tables.get('parties')!.filter((p) => !p.deleted_at);
      if (matchId) {
        list = list.filter((p) => p.id === matchId[1]);
      }
      let idx = 0;
      return {
        next: () => {
          if (idx < list.length) {
            return { done: false, value: list[idx++] };
          }
          return { done: true };
        },
      };
    }

    // 7. SELECT from bank_accounts
    if (trimmed.includes('FROM bank_accounts')) {
      const matchId = trimmed.match(/id = '([^']+)'/);
      let list = this.tables.get('bank_accounts')!.filter((b) => !b.deleted_at);
      if (matchId) {
        list = list.filter((b) => b.id === matchId[1]);
      }
      let idx = 0;
      return {
        next: () => {
          if (idx < list.length) {
            return { done: false, value: list[idx++] };
          }
          return { done: true };
        },
      };
    }

    // 8. Invoices / Payments for ledger
    if (trimmed.startsWith('SELECT id, invoice_number')) {
      const invoices = this.tables.get('invoices') || [];
      let idx = 0;
      return {
        next: () => {
          if (idx < invoices.length) {
            return { done: false, value: invoices[idx++] };
          }
          return { done: true };
        },
      };
    }

    if (trimmed.startsWith('SELECT id, payment_number')) {
      const payments = this.tables.get('payments') || [];
      let idx = 0;
      return {
        next: () => {
          if (idx < payments.length) {
            return { done: false, value: payments[idx++] };
          }
          return { done: true };
        },
      };
    }

    return { next: () => ({ done: true }) };
  }
}

describe('Step 6: Masters (Parties, Items, Units, Taxes, Banks, Import) — AGENTS.md §3 & §4', () => {
  const mockSql = new MockSqliteStorage();
  const partyService = new PartyService(mockSql);
  const itemService = new ItemService(createSeededBusinessSql());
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
    // Seed an invoice and payment in mockSql
    (mockSql as any).tables.get('invoices').push({
      id: 'inv_1',
      invoice_number: 'GX/26-27/0001',
      invoice_date: '2026-04-05',
      total_paise: 1180000, // ₹11,800.00
      balance_amount_paise: 180000,
      status: 'PARTIAL',
    });

    (mockSql as any).tables.get('payments').push({
      id: 'pay_1',
      payment_number: 'REC/26-27/0001',
      payment_date: '2026-04-06',
      amount_paise: 1000000, // ₹10,000.00
      payment_mode: 'UPI',
    });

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
