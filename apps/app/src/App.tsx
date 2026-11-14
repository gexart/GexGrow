import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/app-shell';
import { ThemeProvider } from './context/theme-context';
import { DashboardPage } from './pages/dashboard';
import { DevUiPage } from './pages/dev-ui';
import { LoginPage } from './pages/login';
import { SignupPage } from './pages/signup';
import { PartiesPage } from './pages/parties';
import { PartyDetailPage } from './pages/parties/detail';
import { ItemsPage } from './pages/items';
import { ItemsImportPage } from './pages/items/import';
import { BankingPage } from './pages/banking';
import { AccountingPage } from './pages/accounting';
import { SalesInvoicesPage } from './pages/sales';
import { CreateSalesInvoicePage } from './pages/sales/create';
import { ViewSalesInvoicePage } from './pages/sales/view';
import { PublicInvoiceViewPage } from './pages/sales/public-view';
import { PurchasesListPage } from './pages/purchases';
import { CreatePurchaseBillPage } from './pages/purchases/create';
import { ViewPurchaseBillPage } from './pages/purchases/view';
import { ExpensesPage } from './pages/expenses';
import { InventoryPage } from './pages/inventory';
import { PosRegisterPage } from './pages/pos';
import { CustomerDisplayPage } from './pages/pos/display';
import { RestaurantTablesPage } from './pages/restaurant/tables';
import { KitchenDisplayPage } from './pages/restaurant/kds';
import { RestaurantMenuPage } from './pages/restaurant/menu';
import { OnlineOrdersPage } from './pages/restaurant/online-orders';
import { ReportsHubPage } from './pages/reports';
import { FinancialReportsPage } from './pages/reports/financial';
import { Gstr1ReportPage } from './pages/reports/gstr1';
import { SettingsLayout } from './pages/settings/layout';
import { SubscriptionPage } from './pages/subscription';
import { OfflineSettingsPage } from './pages/settings/offline';
import { CrmPage } from './pages/crm';
import { HrPage } from './pages/hr';
import { MfgPage } from './pages/mfg';
import { EmptyState } from '@gexpro/ui';
import { RequireWorkspace, SessionProvider } from './lib/session';
import { WorkspaceProvider } from './lib/workspace';
import { HomePage } from './pages/home';
import { AdminCenterPage } from './pages/admin/admin-center';
import { ApprovalsPage } from './pages/admin/approvals';
import { AutomationsPage } from './pages/admin/automations';
import { ReportBuilderPage } from './pages/reports/builder';
import { ProjectsPage, TimesheetsPage } from './pages/projects';
import { ReorderPage } from './pages/inventory/reorder';
import { ModuleUsersPage } from './pages/admin/module-users';
import { SharedListPage } from './pages/admin/shared-list';
import { NumberingSettingsPage } from './pages/admin/numbering';
import { TRADE_DOCS } from '@gexpro/shared';
import { TradeDocListPage } from './pages/documents/list';
import { TradeDocCreatePage } from './pages/documents/create';
import { TradeDocViewPage } from './pages/documents/view';
import { PaymentsPage } from './pages/payments';
import { PosBillHistoryPage } from './pages/pos/history';
import { PosReportsPage } from './pages/pos/reports';
import { PosOffersPage } from './pages/pos/offers';
import { RestaurantReportsPage } from './pages/restaurant/reports';
import { PaymentRemindersPage } from './pages/payments/reminders';
import { UpgradePage } from './pages/upgrade';

function ModulePlaceholder({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[500px] rounded-2xl border border-dashed border-border bg-card p-8 text-center">
      <EmptyState
        title={title}
        helperText={description}
        actionLabel="Go to Dashboard"
        onAction={() => (window.location.href = '/')}
      />
    </div>
  );
}

