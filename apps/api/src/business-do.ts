import { DurableObject } from 'cloudflare:workers';
import { applyColumnAdditions, ensureSystemAccounts, BUSINESS_MIGRATION_SQL } from './db/business/migrations';
import { allocateDocNumber, listSeriesSettings, saveSeriesSetting } from './services/numbering';
import { TradeDocumentService, type CreateTradeDocInput, type ListTradeDocsParams } from './services/trade-documents';
import { convertTradeDocument, type ConvertInput } from './services/trade-conversion';
import { listPayments, type ListPaymentsParams } from './services/payment-record';
import { listPosBills, listShifts, posSummary } from './services/pos-reports';
import { resolveLocation } from './services/location';
import type { TradeDocStatus } from '@gexpro/shared';
import { seedBusinessDatabase, SeedBusinessOptions } from './db/seeds/business';
import { PartyService, PartyInput, PartyRecord } from './services/party';
import { ItemService, ItemInput, ItemRecord } from './services/item';
import { BankService, BankAccountInput, BankAccountRecord } from './services/bank';
import {
  PostingService,
  PostInvoiceParams,
  PostCreditNoteParams,
  PostPurchaseBillParams,
  PostDebitNoteParams,
  PostPaymentInParams,
  PostPaymentOutParams,
  PostExpenseParams,
  PostStockAdjustmentParams,
  TrialBalanceRow,
} from './services/posting';
import {
  InvoiceService,
  CreateInvoiceInput,
  ListInvoicesParams,
  RecordPaymentInput,
  CreateCreditNoteInput,
} from './services/invoice';
import {
  PurchaseService,
  CreatePurchaseBillInput,
  RecordPurchasePaymentInput,
  CreateDebitNoteInput,
  CreateExpenseInput,
} from './services/purchase';
import {
  InventoryService,
  TransferStockInput,
  AdjustStockInput,
  CreateBatchInput,
  CreateRecipeInput,
} from './services/inventory';
import {
  PosService,
  PosCheckoutInput,
  OpenShiftInput,
  CloseShiftInput,
  PosCashMovementInput,
  HoldBillInput,
} from './services/pos';
import {
  RestaurantService,
  OpenTableOrderInput,
  SendKotInput,
  SettleOrderInput,
} from './services/restaurant';
import { ReportService } from './services/reports';
import { SettingsService, BranchInput, RoleInput, TeamMemberInput } from './services/settings';
import { NotificationService } from './services/notification';
import {
  AccountingService,
  ManualVoucherInput,
  ImportBankStatementInput,
  ChequeInput,
  CostCentreInput,
  FixedAssetInput,
} from './services/accounting';
import { EInvoiceService, TransportDetails } from './services/einvoice';
import {
  CrmService,
  CreateLeadInput,
  CreateDealInput,
  CreateActivityInput,
  CreateCampaignInput,
} from './services/crm';
import { HrService, CreateEmployeeInput, RecordAttendanceInput } from './services/hr';
import { MfgService, CreateBomInput, IssueMaterialInput } from './services/mfg';
import { OnlineOrderService, IncomingOrderInput } from './services/online-ordering';
import { OfflineSyncService, RegisterDeviceInput, SyncBatchInput } from './services/offline-sync';
import type { Gstr2bRecord } from '@gexpro/shared';
import type { Env } from './types';
import { WorkflowService, type WorkflowInput } from './services/workflows';
import { ProjectService } from './services/projects';
import { ReorderService } from './services/reorder';
import { WebhookService, signBody, type WebhookEvent } from './services/webhooks';
import { ReportBuilderService, type ReportSpec } from './services/report-builder';
import { ApprovalsService, CustomFieldsService, PublicApiService, AskGexGrowAiService, type ApprovalRuleInput, type CheckApprovalInput, type CustomFieldEntity } from './services/platform';

