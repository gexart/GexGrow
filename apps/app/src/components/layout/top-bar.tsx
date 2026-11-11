import {
  Building2,
  Check,
  ChevronDown,
  CreditCard,
  FilePlus,
  FileText,
  HelpCircle,
  Keyboard,
  LogOut,
  Menu,
  Moon,
  PackagePlus,
  Plus,
  Receipt,
  Search,
  Settings,
  ShoppingCart,
  Sun,
  User,
  UserPlus,
  Wifi,
  WifiOff,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { NotificationPopover } from './notification-popover';
import { syncEngine, type SyncEngineStatus } from '../../offline/sync-engine';
import { AskGexGrowDrawer } from '../ai/ask-gexpro';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@gexpro/ui';
import { useTheme } from '../../context/theme-context';
import { brandUrl } from '../../lib/brand';
import { useSession } from '../../lib/session';

export interface TopBarProps {
  onToggleSidebar?: () => void;
  onOpenCommandPalette?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  onToggleSidebar,
  onOpenCommandPalette,
}) => {
  const { user } = useSession();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [activeBranch, setActiveBranch] = React.useState('Main Branch');
  const branches = ['Main Branch', 'Warehouse North', 'South Outlet'];

  const [isAiDrawerOpen, setIsAiDrawerOpen] = React.useState(false);
  const [syncStatus, setSyncStatus] = React.useState<SyncEngineStatus>({
    isOnline: true,
    state: 'ONLINE',
    pendingCount: 0,
    lastSyncedAt: null,
    deviceCode: null,
  });

  React.useEffect(() => {
    return syncEngine.subscribe(setSyncStatus);
  }, []);

  return (
    <header className="sticky top-0 z-30 flex h-[72px] w-full items-center justify-between border-b border-border bg-card px-4 sm:px-6 transition-colors dark:bg-slate-900">
      {/* Left: Mobile hamburger & Search bar */}
      <div className="flex items-center gap-3 flex-1 max-w-xl">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="lg:hidden p-2 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          aria-label="Toggle Navigation"
        >
          <Menu className="h-5 w-5" />
        </button>

        {/* Global Search Button / Input */}
        <div
          onClick={onOpenCommandPalette}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpenCommandPalette?.();
            }
          }}
          className="flex h-10 w-full max-w-md items-center gap-2 rounded-xl border border-input bg-background/60 px-3.5 text-sm text-muted-foreground shadow-sm hover:border-slate-300 hover:bg-background cursor-pointer transition-all dark:bg-slate-950/60 dark:hover:border-slate-700"
        >
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="flex-1 truncate text-left text-xs sm:text-sm">
            Search accounts, contacts, campaigns...
          </span>
          <kbd className="hidden sm:inline-flex h-5 items-center gap-0.5 rounded border border-border bg-muted px-1.5 font-mono text-[10px] font-medium text-muted-foreground shadow-xs">
            Ctrl K
          </kbd>
        </div>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* Offline / Online Sync Pill (Step 2.8) */}
        <button
          type="button"
          onClick={() => syncEngine.syncNow()}
          title={syncStatus.isOnline ? `Online (${syncStatus.pendingCount} pending)` : 'Offline mode active'}
          className={`hidden sm:flex items-center gap-1.5 h-8 px-2.5 rounded-full text-xs font-medium border transition-colors ${
            !syncStatus.isOnline
              ? 'bg-amber-500/10 text-amber-600 border-amber-500/30 dark:text-amber-400'
              : syncStatus.state === 'SYNCING'
              ? 'bg-blue-500/10 text-blue-600 border-blue-500/30'
              : 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30 dark:text-emerald-400'
          }`}
        >
          {!syncStatus.isOnline ? (
            <WifiOff className="h-3.5 w-3.5" />
          ) : syncStatus.state === 'SYNCING' ? (
            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Wifi className="h-3.5 w-3.5" />
          )}
          <span>
            {!syncStatus.isOnline
              ? `Offline (${syncStatus.pendingCount})`
              : syncStatus.pendingCount > 0
              ? `Sync (${syncStatus.pendingCount})`
              : 'Online'}
          </span>
        </button>

        {/* Ask GexGrow AI Assistant (Step 2.11) */}
        <button
          type="button"
          onClick={() => setIsAiDrawerOpen(true)}
          className="flex items-center gap-1.5 h-9 px-3 rounded-xl bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20 text-xs font-semibold hover:bg-orange-500/20 transition-all shadow-xs"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Ask AI</span>
        </button>

        {/* Branch Selector */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="hidden md:flex items-center gap-1.5 h-9 px-2.5 rounded-lg border border-border bg-background text-xs font-medium text-foreground hover:bg-muted transition-colors"
            >
              <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
              <span>{activeBranch}</span>
              <ChevronDown className="h-3 w-3 text-muted-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuLabel className="text-xs text-muted-foreground font-normal">
              Select Branch
            </DropdownMenuLabel>
            {branches.map((branch) => (
              <DropdownMenuItem
                key={branch}
                onClick={() => setActiveBranch(branch)}
                className="flex items-center justify-between text-xs cursor-pointer"
              >
                {branch}
                {branch === activeBranch && (
                  <Check className="h-3.5 w-3.5 text-flux-orange" />
                )}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* + New Button with Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              size="default"
              className="bg-[#111C2E] hover:bg-[#1C2A42] text-white shadow-sm gap-1.5 h-10 px-4 rounded-xl font-medium text-sm transition-all dark:bg-slate-800 dark:hover:bg-slate-700"
            >
              <Plus className="h-4 w-4" />
              <span>New</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 p-1.5 shadow-xl">
            <DropdownMenuLabel className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground px-2 py-1">
              Create New
            </DropdownMenuLabel>
            <DropdownMenuGroup>
              <DropdownMenuItem
                onClick={() => navigate('/sales/invoices/new')}
                className="cursor-pointer gap-2 py-2"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-orange-50 text-flux-orange dark:bg-orange-950/40">
                  <FilePlus className="h-4 w-4" />
                </div>
                <div>
                  <div className="font-medium text-xs">Sales Invoice</div>
                  <div className="text-[10px] text-muted-foreground">GST bill for customer</div>
                </div>
              </DropdownMenuItem>

              <DropdownMenuItem
                onClick={() => navigate('/pos')}
                className="cursor-pointer gap-2 py-2"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-blue-50 text-blue-600 dark:bg-blue-950/40">
                  <ShoppingCart className="h-4 w-4" />
                </div>
                <div>
                  <div className="font-medium text-xs">POS Quick Bill</div>
                  <div className="text-[10px] text-muted-foreground">Fast retail billing</div>
                </div>
              </DropdownMenuItem>

              <DropdownMenuItem
                onClick={() => navigate('/sales/quotations/new')}
                className="cursor-pointer gap-2 py-2"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-100 text-slate-700 dark:bg-slate-800">
                  <FileText className="h-4 w-4" />
                </div>
                <div>
                  <div className="font-medium text-xs">Quotation / Estimate</div>
                  <div className="text-[10px] text-muted-foreground">Proforma proposal</div>
                </div>
              </DropdownMenuItem>

              <DropdownMenuItem
                onClick={() => navigate('/purchases/new')}
                className="cursor-pointer gap-2 py-2"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40">
                  <Receipt className="h-4 w-4" />
                </div>
                <div>
                  <div className="font-medium text-xs">Purchase Bill</div>
                  <div className="text-[10px] text-muted-foreground">Vendor inventory bill</div>
                </div>
              </DropdownMenuItem>

              <DropdownMenuItem
                onClick={() => navigate('/expenses/new')}
                className="cursor-pointer gap-2 py-2"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-rose-50 text-rose-600 dark:bg-rose-950/40">
                  <CreditCard className="h-4 w-4" />
                </div>
                <div>
                  <div className="font-medium text-xs">Record Expense</div>
                  <div className="text-[10px] text-muted-foreground">Rent, tea, travel etc.</div>
                </div>
              </DropdownMenuItem>
            </DropdownMenuGroup>

            <DropdownMenuSeparator />

            <DropdownMenuGroup>
              <DropdownMenuItem
                onClick={() => navigate('/parties/new')}
                className="cursor-pointer gap-2 py-1.5"
              >
                <UserPlus className="h-4 w-4 text-muted-foreground" />
                <span className="text-xs font-medium">Add Customer / Vendor</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => navigate('/inventory/items/new')}
                className="cursor-pointer gap-2 py-1.5"
              >
                <PackagePlus className="h-4 w-4 text-muted-foreground" />
                <span className="text-xs font-medium">Add Item / Product</span>
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Theme Toggle Button */}
        <button
          type="button"
          onClick={toggleTheme}
          className="flex h-10 w-10 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          aria-label="Toggle theme"
          title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
        >
          {theme === 'dark' ? (
            <Sun className="h-[18px] w-[18px]" />
          ) : (
            <Moon className="h-[18px] w-[18px]" />
          )}
        </button>

        {/* Notifications Bell */}
        <NotificationPopover />

        {/* User Profile Menu */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex items-center gap-2 pl-1 pr-1.5 py-1 rounded-xl hover:bg-muted transition-colors group cursor-pointer focus:outline-none"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#111C2E] text-xs font-semibold text-white tracking-wider ring-2 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
                {(user?.name ?? '').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()}
              </div>
              <span className="hidden xl:inline text-xs font-medium text-foreground group-hover:text-foreground/80">
                {user?.name ?? ''}
              </span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 p-1.5 shadow-xl">
            <div className="flex items-center gap-2.5 px-2 py-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#111C2E] text-xs font-semibold text-white">
                {(user?.name ?? '').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()}
              </div>
              <div className="flex flex-col">
                <span className="text-xs font-semibold">{user?.name ?? ''}</span>
                <span className="text-[11px] text-muted-foreground">Owner</span>
              </div>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => navigate('/settings/profile')}
              className="cursor-pointer gap-2 text-xs py-2"
            >
              <User className="h-3.5 w-3.5 text-muted-foreground" />
              <span>My Profile</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => navigate('/settings')}
              className="cursor-pointer gap-2 text-xs py-2"
            >
              <Settings className="h-3.5 w-3.5 text-muted-foreground" />
              <span>Business Settings</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => onOpenCommandPalette?.()}
              className="cursor-pointer gap-2 text-xs py-2"
            >
              <Keyboard className="h-3.5 w-3.5 text-muted-foreground" />
              <span>Keyboard Shortcuts</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => window.open(brandUrl('www', '/help'), '_blank', 'noopener')}
              className="cursor-pointer gap-2 text-xs py-2"
            >
              <HelpCircle className="h-3.5 w-3.5 text-muted-foreground" />
              <span>Help & Docs</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => navigate('/auth/login')}
              className="cursor-pointer gap-2 text-xs py-2 text-rose-600 focus:text-rose-600 focus:bg-rose-50 dark:focus:bg-rose-950/30"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Ask GexGrow AI Drawer */}
      <AskGexGrowDrawer
        isOpen={isAiDrawerOpen}
        onClose={() => setIsAiDrawerOpen(false)}
      />
    </header>
  );
};

