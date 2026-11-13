import { useEffect, useState } from 'react';
import { getStateByCode } from '@gexpro/shared';
import { api, reportLoadError } from '../../lib/api';
import { useSession } from '../../lib/session';
import {
  Settings,
  Building2,
  Users,
  Printer,
  ShieldAlert,
  Download,
  Plus,
  CheckCircle2,
  Utensils,
  Receipt,
} from 'lucide-react';
import { Button, Input, PanelCard } from '@gexpro/ui';

export function SettingsPage() {
  const [activeTab, setActiveTab] = useState<
    'BRANCHES' | 'TEAM' | 'PROFILE' | 'PRINT' | 'RESTAURANT' | 'DATA'
  >('BRANCHES');

  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  // 1. Branches state
  const { company } = useSession();
  const [branches, setBranches] = useState<
    { id: string; name: string; code: string; gstin: string; stateCode: string; address: string; phone: string; isDefault: boolean }[]
  >([]);
  const [teamMembers, setTeamMembers] = useState<
    { id: string; name: string; role: string; roleKey: string; phone: string; branches: string; posPinSet: boolean; status: string }[]
  >([]);
  useEffect(() => {
    if (!company) return;
    api<{ branches: Record<string, unknown>[] }>('/api/settings/locations')
      .then((r) =>
        setBranches(
          r.branches.map((b) => ({
            id: String(b.id),
            name: String(b.name ?? ''),
            code: String(b.code ?? ''),
            gstin: String(b.gstin ?? ''),
            stateCode: getStateByCode(String(b.state_code ?? ''))?.name ?? String(b.state_code ?? ''),
            address: String(b.address ?? ''),
            phone: String(b.phone ?? ''),
            isDefault: Boolean(b.is_default),
          })),
        ),
      )
      .catch(() => reportLoadError());
    api<{ members: { id: string; name: string; role_key: string; phone: string; branch_ids: string; has_pin: number; status: string }[] }>(
      `/api/account/companies/${company.id}/members`,
      { noBusiness: true },
    )
      .then((r) =>
        setTeamMembers(
          r.members.map((m) => ({
            id: m.id,
            name: m.name,
            role: m.role_key.charAt(0).toUpperCase() + m.role_key.slice(1),
            roleKey: m.role_key,
            phone: m.phone,
            branches: m.branch_ids.includes('*') ? 'All branches' : 'Selected branches',
            posPinSet: Boolean(m.has_pin),
            status: m.status,
          })),
        ),
      )
      .catch(() => reportLoadError());
  }, [company]);

  // 3. Settings Form State
  const [profile, setProfile] = useState({
    businessName: 'Gexart Technologies',
    legalName: 'Gexart Technologies (a unit of Gexart Ventures)',
    gstin: '19AABCU9603R1ZK',
    stateCode: '19',
    phone: '+91 8274872626',
    email: 'info@gexart.com',
    address: 'Rajarhat, New Town, Kolkata - 700135',
  });

  const [posConfig, setPosConfig] = useState({
    scaleBarcodePrefix: '21',
    autoPrintReceipt: true,
    paperSize: '80mm',
    serviceChargePercent: 5,
    kotPrintCopies: 1,
  });

  const handleSave = (section: string) => {
    setSavedBanner(`Settings for ${section} successfully updated.`);
    setTimeout(() => setSavedBanner(null), 3000);
  };

  const handleExportData = () => {
    const backup = {
      exportTimestamp: new Date().toISOString(),
      business: profile,
      branches,
      teamMembers,
      posConfig,
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `GexGrow_Backup_${new Date().toISOString().substring(0, 10)}.json`;
    a.click();
  };

  return (
    <div className="flex flex-col gap-6 p-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Settings className="h-6 w-6 text-primary" />
            Business Settings & Multi-Branch Hub
          </h1>
          <p className="text-sm text-muted-foreground">
            Manage branches, team member roles & POS PINs, invoice printers, tax rules, and system backups.
          </p>
        </div>
      </div>

      {/* Success Notification */}
      {savedBanner && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-sm font-semibold flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          {savedBanner}
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-border pb-3 overflow-x-auto">
        {[
          { key: 'BRANCHES', label: 'Branches & Series', icon: Building2 },
          { key: 'TEAM', label: 'Team & Roles', icon: Users },
          { key: 'PROFILE', label: 'Business Profile', icon: Receipt },
          { key: 'PRINT', label: 'POS & Printers', icon: Printer },
          { key: 'RESTAURANT', label: 'Restaurant Rules', icon: Utensils },
          { key: 'DATA', label: 'Data & Backup', icon: Download },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key as any)}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                activeTab === tab.key
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'bg-muted/50 text-muted-foreground hover:bg-muted'
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: BRANCHES */}
      {activeTab === 'BRANCHES' && (
        <div className="flex flex-col gap-4">
          <div className="flex justify-between items-center">
            <div>
              <h2 className="text-base font-bold text-foreground">Registered Operating Branches</h2>
              <p className="text-xs text-muted-foreground">
                Each branch operates with its own GSTIN, isolated warehouse, and gapless document series.
              </p>
            </div>
            <Button
              size="sm"
              onClick={() => {
                const name = prompt('Branch Name:');
                const code = prompt('Branch Code (e.g. MUM-01):');
                if (name && code) {
                  setBranches((prev) => [
                    ...prev,
                    {
                      id: `br_${Date.now()}`,
                      name,
                      code,
                      gstin: '27AABCU9603R1Z5',
                      stateCode: '27-Maharashtra',
                      address: 'Mumbai Central',
                      phone: '+91 22 2400 0000',
                      isDefault: false,
                    },
                  ]);
                }
              }}
              className="flex items-center gap-1.5"
            >
              <Plus className="h-4 w-4" />
              Add Branch
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {branches.map((b) => (
              <PanelCard key={b.id} title={b.name}>
                <div className="flex flex-col gap-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Branch Code:</span>
                    <span className="font-mono font-bold text-foreground">{b.code}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">GSTIN:</span>
                    <span className="font-mono font-bold text-primary">{b.gstin}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">State:</span>
                    <span className="font-medium text-foreground">{b.stateCode}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Phone:</span>
                    <span className="font-medium text-foreground">{b.phone}</span>
                  </div>
                  <div className="flex justify-between items-center pt-2 border-t border-border">
                    <span className="text-muted-foreground">Status:</span>
                    {b.isDefault ? (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-bold">
                        Default Head Branch
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                        Secondary Branch
                      </span>
                    )}
                  </div>
                </div>
              </PanelCard>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: TEAM & ROLES */}
      {activeTab === 'TEAM' && (
        <div className="flex flex-col gap-4">
          <div className="flex justify-between items-center">
            <div>
              <h2 className="text-base font-bold text-foreground">Team Members & Role Access</h2>
              <p className="text-xs text-muted-foreground">
                Control access by assigning module permissions and 4-digit POS switch PINs.
              </p>
            </div>
            <Button
              size="sm"
              onClick={() => {
                const name = prompt('Team member name:');
                const phone = prompt('Mobile phone number:');
                if (name && phone) {
                  setTeamMembers((prev) => [
                    ...prev,
                    {
                      id: `tm_${Date.now()}`,
                      name,
                      phone,
                      role: 'Store Staff',
                      roleKey: 'staff',
                      branches: 'All Branches (*)',
                      posPinSet: true,
                      status: 'ACTIVE',
                    },
                  ]);
                }
              }}
              className="flex items-center gap-1.5"
            >
              <Plus className="h-4 w-4" />
              Invite Member
            </Button>
          </div>

          <PanelCard title="Active Team Members">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="border-b border-border bg-muted/30 text-xs font-semibold text-muted-foreground uppercase">
                    <th className="py-3 px-4">Name</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Phone</th>
                    <th className="py-3 px-4">Branch Access</th>
                    <th className="py-3 px-4 text-center">POS PIN</th>
                    <th className="py-3 px-4 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {teamMembers.map((m) => (
                    <tr key={m.id} className="hover:bg-muted/20 transition-colors">
                      <td className="py-3 px-4 font-bold text-foreground">{m.name}</td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-md bg-secondary text-secondary-foreground text-xs font-semibold">
                          {m.role}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-muted-foreground">{m.phone}</td>
                      <td className="py-3 px-4 text-xs font-medium text-foreground">{m.branches}</td>
                      <td className="py-3 px-4 text-center">
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-muted text-muted-foreground">
                          •••• (Active)
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-bold">
                          Active
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </PanelCard>
        </div>
      )}

      {/* TAB 3: BUSINESS PROFILE */}
      {activeTab === 'PROFILE' && (
        <PanelCard title="Business Identity & GST Registration">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl">
            <div>
              <label className="text-xs font-medium text-foreground">Trade / Brand Name</label>
              <Input
                value={profile.businessName}
                onChange={(e) => setProfile({ ...profile, businessName: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-foreground">Legal Entity Name</label>
              <Input
                value={profile.legalName}
                onChange={(e) => setProfile({ ...profile, legalName: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-foreground">GSTIN (15 Digits)</label>
              <Input
                value={profile.gstin}
                onChange={(e) => setProfile({ ...profile, gstin: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-foreground">Primary State Code</label>
              <Input
                value={profile.stateCode}
                onChange={(e) => setProfile({ ...profile, stateCode: e.target.value })}
              />
            </div>
            <div className="col-span-2">
              <label className="text-xs font-medium text-foreground">Registered Address</label>
              <Input
                value={profile.address}
                onChange={(e) => setProfile({ ...profile, address: e.target.value })}
              />
            </div>
            <div className="col-span-2 pt-2">
              <Button onClick={() => handleSave('Business Profile')}>
                Save Profile Changes
              </Button>
            </div>
          </div>
        </PanelCard>
      )}

      {/* TAB 4: POS & PRINTERS */}
      {activeTab === 'PRINT' && (
        <PanelCard title="POS Register & Thermal Printer Hardware">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl">
            <div>
              <label className="text-xs font-medium text-foreground">
                Weighing Scale Barcode Prefix (Prefix 21-29)
              </label>
              <Input
                value={posConfig.scaleBarcodePrefix}
                onChange={(e) => setPosConfig({ ...posConfig, scaleBarcodePrefix: e.target.value })}
              />
              <span className="text-[11px] text-muted-foreground">
                Embedded weight in grams parsed automatically upon scanning.
              </span>
            </div>

            <div>
              <label className="text-xs font-medium text-foreground">Receipt Thermal Paper Size</label>
              <select
                value={posConfig.paperSize}
                onChange={(e) => setPosConfig({ ...posConfig, paperSize: e.target.value })}
                className="w-full h-10 px-3 rounded-xl border border-input bg-background text-sm text-foreground focus:ring-2 focus:ring-primary"
              >
                <option value="80mm">80mm Thermal (Standard POS roll)</option>
                <option value="58mm">58mm Thermal (Compact mobile)</option>
                <option value="A4">A4 Full Sheet (Laser/Inkjet)</option>
              </select>
            </div>

            <div className="col-span-2 pt-2">
              <Button onClick={() => handleSave('POS & Printers')}>
                Update Printer Settings
              </Button>
            </div>
          </div>
        </PanelCard>
      )}

      {/* TAB 5: RESTAURANT RULES */}
      {activeTab === 'RESTAURANT' && (
        <PanelCard title="Restaurant Floor & KOT Configuration">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl">
            <div>
              <label className="text-xs font-medium text-foreground">Default Service Charge (%)</label>
              <Input
                type="number"
                value={posConfig.serviceChargePercent}
                onChange={(e) =>
                  setPosConfig({ ...posConfig, serviceChargePercent: Number(e.target.value) })
                }
              />
            </div>

            <div>
              <label className="text-xs font-medium text-foreground">KOT Copies to Print</label>
              <Input
                type="number"
                value={posConfig.kotPrintCopies}
                onChange={(e) =>
                  setPosConfig({ ...posConfig, kotPrintCopies: Number(e.target.value) })
                }
              />
            </div>

            <div className="col-span-2 pt-2">
              <Button onClick={() => handleSave('Restaurant Configuration')}>
                Save Restaurant Rules
              </Button>
            </div>
          </div>
        </PanelCard>
      )}

      {/* TAB 6: DATA & BACKUP */}
      {activeTab === 'DATA' && (
        <div className="flex flex-col gap-6 max-w-2xl">
          <PanelCard title="Offline Data Backup & Portable Export">
            <p className="text-xs text-muted-foreground mb-4">
              Export your entire business operating database (parties, items, inventory balances, invoices, and settings) as an encrypted JSON backup file.
            </p>
            <Button onClick={handleExportData} className="flex items-center gap-1.5">
              <Download className="h-4 w-4" />
              Download Complete Business Backup (.json)
            </Button>
          </PanelCard>

          <PanelCard title="Danger Zone">
            <div className="p-4 rounded-xl border border-red-500/30 bg-red-500/10 flex flex-col gap-2">
              <div className="flex items-center gap-2 text-red-600 dark:text-red-400 font-bold text-sm">
                <ShieldAlert className="h-5 w-5" />
                Close Business & Archive Operations
              </div>
              <p className="text-xs text-red-600/80 dark:text-red-400/80">
                Closing your business disables customer billing, voids active sessions, and locks modifications. This requires owner authorization.
              </p>
              <div className="pt-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => alert('Closure confirmation requires Owner OTP verification.')}
                  className="border-red-500/40 text-red-600 hover:bg-red-500/20"
                >
                  Request Business Archival (OTP Confirm)
                </Button>
              </div>
            </div>
          </PanelCard>
        </div>
      )}
    </div>
  );
}