export function App() {
  return (
    <ThemeProvider defaultTheme="light">
      <BrowserRouter>
        <SessionProvider>
        <Routes>
          {/* Unauthenticated / Dedicated Full-screen Routes */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/auth/login" element={<LoginPage />} />
          <Route path="/auth/signup" element={<SignupPage />} />
          <Route path="/signup" element={<SignupPage />} />
          {/* One signup flow: account → company → modules. The old wizard saved business details a different way. */}
          <Route path="/onboarding" element={<Navigate to="/signup?step=company" replace />} />
          <Route path="/i/:token" element={<PublicInvoiceViewPage />} />
          <Route path="/pos/display" element={<RequireWorkspace><CustomerDisplayPage /></RequireWorkspace>} />
          <Route path="/pos" element={<RequireWorkspace><PosRegisterPage /></RequireWorkspace>} />
          <Route path="/kds" element={<RequireWorkspace><KitchenDisplayPage /></RequireWorkspace>} />
          <Route path="/kds/*" element={<RequireWorkspace><KitchenDisplayPage /></RequireWorkspace>} />

          {/* Authenticated Routes wrapped in AppShell */}
          <Route
            path="/*"
            element={
              <RequireWorkspace>
              <WorkspaceProvider>
              <AppShell>
                <Routes>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/dashboard" element={<DashboardPage />} />
                  <Route path="/admin-center" element={<AdminCenterPage />} />
                  <Route path="/admin-center/approvals" element={<ApprovalsPage />} />
                  <Route path="/admin-center/automations" element={<AutomationsPage />} />
                  <Route path="/reports/builder" element={<ReportBuilderPage />} />
                  <Route path="/users" element={<ModuleUsersPage workspace="billing" />} />
                  <Route path="/numbering" element={<NumberingSettingsPage module="billing" />} />
                  <Route path="/pos/numbering" element={<NumberingSettingsPage module="pos_retail" />} />
                  <Route path="/restaurant/numbering" element={<NumberingSettingsPage module="restaurant" />} />
                  <Route path="/pos/users" element={<ModuleUsersPage workspace="pos_retail" />} />
                  <Route path="/restaurant/users" element={<ModuleUsersPage workspace="restaurant" />} />
                  <Route path="/inventory/users" element={<ModuleUsersPage workspace="inventory" />} />
                  <Route path="/crm/users" element={<ModuleUsersPage workspace="crm" />} />
                  <Route path="/hr/users" element={<ModuleUsersPage workspace="hr_payroll" />} />
                  <Route path="/mfg/users" element={<ModuleUsersPage workspace="manufacturing" />} />
                  <Route path="/projects/users" element={<ModuleUsersPage workspace="projects" />} />
                  <Route path="/projects/timesheets" element={<TimesheetsPage />} />
                  <Route path="/projects" element={<ProjectsPage />} />
                  <Route path="/inventory/reorder" element={<ReorderPage />} />
                  <Route path="/pos/bills" element={<PosBillHistoryPage />} />
                  <Route path="/pos/offers" element={<PosOffersPage />} />
                  <Route path="/pos/reports" element={<PosReportsPage />} />
                  <Route path="/pos/customers" element={<SharedListPage />} />
                  <Route path="/pos/products" element={<SharedListPage />} />
                  <Route path="/restaurant/reports" element={<RestaurantReportsPage />} />
                  <Route path="/restaurant/customers" element={<SharedListPage />} />
                  <Route path="/restaurant/products" element={<SharedListPage />} />
                  <Route path="/inventory/products" element={<SharedListPage />} />
                  <Route path="/inventory/vendors" element={<SharedListPage />} />
                  <Route path="/crm/customers" element={<SharedListPage />} />
                  <Route path="/mfg/products" element={<SharedListPage />} />
                  <Route path="/projects/customers" element={<SharedListPage />} />
                  <Route path="/upgrade/:module" element={<UpgradePage />} />
                  {import.meta.env.DEV && <Route path="/dev/ui" element={<DevUiPage />} />}
                  <Route path="/settings/profile" element={<Navigate to="/settings/user" replace />} />
                  <Route path="/parties" element={<PartiesPage />} />
                  <Route path="/parties/:id" element={<PartyDetailPage />} />
                  <Route path="/customers" element={<PartiesPage defaultType="CUSTOMER" />} />
                  <Route path="/vendors" element={<PartiesPage defaultType="VENDOR" />} />
                  <Route path="/items" element={<ItemsPage />} />
                  <Route path="/inventory/items" element={<ItemsPage />} />
                  <Route path="/items/import" element={<ItemsImportPage />} />
                  <Route path="/banking" element={<BankingPage />} />
                  <Route path="/accounting/banks" element={<BankingPage />} />
                  {Object.values(TRADE_DOCS).flatMap((d) => [
                    <Route key={d.type} path={d.route} element={<TradeDocListPage docType={d.type} />} />,
                    <Route key={`${d.type}-new`} path={`${d.route}/new`} element={<TradeDocCreatePage docType={d.type} />} />,
                    <Route key={`${d.type}-view`} path={`${d.route}/:id`} element={<TradeDocViewPage docType={d.type} />} />,
                  ])}
                  <Route path="/payments/received" element={<PaymentsPage type="IN" />} />
                  <Route path="/payments/made" element={<PaymentsPage type="OUT" />} />
                  <Route path="/payments/links" element={<PaymentRemindersPage mode="links" />} />
                  <Route path="/payments/reminders" element={<PaymentRemindersPage mode="reminders" />} />
                  <Route path="/sales" element={<SalesInvoicesPage />} />
                  <Route path="/sales/invoices" element={<SalesInvoicesPage />} />
                  <Route path="/sales/invoices/new" element={<CreateSalesInvoicePage />} />
                  <Route path="/sales/invoices/:id" element={<ViewSalesInvoicePage />} />
                  <Route
                    path="/sales/*"
                    element={<SalesInvoicesPage />}
                  />
                  <Route path="/restaurant" element={<RestaurantTablesPage />} />
                  <Route path="/restaurant/tables" element={<RestaurantTablesPage />} />
                  <Route path="/restaurant/kds" element={<KitchenDisplayPage />} />
                  <Route path="/restaurant/menu" element={<RestaurantMenuPage />} />
                  <Route path="/restaurant/online-orders" element={<OnlineOrdersPage />} />
                  <Route path="/restaurant/*" element={<RestaurantTablesPage />} />
                  <Route path="/purchases" element={<PurchasesListPage />} />
                  <Route path="/purchases/bills" element={<PurchasesListPage />} />
                  <Route path="/purchases/bills/new" element={<CreatePurchaseBillPage />} />
                  <Route path="/purchases/bills/:id" element={<ViewPurchaseBillPage />} />
                  <Route path="/purchases/*" element={<PurchasesListPage />} />
                  <Route path="/expenses" element={<ExpensesPage />} />
                  <Route path="/expenses/*" element={<ExpensesPage />} />
                  <Route path="/inventory" element={<InventoryPage />} />
                  <Route path="/inventory/*" element={<InventoryPage />} />
                  <Route path="/mfg" element={<MfgPage />} />
                  <Route path="/mfg/boms" element={<MfgPage defaultTab="BOMS" />} />
                  <Route path="/mfg/orders" element={<MfgPage defaultTab="ORDERS" />} />
                  <Route path="/mfg/job-work" element={<MfgPage defaultTab="JOB_WORK" />} />
                  <Route path="/mfg/mrp-lite" element={<MfgPage defaultTab="MRP_LITE" />} />
                  <Route path="/mfg/costing" element={<MfgPage defaultTab="COSTING" />} />
                  <Route path="/mfg/menu-matrix" element={<MfgPage defaultTab="MENU_MATRIX" />} />
                  <Route path="/mfg/*" element={<MfgPage />} />
                  <Route path="/crm" element={<CrmPage />} />
                  <Route path="/crm/pipeline" element={<CrmPage defaultTab="PIPELINE" />} />
                  <Route path="/crm/leads" element={<CrmPage defaultTab="LEADS" />} />
                  <Route path="/crm/loyalty" element={<CrmPage defaultTab="LOYALTY" />} />
                  <Route path="/crm/campaigns" element={<CrmPage defaultTab="CAMPAIGNS" />} />
                  <Route path="/crm/feedback" element={<CrmPage defaultTab="FEEDBACK" />} />
                  <Route path="/crm/follow-ups" element={<CrmPage defaultTab="FOLLOWUPS" />} />
                  <Route path="/crm/tickets" element={<CrmPage defaultTab="TICKETS" />} />
                  <Route path="/crm/*" element={<CrmPage />} />
                  <Route path="/hr" element={<HrPage />} />
                  <Route path="/hr/attendance" element={<HrPage defaultTab="ATTENDANCE" />} />
                  <Route path="/hr/leaves" element={<HrPage defaultTab="LEAVES" />} />
                  <Route path="/hr/payroll" element={<HrPage defaultTab="PAYROLL" />} />
                  <Route path="/hr/payslips" element={<HrPage defaultTab="PAYSLIPS" />} />
                  <Route path="/hr/*" element={<HrPage />} />
                  <Route path="/accounting" element={<AccountingPage />} />
                  <Route path="/accounting/trial-balance" element={<AccountingPage defaultTab="TRIAL_BALANCE" />} />
                  <Route path="/accounting/chart-of-accounts" element={<AccountingPage defaultTab="CHART" />} />
                  <Route path="/accounting/vouchers" element={<AccountingPage defaultTab="VOUCHERS" />} />
                  <Route path="/accounting/journals" element={<AccountingPage defaultTab="VOUCHERS" />} />
                  <Route path="/accounting/bank-recon" element={<AccountingPage defaultTab="BANK_RECON" />} />
                  <Route path="/accounting/cheques" element={<AccountingPage defaultTab="CHEQUES_TDS" />} />
                  <Route path="/accounting/gst-returns" element={<AccountingPage defaultTab="GST_RETURNS" />} />
                  <Route path="/accounting/tally-export" element={<AccountingPage defaultTab="TALLY_EXPORT" />} />
                  <Route path="/accounting/fixed-assets" element={<AccountingPage defaultTab="FIXED_ASSETS_COST" />} />
                  <Route path="/accounting/period-lock" element={<AccountingPage defaultTab="PERIOD_LOCK" />} />
                  <Route path="/accounting/*" element={<AccountingPage />} />
                  <Route path="/reports" element={<ReportsHubPage />} />
                  <Route path="/reports/financial" element={<FinancialReportsPage />} />
                  <Route path="/reports/gstr1" element={<Gstr1ReportPage />} />
                  <Route path="/reports/*" element={<ReportsHubPage />} />
                  <Route path="/subscription" element={<SubscriptionPage />} />
                  <Route path="/settings/offline" element={<OfflineSettingsPage />} />
                  <Route path="/settings" element={<SettingsLayout />} />
                  <Route path="/settings/:section" element={<SettingsLayout />} />
                  <Route
                    path="*"
                    element={
                      <ModulePlaceholder
                        title="Page Not Found"
                        description="The page you are looking for does not exist or has been moved."
                      />
                    }
                  />
                </Routes>
              </AppShell>
              </WorkspaceProvider>
              </RequireWorkspace>
            }
          />
        </Routes>
        </SessionProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}

export default App;
