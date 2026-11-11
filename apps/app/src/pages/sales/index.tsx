import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, DataTable, StatusPill, ColumnDef } from '@gexpro/ui';
import {
  Plus,
  Search,
  Eye,
} from 'lucide-react';
import { formatIndianCurrency } from '@gexpro/shared';
import { reportLoadError } from '../../lib/api';

interface InvoiceListItem {
  id: string;
  invoice_no: string;
  party_name: string;
  party_gstin?: string;
  party_state_code: string;
  date: string;
  due_date: string;
  total_paise: number;
  paid_amount_paise: number;
  balance_amount_paise: number;
  status: 'PAID' | 'PARTIALLY_PAID' | 'UNPAID' | 'CANCELLED' | 'DRAFT';
}

export function SalesInvoicesPage() {
  const navigate = useNavigate();
  const [invoices, setInvoices] = useState<InvoiceListItem[]>([]);
  const [activeTab, setActiveTab] = useState<'ALL' | 'PENDING' | 'PAID' | 'CANCELLED'>('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [totals, setTotals] = useState({
    totalSalesPaise: 0,
    totalPaidPaise: 0,
    totalPendingPaise: 0,
  });

  const fetchInvoices = async () => {
    setLoading(true);
    const token = sessionStorage.getItem('gexpro_access_token');
    const bizId = sessionStorage.getItem('gexpro_business_id') || '';
    const headers: Record<string, string> = {
      'X-Requested-With': 'gexpro',
      'X-Business-Id': bizId,
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    try {
      const url = new URL('/api/sales/invoices', window.location.origin);
      if (activeTab !== 'ALL') url.searchParams.set('status', activeTab);
      if (search) url.searchParams.set('search', search);

      const res = await fetch(url.toString(), { headers });
      if (res.ok) {
        const data = await res.json();
        setInvoices(data.invoices || []);
        if (data.totals) setTotals(data.totals);
      } else {
        setInvoices([]);
        if (!res.ok) reportLoadError(res.status);
      }
    } catch {
      // Fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInvoices();
  }, [activeTab, search]);

  const columns: ColumnDef<InvoiceListItem>[] = [
    {
      id: 'date',
      header: 'Date',
      width: '100px',
      cell: (inv) => <span className="text-xs text-muted-foreground">{inv.date}</span>,
    },
    {
      id: 'invoice_no',
      header: 'Invoice No',
      width: '140px',
      cell: (inv) => (
        <span
          onClick={() => navigate(`/sales/invoices/${inv.id}`)}
          className="font-mono text-xs font-bold text-primary hover:underline cursor-pointer"
        >
          {inv.invoice_no}
        </span>
      ),
    },
    {
      id: 'party',
      header: 'Customer',
      cell: (inv) => (
        <div>
          <div className="font-semibold text-xs text-foreground">{inv.party_name}</div>
          {inv.party_gstin && (
            <div className="font-mono text-[10px] text-muted-foreground">
              GSTIN: {inv.party_gstin}
            </div>
          )}
        </div>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      width: '110px',
      cell: (inv) => {
        const variants: Record<string, 'success' | 'warning' | 'danger' | 'info' | 'neutral'> = {
          PAID: 'success',
          PARTIALLY_PAID: 'warning',
          UNPAID: 'danger',
          CANCELLED: 'neutral',
          DRAFT: 'info',
        };
        const labels: Record<string, string> = {
          PAID: 'Paid',
          PARTIALLY_PAID: 'Partially Paid',
          UNPAID: 'Unpaid',
          CANCELLED: 'Cancelled',
          DRAFT: 'Draft',
        };
        return <StatusPill label={labels[inv.status]} variant={variants[inv.status] || 'neutral'} />;
      },
    },
    {
      id: 'total',
      header: 'Total Amount',
      cell: (inv) => (
        <span className="font-mono text-xs font-bold text-foreground">
          {formatIndianCurrency(inv.total_paise / 100)}
        </span>
      ),
    },
    {
      id: 'balance',
      header: 'Balance Due',
      cell: (inv) => (
        <span
          className={`font-mono text-xs font-semibold ${
            inv.balance_amount_paise > 0 ? 'text-rose-600' : 'text-muted-foreground/60'
          }`}
        >
          {inv.balance_amount_paise > 0 ? formatIndianCurrency(inv.balance_amount_paise / 100) : '-'}
        </span>
      ),
    },
  ];

  const pendingCount = invoices.filter(
    (i) => i.status === 'UNPAID' || i.status === 'PARTIALLY_PAID',
  ).length;
  const paidCount = invoices.filter((i) => i.status === 'PAID').length;
  const cancelledCount = invoices.filter((i) => i.status === 'CANCELLED').length;

  return (
    <div className="space-y-6">
      {/* Top Header matching Swipe */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Sales Invoices</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            GST-compliant B2B & B2C tax invoices, automated share links, and instant payment recording.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <Button
            variant="primary"
            onClick={() => navigate('/sales/invoices/new')}
            className="h-10 text-xs font-semibold"
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Create Sales Invoice
          </Button>
        </div>
      </div>

      {/* Tabs & Search Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card p-3 rounded-2xl border border-border shadow-xs">
        <div className="flex items-center space-x-1 overflow-x-auto">
          <button
            onClick={() => setActiveTab('ALL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
              activeTab === 'ALL'
                ? 'bg-primary text-white shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            All Invoices ({invoices.length})
          </button>
          <button
            onClick={() => setActiveTab('PENDING')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
              activeTab === 'PENDING'
                ? 'bg-rose-600 text-white shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Pending ({pendingCount})
          </button>
          <button
            onClick={() => setActiveTab('PAID')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
              activeTab === 'PAID'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Paid ({paidCount})
          </button>
          <button
            onClick={() => setActiveTab('CANCELLED')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
              activeTab === 'CANCELLED'
                ? 'bg-slate-700 text-white shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Cancelled ({cancelledCount})
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search invoice number or customer..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full h-9 pl-9 pr-3 rounded-xl border border-border bg-input text-xs font-medium text-foreground placeholder:text-muted-foreground/60 outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>
      </div>

      {/* Main Table with Actions */}
      <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-xs">
        <DataTable
          columns={columns}
          data={invoices}
          isLoading={loading}
          rowActions={(inv) => (
            <div className="flex items-center justify-end space-x-1">
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate(`/sales/invoices/${inv.id}`)}
                className="h-7 px-2.5 text-xs text-primary"
              >
                <Eye className="h-3 w-3 mr-1" />
                View
              </Button>
            </div>
          )}
        />

        {/* Sticky Totals Bar per DESIGN_SYSTEM.md §4 */}
        <div className="bg-muted/40 border-t border-border px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs font-bold text-foreground">
          <div className="flex items-center space-x-2">
            <span className="uppercase tracking-wider text-muted-foreground">Sales Total:</span>
            <span>{invoices.length} invoices</span>
          </div>
          <div className="flex items-center space-x-8">
            <div>
              <span className="text-muted-foreground mr-2">Total Invoiced:</span>
              <span className="font-mono text-sm">
                {formatIndianCurrency(totals.totalSalesPaise / 100)}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground mr-2">Received:</span>
              <span className="font-mono text-sm text-emerald-600">
                {formatIndianCurrency(totals.totalPaidPaise / 100)}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground mr-2">Pending Due:</span>
              <span className="font-mono text-sm text-rose-600">
                {formatIndianCurrency(totals.totalPendingPaise / 100)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
