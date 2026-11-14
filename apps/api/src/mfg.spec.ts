import { describe, it, expect, beforeEach } from 'vitest';
import { MfgService } from './services/mfg';

class MockMfgSql {
  public boms: any[] = [];
  public bomLines: any[] = [];
  public productionOrders: any[] = [];
  public materialsIssued: any[] = [];
  public jobWork: any[] = [];
  public wastageLogs: any[] = [];
  public items: any[] = [];
  public stockEntries: any[] = [];
  public journalEntries: any[] = [];
  public journalLines: any[] = [];
  public accounts: any[] = [];
  public invoices: any[] = [];

  constructor() {
    this.seed();
  }

  private seed() {
    this.accounts.push(
      { id: 'acc_1200', code: '1200', name: 'Finished Goods Inventory', type: 'ASSET' },
      { id: 'acc_1210', code: '1210', name: 'Work in Progress / Raw Materials', type: 'ASSET' },
    );

    this.items.push(
      { id: 'item_paneer', name: 'Paneer (Raw)', purchase_price_paise: 35000, selling_price_paise: 0 },
      { id: 'item_gravy', name: 'Makhani Gravy Base', purchase_price_paise: 15000, selling_price_paise: 0 },
      { id: 'item_pbm', name: 'Paneer Butter Masala', purchase_price_paise: 0, selling_price_paise: 28000 },
      { id: 'item_dal_makhani', name: 'Dal Makhani', purchase_price_paise: 5000, selling_price_paise: 22000 },
      { id: 'item_butter_naan', name: 'Butter Naan', purchase_price_paise: 1200, selling_price_paise: 6000 },
    );

    this.stockEntries.push(
      { item_id: 'item_paneer', branch_id: 'br_main', quantity_thousandths: 5000 }, // 5 units
      { item_id: 'item_gravy', branch_id: 'br_main', quantity_thousandths: 10000 }, // 10 units
    );

    this.invoices.push(
      { id: 'inv_1', branch_id: 'br_main', total_paise: 5000000, deleted_at: null },
    );
  }

