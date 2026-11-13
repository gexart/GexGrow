import { beforeEach, describe, expect, it } from 'vitest';
import { InvoiceService } from './services/invoice';
import { PostingService } from './services/posting';
import { PurchaseService } from './services/purchase';
import { convertTradeDocument } from './services/trade-conversion';
import { TradeDocumentService } from './services/trade-documents';
import { createSeededBusinessSql } from './test-utils/business-db';

describe('trade documents: quotations → orders → challans → invoices, PO → bill (real SQLite)', () => {
  let sql: ReturnType<typeof createSeededBusinessSql>;
  let docs: TradeDocumentService;
  let deps: { invoices: InvoiceService; purchases: PurchaseService };
  let branchId: string;
  const itemId = 'item_t1';

  beforeEach(() => {
    sql = createSeededBusinessSql();
    docs = new TradeDocumentService(sql);
    deps = { invoices: new InvoiceService(sql), purchases: new PurchaseService(sql, new PostingService(sql)) };
    branchId = String(sql.exec('SELECT id FROM branches ORDER BY is_default DESC LIMIT 1').toArray()[0]!.id);
    const now = new Date().toISOString();
    sql.exec(
      `INSERT INTO parties (id, type, name, phone, state_code, created_at, updated_at) VALUES ('p_c', 'CUSTOMER', 'Kolkata Buyer', '9800000001', '19', ?, ?)`,
      now, now,
    );
    sql.exec(
      `INSERT INTO parties (id, type, name, phone, state_code, created_at, updated_at) VALUES ('p_v', 'VENDOR', 'Mumbai Supplier', '9800000002', '27', ?, ?)`,
      now, now,
    );
    const cols = (sql.exec('PRAGMA table_info(items)').toArray() as { name: string; notnull: number; dflt_value: unknown }[]);
    const required = cols.filter((c) => c.notnull && c.dflt_value === null).map((c) => c.name);
    const values: Record<string, unknown> = {
      id: itemId, name: 'Steel Rod', type: 'GOODS', unit_id: 'unit_pcs', tax_rate_id: 'tax_18', sale_price_paise: 10000,
      purchase_price_paise: 7000, created_at: now, updated_at: now, hsn_sac: '7214',
    };
    for (const c of required) if (!(c in values)) values[c] = c.endsWith('_paise') || c.endsWith('_thousandths') ? 0 : `x_${c}`;
    const keys = Object.keys(values).filter((k) => cols.some((c) => c.name === k));
    sql.exec(`INSERT INTO items (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`, ...keys.map((k) => values[k]));
  });

  const line = (qty: number) => ({
    itemId, name: 'Steel Rod', hsnSac: '7214', unitId: 'unit_pcs', quantityThousandths: qty * 1000, unitPricePaise: 10000, taxRateBasisPoints: 1800,
  });

  it('creates a quotation with intra-state GST and a gapless number', () => {
    const a = docs.create({ docType: 'QUOTATION', branchId, partyId: 'p_c', date: '2026-11-13', validUntil: '2026-11-28', lines: [line(10)], createdById: 'u1' });
    const b = docs.create({ docType: 'QUOTATION', branchId, partyId: 'p_c', date: '2026-11-13', lines: [line(1)], createdById: 'u1' });
    expect(a.subtotal_paise).toBe(100000);
    expect(a.cgst_paise).toBe(9000);
    expect(a.sgst_paise).toBe(9000);
    expect(a.total_paise).toBe(118000);
    expect(a.doc_no).toMatch(/0001$/);
    expect(b.doc_no).toMatch(/0002$/);
    expect(docs.list({ docType: 'QUOTATION' }).counts.ALL).toBe(2);
  });

  it('quotation → sales order → two partial challans → invoice, with links', () => {
    const qt = docs.create({ docType: 'QUOTATION', branchId, partyId: 'p_c', date: '2026-11-13', lines: [line(10)], createdById: 'u1' });
    const so = convertTradeDocument(sql, deps, { documentId: qt.id, target: 'SALES_ORDER', createdById: 'u1', date: '2026-11-14' });
    expect(so.source.status).toBe('CONVERTED');
    const soDoc = docs.get(so.id);
    expect(soDoc.source_doc_no).toBe(qt.doc_no);

    const soLine = soDoc.lines[0].id;
    const dc1 = convertTradeDocument(sql, deps, { documentId: so.id, target: 'DELIVERY_CHALLAN', quantities: { [soLine]: 4000 }, createdById: 'u1' });
    expect(dc1.source.status).toBe('PARTIAL');
    const dc2 = convertTradeDocument(sql, deps, { documentId: so.id, target: 'DELIVERY_CHALLAN', createdById: 'u1' });
    expect(dc2.source.status).toBe('CONVERTED');
    expect(docs.get(dc2.id).lines[0].quantity_thousandths).toBe(6000);

    const inv = convertTradeDocument(sql, deps, { documentId: dc1.id, target: 'INVOICE', createdById: 'u1', date: '2026-11-15' });
    const invRow = sql.exec('SELECT * FROM invoices WHERE id = ?', inv.id).toArray()[0]!;
    expect(invRow.source_doc_no).toBe(docs.get(dc1.id).doc_no);
    expect(Number(invRow.total_paise)).toBe(47200);
    expect(() => convertTradeDocument(sql, deps, { documentId: dc1.id, target: 'INVOICE', createdById: 'u1' })).toThrow(/already fully converted/);
  });

  it('blocks conversions that make no sense and cancelled documents', () => {
    const dc = docs.create({ docType: 'DELIVERY_CHALLAN', branchId, partyId: 'p_c', date: '2026-11-13', lines: [line(1)], createdById: 'u1' });
    expect(() => convertTradeDocument(sql, deps, { documentId: dc.id, target: 'QUOTATION', createdById: 'u1' })).toThrow(/cannot be converted/);
    const qt = docs.create({ docType: 'QUOTATION', branchId, partyId: 'p_c', date: '2026-11-13', lines: [line(1)], createdById: 'u1' });
    docs.setStatus(qt.id, 'CANCELLED', 'u1');
    expect(() => convertTradeDocument(sql, deps, { documentId: qt.id, target: 'INVOICE', createdById: 'u1' })).toThrow(/cancelled/);
    expect(() => docs.setStatus(qt.id, 'OPEN', 'u1')).toThrow(/cannot be changed/);
  });

  it('refuses to invoice lines that are not from the product list', () => {
    const qt = docs.create({
      docType: 'QUOTATION', branchId, partyId: 'p_c', date: '2026-11-13', createdById: 'u1',
      lines: [{ name: 'Custom service', quantityThousandths: 1000, unitPricePaise: 5000, taxRateBasisPoints: 1800 }],
    });
    expect(() => convertTradeDocument(sql, deps, { documentId: qt.id, target: 'INVOICE', createdById: 'u1' })).toThrow(/product list/);
  });

  it('purchase order from an out-of-state vendor uses IGST and becomes a purchase bill', () => {
    const po = docs.create({ docType: 'PURCHASE_ORDER', branchId, partyId: 'p_v', date: '2026-11-13', lines: [line(5)], createdById: 'u1' });
    expect(po.igst_paise).toBe(9000);
    expect(po.cgst_paise).toBe(0);
    const bill = convertTradeDocument(sql, deps, { documentId: po.id, target: 'PURCHASE_BILL', createdById: 'u1' });
    expect(bill.no).toBeTruthy();
    expect(bill.source.status).toBe('CONVERTED');
    const row = sql.exec('SELECT source_doc_no FROM purchase_bills WHERE id = ?', bill.id).toArray()[0]!;
    expect(row.source_doc_no).toBe(po.doc_no);
  });

  it('writes an audit row for every change', () => {
    const qt = docs.create({ docType: 'QUOTATION', branchId, partyId: 'p_c', date: '2026-11-13', lines: [line(1)], createdById: 'u1' });
    docs.setStatus(qt.id, 'ACCEPTED', 'u2');
    const rows = sql.exec("SELECT action FROM audit_logs WHERE entity = 'trade_document' AND entity_id = ?", qt.id).toArray();
    expect(rows.map((r) => r.action)).toEqual(['CREATE', 'STATUS']);
  });
});
