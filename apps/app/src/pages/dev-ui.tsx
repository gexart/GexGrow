import {
  Activity,
  AlertCircle,
  Boxes,
  Copy,
  Printer,
  Send,
  Users,
} from 'lucide-react';
import * as React from 'react';
import {
  Button,
  ColumnDef,
  CommandPalette,
  DataTable,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Input,
  KpiCard,
  PaymentMode,
  PaymentModeChip,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  StatusPill,
  StickyTotalsBar,
  TabsWithCounts,
} from '@gexpro/ui';
import { useTheme } from '../context/theme-context';

interface DemoInvoice {
  id: string;
  invoiceNo: string;
  customerName: string;
  date: string;
  dueDate: string;
  amount: number;
  status: 'paid' | 'unpaid' | 'overdue' | 'partially_paid' | 'draft' | 'cancelled';
  paymentMode: PaymentMode;
}

const sampleInvoices: DemoInvoice[] = [
  {
    id: 'inv-1',
    invoiceNo: 'GX/26-27/0001',
    customerName: 'Metro Retail Pvt Ltd',
    date: '08-11-2026',
    dueDate: '23-11-2026',
    amount: 11800000, // ₹1,18,000.00
    status: 'paid',
    paymentMode: 'UPI',
  },
  {
    id: 'inv-2',
    invoiceNo: 'GX/26-27/0002',
    customerName: 'Sharma General Stores',
    date: '07-11-2026',
    dueDate: '15-11-2026',
    amount: 4500000, // ₹45,000.00
    status: 'partially_paid',
    paymentMode: 'CASH',
  },
  {
    id: 'inv-3',
    invoiceNo: 'GX/26-27/0003',
    customerName: 'Kolkata Sweet Hub',
    date: '01-11-2026',
    dueDate: '05-11-2026',
    amount: 8750000, // ₹87,500.00
    status: 'overdue',
    paymentMode: 'CREDIT',
  },
  {
    id: 'inv-4',
    invoiceNo: 'GX/26-27/0004',
    customerName: 'Pradhan Tech Solutions',
    date: '09-11-2026',
    dueDate: '24-11-2026',
    amount: 15400000, // ₹1,54,000.00
    status: 'unpaid',
    paymentMode: 'NET_BANKING',
  },
  {
    id: 'inv-5',
    invoiceNo: 'GX/26-27/0005',
    customerName: 'Blue Dart Logistics Express',
    date: '09-11-2026',
    dueDate: '20-11-2026',
    amount: 2200000, // ₹22,000.00
    status: 'draft',
    paymentMode: 'CHEQUE',
  },
];