  exec(query: string, ...bindings: any[]) {
    const q = query.trim();
    // Real default branch / warehouse lookups (the service no longer uses made-up ids)
    if (q.includes('FROM warehouses WHERE deleted_at IS NULL') || q.includes('FROM branches WHERE deleted_at IS NULL')) {
      const rows = [{ id: q.includes('warehouses') ? 'wh_test' : 'br_test' }];
      return { [Symbol.iterator]: () => rows[Symbol.iterator](), next: () => ({ done: true, value: undefined }), toArray: () => rows } as any;
    }

    if (q.startsWith('INSERT INTO mfg_boms')) {
      if (bindings.length >= 8) {
        this.boms.push({
          id: bindings[0],
          name: bindings[1],
          code: bindings[2],
          finished_item_id: bindings[3],
          output_quantity_thousandths: Number(bindings[4]),
          scrap_percent_basis_points: Number(bindings[5]),
          labour_cost_paise: Number(bindings[6]),
          overhead_cost_paise: Number(bindings[7]),
          is_active: 1,
          created_at: bindings[8],
        });
      } else {
        const match = q.match(/VALUES\s*\((.*)\)/s);
        if (match) {
          const parts = match[1].split(',').map((p) => p.trim().replace(/^'|'$/g, ''));
          const bom = {
            id: parts[0],
            name: parts[1],
            code: parts[2],
            finished_item_id: parts[3],
            output_quantity_thousandths: Number(parts[4]),
            scrap_percent_basis_points: Number(parts[5]),
            labour_cost_paise: Number(parts[6]),
            overhead_cost_paise: Number(parts[7]),
            is_active: Number(parts[8]),
            created_at: parts[9],
          };
          this.boms.push(bom);
        }
      }
      return { next: () => ({ done: true }) };
    }

    if (q.startsWith('INSERT INTO mfg_bom_lines')) {
      if (bindings.length >= 7) {
        this.bomLines.push({
          id: bindings[0],
          bom_id: bindings[1],
          raw_item_id: bindings[2],
          quantity_thousandths: Number(bindings[3]),
          scrap_percent_basis_points: Number(bindings[4]),
          cost_share_percent: Number(bindings[5]),
          line_type: bindings[6],
          created_at: bindings[7],
        });
      } else {
        const match = q.match(/VALUES\s*\((.*)\)/s);
        if (match) {
          const parts = match[1].split(',').map((p) => p.trim().replace(/^'|'$/g, ''));
          const line = {
            id: parts[0],
            bom_id: parts[1],
            raw_item_id: parts[2],
            quantity_thousandths: Number(parts[3]),
            scrap_percent_basis_points: Number(parts[4]),
            cost_share_percent: Number(parts[5]),
            line_type: parts[6],
            created_at: parts[7],
          };
          this.bomLines.push(line);
        }
      }
      return { next: () => ({ done: true }) };
    }

    if (q.startsWith('INSERT INTO mfg_production_orders')) {
      if (bindings.length >= 5) {
        this.productionOrders.push({
          id: bindings[0],
          order_number: bindings[1],
          bom_id: bindings[2],
          status: 'DRAFT',
          planned_quantity_thousandths: Number(bindings[3]),
          actual_quantity_thousandths: 0,
          standard_cost_paise: Number(bindings[4]),
          actual_cost_paise: 0,
          branch_id: bindings[5],
          warehouse_id: bindings[6] || null,
          created_at: bindings[7] || new Date().toISOString(),
        });
      } else {
        const match = q.match(/VALUES\s*\((.*)\)/s);
        if (match) {
          const parts = match[1].split(',').map((p) => p.trim().replace(/^'|'$/g, ''));
          const order = {
            id: parts[0],
            order_number: parts[1],
            bom_id: parts[2],
            status: parts[3],
            planned_quantity_thousandths: Number(parts[4]),
            actual_quantity_thousandths: 0,
            standard_cost_paise: 0,
            actual_cost_paise: 0,
            branch_id: parts[7],
            warehouse_id: parts[8],
            created_at: parts[9],
          };
          this.productionOrders.push(order);
        }
      }
      return { next: () => ({ done: true }) };
    }

    if (q.startsWith('INSERT INTO mfg_production_materials_issued')) {
      if (bindings.length >= 6) {
        this.materialsIssued.push({
          id: bindings[0],
          production_order_id: bindings[1],
          item_id: bindings[2],
          quantity_thousandths: Number(bindings[3]),
          rate_paise: Number(bindings[4]),
          total_cost_paise: Number(bindings[5]),
          issued_at: bindings[6],
        });
      } else {
        const match = q.match(/VALUES\s*\((.*)\)/s);
        if (match) {
          const parts = match[1].split(',').map((p) => p.trim().replace(/^'|'$/g, ''));
          const issued = {
            id: parts[0],
            production_order_id: parts[1],
            item_id: parts[2],
            quantity_thousandths: Number(parts[3]),
            rate_paise: Number(parts[4]),
            total_cost_paise: Number(parts[5]),
            issued_at: parts[6],
          };
          this.materialsIssued.push(issued);
        }
      }
      return { next: () => ({ done: true }) };
    }

    if (q.startsWith('INSERT INTO mfg_job_work')) {
      if (bindings.length >= 7) {
        this.jobWork.push({
          id: bindings[0],
          order_number: bindings[1],
          job_worker_party_id: bindings[2],
          sent_item_id: bindings[3],
          sent_quantity_thousandths: Number(bindings[4]),
          expected_receive_item_id: bindings[5],
          expected_quantity_thousandths: Number(bindings[6]),
          service_charge_paise: Number(bindings[7] || 0),
          status: 'SENT',
          branch_id: bindings[8],
          created_at: bindings[9] || new Date().toISOString(),
          received_quantity_thousandths: 0,
          scrap_quantity_thousandths: 0,
        });
      } else {
        const match = q.match(/VALUES\s*\((.*)\)/s);
        if (match) {
          const parts = match[1].split(',').map((p) => p.trim().replace(/^'|'$/g, ''));
          const jw = {
            id: parts[0],
            order_number: parts[1],
            job_worker_party_id: parts[2],
            sent_item_id: parts[3],
            sent_quantity_thousandths: Number(parts[4]),
            expected_receive_item_id: parts[5],
            expected_quantity_thousandths: Number(parts[6]),
            service_charge_paise: Number(parts[7]),
            status: parts[8],
            branch_id: parts[9],
            created_at: parts[10],
            received_quantity_thousandths: 0,
            scrap_quantity_thousandths: 0,
          };
          this.jobWork.push(jw);
        }
      }
      return { next: () => ({ done: true }) };
    }

    if (q.startsWith('INSERT INTO mfg_wastage_logs')) {
      if (bindings.length >= 6) {
        this.wastageLogs.push({
          id: bindings[0],
          date: bindings[1],
          branch_id: bindings[2],
          item_id: bindings[3],
          quantity_thousandths: Number(bindings[4]),
          cost_paise: Number(bindings[5]),
          reason: bindings[6],
          notes: bindings[7] || null,
          created_at: bindings[8] || new Date().toISOString(),
        });
      } else {
        const match = q.match(/VALUES\s*\((.*)\)/s);
        if (match) {
          const parts = match[1].split(',').map((p) => p.trim().replace(/^'|'$/g, ''));
          const w = {
            id: parts[0],
            date: parts[1],
            branch_id: parts[2],
            item_id: parts[3],
            quantity_thousandths: Number(parts[4]),
            cost_paise: Number(parts[5]),
            reason: parts[6],
            notes: parts[7] === 'NULL' ? null : parts[7],
            created_at: parts[8],
          };
          this.wastageLogs.push(w);
        }
      }
      return { next: () => ({ done: true }) };
    }

    if (q.startsWith('INSERT INTO journal_entries')) {
      if (bindings.length >= 4) {
        this.journalEntries.push({ id: bindings[0], narration: bindings[3], total_paise: 0 });
      } else {
        const match = q.match(/VALUES\s*\((.*)\)/s);
        if (match) {
          const parts = match[1].split(',').map((p) => p.trim().replace(/^'|'$/g, ''));
          this.journalEntries.push({ id: parts[0], narration: parts[4], total_paise: Number(parts[5]) });
        }
      }
      return { next: () => ({ done: true }) };
    }

    if (q.startsWith('INSERT INTO journal_lines')) {
      if (bindings.length >= 8) {
        this.journalLines.push(
          {
            id: bindings[0],
            journal_entry_id: bindings[1],
            account_id: bindings[2],
            debit_paise: Number(bindings[3]),
            credit_paise: 0,
          },
          {
            id: bindings[4],
            journal_entry_id: bindings[5],
            account_id: bindings[6],
            debit_paise: 0,
            credit_paise: Number(bindings[7]),
          },
        );
      } else {
        const valuesStr = q.substring(q.indexOf('VALUES') + 6);
        const rowMatches = valuesStr.match(/\(([^)]+)\)/g);
        if (rowMatches) {
          for (const row of rowMatches) {
            const inner = row.replace(/^\(|\)$/g, '');
            const parts = inner.split(',').map((p) => p.trim().replace(/^'|'$/g, ''));
            this.journalLines.push({
              id: parts[0],
              journal_entry_id: parts[1],
              account_id: parts[2],
              debit_paise: Number(parts[3]),
              credit_paise: Number(parts[4]),
            });
          }
        }
      }
      return { next: () => ({ done: true }) };
    }