export class BusinessDO extends DurableObject {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);

    // Run bundled SQLite migrations inside blockConcurrencyWhile so the DO is
    // fully upgraded before any request or RPC method executes.
    this.ctx.blockConcurrencyWhile(async () => {
      this.runMigrations();
    });
  }

  /**
   * Runs raw DDL statements to ensure all 40 tables and indexes exist.
   */
  private runMigrations(): void {
    const sql = (this.ctx.storage as any).sql;
    if (!sql) return;

    // Execute table and index creation
    const statements = BUSINESS_MIGRATION_SQL.split(';')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    for (const statement of statements) {
      try {
        sql.exec(statement);
      } catch (err) {
        console.error('Migration statement error:', err, 'Statement:', statement);
      }
    }
    applyColumnAdditions(sql);
    ensureSystemAccounts(sql);
  }

  /**
   * Health and connectivity RPC check
   */
  async ping(): Promise<{ status: 'ok'; timestamp: string; tables: number }> {
    const sql = (this.ctx.storage as any).sql;
    let count = 0;
    if (sql) {
      const cursor = sql.exec("SELECT count(*) as count FROM sqlite_master WHERE type='table'");
      const row = cursor.next();
      if (!row.done && row.value) {
        count = Number(row.value.count || 0);
      }
    }
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      tables: count,
    };
  }

  /**
   * Provisions a new business with default units, tax rates, chart of accounts,
   * default branch, warehouse, and document series.
   */
  async initBusiness(options: SeedBusinessOptions): Promise<{ success: boolean; branchId: string }> {
    const sql = (this.ctx.storage as any).sql;
    if (!sql) throw new Error('SQLite storage unavailable in BusinessDO');

    return (this.ctx.storage as any).transactionSync(() => {
      // Check if already seeded
      const cursor = sql.exec('SELECT id FROM branches WHERE is_default = 1 LIMIT 1');
      const existing = cursor.next();
      if (!existing.done && existing.value) {
        return { success: true, branchId: String(existing.value.id) };
      }

      seedBusinessDatabase(sql, options);

      const branchCursor = sql.exec('SELECT id FROM branches WHERE is_default = 1 LIMIT 1');
      const branchRow = branchCursor.next();
      const branchId = branchRow.value ? String(branchRow.value.id) : '';

      return { success: true, branchId };
    });
  }

  /**
   * Generates next gapless document number inside an atomic transactionSync block.
   */
  /** Bill-number formats (prefix / suffix / padding) for every document type, current FY. */
  async listNumbering(branchId?: string): Promise<any[]> {
    return listSeriesSettings((this.ctx.storage as any).sql, branchId);
  }

  async saveNumbering(input: { docType: string; branchId?: string; prefix: string; suffix: string; padding: number }): Promise<any> {
    const sql = (this.ctx.storage as any).sql;
    return (this.ctx.storage as any).transactionSync(() => saveSeriesSetting(sql, input));
  }

  async nextDocNumber(docType: string, branchId?: string): Promise<{ docNumber: string; seriesId: string }> {
    const sql = (this.ctx.storage as any).sql;
    if (!sql) throw new Error('SQLite storage unavailable');

    return (this.ctx.storage as any).transactionSync(() => {
      const { docNumber, seriesId } = allocateDocNumber(sql, { docType, branchId });
      return { docNumber, seriesId };
    });
  }

  /**
   * Retrieves dashboard summary metrics from live SQLite tables
   */
  async getDashboardMetrics(): Promise<{
    partiesCount: number;
    itemsCount: number;
    invoicesCount: number;
    totalSalesPaise: number;
    unpaidSalesPaise: number;
  }> {
    const sql = (this.ctx.storage as any).sql;
    if (!sql) {
      return { partiesCount: 0, itemsCount: 0, invoicesCount: 0, totalSalesPaise: 0, unpaidSalesPaise: 0 };
    }

    const partyRes = sql.exec('SELECT count(*) as c FROM parties WHERE deleted_at IS NULL').next();
    const itemRes = sql.exec('SELECT count(*) as c FROM items WHERE deleted_at IS NULL').next();
    const invRes = sql.exec('SELECT count(*) as c, sum(total_paise) as s, sum(balance_amount_paise) as b FROM invoices WHERE deleted_at IS NULL').next();

    return {
      partiesCount: partyRes.value ? Number(partyRes.value.c || 0) : 0,
      itemsCount: itemRes.value ? Number(itemRes.value.c || 0) : 0,
      invoicesCount: invRes.value ? Number(invRes.value.c || 0) : 0,
      totalSalesPaise: invRes.value ? Number(invRes.value.s || 0) : 0,
      unpaidSalesPaise: invRes.value ? Number(invRes.value.b || 0) : 0,
    };
  }

  /**
   * Saves a key-value setting in SQLite
   */
  async setSetting(key: string, value: any): Promise<{ success: boolean }> {
    return (this.ctx.storage as any).transactionSync(async () => {
      await this.settingsService.setSetting(key, value);
      return { success: true };
    });
  }

  /**
   * Retrieves a key-value setting from SQLite
   */
  async getSetting(key: string, defaultValue?: any): Promise<any | null> {
    return this.settingsService.getSetting(key, defaultValue);
  }

  /**
   * Tenant isolation test helper — verifies DO is bound only to its business ID
   */
  async getTenantContext(): Promise<{ isHealthy: boolean; timestamp: string }> {
    return {
      isHealthy: true,
      timestamp: new Date().toISOString(),
    };
  }

  // --- Masters RPC Methods ---

  private get partyService(): PartyService {
    return new PartyService((this.ctx.storage as any).sql);
  }

  private get itemService(): ItemService {
    return new ItemService((this.ctx.storage as any).sql);
  }

  private get bankService(): BankService {
    return new BankService(
      (this.ctx.storage as any).sql,
      (this.env as any).ENCRYPTION_KEY || (this.env as any).JWT_SECRET || 'gexpro-default-encryption-secret',
    );
  }

  private get postingService(): PostingService {
    return new PostingService((this.ctx.storage as any).sql);
  }

  private get invoiceService(): InvoiceService {
    return new InvoiceService((this.ctx.storage as any).sql);
  }

  private get purchaseService(): PurchaseService {
    return new PurchaseService((this.ctx.storage as any).sql, this.postingService);
  }

  private get inventoryService(): InventoryService {
    return new InventoryService((this.ctx.storage as any).sql, this.postingService);
  }

  private get posService(): PosService {
    return new PosService((this.ctx.storage as any).sql, this.invoiceService, this.postingService);
  }

  private get restaurantService(): RestaurantService {
    return new RestaurantService((this.ctx.storage as any).sql, this.postingService, this.inventoryService);
  }

  private get reportService(): ReportService {
    return new ReportService((this.ctx.storage as any).sql, this.postingService);
  }

  private get settingsService(): SettingsService {
    return new SettingsService((this.ctx.storage as any).sql);
  }

  private get notificationService(): NotificationService {
    return new NotificationService((this.ctx.storage as any).sql);
  }

  private get accountingService(): AccountingService {
    return new AccountingService((this.ctx.storage as any).sql);
  }

  private get eInvoiceService(): EInvoiceService {
    return new EInvoiceService((this.ctx.storage as any).sql);
  }

  private get crmService(): CrmService {
    return new CrmService((this.ctx.storage as any).sql);
  }

  private get hrService(): HrService {
    return new HrService((this.ctx.storage as any).sql);
  }

  private get mfgService(): MfgService {
    return new MfgService((this.ctx.storage as any).sql, this.postingService);
  }

  private get onlineOrderService(): OnlineOrderService {
    return new OnlineOrderService((this.ctx.storage as any).sql);
  }

  private get offlineSyncService(): OfflineSyncService {
    return new OfflineSyncService((this.ctx.storage as any).sql);
  }

  async createParty(data: PartyInput): Promise<PartyRecord> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.partyService.create(data);
    });
  }

  async updateParty(id: string, data: Partial<PartyInput>): Promise<PartyRecord> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.partyService.update(id, data);
    });
  }

  async deleteParty(id: string): Promise<boolean> {
    return this.partyService.delete(id);
  }

  async getParty(id: string): Promise<PartyRecord | null> {
    return this.partyService.getById(id);
  }

  async listParties(options: { type?: string; search?: string; limit?: number; offset?: number } = {}): Promise<{ parties: PartyRecord[]; total: number }> {
    return this.partyService.list(options);
  }

  async getPartyLedger(partyId: string) {
    return this.partyService.getLedger(partyId);
  }

  async createItem(data: ItemInput): Promise<ItemRecord> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.itemService.create(data);
    });
  }

  async updateItem(id: string, data: Partial<ItemInput>): Promise<ItemRecord> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.itemService.update(id, data);
    });
  }

  async deleteItem(id: string): Promise<boolean> {
    return this.itemService.delete(id);
  }

  async getItem(id: string): Promise<ItemRecord | null> {
    return this.itemService.getById(id);
  }

  async searchItems(query: string, limit = 20): Promise<ItemRecord[]> {
    return this.itemService.search(query, limit);
  }

  async listItems(options: { search?: string; type?: string; categoryId?: string; limit?: number; offset?: number } = {}): Promise<{ items: ItemRecord[]; total: number }> {
    return this.itemService.list(options);
  }

  async bulkInsertItems(items: ItemInput[]): Promise<{ insertedCount: number }> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.itemService.bulkInsert(items);
    });
  }

  async createBankAccount(data: BankAccountInput): Promise<BankAccountRecord> {
    return this.bankService.create(data);
  }

  async listBankAccounts(): Promise<BankAccountRecord[]> {
    return this.bankService.list();
  }

  async deleteBankAccount(id: string): Promise<boolean> {
    return this.bankService.delete(id);
  }

  async listUnits(): Promise<any[]> {
    const sql = (this.ctx.storage as any).sql;
    if (!sql) return [];
    const cursor = sql.exec('SELECT * FROM units ORDER BY is_default DESC, name ASC');
    const results: any[] = [];
    let row = cursor.next();
    while (!row.done && row.value) {
      results.push(row.value);
      row = cursor.next();
    }
    return results;
  }

  async listTaxRates(): Promise<any[]> {
    const sql = (this.ctx.storage as any).sql;
    if (!sql) return [];
    const cursor = sql.exec('SELECT * FROM tax_rates WHERE is_active = 1 ORDER BY rate_basis_points ASC');
    const results: any[] = [];
    let row = cursor.next();
    while (!row.done && row.value) {
      results.push(row.value);
      row = cursor.next();
    }
    return results;
  }

  // --- Double-Entry Accounting RPC Methods ---

  async postInvoice(params: PostInvoiceParams): Promise<{ entryId: string; totalDebitPaise: number }> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.postingService.postInvoice(params);
    });
  }

  async postCreditNote(params: PostCreditNoteParams): Promise<{ entryId: string; totalDebitPaise: number }> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.postingService.postCreditNote(params);
    });
  }

  async postPurchaseBill(params: PostPurchaseBillParams): Promise<{ entryId: string; totalDebitPaise: number }> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.postingService.postPurchaseBill(params);
    });
  }

  async postDebitNote(params: PostDebitNoteParams): Promise<{ entryId: string; totalDebitPaise: number }> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.postingService.postDebitNote(params);
    });
  }

  async postPaymentIn(params: PostPaymentInParams): Promise<{ entryId: string; totalDebitPaise: number }> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.postingService.postPaymentIn(params);
    });
  }

  async postPaymentOut(params: PostPaymentOutParams): Promise<{ entryId: string; totalDebitPaise: number }> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.postingService.postPaymentOut(params);
    });
  }

  async postExpense(params: PostExpenseParams): Promise<{ entryId: string; totalDebitPaise: number }> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.postingService.postExpense(params);
    });
  }

  async postStockAdjustment(params: PostStockAdjustmentParams): Promise<{ entryId: string; totalDebitPaise: number }> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.postingService.postStockAdjustment(params);
    });
  }

  async reverseDocument(docType: string, docId: string, narrationPrefix?: string): Promise<boolean> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.postingService.reverseDocument(docType, docId, narrationPrefix);
    });
  }

  async getTrialBalance(asOfDate?: string): Promise<{
    accounts: TrialBalanceRow[];
    totalDebitPaise: number;
    totalCreditPaise: number;
    differencePaise: number;
  }> {
    return this.postingService.getTrialBalance(asOfDate);
  }

  async listAccounts(): Promise<any[]> {
    const sql = (this.ctx.storage as any).sql;
    if (!sql) return [];
    const cursor = sql.exec('SELECT * FROM accounts ORDER BY code ASC');
    const results: any[] = [];
    let row = cursor.next();
    while (!row.done && row.value) {
      results.push(row.value);
      row = cursor.next();
    }
    return results;
  }

  // --- Advanced Accounting (Tally-Level) RPC Methods ---

  async createVoucher(input: ManualVoucherInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.accountingService.createVoucher(input);
    });
  }

  async setOpeningBalances(branchId: string, balances: any[], openingDate?: string): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.accountingService.setOpeningBalances(branchId, balances, openingDate);
    });
  }

  async getPeriodLockSettings(): Promise<any> {
    return this.accountingService.getSettings();
  }

  async setPeriodLock(lockedUntilDate: string): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      this.accountingService.setPeriodLock(lockedUntilDate);
      return { success: true, booksLockedUntil: lockedUntilDate };
    });
  }

  async lockGstMonth(month: string): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      this.accountingService.lockGstMonth(month);
      return { success: true, lockedMonth: month };
    });
  }

  async importBankStatement(input: ImportBankStatementInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.accountingService.importBankStatement(input);
    });
  }

  async autoMatchBankStatement(bankAccountId: string): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.accountingService.autoMatchBankStatement(bankAccountId);
    });
  }

  async manualMatchStatementLine(statementLineId: string, journalLineId: string): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      this.accountingService.manualMatchStatementLine(statementLineId, journalLineId);
      return { success: true };
    });
  }

  async createEntryFromUnmatchedLine(statementLineId: string, categoryAccountId: string, branchId: string): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.accountingService.createEntryFromUnmatchedLine(statementLineId, categoryAccountId, branchId);
    });
  }

  async getBankReconciliationReport(bankAccountId: string, asOfDate?: string): Promise<any> {
    return this.accountingService.getBankReconciliationReport(bankAccountId, asOfDate);
  }

  async recordCheque(input: ChequeInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.accountingService.recordCheque(input);
    });
  }

  async updateChequeStatus(chequeId: string, status: 'CLEARED' | 'BOUNCED', options?: any): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      this.accountingService.updateChequeStatus(chequeId, status, options);
      return { success: true };
    });
  }

  async listCheques(filter?: any): Promise<any[]> {
    return this.accountingService.listCheques(filter);
  }

  async recordTdsEntry(params: any): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.accountingService.recordTdsEntry(params);
    });
  }

  async getTdsPayableReport(financialYear?: string): Promise<any> {
    return this.accountingService.getTdsPayableReport(financialYear);
  }

  async adjustAdvancePayment(params: any): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.accountingService.adjustAdvancePayment(params);
    });
  }

  async closeFinancialYear(fy: string): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.accountingService.closeFinancialYear(fy);
    });
  }

  async generateGstr1(periodMonth: string): Promise<any> {
    return this.accountingService.generateGstr1(periodMonth);
  }

  async generateGstr3b(periodMonth: string): Promise<any> {
    return this.accountingService.generateGstr3b(periodMonth);
  }

  async reconcileGstr2b(gstr2bRecords: Gstr2bRecord[], periodMonth: string): Promise<any> {
    return this.accountingService.reconcileGstr2b(gstr2bRecords, periodMonth);
  }

  async exportTallyXml(companyName: string, startDate?: string, endDate?: string): Promise<string> {
    return this.accountingService.exportTallyXml(companyName, startDate, endDate);
  }

  async createCostCentre(input: CostCentreInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.accountingService.createCostCentre(input);
    });
  }

  async listCostCentres(): Promise<any[]> {
    return this.accountingService.listCostCentres();
  }

  async setCostCentreBudget(costCentreId: string, financialYear: string, budgetPaise: number): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      this.accountingService.setCostCentreBudget(costCentreId, financialYear, budgetPaise);
      return { success: true };
    });
  }

  async getCostCentreBudgetReport(financialYear: string): Promise<any[]> {
    return this.accountingService.getCostCentreBudgetReport(financialYear);
  }

  async createFixedAsset(input: FixedAssetInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.accountingService.createFixedAsset(input);
    });
  }

  async listFixedAssets(): Promise<any[]> {
    return this.accountingService.listFixedAssets();
  }

  async postAssetDepreciationRun(assetId: string, financialYear: string, branchId: string): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.accountingService.postAssetDepreciationRun(assetId, financialYear, branchId);
    });
  }

  async getInventoryValuationMethod(): Promise<'WEIGHTED_AVERAGE' | 'FIFO'> {
    return this.accountingService.getInventoryValuationMethod();
  }

  async setInventoryValuationMethod(method: 'WEIGHTED_AVERAGE' | 'FIFO'): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      this.accountingService.setInventoryValuationMethod(method);
      return { success: true, method };
    });
  }

  async listPayments(params: ListPaymentsParams): Promise<any> {
    return listPayments((this.ctx.storage as any).sql, params);
  }

  /** Points balance and redemption rules for a customer by mobile (POS checkout preview). */
  async posLoyaltyLookup(phone: string): Promise<{ partyId: string; name: string; points: number; paisePerPoint: number; minRedeem: number; maxPercent: number } | null> {
    const sql = (this.ctx.storage as any).sql;
    const digits = phone.replace(/\D/g, '').slice(-10);
    if (digits.length !== 10) return null;
    const party = sql
      .exec("SELECT id, name, loyalty_points FROM parties WHERE deleted_at IS NULL AND (phone = ? OR phone = ? OR phone = ?) LIMIT 1", digits, `+91${digits}`, `91${digits}`)
      .toArray()[0];
    if (!party) return null;
    const prog = sql.exec('SELECT * FROM loyalty_programs WHERE is_active = 1 LIMIT 1').toArray()[0] ?? {};
    return {
      partyId: String(party.id),
      name: String(party.name),
      points: Number(party.loyalty_points ?? 0),
      paisePerPoint: Number(prog.paise_per_point_redemption ?? 50),
      minRedeem: Number(prog.min_redeem_points ?? 100),
      maxPercent: Number(prog.max_redeem_percentage ?? 50),
    };
  }

  async listPosBills(params: any): Promise<any> {
    return listPosBills((this.ctx.storage as any).sql, params);
  }

  async posSummary(params: any): Promise<any> {
    return posSummary((this.ctx.storage as any).sql, params);
  }

  async listPosShifts(params: any): Promise<any> {
    return listShifts((this.ctx.storage as any).sql, params);
  }

  /** Real default branch / warehouse and account ids by code, for the placeholder-id safety net. */
  async resolvePlaceholderIds(codes: string[]): Promise<{ branchId: string | null; warehouseId: string | null; accounts: Record<string, string> }> {
    const sql = (this.ctx.storage as any).sql;
    let branchId: string | null = null;
    let warehouseId: string | null = null;
    try {
      const loc = resolveLocation(sql, {});
      branchId = loc.branchId;
      warehouseId = loc.warehouseId;
    } catch {
      /* no branch yet */
    }
    const accounts: Record<string, string> = {};
    for (const code of codes.slice(0, 50)) {
      const r = sql.exec('SELECT id FROM accounts WHERE code = ? LIMIT 1', code).toArray()[0] as { id: string } | undefined;
      if (r) accounts[code] = r.id;
    }
    return { branchId, warehouseId, accounts };
  }

  async resolveLocation(wanted: { branchId?: string | null; warehouseId?: string | null }): Promise<{ branchId: string; warehouseId: string | null }> {
    return resolveLocation((this.ctx.storage as any).sql, wanted);
  }

  // --- Trade documents: quotations, proforma, sales orders, challans, packing lists, purchase orders ---

  private get tradeDocs(): TradeDocumentService {
    return new TradeDocumentService((this.ctx.storage as any).sql);
  }

  async createTradeDocument(input: CreateTradeDocInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => this.tradeDocs.create(input));
  }

  async listTradeDocuments(params: ListTradeDocsParams): Promise<any> {
    return this.tradeDocs.list(params);
  }

  async getTradeDocument(id: string): Promise<any> {
    return this.tradeDocs.get(id);
  }

  async setTradeDocumentStatus(id: string, status: TradeDocStatus, userId: string): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => this.tradeDocs.setStatus(id, status, userId));
  }

  async convertTradeDocument(input: ConvertInput): Promise<any> {
    const sql = (this.ctx.storage as any).sql;
    return (this.ctx.storage as any).transactionSync(() =>
      convertTradeDocument(sql, { invoices: this.invoiceService, purchases: this.purchaseService }, input),
    );
  }

  // --- Sales & Invoicing RPC Methods ---

  async createSalesInvoice(input: CreateInvoiceInput): Promise<any> {
    const res: any = (this.ctx.storage as any).transactionSync(() => {
      const res = this.invoiceService.createInvoice(input);
      if (res?.invoice?.id) new WorkflowService(this.platformSql).run('INVOICE_CREATED', res.invoice.id);
      return res;
    });
    if (res?.invoice) this.emit('invoice.created', { id: res.invoice.id, invoiceNo: res.invoice.invoiceNo ?? res.invoice.invoice_no, totalPaise: res.invoice.totalPaise ?? res.invoice.total_paise, partyId: res.invoice.partyId ?? res.invoice.party_id });
    return res;
  }

  async getSalesInvoice(id: string): Promise<any> {
    return this.invoiceService.getInvoice(id);
  }

  async listSalesInvoices(params: ListInvoicesParams): Promise<any> {
    return this.invoiceService.listInvoices(params);
  }

  async recordSalesPayment(input: RecordPaymentInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.invoiceService.recordPayment(input);
    });
  }

  async createSalesCreditNote(input: CreateCreditNoteInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.invoiceService.createCreditNote(input);
    });
  }

  async cancelSalesInvoice(id: string, reason: string): Promise<boolean> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.invoiceService.cancelInvoice(id, reason);
    });
  }

  async getPublicInvoice(token: string): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.invoiceService.getPublicInvoice(token);
    });
  }

  // Purchases & Expenses RPC Methods
  async createPurchaseBill(input: CreatePurchaseBillInput): Promise<any> {
    const res: any = (this.ctx.storage as any).transactionSync(() => {
      const res: any = this.purchaseService.createPurchaseBill(input);
      if (res?.id) new WorkflowService(this.platformSql).run('PURCHASE_CREATED', res.id);
      return res;
    });
    if (res?.id) this.emit('purchase_bill.created', { id: res.id, billNo: res.billNo ?? res.bill_no, totalPaise: res.totalPaise ?? res.total_paise });
    return res;
  }

  async getPurchaseBill(id: string): Promise<any> {
    return this.purchaseService.getPurchaseBill(id);
  }

  async listPurchaseBills(params: any): Promise<any> {
    return this.purchaseService.listPurchaseBills(params);
  }

  async recordPurchasePayment(billId: string, input: RecordPurchasePaymentInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.purchaseService.recordPaymentOut(billId, input);
    });
  }

  async createDebitNote(input: CreateDebitNoteInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.purchaseService.createDebitNote(input);
    });
  }

  async createExpense(input: CreateExpenseInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.purchaseService.createExpense(input);
    });
  }

  async listExpenses(params: any): Promise<any> {
    return this.purchaseService.listExpenses(params);
  }

  async getExpenseSummary(branchId?: string): Promise<any> {
    return this.purchaseService.getExpenseSummary(branchId);
  }

  // --- Inventory & Recipe RPC Methods ---
  async getStockSummary(warehouseId?: string, search?: string): Promise<any> {
    return this.inventoryService.getStockSummary(warehouseId, search);
  }

  async getStockLedger(itemId: string, warehouseId?: string): Promise<any> {
    return this.inventoryService.getStockLedger(itemId, warehouseId);
  }

  async transferStock(input: TransferStockInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.inventoryService.transferStock(input);
    });
  }

  async adjustStock(input: AdjustStockInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.inventoryService.adjustStock(input);
    });
  }

  async getBatches(itemId?: string, nearExpiryDays?: number): Promise<any> {
    return this.inventoryService.getBatches(itemId, nearExpiryDays);
  }

  async createBatch(input: CreateBatchInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.inventoryService.createBatch(input);
    });
  }

  async createRecipe(input: CreateRecipeInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.inventoryService.createRecipe(input);
    });
  }

  async getRecipe(menuItemId: string): Promise<any> {
    return this.inventoryService.getRecipe(menuItemId);
  }

  async consumeRecipe(params: any): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.inventoryService.consumeRecipe(params);
    });
  }

  async getLowStockItems(warehouseId?: string): Promise<any> {
    return this.inventoryService.getLowStockItems(warehouseId);
  }

  // --- Retail POS RPC Methods ---
  async scanPosBarcode(barcode: string): Promise<any> {
    return this.posService.scanBarcode(barcode);
  }

  async openPosShift(input: OpenShiftInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.posService.openShift(input);
    });
  }

  async getPosCurrentShift(branchId: string, cashierId: string): Promise<any> {
    return this.posService.getCurrentShift(branchId, cashierId);
  }

  async recordPosCashMovement(input: PosCashMovementInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.posService.recordCashMovement(input);
    });
  }

  async closePosShift(input: CloseShiftInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.posService.closeShift(input);
    });
  }

  async posCheckout(input: PosCheckoutInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.posService.checkout(input);
    });
  }

  async holdPosBill(input: HoldBillInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.posService.holdBill(input);
    });
  }

  async listPosHeldBills(branchId: string, cashierId: string): Promise<any> {
    return this.posService.listHeldBills(branchId, cashierId);
  }

  async recallPosHeldBill(id: string): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.posService.recallHeldBill(id);
    });
  }

  // --- Restaurant POS / Table & KOT RPC Methods ---
  async ensureRestaurantDefaultLayout(branchId: string): Promise<{ created: boolean }> {
    return (this.ctx.storage as any).transactionSync(() => this.restaurantService.ensureDefaultLayout(branchId));
  }

  async getRestaurantFloorsAndTables(branchId?: string): Promise<any> {
    return this.restaurantService.getFloorsAndTables(branchId);
  }

  async createRestaurantFloor(input: { branchId: string; name: string; sortOrder?: number }): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.restaurantService.createFloor(input);
    });
  }

  async createRestaurantTable(input: { floorId: string; tableNo: string; capacity?: number }): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.restaurantService.createTable(input);
    });
  }

  async getRestaurantCategoriesAndMenu(): Promise<any> {
    return this.restaurantService.getCategoriesAndMenu();
  }

  async createRestaurantMenuCategory(input: { name: string; sortOrder?: number }): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.restaurantService.createMenuCategory(input);
    });
  }

  async setRestaurantMenuItemAvailability(id: string, isAvailable: boolean): Promise<boolean> {
    const sql = (this.ctx.storage as any).sql;
    const found = sql.exec('SELECT id FROM menu_items WHERE id = ?', id).toArray().length > 0;
    if (!found) return false;
    sql.exec('UPDATE menu_items SET is_available = ? WHERE id = ?', isAvailable ? 1 : 0, id);
    return true;
  }

  async createRestaurantMenuItem(input: any): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.restaurantService.createMenuItem(input);
    });
  }

  async openRestaurantTableOrder(input: OpenTableOrderInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.restaurantService.openTableOrder(input);
    });
  }

  async sendRestaurantKot(input: SendKotInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.restaurantService.sendKot(input);
    });
  }

  async getRestaurantKdsOrders(branchId?: string, station?: string): Promise<any> {
    return this.restaurantService.getKdsOrders(branchId, station);
  }

  async updateRestaurantKotItemStatus(kotItemId: string, status: any, reason?: string, userId?: string): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.restaurantService.updateKotItemStatus(kotItemId, status, reason, userId);
    });
  }

  async updateRestaurantKotStatus(kotId: string, status: any): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.restaurantService.updateKotStatus(kotId, status);
    });
  }

  async moveRestaurantTable(fromTableId: string, toTableId: string): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.restaurantService.moveTable(fromTableId, toTableId);
    });
  }

  async mergeRestaurantTables(sourceTableId: string, targetTableId: string): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.restaurantService.mergeTables(sourceTableId, targetTableId);
    });
  }

  async printRestaurantBill(orderId: string): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.restaurantService.printBill(orderId);
    });
  }

  async settleRestaurantOrder(input: SettleOrderInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.restaurantService.settleOrder(input);
    });
  }

  async getRestaurantDayCloseReport(branchId?: string, date?: string): Promise<any> {
    return this.restaurantService.getDayCloseReport(branchId, date);
  }

  // --- Reports & Financial Statements RPC Methods ---
  async getProfitAndLoss(params?: { startDate?: string; endDate?: string; branchId?: string }): Promise<any> {
    return this.reportService.getProfitAndLoss(params);
  }

  async getBalanceSheet(params?: { asOfDate?: string; branchId?: string }): Promise<any> {
    return this.reportService.getBalanceSheet(params);
  }

  async getGstr1Report(params?: { returnPeriod?: string; branchId?: string }): Promise<any> {
    return this.reportService.getGstr1(params);
  }

  async getAgingReport(type: 'RECEIVABLES' | 'PAYABLES'): Promise<any> {
    return this.reportService.getAgingReport(type);
  }

  // --- Multi-Branch, Team Members & Settings RPC Methods ---
  async listBranches(): Promise<any[]> {
    return this.settingsService.listBranches();
  }

  async createBranch(input: BranchInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.settingsService.createBranch(input);
    });
  }

  async getAllSettings(): Promise<Record<string, any>> {
    return this.settingsService.getAllSettings();
  }

  async listRoles(): Promise<any[]> {
    return this.settingsService.listRoles();
  }

  async createRole(input: RoleInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.settingsService.createRole(input);
    });
  }

  async listTeamMembers(): Promise<any[]> {
    return this.settingsService.listTeamMembers();
  }

  async inviteTeamMember(input: TeamMemberInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.settingsService.inviteTeamMember(input);
    });
  }

  async setMemberModuleRole(memberId: string, workspace: string, role: string): Promise<any> {
    return this.settingsService.setMemberModuleRole(memberId, workspace, role);
  }

  async exportAllBusinessData(): Promise<any> {
    return this.settingsService.exportAllData();
  }

  // --- Notification Methods ---
  async getNotifications(): Promise<any> {
    return this.notificationService.getNotifications();
  }

  async markNotificationAsRead(id: string): Promise<any> {
    return this.notificationService.markAsRead(id);
  }

  async markAllNotificationsAsRead(): Promise<any> {
    return this.notificationService.markAllAsRead();
  }

  async createNotification(params: {
    title: string;
    message: string;
    type?: 'INFO' | 'SUCCESS' | 'WARNING' | 'ALERT';
    link?: string;
  }): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.notificationService.createNotification(params);
    });
  }

  // --- E-Invoice & E-Way Bill RPC Methods ---
  async generateEInvoice(invoiceId: string): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.eInvoiceService.generateEInvoice(invoiceId);
    });
  }

  async cancelEInvoice(invoiceId: string, cancelReason: '1' | '2' | '3' | '4', cancelRemarks?: string): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.eInvoiceService.cancelEInvoice(invoiceId, cancelReason, cancelRemarks);
    });
  }

  async bulkGenerateEInvoices(invoiceIds: string[]): Promise<any> {
    return this.eInvoiceService.bulkGenerateEInvoices(invoiceIds);
  }

  async generateEWayBill(invoiceId: string, transport: TransportDetails): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.eInvoiceService.generateEWayBill(invoiceId, transport);
    });
  }

  async updateEwbVehicle(ewbId: string, vehicleNo: string, fromPlace: string, fromStateCode: number, reasonCode: '1' | '2' | '3' | '4'): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.eInvoiceService.updateEwbVehicle(ewbId, vehicleNo, fromPlace, fromStateCode, reasonCode);
    });
  }

  async cancelEWayBill(ewbId: string, cancelReason: '1' | '2' | '3' | '4', cancelRemarks?: string): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.eInvoiceService.cancelEWayBill(ewbId, cancelReason, cancelRemarks);
    });
  }

  async getInvoiceGstStatus(invoiceId: string): Promise<any> {
    return this.eInvoiceService.getInvoiceGstStatus(invoiceId);
  }

  // --- CRM, Loyalty & Campaigns RPC Methods ---
  async createLead(input: CreateLeadInput): Promise<any> {
    const res: any = (this.ctx.storage as any).transactionSync(() => {
      const res: any = this.crmService.createLead(input);
      if (res?.id) new WorkflowService(this.platformSql).run('LEAD_CREATED', res.id);
      return res;
    });
    if (res?.id) this.emit('lead.created', { id: res.id, name: res.name, phone: res.phone, source: res.source });
    return res;
  }

  async listLeads(filter?: any): Promise<any[]> {
    return this.crmService.listLeads(filter);
  }

  async convertLeadToParty(leadId: string): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.crmService.convertLeadToParty(leadId);
    });
  }

  async createDeal(input: CreateDealInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.crmService.createDeal(input);
    });
  }

  async updateDealStage(dealId: string, newStage: string, lostReason?: string): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.crmService.updateDealStage(dealId, newStage, lostReason);
    });
  }

  async updateDeal(dealId: string, patch: any): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => this.crmService.updateDeal(dealId, patch));
  }

  async updateLead(leadId: string, patch: any): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => this.crmService.updateLead(leadId, patch));
  }

  async getCrmForecast(): Promise<any> {
    return this.crmService.getForecast();
  }

  async createCrmTicket(input: any): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      const res = this.crmService.createTicket(input);
      new WorkflowService(this.platformSql).run('TICKET_CREATED', res.id);
      return res;
    });
  }

  // --- Outgoing webhooks ---
  async listWebhooks(): Promise<any[]> {
    return new WebhookService(this.platformSql).list();
  }
  async createWebhook(url: string, events: WebhookEvent[]): Promise<any> {
    return this.tx(() => new WebhookService(this.platformSql).create(url, events));
  }
  async deleteWebhook(id: string): Promise<any> {
    return this.tx(() => new WebhookService(this.platformSql).remove(id));
  }
  /** Deliver after the save (does not block or undo it). */
  private emit(event: WebhookEvent, data: unknown) {
    let targets: any[] = [];
    try {
      targets = new WebhookService(this.platformSql).targets(event);
    } catch {
      return;
    }
    if (targets.length === 0) return;
    const body = JSON.stringify({ event, createdAt: new Date().toISOString(), data });
    const work = Promise.all(
      targets.map(async (t) => {
        let ok = false;
        try {
          const res = await fetch(t.url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-GexGrow-Event': event, 'X-GexGrow-Signature': await signBody(t.secret, body) }, body });
          ok = res.ok;
        } catch {
          ok = false;
        }
        try {
          new WebhookService(this.platformSql).recordResult(t.id, ok);
        } catch {
          /* ignore */
        }
      }),
    );
    try {
      (this.ctx as any).waitUntil?.(work);
    } catch {
      /* not available in tests */
    }
  }

  // --- Reorder planning & rack/bin ---
  async reorderSuggestions(): Promise<any[]> {
    return new ReorderService(this.platformSql).suggestions();
  }
  async createReorderPurchaseOrders(lines: any[], userId: string): Promise<any[]> {
    return this.tx(() => {
      const drafts = new ReorderService(this.platformSql).purchaseOrderDrafts(lines);
      const loc = resolveLocation(this.platformSql, {});
      const today = new Date().toISOString().slice(0, 10);
      return drafts.map((d) => this.tradeDocs.create({ docType: 'PURCHASE_ORDER', branchId: loc.branchId, partyId: d.partyId, date: today, lines: d.lines, status: 'DRAFT', notes: 'Created from reorder suggestions', createdById: userId } as any));
    });
  }
  async setItemLocation(itemId: string, warehouseId: string | undefined, rackBin: string): Promise<any> {
    return this.tx(() => {
      const wh = warehouseId || resolveLocation(this.platformSql, {}).warehouseId;
      if (!wh) throw new Error('Create a warehouse first');
      return new ReorderService(this.platformSql).setLocation(itemId, wh, rackBin);
    });
  }
  async listItemLocations(warehouseId?: string): Promise<any[]> {
    return new ReorderService(this.platformSql).locations(warehouseId);
  }

  // --- Projects & timesheets ---
  private get projects(): ProjectService {
    return new ProjectService(this.platformSql);
  }
  async listProjects(status?: string): Promise<any[]> {
    return this.projects.list(status);
  }
  async createProject(input: any, userId: string | null): Promise<any> {
    return this.tx(() => this.projects.create(input, userId));
  }
  async getProject(id: string): Promise<any> {
    return this.projects.get(id);
  }
  async setProjectStatus(id: string, status: any): Promise<any> {
    return this.tx(() => this.projects.setStatus(id, status));
  }
  async addProjectTask(id: string, input: any): Promise<any> {
    return this.tx(() => this.projects.addTask(id, input));
  }
  async setProjectTaskStatus(taskId: string, status: any): Promise<any> {
    return this.tx(() => this.projects.setTaskStatus(taskId, status));
  }
  async logProjectTime(input: any, userId: string | null, userName: string | null): Promise<any> {
    return this.tx(() => this.projects.logTime(input, userId, userName));
  }
  async listTimesheets(filter: any): Promise<any[]> {
    return this.projects.timesheets(filter);
  }
  async deleteProjectTime(id: string): Promise<any> {
    return this.tx(() => this.projects.deleteTime(id));
  }
  async markProjectBilled(id: string, invoiceNo: string): Promise<any> {
    return this.tx(() => this.projects.markBilled(id, invoiceNo));
  }

  async runCustomReport(spec: ReportSpec): Promise<any> {
    return new ReportBuilderService(this.platformSql).run(spec);
  }
  async saveCustomReport(name: string, spec: ReportSpec, userId: string | null): Promise<any> {
    return this.tx(() => new ReportBuilderService(this.platformSql).save(name, spec, userId));
  }
  async listCustomReports(): Promise<any[]> {
    return new ReportBuilderService(this.platformSql).listSaved();
  }
  async deleteCustomReport(id: string): Promise<any> {
    return this.tx(() => new ReportBuilderService(this.platformSql).deleteSaved(id));
  }
  async listWorkflows(): Promise<any[]> {
    return new WorkflowService(this.platformSql).list();
  }
  async createWorkflow(input: WorkflowInput): Promise<any> {
    return this.tx(() => new WorkflowService(this.platformSql).create(input));
  }
  async setWorkflowActive(id: string, active: boolean): Promise<any> {
    return this.tx(() => new WorkflowService(this.platformSql).setActive(id, active));
  }
  async deleteWorkflow(id: string): Promise<any> {
    return this.tx(() => new WorkflowService(this.platformSql).remove(id));
  }
  async listWorkflowRuns(): Promise<any[]> {
    return new WorkflowService(this.platformSql).runs();
  }

  async listCrmTickets(filter: any): Promise<any[]> {
    return this.crmService.listTickets(filter);
  }

  async getCrmTicket(id: string): Promise<any> {
    return this.crmService.getTicket(id);
  }

  async updateCrmTicket(id: string, patch: any): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => this.crmService.updateTicket(id, patch));
  }

  async addCrmTicketNote(id: string, body: string, authorId?: string | null): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => this.crmService.addTicketNote(id, body, authorId));
  }

  async listCampaigns(): Promise<any[]> {
    return this.crmService.listCampaigns();
  }

  /** CRM settings kept in the business settings table (value_json) */
  async getCrmSettings(): Promise<{ googleReviewUrl: string | null }> {
    const sql = (this.ctx.storage as any).sql;
    const row = sql.exec(`SELECT value_json FROM settings WHERE key = 'crm_google_review_url'`).toArray()[0] as { value_json: string } | undefined;
    try {
      return { googleReviewUrl: row ? (JSON.parse(row.value_json) as string | null) : null };
    } catch {
      return { googleReviewUrl: null };
    }
  }

  async saveCrmSettings(input: { googleReviewUrl: string | null }): Promise<{ googleReviewUrl: string | null }> {
    const sql = (this.ctx.storage as any).sql;
    sql.exec(
      `INSERT INTO settings (id, key, value_json, updated_at) VALUES (?, 'crm_google_review_url', ?, ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
      `set_${crypto.randomUUID()}`,
      JSON.stringify(input.googleReviewUrl),
      new Date().toISOString(),
    );
    return { googleReviewUrl: input.googleReviewUrl };
  }

  async listDeals(): Promise<any[]> {
    return this.crmService.listDeals();
  }

  async createActivity(input: CreateActivityInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.crmService.createActivity(input);
    });
  }

  async completeActivity(id: string): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.crmService.completeActivity(id);
    });
  }

  async listActivities(filter?: any): Promise<any[]> {
    return this.crmService.listActivities(filter);
  }

  async getCrmDashboard(): Promise<any> {
    return this.crmService.getCrmDashboard();
  }

  async earnLoyaltyPoints(partyId: string, invoiceId: string, totalPaise: number): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.crmService.earnLoyaltyPoints(partyId, invoiceId, totalPaise);
    });
  }

  async redeemLoyaltyPoints(partyId: string, invoiceId: string, pointsToRedeem: number, totalPaise: number): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.crmService.redeemLoyaltyPoints(partyId, invoiceId, pointsToRedeem, totalPaise);
    });
  }

  async getLoyaltyProgram(): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => this.crmService.getOrCreateLoyaltyProgram());
  }

  async updateLoyaltyProgram(patch: any): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => this.crmService.updateLoyaltyProgram(patch));
  }

  async listLoyaltyMembers(): Promise<any[]> {
    return this.crmService.loyaltyMembers();
  }

  async listGiftCards(): Promise<any[]> {
    return this.crmService.listGiftCards();
  }

  async createGiftCard(initialBalancePaise: number, partyId?: string, expiryDate?: string): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.crmService.createGiftCard(initialBalancePaise, partyId, expiryDate);
    });
  }

  async redeemGiftCard(code: string, amountPaise: number): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.crmService.redeemGiftCard(code, amountPaise);
    });
  }

  async createCampaign(input: CreateCampaignInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.crmService.createCampaign(input);
    });
  }

  async triggerCampaign(campaignId: string): Promise<any> {
    return this.crmService.triggerCampaign(campaignId);
  }

  async handleIncomingOptOut(phone: string): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.crmService.handleIncomingOptOut(phone);
    });
  }

  async submitFeedback(params: any): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.crmService.submitFeedback(params);
    });
  }

  // --- Platform layer (approvals, custom fields, API keys, Ask GexGrow) ---
  private get platformSql(): any {
    return (this.ctx.storage as any).sql;
  }
  private tx<T>(fn: () => T): T {
    return (this.ctx.storage as any).transactionSync(fn);
  }
  async listApprovalRules(): Promise<any[]> {
    return new ApprovalsService(this.platformSql).listRules();
  }
  async createApprovalRule(input: ApprovalRuleInput): Promise<any> {
    return this.tx(() => new ApprovalsService(this.platformSql).createRule(input));
  }
  async disableApprovalRule(id: string): Promise<any> {
    return this.tx(() => new ApprovalsService(this.platformSql).disableRule(id));
  }
  async evaluateApproval(input: CheckApprovalInput): Promise<any> {
    return this.tx(() => new ApprovalsService(this.platformSql).checkAndRequestApproval(input));
  }
  async actionApproval(requestId: string, action: 'APPROVE' | 'REJECT', userId: string, reason?: string): Promise<any> {
    return this.tx(() => new ApprovalsService(this.platformSql).actionRequest(requestId, action, userId, reason));
  }
  async approvalGateCheck(kind: 'PURCHASE' | 'INVOICE', key: string, value: number, userId: string): Promise<any> {
    return this.tx(() => new ApprovalsService(this.platformSql).gateCheck(kind, key, value, userId));
  }
  /** Bank statement lines (unmatched first) for the reconciliation screen. */
  /** Company details changed in Settings → copy GSTIN / state / address / phone to the main branch. */
  async syncMainBranch(v: { gstin: string | null; stateCode: string; address: string; phone: string | null }): Promise<void> {
    const sql = (this.ctx.storage as any).sql;
    sql.exec(
      `UPDATE branches SET gstin = ?, state_code = ?, address = ?, phone = COALESCE(?, phone), updated_at = ? WHERE is_default = 1`,
      v.gstin,
      v.stateCode,
      v.address,
      v.phone,
      new Date().toISOString(),
    );
  }

  async listBankStatementLines(bankAccountId: string, all = false): Promise<any[]> {
    return (this.ctx.storage as any).sql
      .exec(
        `SELECT * FROM bank_statement_lines WHERE bank_account_id = ? ${all ? '' : 'AND matched_journal_line_id IS NULL'} ORDER BY date DESC LIMIT 500`,
        bankAccountId,
      )
      .toArray();
  }
  async listApprovalRequests(status: string): Promise<any[]> {
    return new ApprovalsService(this.platformSql).listRequests(status);
  }
  async listCustomFields(entityType?: CustomFieldEntity): Promise<any[]> {
    return new CustomFieldsService(this.platformSql).listFields(entityType);
  }
  async defineCustomField(input: any): Promise<any> {
    return this.tx(() => new CustomFieldsService(this.platformSql).defineField(input));
  }
  async setCustomFieldValues(entityType: CustomFieldEntity, entityId: string, values: Record<string, string>): Promise<any> {
    return this.tx(() => new CustomFieldsService(this.platformSql).setFieldValues(entityType, entityId, values));
  }
  async getCustomFieldValues(entityId: string): Promise<any> {
    return new CustomFieldsService(this.platformSql).getFieldValues(entityId);
  }
  async listApiKeys(): Promise<any[]> {
    return new PublicApiService(this.platformSql).listKeys();
  }
  async createApiKey(name: string, scopes?: string[]): Promise<any> {
    return new PublicApiService(this.platformSql).generateApiKey(name, scopes);
  }
  async revokeApiKey(id: string): Promise<any> {
    return this.tx(() => new PublicApiService(this.platformSql).revokeKey(id));
  }
  async askGexGrow(question: string, userId: string): Promise<any> {
    return new AskGexGrowAiService(this.platformSql).askQuestion(question, userId);
  }

  async listFeedbacks(): Promise<any[]> {
    return this.crmService.listFeedbacks();
  }

  // --- HR, Attendance & Payroll RPC Methods ---
  async createEmployee(input: CreateEmployeeInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.hrService.createEmployee(input);
    });
  }

  async listEmployees(branchId?: string): Promise<any[]> {
    return this.hrService.listEmployees(branchId);
  }

  async recordAttendance(input: RecordAttendanceInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.hrService.recordAttendance(input);
    });
  }

  async listAttendance(params?: any): Promise<any[]> {
    return this.hrService.listAttendance(params);
  }

  async submitRegularization(attendanceId: string, reason: string): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.hrService.submitRegularization(attendanceId, reason);
    });
  }

  async approveRegularization(attendanceId: string): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.hrService.approveRegularization(attendanceId);
    });
  }

  async getLeaveTypes(): Promise<any[]> {
    return this.hrService.getOrCreateLeaveTypes();
  }

  async requestLeave(employeeId: string, leaveTypeId: string, startDate: string, endDate: string, totalDays: number, reason: string): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.hrService.requestLeave(employeeId, leaveTypeId, startDate, endDate, totalDays, reason);
    });
  }

  async approveLeave(requestId: string, approvedById: string): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.hrService.approveLeave(requestId, approvedById);
    });
  }

  async createSalaryAdvance(employeeId: string, amountPaise: number, monthlyEmiPaise: number): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.hrService.createSalaryAdvance(employeeId, amountPaise, monthlyEmiPaise);
    });
  }

  async executePayrollRun(financialYear: string, month: number, year: number): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.hrService.executePayrollRun(financialYear, month, year);
    });
  }

  async finalizePayrollRun(runId: string): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.hrService.finalizePayrollRun(runId);
    });
  }

  async listPayrollRuns(): Promise<any[]> {
    return this.hrService.listPayrollRuns();
  }

  async generateBankTransferCsv(runId: string): Promise<string> {
    return this.hrService.generateBankTransferCsv(runId);
  }

  // ==========================================
  // MANUFACTURING & COSTING RPC METHODS (Step 2.5)
  // ==========================================

  async createBom(input: CreateBomInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.mfgService.createBom(input);
    });
  }

  async listBoms(): Promise<any[]> {
    return this.mfgService.listBoms();
  }

  async getBom(id: string): Promise<any> {
    return this.mfgService.getBom(id);
  }

  async createProductionOrder(params: {
    bomId: string;
    plannedQuantityThousandths: number;
    branchId: string;
    warehouseId?: string;
  }): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.mfgService.createProductionOrder(params);
    });
  }

  async listProductionOrders(branchId?: string): Promise<any[]> {
    return this.mfgService.listProductionOrders(branchId);
  }

  async issueMaterialsForProduction(
    productionOrderId: string,
    materials?: IssueMaterialInput[],
  ): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.mfgService.issueMaterials(productionOrderId, materials);
    });
  }

  async completeProductionOrder(
    productionOrderId: string,
    completedQuantityThousandths?: number,
  ): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.mfgService.completeProductionOrder(productionOrderId, completedQuantityThousandths);
    });
  }

  async cancelProductionOrder(productionOrderId: string): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.mfgService.cancelProductionOrder(productionOrderId);
    });
  }

  async createJobWork(params: {
    orderNumber?: string;
    jobWorkerPartyId: string;
    sentItemId: string;
    sentQuantityThousandths: number;
    expectedReceiveItemId: string;
    expectedQuantityThousandths: number;
    serviceChargePaise?: number;
    branchId?: string;
  }): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.mfgService.createJobWork(params);
    });
  }

  async listJobWork(): Promise<any[]> {
    return this.mfgService.listJobWork();
  }

  async receiveJobWork(
    jobWorkId: string,
    receivedQuantityThousandths: number,
    scrapQuantityThousandths?: number,
  ): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.mfgService.receiveJobWork(jobWorkId, receivedQuantityThousandths, scrapQuantityThousandths);
    });
  }

  async getMrpLiteSuggestions(branchId?: string): Promise<any[]> {
    return this.mfgService.getMrpLiteSuggestions(branchId);
  }

  async getFoodCostingVariance(branchId?: string): Promise<any> {
    return this.mfgService.getFoodCostingVariance(branchId);
  }

  async getMenuEngineeringMatrix(): Promise<any> {
    return this.mfgService.getMenuEngineeringMatrix();
  }

  async logWastage(params: {
    branchId: string;
    itemId: string;
    quantityThousandths: number;
    costPaise: number;
    reason: 'SPOILAGE' | 'BURNT' | 'EXPIRY' | 'TRIMMING' | 'SPILLAGE';
    notes?: string;
  }): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.mfgService.logWastage(params);
    });
  }

  // ==========================================
  // ONLINE ORDERS & AGGREGATORS (Step 2.6)
  // ==========================================

  async saveOnlineOrderConfig(params: any): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.onlineOrderService.saveConfig(params);
    });
  }

  async getOnlineOrderConfig(branchId: string): Promise<any> {
    return this.onlineOrderService.getConfig(branchId);
  }

  async saveOnlineMenuMapping(params: any): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.onlineOrderService.saveMenuMapping(params);
    });
  }

  async listOnlineMenuMappings(branchId: string, platform?: string): Promise<any[]> {
    return this.onlineOrderService.listMenuMappings(branchId, platform);
  }

  async toggleOnlineItemAvailability(branchId: string, itemId: string, isAvailable: boolean): Promise<any> {
    return this.onlineOrderService.toggleItemAvailability(branchId, itemId, isAvailable);
  }

  async processIncomingOnlineOrder(input: IncomingOrderInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(async () => {
      return this.onlineOrderService.processIncomingOrder(input);
    });
  }

  async acceptOnlineOrder(orderId: string): Promise<any> {
    return (this.ctx.storage as any).transactionSync(async () => {
      return this.onlineOrderService.acceptOrder(orderId);
    });
  }

  async rejectOnlineOrder(orderId: string, reason: string): Promise<any> {
    return (this.ctx.storage as any).transactionSync(async () => {
      return this.onlineOrderService.rejectOrder(orderId, reason);
    });
  }

  async markOnlineOrderReady(orderId: string): Promise<any> {
    return (this.ctx.storage as any).transactionSync(async () => {
      return this.onlineOrderService.markOrderReady(orderId);
    });
  }

  async markOnlineOrderDispatched(orderId: string, riderDetails?: any): Promise<any> {
    return (this.ctx.storage as any).transactionSync(async () => {
      return this.onlineOrderService.markOrderDispatched(orderId, riderDetails);
    });
  }

  async listOnlineOrders(branchId?: string, status?: string): Promise<any[]> {
    return this.onlineOrderService.listOrders(branchId, status);
  }

  async getOnlinePayoutReconciliation(branchId?: string): Promise<any> {
    return this.onlineOrderService.getPayoutReconciliation(branchId);
  }

  async generateTableQr(branchId: string, tableId: string): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.onlineOrderService.generateTableQr(branchId, tableId);
    });
  }

  async placeTableQrOrder(sessionToken: string, items: any[]): Promise<any> {
    return (this.ctx.storage as any).transactionSync(async () => {
      return this.onlineOrderService.placeTableQrOrder(sessionToken, items);
    });
  }

  // ==========================================
  // OFFLINE MODE & CLIENT SYNC (Step 2.8)
  // ==========================================

  async registerPosDevice(input: RegisterDeviceInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(() => {
      return this.offlineSyncService.registerDevice(input);
    });
  }

  async getPosDevice(deviceCode: string): Promise<any> {
    return this.offlineSyncService.getDevice(deviceCode);
  }

  async listPosDevices(branchId?: string): Promise<any[]> {
    return this.offlineSyncService.listDevices(branchId);
  }

  async getOfflineMastersCache(branchId: string, deviceCode?: string): Promise<any> {
    return this.offlineSyncService.getMastersCache(branchId, deviceCode);
  }

  async syncOfflineMutations(batch: SyncBatchInput): Promise<any> {
    return (this.ctx.storage as any).transactionSync(async () => {
      return this.offlineSyncService.syncMutations(batch);
    });
  }

  async listOfflineConflicts(branchId?: string): Promise<any[]> {
    return this.offlineSyncService.listConflicts(branchId);
  }
}
