import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Button, DataTable, StatusPill, ColumnDef } from '@gexpro/ui';
import {
  ArrowLeft,
  Phone,
  Mail,
  FileText,
  Share2,
} from 'lucide-react';

interface LedgerEntry {
  id: string;
  date: string;
  type: string;
  docNumber: string;
  debitPaise: number;
  creditPaise: number;
  balancePaise: number;
  narration?: string;
}

export function PartyDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [party, setParty] = useState<any>(null);
  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>([]);
  const [outstandingPaise, setOutstandingPaise] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchLedger = async () => {
      setLoading(true);
      const token = sessionStorage.getItem('gexpro_access_token');
      const bizId = sessionStorage.getItem('gexpro_business_id') || 'biz_default';
      const headers: Record<string, string> = {
        'X-Requested-With': 'gexpro',
        'X-Business-Id': bizId,
      };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      try {
        const res = await fetch(`/api/masters/parties/${id}/ledger`, { headers });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.party) {
          setParty(data.party);
          setLedgerEntries(data.entries || []);
          setOutstandingPaise(data.currentOutstandingPaise || 0);
        } else {
          // Fallback mock details for UI preview
          setParty({
            id,
            name: 'Rohan Banerjee',
            company: 'Banerjee Retailers',
            type: 'CUSTOMER',
            phone: '+919830022222',
            email: 'rohan@banerjeeretail.com',
            gstin: '19AABCU9603R1ZK',
            pan: 'AABCU9603R',
            stateCode: '19',
            billingAddress: '55 Gariahat Road, Kolkata, West Bengal - 700019',
            creditLimitPaise: 5000000,
            openingBalancePaise: 500000,
            openingBalanceType: 'RECEIVE',
          });
          setLedgerEntries([
            {
              id: 'ent_1',
              date: '2026-04-01',
              type: 'OPENING_BALANCE',
              docNumber: 'OPN-001',
              debitPaise: 500000,
              creditPaise: 0,
              balancePaise: 500000,
              narration: 'Opening balance brought forward',
            },
            {
              id: 'ent_2',
              date: '2026-04-05',
              type: 'INVOICE',
              docNumber: 'GX/26-27/0001',
              debitPaise: 1180000,
              creditPaise: 0,
              balancePaise: 1680000,
              narration: 'Sales Invoice #GX/26-27/0001',
            },
            {
              id: 'ent_3',
              date: '2026-04-08',
              type: 'PAYMENT_RECEIVED',
              docNumber: 'REC/26-27/0001',
              debitPaise: 0,
              creditPaise: 1000000,
              balancePaise: 680000,
              narration: 'Payment received via UPI',
            },
          ]);
          setOutstandingPaise(680000);
        }
      } catch {
        // Fallback
      } finally {
        setLoading(false);
      }
    };

    fetchLedger();
  }, [id]);

  const handleShareWhatsApp = () => {
    if (!party) return;
    const cleanPhone = party.phone.replace(/[^0-9]/g, '');
    const amountStr = (outstandingPaise / 100).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
    });
    const message = encodeURIComponent(
      `Dear ${party.name},\nThis is a statement update from GexGrow. Your current outstanding balance is ₹${amountStr}. Kindly arrange payment at your earliest convenience. Thank you!`,
    );
    window.open(`https://wa.me/${cleanPhone}?text=${message}`, '_blank');
  };

  const columns: ColumnDef<LedgerEntry>[] = [
    {
      id: 'date',
      header: 'Date',
      cell: (e) => <span className="text-xs font-medium text-foreground">{e.date}</span>,
    },
    {
      id: 'type',
      header: 'Type & Doc #',
      cell: (e) => (
        <div>
          <span className="text-xs font-mono font-bold text-foreground">{e.docNumber}</span>
          <div className="text-[10px] text-muted-foreground uppercase">{e.type.replace(/_/g, ' ')}</div>
        </div>
      ),
    },
    {
      id: 'narration',
      header: 'Narration',
      cell: (e) => <span className="text-xs text-muted-foreground">{e.narration || '-'}</span>,
    },
    {
      id: 'debit',
      header: 'Debit (₹)',
      cell: (e) => (
        <span className="text-xs font-semibold text-foreground">
          {e.debitPaise > 0
            ? `₹${(e.debitPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
            : '-'}
        </span>
      ),
    },
    {
      id: 'credit',
      header: 'Credit (₹)',
      cell: (e) => (
        <span className="text-xs font-semibold text-emerald-600">
          {e.creditPaise > 0
            ? `₹${(e.creditPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
            : '-'}
        </span>
      ),
    },
    {
      id: 'balance',
      header: 'Running Balance',
      cell: (e) => (
        <span className="text-xs font-bold text-foreground">
          ₹{(e.balancePaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
        </span>
      ),
    },
  ];

  if (!party && !loading) {
    return (
      <div className="p-8 text-center text-xs text-muted-foreground">
        Party not found. <button onClick={() => navigate('/parties')} className="text-primary underline">Go back</button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Back button & Actions Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center space-x-3">
          <button
            onClick={() => navigate('/parties')}
            className="p-2 rounded-xl border border-border bg-card hover:bg-muted text-muted-foreground transition"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                {party?.name || 'Party Ledger'}
              </h1>
              {party?.type && (
                <StatusPill
                  label={party.type}
                  variant={party.type === 'CUSTOMER' ? 'success' : 'info'}
                />
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              {party?.company ? `${party.company} • ` : ''}Ledger Statement & Account History
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <Button
            variant="outline"
            onClick={handleShareWhatsApp}
            className="h-9 text-xs font-semibold"
          >
            <Share2 className="mr-1.5 h-3.5 w-3.5 text-emerald-600" />
            Share Statement (WhatsApp)
          </Button>
          <Button
            variant="primary"
            onClick={() => navigate(`/sales/invoices/new?partyId=${id}`)}
            className="h-9 text-xs font-semibold"
          >
            + Create Invoice
          </Button>
        </div>
      </div>

      {/* Party Profile Banner */}
      <div className="bg-card rounded-2xl border border-border p-6 shadow-xs grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="space-y-1.5 border-b md:border-b-0 md:border-r border-border pb-4 md:pb-0 md:pr-6">
          <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
            Contact Info
          </div>
          <div className="flex items-center space-x-2 text-xs font-semibold text-foreground">
            <Phone className="h-3.5 w-3.5 text-muted-foreground" />
            <span>{party?.phone}</span>
          </div>
          {party?.email && (
            <div className="flex items-center space-x-2 text-xs text-muted-foreground">
              <Mail className="h-3.5 w-3.5" />
              <span>{party?.email}</span>
            </div>
          )}
          {party?.billingAddress && (
            <div className="text-xs text-muted-foreground pt-1 leading-relaxed">
              {party.billingAddress}
            </div>
          )}
        </div>

        <div className="space-y-1.5 border-b md:border-b-0 md:border-r border-border pb-4 md:pb-0 md:pr-6">
          <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
            Tax & Legal
          </div>
          <div className="text-xs">
            <span className="text-muted-foreground">GSTIN: </span>
            <span className="font-mono font-bold text-foreground">
              {party?.gstin || 'Unregistered Consumer'}
            </span>
          </div>
          {party?.pan && (
            <div className="text-xs">
              <span className="text-muted-foreground">PAN: </span>
              <span className="font-mono font-semibold text-foreground">{party.pan}</span>
            </div>
          )}
          <div className="text-xs">
            <span className="text-muted-foreground">State Code: </span>
            <span className="font-semibold text-foreground">{party?.stateCode} (West Bengal)</span>
          </div>
        </div>

        <div className="space-y-1.5 flex flex-col justify-center">
          <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
            Current Outstanding Balance
          </div>
          <div className="text-2xl font-extrabold text-primary">
            ₹
            {(outstandingPaise / 100).toLocaleString('en-IN', {
              minimumFractionDigits: 2,
            })}
          </div>
          <div className="text-[11px] text-muted-foreground">
            Credit Limit: ₹
            {((party?.creditLimitPaise || 0) / 100).toLocaleString('en-IN')}
          </div>
        </div>
      </div>

      {/* Ledger Table */}
      <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-xs">
        <div className="p-4 border-b border-border flex items-center justify-between">
          <h2 className="text-sm font-bold text-foreground flex items-center space-x-2">
            <FileText className="h-4 w-4 text-primary" />
            <span>Transactions & Ledger Statement</span>
          </h2>
          <span className="text-xs text-muted-foreground">{ledgerEntries.length} entries</span>
        </div>

        <DataTable columns={columns} data={ledgerEntries} isLoading={loading} />
      </div>
    </div>
  );
}