export const DevUiPage: React.FC = () => {
  const { theme, toggleTheme } = useTheme();

  // Tab state
  const [activeTab, setActiveTab] = React.useState('all');

  // Input states
  const [inputVal, setInputVal] = React.useState('');
  const [moneyVal, setMoneyVal] = React.useState('118000.00');

  // Selection state for data table
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);

  // Dialog & Sheet state
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = React.useState(false);

  // Table columns
  const columns: ColumnDef<DemoInvoice>[] = [
    {
      key: 'invoiceNo',
      header: 'Invoice #',
      sortable: true,
      cell: (row) => (
        <span className="font-semibold text-foreground hover:text-flux-orange cursor-pointer">
          {row.invoiceNo}
        </span>
      ),
    },
    {
      key: 'customerName',
      header: 'Customer',
      sortable: true,
      cell: (row) => (
        <div>
          <div className="font-medium text-foreground">{row.customerName}</div>
          <div className="text-[11px] text-muted-foreground">GSTIN: 19AABCU9603R1ZM</div>
        </div>
      ),
    },
    {
      key: 'date',
      header: 'Date',
      sortable: true,
      cell: (row) => (
        <div>
          <div>{row.date}</div>
          <div className="text-[11px] text-muted-foreground">Due: {row.dueDate}</div>
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Total Amount',
      sortable: true,
      cell: (row) => (
        <span className="font-semibold text-foreground">
          ₹{(row.amount / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
        </span>
      ),
    },
    {
      key: 'paymentMode',
      header: 'Mode',
      cell: (row) => <PaymentModeChip mode={row.paymentMode} />,
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => (
        <StatusPill
          status={row.status}
          overdueDays={row.status === 'overdue' ? 4 : undefined}
        />
      ),
    },
  ];

  return (
    <div className="space-y-10 pb-16">
      {/* Dev UI Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-2xl bg-gradient-to-r from-slate-900 to-[#111C2E] text-white shadow-xl">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-flux-orange text-white mb-2">
            DESIGN SYSTEM SHOWCASE
          </div>
          <h1 className="text-2xl font-bold tracking-tight">GexGrow UI Components (/dev/ui)</h1>
          <p className="text-xs text-slate-300 mt-1 max-w-xl">
            Live interactive documentation for every token, component, card, pill, and table built
            according to docs/DESIGN_SYSTEM.md.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={toggleTheme}
            className="bg-white/10 hover:bg-white/20 text-white border-white/20"
          >
            Toggle {theme === 'dark' ? 'Light' : 'Dark'} Mode
          </Button>
          <Button
            size="sm"
            onClick={() => setCommandPaletteOpen(true)}
            className="bg-flux-orange hover:bg-orange-600 text-white"
          >
            Open Ctrl+K Palette
          </Button>
        </div>
      </div>

      {/* SECTION 1: Buttons */}
      <section className="space-y-4">
        <h2 className="text-lg font-bold text-foreground border-b border-border pb-2">
          1. Buttons & Variants
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="space-y-2 p-4 rounded-xl border border-border bg-card">
            <span className="text-xs font-semibold text-muted-foreground">Primary (Midnight)</span>
            <div className="flex flex-wrap gap-2">
              <Button size="default">Primary Default</Button>
              <Button size="sm">Small</Button>
              <Button size="lg">Large</Button>
              <Button isLoading>Saving...</Button>
            </div>
          </div>

          <div className="space-y-2 p-4 rounded-xl border border-border bg-card">
            <span className="text-xs font-semibold text-muted-foreground">Secondary / Orange</span>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary">Secondary</Button>
              <Button className="bg-flux-orange hover:bg-orange-600 text-white">Flux Orange</Button>
            </div>
          </div>

          <div className="space-y-2 p-4 rounded-xl border border-border bg-card">
            <span className="text-xs font-semibold text-muted-foreground">Outline & Ghost</span>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline">Outline</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="destructive">Destructive</Button>
            </div>
          </div>

          <div className="space-y-2 p-4 rounded-xl border border-border bg-card">
            <span className="text-xs font-semibold text-muted-foreground">POS Large Action (56px)</span>
            <div className="flex flex-col gap-2">
              <Button size="pos" className="bg-emerald-600 hover:bg-emerald-700 text-white text-base">
                F2 — Settle & Print (₹1,18,000)
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: Form Inputs */}
      <section className="space-y-4">
        <h2 className="text-lg font-bold text-foreground border-b border-border pb-2">
          2. Form Inputs & Currency / Dates
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Input
            label="Customer Name"
            placeholder="e.g. Metro Retail Pvt Ltd"
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value)}
            helperText="Enter legally registered entity name"
          />

          <Input
            label="Rate / Total (₹ Prefix)"
            type="money"
            value={moneyVal}
            onChange={(e) => setMoneyVal(e.target.value)}
            helperText="Stored as integer paise (AGENTS.md §3)"
          />

          <Input
            label="Invoice Date"
            type="date"
            defaultValue="2026-11-09"
            helperText="Displayed in Indian DD-MM-YYYY format"
          />
        </div>
      </section>

      {/* SECTION 3: Status Pills & Payment Chips */}
      <section className="space-y-4">
        <h2 className="text-lg font-bold text-foreground border-b border-border pb-2">
          3. Status Pills & Payment Mode Chips
        </h2>
        <div className="flex flex-wrap gap-3 p-4 rounded-xl border border-border bg-card">
          <StatusPill status="paid" />
          <StatusPill status="partially_paid" />
          <StatusPill status="unpaid" />
          <StatusPill status="overdue" overdueDays={5} />
          <StatusPill status="draft" />
          <StatusPill status="cancelled" />
        </div>

        <div className="flex flex-wrap gap-3 p-4 rounded-xl border border-border bg-card">
          <PaymentModeChip mode="CASH" />
          <PaymentModeChip mode="UPI" />
          <PaymentModeChip mode="CARD" />
          <PaymentModeChip mode="NET_BANKING" />
          <PaymentModeChip mode="CHEQUE" />
          <PaymentModeChip mode="CREDIT" />
        </div>
      </section>

      {/* SECTION 4: KPI Cards */}
      <section className="space-y-4">
        <h2 className="text-lg font-bold text-foreground border-b border-border pb-2">
          4. KPI Cards
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <KpiCard
            title="Total Revenue (FY 26-27)"
            value="₹4,25,800.00"
            helperText="+18.4% from last month"
            icon={<Activity className="h-5 w-5 text-emerald-600" />}
          />
          <KpiCard
            title="Outstanding Receivables"
            value="₹87,500.00"
            helperText="3 invoices overdue"
            icon={<AlertCircle className="h-5 w-5 text-amber-600" />}
          />
          <KpiCard
            title="Active Customers"
            value="142"
            helperText="8 added this month"
            icon={<Users className="h-5 w-5 text-blue-600" />}
          />
          <KpiCard
            title="In Stock Items"
            value="1,280"
            helperText="12 items below reorder"
            icon={<Boxes className="h-5 w-5 text-flux-orange" />}
          />
        </div>
      </section>

      {/* SECTION 5: Tabs & Data Table */}
      <section className="space-y-4">
        <h2 className="text-lg font-bold text-foreground border-b border-border pb-2">
          5. Tabs with Counts & Data Table (Swipe Layout)
        </h2>

        <TabsWithCounts
          activeTab={activeTab}
          onTabChange={setActiveTab}
          tabs={[
            { id: 'all', label: 'All Invoices', count: sampleInvoices.length },
            { id: 'unpaid', label: 'Unpaid / Overdue', count: 2 },
            { id: 'paid', label: 'Paid', count: 1 },
            { id: 'draft', label: 'Draft', count: 1 },
          ]}
        />

        <DataTable
          columns={columns}
          data={sampleInvoices}
          keyField="id"
          selectedIds={selectedIds}
          onSelectRows={setSelectedIds}
          rowActions={[
            {
              label: 'View / Print',
              icon: <Printer className="h-3.5 w-3.5" />,
              onClick: (row) => alert(`Print invoice ${row.invoiceNo}`),
            },
            {
              label: 'Send on WhatsApp',
              icon: <Send className="h-3.5 w-3.5" />,
              onClick: (row) => alert(`Send invoice ${row.invoiceNo} on WhatsApp`),
            },
            {
              label: 'Duplicate',
              icon: <Copy className="h-3.5 w-3.5" />,
              onClick: (row) => alert(`Duplicate invoice ${row.invoiceNo}`),
            },
          ]}
        />

        {/* Sticky Totals Bar */}
        <StickyTotalsBar
          totalAmount="₹4,26,500.00"
          paidAmount="₹1,18,000.00"
          pendingAmount="₹3,08,500.00"
          currentPage={1}
          totalPages={3}
          onPrevPage={() => {}}
          onNextPage={() => {}}
        />
      </section>

      {/* SECTION 6: Dialogs & Drawers */}
      <section className="space-y-4">
        <h2 className="text-lg font-bold text-foreground border-b border-border pb-2">
          6. Dialogs & Side Sheet Drawers
        </h2>
        <div className="flex gap-4">
          {/* Modal Dialog */}
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline">Open Confirmation Dialog</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Cancel Invoice GX/26-27/0003?</DialogTitle>
                <DialogDescription>
                  Cancelling will post reversal journal entries in BusinessDO and restore stock balances.
                  This action cannot be undone.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" onClick={() => setDialogOpen(false)}>
                  Keep Invoice
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => {
                    setDialogOpen(false);
                    alert('Cancelled');
                  }}
                >
                  Yes, Cancel & Reverse
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* Quick-Create Sheet */}
          <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
            <SheetTrigger asChild>
              <Button className="bg-[#111C2E] text-white">Open Quick-Create Sheet</Button>
            </SheetTrigger>
            <SheetContent side="right">
              <SheetHeader>
                <SheetTitle>Quick Add Customer</SheetTitle>
                <SheetDescription>
                  Add customer details on the fly without leaving your billing screen.
                </SheetDescription>
              </SheetHeader>
              <div className="space-y-4 py-4">
                <Input label="Customer Trade Name" placeholder="e.g. Royal Sweets" />
                <Input label="Mobile Number" placeholder="+91 98300 00000" />
                <Input label="GSTIN (Optional)" placeholder="19AAAAA0000A1Z5" />
                <Input label="State" defaultValue="West Bengal (19)" />
              </div>
              <SheetFooter>
                <Button variant="outline" onClick={() => setSheetOpen(false)}>
                  Cancel
                </Button>
                <Button
                  className="bg-flux-orange hover:bg-orange-600 text-white"
                  onClick={() => setSheetOpen(false)}
                >
                  Save Customer
                </Button>
              </SheetFooter>
            </SheetContent>
          </Sheet>
        </div>
      </section>

      {/* Command Palette */}
      <CommandPalette
        isOpen={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        items={[
          {
            id: '1',
            title: 'Create Sales Invoice',
            category: 'Sales',
            shortcut: 'N I',
            onSelect: () => alert('Navigating to Sales Invoice'),
          },
          {
            id: '2',
            title: 'Open Retail POS Register',
            category: 'POS',
            shortcut: 'P O',
            onSelect: () => alert('Opening POS'),
          },
          {
            id: '3',
            title: 'Add Customer',
            category: 'Masters',
            onSelect: () => setSheetOpen(true),
          },
        ]}
      />
    </div>
  );
};