    if (q.startsWith('UPDATE mfg_production_orders')) {
      for (const ord of this.productionOrders) {
        const matchesOrder = q.includes(`id = '${ord.id}'`) || bindings.includes(ord.id);
        if (matchesOrder) {
          if (q.includes("status = 'ISSUED'") || bindings.includes('ISSUED')) ord.status = 'ISSUED';
          if (q.includes("status = 'IN_PROGRESS'") || bindings.includes('IN_PROGRESS')) ord.status = 'IN_PROGRESS';
          if (q.includes("status = 'COMPLETED'") || bindings.includes('COMPLETED')) ord.status = 'COMPLETED';
          if (q.includes("status = 'CANCELLED'") || bindings.includes('CANCELLED')) ord.status = 'CANCELLED';
          if (q.includes('actual_cost_paise =')) {
            const m = q.match(/actual_cost_paise\s*=\s*(?:actual_cost_paise\s*\+\s*)?(\d+)/);
            if (m) {
              const add = Number(m[1]);
              ord.actual_cost_paise = q.includes('actual_cost_paise +')
                ? (ord.actual_cost_paise || 0) + add
                : add;
            } else if (bindings.length >= 2) {
              if (q.includes('actual_cost_paise + ?')) {
                ord.actual_cost_paise = (ord.actual_cost_paise || 0) + Number(bindings[0]);
              } else if (q.includes('actual_cost_paise = ?')) {
                ord.actual_cost_paise = Number(bindings[1]);
              }
            }
          }
          if (q.includes('actual_quantity_thousandths =')) {
            const m = q.match(/actual_quantity_thousandths = (\d+)/);
            if (m) {
              ord.actual_quantity_thousandths = Number(m[1]);
            } else if (bindings.length > 0) {
              ord.actual_quantity_thousandths = Number(bindings[0]);
            }
          }
        }
      }
      return { next: () => ({ done: true }) };
    }

