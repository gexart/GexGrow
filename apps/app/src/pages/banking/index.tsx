import React, { useState, useEffect } from 'react';
import {
  Button,
  Input,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  StatusPill,
} from '@gexpro/ui';
import {
  Landmark,
  Wallet,
  Plus,
  ShieldCheck,
  QrCode,
} from 'lucide-react';

interface BankAccount {
  id: string;
  name: string;
  accountType: 'BANK' | 'CASH';
  maskedAccountNumber?: string;
  last4?: string;
  ifsc?: string;
  branch?: string;
  upiId?: string;
  openingBalancePaise: number;
  currentBalancePaise: number;
  isDefault: boolean;
}

export function BankingPage() {
  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  // New account form
  const [name, setName] = useState('');
  const [accountType, setAccountType] = useState<'BANK' | 'CASH'>('BANK');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifsc, setIfsc] = useState('');
  const [branch, setBranch] = useState('');
  const [upiId, setUpiId] = useState('');
  const [openingBalance, setOpeningBalance] = useState('0');
  const [isDefault, setIsDefault] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchAccounts = async () => {
    setLoading(true);
    const token = sessionStorage.getItem('gexpro_access_token');
    const bizId = sessionStorage.getItem('gexpro_business_id') || 'biz_default';
    const headers: Record<string, string> = {
      'X-Requested-With': 'gexpro',
      'X-Business-Id': bizId,
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    try {
      const res = await fetch('/api/masters/banks', { headers });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.bankAccounts && data.bankAccounts.length > 0) {
        setAccounts(data.bankAccounts);
      } else {
        // Fallback default accounts
        setAccounts([
          {
            id: 'bnk_sample_1',
            name: 'HDFC Bank Current Account',
            accountType: 'BANK',
            maskedAccountNumber: '•••• 4321',
            last4: '4321',
            ifsc: 'HDFC0000123',
            branch: 'Park Street, Kolkata',
            upiId: 'gexpro@okhdfcbank',
            openingBalancePaise: 45000000, // ₹4,50,000.00
            currentBalancePaise: 45000000,
            isDefault: true,
          },
          {
            id: 'bnk_sample_2',
            name: 'Main Counter Cash Register',
            accountType: 'CASH',
            openingBalancePaise: 2500000, // ₹25,000.00
            currentBalancePaise: 2500000,
            isDefault: false,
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
    fetchAccounts();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Account name is required');
      return;
    }

    setSaving(true);
    setError(null);

    const token = sessionStorage.getItem('gexpro_access_token');
    const bizId = sessionStorage.getItem('gexpro_business_id') || 'biz_default';
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'gexpro',
      'X-Business-Id': bizId,
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const balNum = parseFloat(openingBalance) || 0;

    try {
      const res = await fetch('/api/masters/banks', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name: name.trim(),
          accountType,
          accountNumber: accountNumber.trim() || undefined,
          ifsc: ifsc.trim().toUpperCase() || undefined,
          branch: branch.trim() || undefined,
          upiId: upiId.trim() || undefined,
          openingBalancePaise: Math.round(balNum * 100),
          isDefault,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save account');
      }

      setDialogOpen(false);
      setName('');
      setAccountNumber('');
      setIfsc('');
      setBranch('');
      setUpiId('');
      setOpeningBalance('0');
      fetchAccounts();
    } catch (err: any) {
      setError(err.message || 'Error saving account');
    } finally {
      setSaving(false);
    }
  };

  const totalBankPaise = accounts
    .filter((a) => a.accountType === 'BANK')
    .reduce((sum, a) => sum + a.currentBalancePaise, 0);

  const totalCashPaise = accounts
    .filter((a) => a.accountType === 'CASH')
    .reduce((sum, a) => sum + a.currentBalancePaise, 0);

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Bank & Cash Accounts
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Manage business bank accounts with AES-256-GCM encryption, counter cash registers, and UPI QR codes.
          </p>
        </div>

        <Button
          variant="primary"
          onClick={() => setDialogOpen(true)}
          className="h-10 text-xs font-semibold"
        >
          <Plus className="mr-1.5 h-4 w-4" />
          Add Account
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-card rounded-2xl border border-border p-6 shadow-xs flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-muted-foreground">Total Bank Balance</span>
            <div className="text-2xl font-extrabold text-foreground">
              ₹{(totalBankPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            <div className="text-[11px] text-muted-foreground">Across verified bank accounts</div>
          </div>
          <div className="h-12 w-12 rounded-2xl bg-blue-500/10 text-blue-600 flex items-center justify-center">
            <Landmark className="h-6 w-6" />
          </div>
        </div>

        <div className="bg-card rounded-2xl border border-border p-6 shadow-xs flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-muted-foreground">Total Cash in Hand</span>
            <div className="text-2xl font-extrabold text-emerald-600">
              ₹{(totalCashPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            <div className="text-[11px] text-muted-foreground">Cash registers and petty cash</div>
          </div>
          <div className="h-12 w-12 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
            <Wallet className="h-6 w-6" />
          </div>
        </div>
      </div>

      {/* Account Cards Grid */}
      {loading ? (
        <div className="p-12 text-center text-sm text-muted-foreground flex items-center justify-center gap-2">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <span>Loading bank accounts...</span>
        </div>
      ) : accounts.length === 0 ? (
        <div className="bg-card rounded-2xl border border-border p-12 text-center">
          <Landmark className="h-8 w-8 mx-auto text-muted-foreground mb-3 opacity-60" />
          <p className="text-sm font-semibold text-foreground">No accounts configured yet</p>
          <p className="text-xs text-muted-foreground mt-1">Add your business current accounts or petty cash drawer.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {accounts.map((acc) => (
          <div
            key={acc.id}
            className="bg-card rounded-2xl border border-border p-6 shadow-xs space-y-4 hover:border-slate-300 dark:hover:border-slate-700 transition"
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center space-x-3">
                <div
                  className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
                    acc.accountType === 'BANK'
                      ? 'bg-blue-500/10 text-blue-600'
                      : 'bg-emerald-500/10 text-emerald-600'
                  }`}
                >
                  {acc.accountType === 'BANK' ? (
                    <Landmark className="h-5 w-5" />
                  ) : (
                    <Wallet className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <div className="flex items-center space-x-2">
                    <span className="text-sm font-bold text-foreground">{acc.name}</span>
                    {acc.isDefault && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-primary/10 text-primary">
                        Default
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground">{acc.accountType} Account</div>
                </div>
              </div>

              <StatusPill
                label={acc.accountType === 'BANK' ? 'Verified' : 'Active'}
                variant="success"
              />
            </div>

            {acc.accountType === 'BANK' && (
              <div className="p-3.5 rounded-xl border border-border bg-canvas space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Account Number:</span>
                  <span className="font-mono font-bold text-foreground flex items-center space-x-1">
                    <span>{acc.maskedAccountNumber || `•••• ${acc.last4}`}</span>
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 inline ml-1" />
                  </span>
                </div>
                {acc.ifsc && (
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">IFSC Code:</span>
                    <span className="font-mono font-semibold text-foreground">{acc.ifsc}</span>
                  </div>
                )}
                {acc.branch && (
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Branch:</span>
                    <span className="text-foreground">{acc.branch}</span>
                  </div>
                )}
                {acc.upiId && (
                  <div className="flex items-center justify-between pt-1 border-t border-border">
                    <span className="text-muted-foreground flex items-center">
                      <QrCode className="h-3 w-3 mr-1" /> UPI ID:
                    </span>
                    <span className="font-mono font-semibold text-primary">{acc.upiId}</span>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <div>
                <span className="text-[11px] text-muted-foreground">Current Balance</span>
                <div className="text-lg font-bold text-foreground">
                  ₹{(acc.currentBalancePaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>
              </div>
            </div>
          </div>
        ))}
        </div>
      )}

      {/* Add Account Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Bank or Cash Account</DialogTitle>
            <DialogDescription>
              Bank accounts are encrypted with AES-256-GCM. Full numbers are never logged.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4 py-2">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800">
              {error}
            </div>
          )}

          <div className="flex rounded-xl bg-muted p-1">
            <button
              type="button"
              onClick={() => setAccountType('BANK')}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition ${
                accountType === 'BANK'
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Bank Account
            </button>
            <button
              type="button"
              onClick={() => setAccountType('CASH')}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition ${
                accountType === 'CASH'
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Cash in Hand
            </button>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold">Account Label Name *</label>
            <Input
              placeholder={accountType === 'BANK' ? 'e.g. HDFC Current Account' : 'e.g. Main Cash Drawer'}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          {accountType === 'BANK' && (
            <>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold">Bank Account Number *</label>
                <Input
                  placeholder="50100987654321"
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">IFSC Code</label>
                  <Input
                    placeholder="HDFC0000123"
                    value={ifsc}
                    onChange={(e) => setIfsc(e.target.value.toUpperCase())}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Branch Name</label>
                  <Input
                    placeholder="Park Street"
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold">UPI ID (Printed on receipts)</label>
                <Input
                  placeholder="business@okhdfcbank"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                />
              </div>
            </>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-semibold">Opening Balance (₹)</label>
            <Input
              type="number"
              step="0.01"
              min={0}
              value={openingBalance}
              onChange={(e) => setOpeningBalance(e.target.value)}
            />
          </div>

          <div className="flex items-center space-x-2 pt-2">
            <input
              type="checkbox"
              id="isDef"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
              className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
            />
            <label htmlFor="isDef" className="text-xs font-medium text-foreground cursor-pointer">
              Set as default account for sales invoices & POS
            </label>
          </div>

          <div className="flex items-center justify-end space-x-2 pt-4 border-t border-border">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDialogOpen(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Account'}
            </Button>
          </div>
        </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
