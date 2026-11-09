import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, DataTable, StatusPill, ColumnDef } from '@gexpro/ui';
import { PartySheet } from '../../components/masters/party-sheet';
import { Plus, Search, FileText, Phone, Mail, Building } from 'lucide-react';

interface Party {
  id: string;
  name: string;
  company?: string;
  type: 'CUSTOMER' | 'VENDOR' | 'BOTH';
  phone: string;
  email?: string;
  gstin?: string;
  stateCode: string;
  openingBalancePaise: number;
  openingBalanceType: 'RECEIVE' | 'PAY';
}

export function PartiesPage() {
  const navigate = useNavigate();
  const [parties, setParties] = useState<Party[]>([]);
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<'ALL' | 'CUSTOMER' | 'VENDOR'>('ALL');
  const [loading, setLoading] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);

  const fetchParties = async () => {
    setLoading(true);
    const token = sessionStorage.getItem('gexpro_access_token');
    const bizId = sessionStorage.getItem('gexpro_business_id') || 'biz_default';
    const headers: Record<string, string> = {
      'X-Requested-With': 'gexpro',
      'X-Business-Id': bizId,
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    try {
      const url = new URL('/api/masters/parties', window.location.origin);
      if (activeTab !== 'ALL') url.searchParams.set('type', activeTab);
      if (search) url.searchParams.set('search', search);

      const res = await fetch(url.toString(), { headers });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.parties) {
        setParties(data.parties);
      } else {
        // Fallback default sample party for preview
        setParties([
          {
            id: 'pty_sample_1',
            name: 'Rohan Banerjee',
            company: 'Banerjee Retailers',
            type: 'CUSTOMER',
            phone: '+919830022222',
            email: 'rohan@banerjeeretail.com',
            gstin: '19AABCU9603R1ZK',
            stateCode: '19',
            openingBalancePaise: 500000,
            openingBalanceType: 'RECEIVE',
          },
          {
            id: 'pty_sample_2',
            name: 'Metro Wholesale Traders',
            company: 'Metro Traders Pvt Ltd',
            type: 'VENDOR',
            phone: '+919830088888',
            email: 'orders@metrotraders.com',
            gstin: '19AAACM1234F1Z5',
            stateCode: '19',
            openingBalancePaise: 2500000,
            openingBalanceType: 'PAY',
          },
        ]);
      }
    } catch {
      // Fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchParties();
  }, [activeTab, search]);

  const customerCount = parties.filter((p) => p.type === 'CUSTOMER' || p.type === 'BOTH').length;
  const vendorCount = parties.filter((p) => p.type === 'VENDOR' || p.type === 'BOTH').length;

  const columns: ColumnDef<Party>[] = [
    {
      id: 'name',
      header: 'Party Name',
      cell: (p) => (
        <div>
          <button
            onClick={() => navigate(`/parties/${p.id}`)}
            className="text-xs font-bold text-foreground hover:text-primary transition text-left"
          >
            {p.name}
          </button>
          {p.company && (
            <div className="flex items-center space-x-1 text-[11px] text-muted-foreground mt-0.5">
              <Building className="h-3 w-3 shrink-0" />
              <span>{p.company}</span>
            </div>
          )}
        </div>
      ),
    },
    {
      id: 'type',
      header: 'Type',
      cell: (p) => {
        const variant =
          p.type === 'CUSTOMER' ? 'success' : p.type === 'VENDOR' ? 'info' : 'warning';
        return <StatusPill label={p.type} variant={variant} />;
      },
    },
    {
      id: 'contact',
      header: 'Contact',
      cell: (p) => (
        <div className="space-y-0.5">
          <div className="flex items-center space-x-1 text-xs text-foreground">
            <Phone className="h-3 w-3 text-muted-foreground shrink-0" />
            <span>{p.phone}</span>
          </div>
          {p.email && (
            <div className="flex items-center space-x-1 text-[11px] text-muted-foreground">
              <Mail className="h-3 w-3 shrink-0" />
              <span>{p.email}</span>
            </div>
          )}
        </div>
      ),
    },
    {
      id: 'gstin',
      header: 'GSTIN / State',
      cell: (p) => (
        <div>
          <span className="text-xs font-mono font-semibold text-foreground">
            {p.gstin || 'Unregistered'}
          </span>
          <div className="text-[11px] text-muted-foreground">State Code: {p.stateCode}</div>
        </div>
      ),
    },
    {
      id: 'balance',
      header: 'Outstanding Balance',
      cell: (p) => {
        const amount = (p.openingBalancePaise / 100).toLocaleString('en-IN', {
          minimumFractionDigits: 2,
        });
        const isReceive = p.openingBalanceType === 'RECEIVE';
        return (
          <div className="text-right pr-4">
            <div
              className={`text-xs font-bold ${
                isReceive ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              ₹{amount}
            </div>
            <div className="text-[10px] text-muted-foreground">
              {isReceive ? 'To Receive' : 'To Pay'}
            </div>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Parties & Contacts
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Manage your customers, vendors, GSTINs, and statement ledgers.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <Button
            variant="primary"
            onClick={() => setSheetOpen(true)}
            className="h-10 text-xs font-semibold"
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Add Party
          </Button>
        </div>
      </div>

      {/* Tabs & Search Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card p-3 rounded-2xl border border-border shadow-xs">
        <div className="flex items-center space-x-1">
          <button
            onClick={() => setActiveTab('ALL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
              activeTab === 'ALL'
                ? 'bg-primary text-white shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            All Parties ({parties.length})
          </button>
          <button
            onClick={() => setActiveTab('CUSTOMER')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
              activeTab === 'CUSTOMER'
                ? 'bg-primary text-white shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Customers ({customerCount})
          </button>
          <button
            onClick={() => setActiveTab('VENDOR')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
              activeTab === 'VENDOR'
                ? 'bg-primary text-white shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Vendors ({vendorCount})
          </button>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search party, mobile, GSTIN..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full h-9 pl-9 pr-3 rounded-xl border border-border bg-input text-xs font-medium text-foreground placeholder:text-muted-foreground/60 outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>
      </div>

      {/* Data Table */}
      <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-xs">
        <DataTable
          columns={columns}
          data={parties}
          isLoading={loading}
          rowActions={(party) => (
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate(`/parties/${party.id}`)}
              className="h-7 px-2.5 text-xs text-primary"
            >
              <FileText className="h-3 w-3 mr-1" />
              Statement
            </Button>
          )}
        />
      </div>

      {/* Quick Add Party Side Sheet */}
      <PartySheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        onSuccess={() => fetchParties()}
        defaultType={activeTab === 'VENDOR' ? 'VENDOR' : 'CUSTOMER'}
      />
    </div>
  );
}