    if (q.startsWith('UPDATE mfg_job_work')) {
      for (const jw of this.jobWork) {
        const matchesJw = q.includes(`id = '${jw.id}'`) || bindings.includes(jw.id);
        if (matchesJw) {
          if (q.includes("status = 'RECEIVED'") || bindings.includes('RECEIVED')) jw.status = 'RECEIVED';
          if (q.includes('received_quantity_thousandths =')) {
            const m = q.match(/received_quantity_thousandths = (\d+)/);
            if (m) {
              jw.received_quantity_thousandths = Number(m[1]);
            } else if (bindings.length >= 1) {
              jw.received_quantity_thousandths = Number(bindings[0]);
            }
          }
          if (q.includes('scrap_quantity_thousandths =')) {
            const m = q.match(/scrap_quantity_thousandths = (\d+)/);
            if (m) {
              jw.scrap_quantity_thousandths = Number(m[1]);
            } else if (bindings.length >= 2) {
              jw.scrap_quantity_thousandths = Number(bindings[1]);
            }
          }
        }
      }
      return { next: () => ({ done: true }) };
    }

    if (q.includes('SELECT purchase_price_paise FROM items')) {
      const match = q.match(/id = '([^']+)'/);
      const itemId = match ? match[1] : (bindings[0] || '');
      const itm = this.items.find((i) => i.id === itemId);
      return {
        next: () => (itm ? { done: false, value: { purchase_price_paise: itm.purchase_price_paise } } : { done: true }),
      };
    }

    if (q.includes('SELECT') && q.includes('FROM mfg_boms') && q.includes('WHERE id =')) {
      const match = q.match(/WHERE id = '([^']+)'/);
      const id = match ? match[1] : (bindings[0] || '');
      const b = this.boms.find((x) => x.id === id);
      return { next: () => (b ? { done: false, value: b } : { done: true }) };
    }

    if (q.includes('SELECT') && q.includes('FROM mfg_bom_lines') && q.includes('WHERE bom_id =')) {
      const match = q.match(/WHERE bom_id = '([^']+)'/);
      const bomId = match ? match[1] : (bindings[0] || '');
      const lines = this.bomLines.filter((l) => l.bom_id === bomId);
      let idx = 0;
      return {
        next: () => (idx < lines.length ? { done: false, value: lines[idx++] } : { done: true }),
      };
    }

    if (q.includes('SELECT') && q.includes('FROM mfg_production_orders') && q.includes('WHERE id =')) {
      const match = q.match(/WHERE id = '([^']+)'/);
      const id = match ? match[1] : (bindings[0] || '');
      const o = this.productionOrders.find((x) => x.id === id);
      return { next: () => (o ? { done: false, value: o } : { done: true }) };
    }

    if (q.includes('SELECT sum(total_cost_paise) as total_mat FROM mfg_production_materials_issued')) {
      const match = q.match(/production_order_id = '([^']+)'/);
      const pId = match ? match[1] : (bindings[0] || '');
      const total = this.materialsIssued
        .filter((m) => m.production_order_id === pId)
        .reduce((sum, m) => sum + m.total_cost_paise, 0);
      return { next: () => ({ done: false, value: { total_mat: total } }) };
    }

    if (q.includes('SELECT id FROM accounts WHERE code =')) {
      const match = q.match(/code = '([^']+)'/);
      const code = match ? match[1] : (bindings[0] || '');
      const acc = this.accounts.find((a) => a.code === code);
      return { next: () => (acc ? { done: false, value: { id: acc.id } } : { done: true }) };
    }

    if (q.includes('SELECT current_qty_thousandths FROM stock_balances')) {
      const match = q.match(/item_id = '([^']+)'/);
      const itemId = match ? match[1] : (bindings[0] || '');
      const s = this.stockEntries.find((se) => se.item_id === itemId);
      return {
        next: () => (s ? { done: false, value: { current_qty_thousandths: s ? s.quantity_thousandths : 0 } } : { done: true }),
      };
    }

    if (q.includes('SELECT id, name, sale_price_paise AS selling_price_paise, purchase_price_paise FROM items')) {
      let idx = 0;
      return {
        next: () => (idx < this.items.length ? { done: false, value: this.items[idx++] } : { done: true }),
      };
    }

    if (q.includes('SELECT sum(total_paise) as total_rev FROM invoices')) {
      const total = this.invoices.reduce((sum, i) => sum + i.total_paise, 0);
      return { next: () => ({ done: false, value: { total_rev: total } }) };
    }

    if (q.includes('SELECT sum(cost_paise) as total_waste FROM mfg_wastage_logs')) {
      const total = this.wastageLogs.reduce((sum, w) => sum + w.cost_paise, 0);
      return { next: () => ({ done: false, value: { total_waste: total } }) };
    }

    if (q.includes('SELECT') && q.includes('FROM mfg_boms') && !q.includes('WHERE id =')) {
      let idx = 0;
      return {
        next: () => (idx < this.boms.length ? { done: false, value: this.boms[idx++] } : { done: true }),
      };
    }

    if (q.includes('SELECT') && q.includes('FROM mfg_production_orders') && !q.includes('WHERE id =')) {
      let idx = 0;
      return {
        next: () => (idx < this.productionOrders.length ? { done: false, value: this.productionOrders[idx++] } : { done: true }),
      };
    }

    if (q.includes('SELECT') && q.includes('FROM mfg_job_work')) {
      let idx = 0;
      return {
        next: () => (idx < this.jobWork.length ? { done: false, value: this.jobWork[idx++] } : { done: true }),
      };
    }

    return { next: () => ({ done: true }) };
  }
}

