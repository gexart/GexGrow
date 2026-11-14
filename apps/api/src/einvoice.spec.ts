import { describe, it, expect, beforeEach } from 'vitest';
import { EInvoiceService } from './services/einvoice';
import { DevGstProvider } from './services/gst/dev-gst-provider';
import { getPlainGstError } from '@gexpro/shared';

function splitSqlValues(str: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === "'") {
      inQuotes = !inQuotes;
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

class MockEInvoiceSql {
  public branches: any[] = [];
  public parties: any[] = [];
  public items: any[] = [];
  public invoices: any[] = [];
  public invoiceLines: any[] = [];
  public eInvoices: any[] = [];
  public eWayBills: any[] = [];

  constructor() {
    this.seed();
  }

  private seed() {
    this.branches.push({
      id: 'br_main',
      name: 'GexGrow Supermarket Kolkata',
      gstin: '19AAACG1234A1Z5',
      address: '10 Park Street',
      city: 'Kolkata',
      pincode: '700016',
      state_code: '19',
    });

    this.parties.push(
      {
        id: 'pty_b2b',
        name: 'Bengal Retail Distribution Pvt Ltd',
        gstin: '19AABCB5678B1Z2',
        state_code: '19',
        billing_address: '44 Chowringhee Road',
        city: 'Kolkata',
        pincode: '700071',
      },
      {
        id: 'pty_b2c',
        name: 'Walk-in Cash Customer',
        gstin: null,
        state_code: '19',
        billing_address: 'Kolkata Local',
        city: 'Kolkata',
        pincode: '700001',
      },
    );

    this.items.push({
      id: 'itm_1',
      name: 'Basmati Rice 5kg',
      hsn_code: '1006',
    });

    this.invoices.push(
      {
        id: 'inv_b2b_1',
        branch_id: 'br_main',
        party_id: 'pty_b2b',
        invoice_no: 'GX/INV/26-27/0001',
        date: '2026-05-10',
        taxable_amount_paise: 500000,
        cgst_paise: 45000,
        sgst_paise: 45000,
        igst_paise: 0,
        round_off_paise: 0,
        total_paise: 590000,
      },
      {
        id: 'inv_b2b_2',
        branch_id: 'br_main',
        party_id: 'pty_b2b',
        invoice_no: 'GX/INV/26-27/0002',
        date: '2026-05-11',
        taxable_amount_paise: 1000000,
        cgst_paise: 90000,
        sgst_paise: 90000,
        igst_paise: 0,
        round_off_paise: 0,
        total_paise: 1180000,
      },
      {
        id: 'inv_b2c_1',
        branch_id: 'br_main',
        party_id: 'pty_b2c',
        invoice_no: 'GX/INV/26-27/0003',
        date: '2026-05-12',
        taxable_amount_paise: 200000,
        cgst_paise: 18000,
        sgst_paise: 18000,
        igst_paise: 0,
        round_off_paise: 0,
        total_paise: 236000,
      },
    );

    this.invoiceLines.push({
      id: 'inl_1',
      invoice_id: 'inv_b2b_1',
      item_id: 'itm_1',
      quantity_thousandths: 10000,
      unit_price_paise: 50000,
      taxable_amount_paise: 500000,
      tax_rate_basis_points: 1800,
      cgst_paise: 45000,
      sgst_paise: 45000,
      igst_paise: 0,
      line_total_paise: 590000,
    });
  }

  exec(rawSql: string, ...bindings: any[]): { next: () => { done: boolean; value: any } } {
    const sql = rawSql.replace(/\s+/g, ' ').trim();

    if (sql.startsWith('SELECT * FROM invoices WHERE id =') || (sql.startsWith('SELECT i.*') && sql.includes('FROM invoices i WHERE i.id = ?'))) {
      const id = sql.includes('?') ? bindings[0] : (sql.match(/WHERE id = '([^']+)'/)?.[1] || '');
      const inv = this.invoices.find((i) => i.id === id);
      return this.cursor(inv ? [inv] : []);
    }

    if (sql.startsWith('SELECT * FROM e_invoices WHERE invoice_id =')) {
      const id = sql.includes('?') ? bindings[0] : (sql.match(/WHERE invoice_id = '([^']+)'/)?.[1] || '');
      const einv = this.eInvoices.find((e) => e.invoice_id === id);
      return this.cursor(einv ? [einv] : []);
    }

    if (sql.startsWith('SELECT * FROM branches WHERE id =')) {
      const id = sql.includes('?') ? bindings[0] : (sql.match(/WHERE id = '([^']+)'/)?.[1] || '');
      const br = this.branches.find((b) => b.id === id);
      return this.cursor(br ? [br] : []);
    }

    if (sql.startsWith('SELECT * FROM parties WHERE id =')) {
      const id = sql.includes('?') ? bindings[0] : (sql.match(/WHERE id = '([^']+)'/)?.[1] || '');
      const p = this.parties.find((pty) => pty.id === id);
      return this.cursor(p ? [p] : []);
    }

    if (sql.startsWith('SELECT * FROM invoice_lines WHERE invoice_id =') || sql.includes('FROM invoice_lines l WHERE l.invoice_id = ?')) {
      const id = sql.includes('?') ? bindings[0] : (sql.match(/WHERE invoice_id = '([^']+)'/)?.[1] || '');
      const lines = this.invoiceLines.filter((l) => l.invoice_id === id);
      return this.cursor(lines);
    }

    if (sql.startsWith('SELECT hsn_code FROM items WHERE id =')) {
      const id = sql.includes('?') ? bindings[0] : (sql.match(/WHERE id = '([^']+)'/)?.[1] || '');
      const itm = this.items.find((i) => i.id === id);
      return this.cursor(itm ? [{ hsn_code: itm.hsn_code }] : []);
    }

    if (sql.startsWith('INSERT INTO e_invoices')) {
      if (bindings.length >= 8) {
        const row = {
          id: bindings[0],
          invoice_id: bindings[1],
          irn: bindings[2],
          ack_no: bindings[3],
          ack_date: bindings[4],
          signed_invoice: bindings[5],
          signed_qr_code: bindings[6],
          status: 'ACTIVE',
          created_at: bindings[7] || new Date().toISOString(),
        };
        this.eInvoices.push(row);
      } else {
        const valuesMatch = sql.match(/VALUES\s*\((.*)\)/s);
        if (valuesMatch) {
          const parts = splitSqlValues(valuesMatch[1]).map((p) => p.replace(/^'|'$/g, ''));
          const row = {
            id: parts[0],
            invoice_id: parts[1],
            irn: parts[2],
            ack_no: parts[3],
            ack_date: parts[4],
            signed_invoice: parts[5],
            signed_qr_code: parts[6],
            status: parts[7] || 'ACTIVE',
            created_at: parts[8] || new Date().toISOString(),
          };
          this.eInvoices.push(row);
        }
      }
      return this.cursor([]);
    }

    if (sql.startsWith('UPDATE e_invoices SET')) {
      const id = sql.includes('WHERE id = ?') ? bindings[bindings.length - 1] : (sql.match(/WHERE id = '([^']+)'/)?.[1] || '');
      const rec = this.eInvoices.find((e) => e.id === id);
      if (rec) {
        rec.status = 'CANCELLED';
        if (sql.includes('cancel_reason = ?')) {
          rec.cancel_reason = bindings[0];
          rec.cancel_remarks = bindings[1];
        } else {
          const reasonMatch = sql.match(/cancel_reason = '([^']+)'/);
          if (reasonMatch) rec.cancel_reason = reasonMatch[1];
        }
        rec.cancelled_at = new Date().toISOString();
      }
      return this.cursor([]);
    }

    if (sql.startsWith('INSERT INTO e_way_bills')) {
      if (bindings.length >= 19) {
        const row = {
          id: bindings[0],
          document_type: 'INVOICE',
          document_id: bindings[1],
          ewb_number: bindings[2],
          ewb_date: bindings[3],
          valid_upto: bindings[4],
          supply_type: 'O',
          sub_supply_type: '1',
          transporter_id: bindings[5],
          transporter_name: bindings[6],
          trans_doc_no: bindings[7],
          trans_mode: bindings[8],
          distance_km: Number(bindings[9] || 0),
          vehicle_no: bindings[10],
          vehicle_type: bindings[11],
          from_place: bindings[12],
          from_pincode: Number(bindings[13] || 0),
          to_place: bindings[14],
          to_pincode: Number(bindings[15] || 0),
          total_value_paise: Number(bindings[16] || 0),
          part_b_status: bindings[17],
          status: 'ACTIVE',
          created_at: bindings[18] || new Date().toISOString(),
        };
        this.eWayBills.push(row);
      } else {
        const valuesMatch = sql.match(/VALUES\s*\((.*)\)/s);
        if (valuesMatch) {
          const parts = splitSqlValues(valuesMatch[1]).map((p) => p.replace(/^'|'$/g, ''));
          const row = {
            id: parts[0],
            document_type: parts[1],
            document_id: parts[2],
            ewb_number: parts[3],
            ewb_date: parts[4],
            valid_upto: parts[5],
            supply_type: parts[6],
            sub_supply_type: parts[7],
            transporter_id: parts[8] === 'NULL' ? null : parts[8],
            transporter_name: parts[9] === 'NULL' ? null : parts[9],
            trans_doc_no: parts[10] === 'NULL' ? null : parts[10],
            trans_mode: parts[11],
            distance_km: Number(parts[12] || 0),
            vehicle_no: parts[13] === 'NULL' ? null : parts[13],
            vehicle_type: parts[14],
            from_place: parts[15],
            from_pincode: Number(parts[16] || 0),
            to_place: parts[17],
            to_pincode: Number(parts[18] || 0),
            total_value_paise: Number(parts[19] || 0),
            part_b_status: parts[20],
            status: parts[21] || 'ACTIVE',
            created_at: parts[22] || new Date().toISOString(),
          };
          this.eWayBills.push(row);
        }
      }
      return this.cursor([]);
    }

    if (sql.startsWith('SELECT * FROM e_way_bills WHERE id =')) {
      const id = sql.includes('?') ? bindings[0] : (sql.match(/WHERE id = '([^']+)'/)?.[1] || '');
      const ewb = this.eWayBills.find((w) => w.id === id);
      return this.cursor(ewb ? [ewb] : []);
    }

    if (sql.startsWith('SELECT * FROM e_way_bills WHERE document_id =')) {
      const id = sql.includes('?') ? bindings[0] : (sql.match(/WHERE document_id = '([^']+)'/)?.[1] || '');
      const ewb = this.eWayBills.find((w) => w.document_id === id);
      return this.cursor(ewb ? [ewb] : []);
    }

    if (sql.startsWith('UPDATE e_way_bills SET')) {
      const id = sql.includes('WHERE id = ?') ? bindings[bindings.length - 1] : (sql.match(/WHERE id = '([^']+)'/)?.[1] || '');
      const ewb = this.eWayBills.find((w) => w.id === id);
      if (ewb) {
        if (sql.includes("status = 'CANCELLED'")) {
          ewb.status = 'CANCELLED';
        }
        if (sql.includes('vehicle_no = ?')) {
          ewb.vehicle_no = bindings[0];
          ewb.valid_upto = bindings[1];
          ewb.part_b_status = 'UPDATED';
        } else {
          const vehMatch = sql.match(/vehicle_no = '([^']+)'/);
          if (vehMatch) ewb.vehicle_no = vehMatch[1];
          if (sql.includes("part_b_status = 'UPDATED'")) ewb.part_b_status = 'UPDATED';
        }
      }
      return this.cursor([]);
    }

    return this.cursor([]);
  }

  private cursor(rows: any[]) {
    let index = 0;
    return {
      next: () => {
        if (index < rows.length) {
          return { done: false, value: rows[index++] };
        }
        return { done: true, value: undefined };
      },
    };
  }
}

describe('Step 2: E-Invoice & E-Way Bill (via GSP)', () => {
  let mockSql: MockEInvoiceSql;
  let devGst: DevGstProvider;
  let einvoiceService: EInvoiceService;

  beforeEach(() => {
    mockSql = new MockEInvoiceSql();
    devGst = new DevGstProvider();
    einvoiceService = new EInvoiceService(mockSql, devGst);
  });

  describe('2.1 & 2.2 E-Invoice (IRN) Generation & Cancellation', () => {
    it('generates a genuine 64-char hex IRN, Ack No, and Signed QR code for B2B invoice', async () => {
      const einv = await einvoiceService.generateEInvoice('inv_b2b_1');

      expect(einv).toBeDefined();
      expect(einv.status).toBe('ACTIVE');
      expect(einv.irn).toHaveLength(64);
      expect(/^[0-9a-f]{64}$/.test(einv.irn)).toBe(true);
      expect(einv.ackNo).toBeDefined();
      expect(einv.signedQrCode).toContain('eyAiYWxnIjogIkVTMjU2IiwgInR5cCI6ICJKV1QiIH0');

      // Verify stored in DB
      expect(mockSql.eInvoices).toHaveLength(1);
      expect(mockSql.eInvoices[0].irn).toBe(einv.irn);
    });

    it('returns existing active e-invoice if already generated (idempotent)', async () => {
      const first = await einvoiceService.generateEInvoice('inv_b2b_1');
      const second = await einvoiceService.generateEInvoice('inv_b2b_1');

      expect(second.irn).toBe(first.irn);
      expect(mockSql.eInvoices).toHaveLength(1);
    });

    it('rejects e-invoice generation for unregistered consumer (B2C)', async () => {
      await expect(einvoiceService.generateEInvoice('inv_b2c_1')).rejects.toThrow(
        'E-Invoice can only be generated for GST-registered parties',
      );
    });

    it('cancels IRN within 24h window', async () => {
      await einvoiceService.generateEInvoice('inv_b2b_1');
      const cancelled = await einvoiceService.cancelEInvoice('inv_b2b_1', '1', 'Duplicate entry');

      expect(cancelled.status).toBe('CANCELLED');
      expect(cancelled.cancelReason).toBe('1');
      expect(mockSql.eInvoices[0].status).toBe('CANCELLED');
    });

    it('rejects IRN cancellation if 24 hours have elapsed', async () => {
      await einvoiceService.generateEInvoice('inv_b2b_1');

      // Manipulate created_at to 25 hours ago
      const past = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString();
      mockSql.eInvoices[0].created_at = past;

      await expect(
        einvoiceService.cancelEInvoice('inv_b2b_1', '2', 'Mistake'),
      ).rejects.toThrow('Cancellation window expired (24 hours exceeded)');
    });

    it('bulk generates IRNs with success and error reporting', async () => {
      const results = await einvoiceService.bulkGenerateEInvoices(['inv_b2b_1', 'inv_b2c_1']);

      expect(results).toHaveLength(2);
      expect(results[0].success).toBe(true);
      expect(results[0].irn).toBeDefined();

      expect(results[1].success).toBe(false);
      expect(results[1].error).toContain('GST-registered parties');
    });
  });

  describe('2.3 E-Way Bill Generation & Management', () => {
    it('generates a 12-digit E-Way Bill with Part A and Part B details', async () => {
      const ewb = await einvoiceService.generateEWayBill('inv_b2b_1', {
        transMode: '1',
        transDistanceKm: 250,
        vehicleNo: 'WB02AB1234',
        transporterName: 'Bengal Cargo Logistics',
      });

      expect(ewb).toBeDefined();
      expect(ewb.ewbNumber).toHaveLength(12);
      expect(ewb.ewbNumber.startsWith('241')).toBe(true);
      expect(ewb.partBStatus).toBe('GENERATED');
      expect(ewb.status).toBe('ACTIVE');

      expect(mockSql.eWayBills).toHaveLength(1);
    });

    it('validates distance and vehicle number format according to government rules', async () => {
      // Invalid distance
      await expect(
        einvoiceService.generateEWayBill('inv_b2b_1', {
          transMode: '1',
          transDistanceKm: 0,
        }),
      ).rejects.toThrow('Distance between source and destination PIN code cannot be zero');

      // Invalid vehicle format
      await expect(
        einvoiceService.generateEWayBill('inv_b2b_1', {
          transMode: '1',
          transDistanceKm: 100,
          vehicleNo: 'INVALID-VEHICLE-NO-12345',
        }),
      ).rejects.toThrow('Invalid Vehicle Number format');
    });

    it('updates vehicle number on existing E-Way Bill', async () => {
      const ewb = await einvoiceService.generateEWayBill('inv_b2b_1', {
        transMode: '1',
        transDistanceKm: 150,
      });

      const updated = await einvoiceService.updateEwbVehicle(
        ewb.id,
        'WB19XY9876',
        'Kolkata',
        19,
        '1',
      );

      expect(updated.vehicleNo).toBe('WB19XY9876');
      expect(updated.partBStatus).toBe('UPDATED');
    });

    it('cancels an active E-Way Bill', async () => {
      const ewb = await einvoiceService.generateEWayBill('inv_b2b_1', {
        transMode: '1',
        transDistanceKm: 150,
      });

      const cancelled = await einvoiceService.cancelEWayBill(ewb.id, '1', 'Order cancelled');
      expect(cancelled.status).toBe('CANCELLED');
    });
  });

  describe('2.4 Government Error Code Translations', () => {
    it('translates cryptic GSTN portal error codes to plain language with fix suggestions', () => {
      const err2150 = getPlainGstError('2150');
      expect(err2150.message).toContain('Invalid PIN code for supplier state');
      expect(err2150.suggestion).toContain('Check and update the seller branch PIN code');

      const err2174 = getPlainGstError('2174');
      expect(err2174.message).toContain('Duplicate IRN');

      const err3012 = getPlainGstError('3012');
      expect(err3012.suggestion).toContain('Issue a Credit Note instead');
    });
  });
});