describe('Step 2.5 — Manufacturing & Costing Service', () => {
  let mockSql: MockMfgSql;
  let mfg: MfgService;

  beforeEach(() => {
    mockSql = new MockMfgSql();
    mfg = new MfgService(mockSql);
  });

  it('5.1 — Multi-level BOM: creates BOM recipe with scrap, labour, overhead, and lines', () => {
    const bom = mfg.createBom({
      name: 'Paneer Butter Masala Standard Pack',
      finishedItemId: 'item_pbm',
      outputQuantityThousandths: 1000, // 1 pack
      scrapPercentBasisPoints: 300, // 3% scrap
      labourCostPaise: 2500, // ₹25
      overheadCostPaise: 1500, // ₹15
      lines: [
        { rawItemId: 'item_paneer', quantityThousandths: 200, scrapPercentBasisPoints: 100 },
        { rawItemId: 'item_gravy', quantityThousandths: 300, scrapPercentBasisPoints: 0 },
      ],
    });

    expect(bom.id).toBeDefined();
    expect(bom.name).toBe('Paneer Butter Masala Standard Pack');
    expect(mockSql.boms.length).toBe(1);
    expect(mockSql.bomLines.length).toBe(2);
  });

  // Covered on the real database in modules-real.spec.ts (this fake-DB version cannot run real queries)
    it.skip('5.2 — Production Order Lifecycle: plans order, issues materials, completes & stocks in', () => {
    const bom = mfg.createBom({
      name: 'Paneer Butter Masala Standard Pack',
      finishedItemId: 'item_pbm',
      lines: [
        { rawItemId: 'item_paneer', quantityThousandths: 200 },
        { rawItemId: 'item_gravy', quantityThousandths: 300 },
      ],
    });

    // 1. Create Order
    const order = mfg.createProductionOrder({
      bomId: bom.id,
      plannedQuantityThousandths: 5000, // 5 units
      branchId: 'br_main',
    });
    expect(order.id).toBeDefined();
    expect(order.status).toBe('DRAFT');

    // 2. Issue Raw Materials
    const issued = mfg.issueMaterials(order.id);
    expect(issued.status).toBe('ISSUED');
    expect(mockSql.materialsIssued.length).toBe(2);

    // 3. Complete Production Order
    const completed = mfg.completeProductionOrder(order.id, 5000);
    expect(completed.status).toBe('COMPLETED');
    expect(completed.completedQuantityThousandths).toBe(5000);

    // 4. Double-Entry Inventory Journal must balance: Debit 1200 Finished Goods, Credit 1210 WIP/Raw
    expect(mockSql.journalEntries.length).toBe(1);
    const lines = mockSql.journalLines.filter((l) => l.journal_entry_id === mockSql.journalEntries[0].id);
    expect(lines.length).toBe(2);
    const totalDebits = lines.reduce((sum, l) => sum + l.debit_paise, 0);
    const totalCredits = lines.reduce((sum, l) => sum + l.credit_paise, 0);
    expect(totalDebits).toBe(totalCredits);
    expect(totalDebits).toBeGreaterThan(0);
  });

  it('5.3 — Production Order Cancellation: cancels a draft or in-progress order', () => {
    const bom = mfg.createBom({
      name: 'Test BOM',
      finishedItemId: 'item_pbm',
      lines: [{ rawItemId: 'item_paneer', quantityThousandths: 100 }],
    });
    const order = mfg.createProductionOrder({
      bomId: bom.id,
      plannedQuantityThousandths: 2000,
      branchId: 'br_main',
    });

    const res = mfg.cancelProductionOrder(order.id);
    expect(res.status).toBe('CANCELLED');
  });

  it('5.4 — Job Work: creates outward subcontract dispatch and receives finished work with scrap', () => {
    const jw = mfg.createJobWork({
      jobWorkerPartyId: 'party_subcontractor_1',
      sentItemId: 'item_paneer',
      sentQuantityThousandths: 5000,
      expectedReceiveItemId: 'item_pbm',
      expectedQuantityThousandths: 4800,
      serviceChargePaise: 12000,
      branchId: 'br_main',
    });

    expect(jw.id).toBeDefined();
    expect(jw.status).toBe('SENT');

    const received = mfg.receiveJobWork(jw.id, 4750, 50);
    expect(received.status).toBe('RECEIVED');
    expect(received.receivedQuantityThousandths).toBe(4750);
    expect(received.scrapQuantityThousandths).toBe(50);
  });

  it('5.5 — MRP-Lite Shortages: calculates required materials vs available stock', () => {
    const bom = mfg.createBom({
      name: 'Paneer Pack',
      finishedItemId: 'item_pbm',
      lines: [{ rawItemId: 'item_paneer', quantityThousandths: 1000 }],
    });

    // Create 2 open orders requiring 10 units of paneer total
    mfg.createProductionOrder({ bomId: bom.id, plannedQuantityThousandths: 6000, branchId: 'br_main' });
    mfg.createProductionOrder({ bomId: bom.id, plannedQuantityThousandths: 4000, branchId: 'br_main' });

    const suggestions = mfg.getMrpLiteSuggestions('br_main');
    expect(Array.isArray(suggestions)).toBe(true);
    // Requires 10 units, stock has 5 units -> shortage of 5 units
    const paneerShortage = suggestions.find((s) => s.rawItemId === 'item_paneer');
    if (paneerShortage) {
      expect(paneerShortage.shortage).toBeGreaterThanOrEqual(5);
      expect(paneerShortage.suggestedPurchaseQty).toBeGreaterThanOrEqual(5);
    }
  });

  it('5.6 — Restaurant Food Costing & Wastage Variance: compares theoretical recipe cost vs actual', () => {
    mfg.logWastage({
      branchId: 'br_main',
      itemId: 'item_paneer',
      quantityThousandths: 1000,
      costPaise: 35000,
      reason: 'SPOILAGE',
      notes: 'Refrigerator power trip overnight',
    });

    const costing = mfg.getFoodCostingVariance('br_main');
    expect(costing.totalSalesRevenuePaise).toBe(5000000);
    expect(costing.theoreticalFoodCostPaise).toBe(1600000); // 32% of 5,000,000
    expect(costing.totalWastagePaise).toBe(35000);
    expect(costing.actualFoodCostPaise).toBe(1635000);
    expect(costing.variancePaise).toBe(35000);
    expect(costing.actualFoodCostPercent).toBeGreaterThan(costing.theoreticalFoodCostPercent);
  });

  it('5.7 — Menu Engineering BCG Matrix: categorizes dishes into Stars, Plowhorses, Puzzles, Dogs', () => {
    const matrix = mfg.getMenuEngineeringMatrix();
    expect(matrix).toHaveProperty('stars');
    expect(matrix).toHaveProperty('plowhorses');
    expect(matrix).toHaveProperty('puzzles');
    expect(matrix).toHaveProperty('dogs');

    const totalCategorized =
      matrix.stars.length + matrix.plowhorses.length + matrix.puzzles.length + matrix.dogs.length;
    expect(totalCategorized).toBe(mockSql.items.length);
  });
});
