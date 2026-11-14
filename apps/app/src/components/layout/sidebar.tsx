import { useLanguage } from '../../lib/language';
import {
  BarChart3, Bike, BookOpen, Boxes, Building2, Calculator, ChefHat, ChevronDown, ChevronsUpDown, ClipboardList, Clock,
  Contact, CreditCard, Factory, FileCheck2, FilePen, FileSpreadsheet, FileText, FolderKanban, Gift, IndianRupee,
  Landmark, LayoutDashboard, LayoutGrid, Link, Megaphone, BellRing, Package, PanelLeftClose, PanelLeftOpen, Plug, Plus, Receipt,
  Repeat, ScanBarcode, Settings, ShieldCheck, ShoppingBag, ShoppingCart, Sparkles, Store, TrendingUp, Truck, UserCog,
  UserPlus, Users, UtensilsCrossed, Wallet, Warehouse, Check, type LucideIcon,
} from 'lucide-react';
import * as React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Logo } from '@gexpro/ui';
import { buildWorkspaceNavigation, SECTION_LABELS, WORKSPACE_MAP, type BuiltMenu, type IconName } from '@gexpro/shared';
import { useSession } from '../../lib/session';
import { useWorkspace } from '../../lib/workspace';
import { cn } from '../../utils';

export const ICONS: Record<IconName, LucideIcon> = {
  LayoutDashboard, FileText, FilePen, ShoppingCart, Receipt, Boxes, Warehouse, IndianRupee, Users, Truck, FolderKanban,
  Sparkles, BarChart3, BookOpen, Landmark, Store, UtensilsCrossed, Bike, ShieldCheck, TrendingUp, UserCog, ShoppingBag,
  Factory, Building2, Plug, Settings, CreditCard, Package, ClipboardList, FileSpreadsheet, Wallet, ScanBarcode,
  Calculator, Link, BellRing, Repeat, FileCheck2, ChefHat, Clock, Gift, Megaphone, Contact,
};

export interface SidebarProps {
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  isMobile?: boolean;
  onNavigate?: () => void;
}

const isActivePath = (pathname: string, route: string) =>
  route === '/' ? pathname === '/' : pathname === route || pathname.startsWith(`${route}/`);

/** Sidebar generated from the module manifest: only modules the company bought and the user may see. */
export const Sidebar: React.FC<SidebarProps> = ({ isCollapsed = false, onToggleCollapse, isMobile = false, onNavigate }) => {
  const location = useLocation();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const { company, companies, switchCompany } = useSession();
  const [switcherOpen, setSwitcherOpen] = React.useState(false);

  const { workspace, sharing } = useWorkspace();
  const wsDef = workspace ? WORKSPACE_MAP[workspace] : null;
  const WsIcon = wsDef ? ICONS[wsDef.icon] : null;
  const menus = React.useMemo<BuiltMenu[]>(
    () =>
      company && workspace
        ? buildWorkspaceNavigation(workspace, { modules: company.modules, permissions: company.permissions, sharing })
        : [],
    [company, workspace, sharing],
  );
  const activeMenu = menus.find((m) => m.items.some((i) => isActivePath(location.pathname, i.route)))?.id;
  const [open, setOpen] = React.useState<Record<string, boolean>>({});
  const isOpen = (id: string) => open[id] ?? id === activeMenu;

  const go = (path: string) => {
    navigate(path);
    onNavigate?.();
  };

  let lastSection = '';
  return (
    <aside
      className={cn(
        'bg-midnight text-white flex flex-col transition-[width] duration-200 border-r border-slate-800',
        isMobile ? 'w-full h-full' : cn('fixed top-0 bottom-0 left-0 z-40', isCollapsed ? 'w-[72px]' : 'w-[264px]'),
      )}
    >
      {/* Logo + company switcher */}
      <div className="px-4 pt-4 pb-3 border-b border-slate-800/80 shrink-0 relative">
        {isCollapsed ? (
          <Logo variant="icon" tone="white" height={32} className="mx-auto" />
        ) : (
          <>
            <Logo variant="full" tone="white" height={26} />
            <button
              type="button"
              onClick={() => setSwitcherOpen((v) => !v)}
              className="mt-3 w-full flex items-center gap-2 rounded-[10px] px-2.5 py-2 bg-white/[0.04] hover:bg-white/[0.08] text-left"
              aria-haspopup="listbox"
              aria-expanded={switcherOpen}
            >
              <span className="h-7 w-7 shrink-0 rounded-md bg-flux-orange/20 text-flux-orange grid place-items-center text-xs font-bold">
                {(company?.name ?? '?').slice(0, 2).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold">{company?.name ?? 'No company'}</span>
                <span className="block text-[11px] text-slate-400">Change company</span>
              </span>
              <ChevronsUpDown className="h-4 w-4 text-slate-400" />
            </button>
            {switcherOpen && (
              <div role="listbox" className="absolute left-4 right-4 top-full mt-1 z-50 rounded-xl border border-slate-700 bg-[#16243a] p-1 shadow-xl">
                {companies.map((c) => (
                  <button
                    key={c.id}
                    role="option"
                    aria-selected={c.id === company?.id}
                    onClick={() => {
                      switchCompany(c.id);
                      setSwitcherOpen(false);
                      go('/');
                    }}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] hover:bg-white/[0.06]"
                  >
                    <span className="flex-1 truncate">{c.name}</span>
                    {c.id === company?.id && <Check className="h-4 w-4 text-flux-orange" />}
                  </button>
                ))}
                <button
                  onClick={() => {
                    setSwitcherOpen(false);
                    go('/signup?step=company&new=1');
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] text-flux-orange hover:bg-white/[0.06]"
                >
                  <Plus className="h-4 w-4" /> New company
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Module switch: back to Module Home + current module */}
      <div className="px-3 pt-3 shrink-0 space-y-1">
        <button
          type="button"
          title={isCollapsed ? 'All modules' : undefined}
          onClick={() => go('/')}
          className={cn(
            'w-full h-10 rounded-[12px] flex items-center px-3 text-[14px] font-medium transition-colors',
            !workspace ? 'bg-[#1C2A42] text-white' : 'text-slate-300 hover:bg-white/[0.06] hover:text-white',
            isCollapsed && 'justify-center px-0',
          )}
        >
          <LayoutGrid className={cn('h-[18px] w-[18px] shrink-0', !workspace ? 'text-flux-orange' : 'text-slate-400')} strokeWidth={1.75} />
          {!isCollapsed && <span className="ml-3">All modules</span>}
        </button>
        {wsDef && WsIcon && !isCollapsed && (
          <div className="flex items-center gap-2.5 rounded-[12px] px-3 py-2.5 bg-white/[0.04]">
            <span className="h-8 w-8 shrink-0 rounded-lg grid place-items-center" style={{ backgroundColor: `${wsDef.accent}26`, color: wsDef.accent }}>
              <WsIcon className="h-[18px] w-[18px]" strokeWidth={1.75} />
            </span>
            <span className="min-w-0">
              <span className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Module</span>
              <span className="block truncate text-[14px] font-semibold text-white">{wsDef.name}</span>
            </span>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5 sidebar-scroll" aria-label="Main">
        {menus.map((menu) => {
          const Icon = ICONS[menu.icon];
          const single = menu.items.length === 1;
          const active = menu.items.some((i) => isActivePath(location.pathname, i.route));
          const sectionLabel = menu.section !== lastSection ? SECTION_LABELS[menu.section] : '';
          lastSection = menu.section;
          return (
            <div key={menu.id}>
              {sectionLabel && !isCollapsed && (
                <p className="px-3 pt-4 pb-1.5 text-[11px] font-semibold text-slate-500 uppercase tracking-[0.12em]">{sectionLabel}</p>
              )}
              <button
                type="button"
                title={isCollapsed ? menu.label : undefined}
                onClick={() => (single || isCollapsed ? go(menu.items[0]!.route) : setOpen((o) => ({ ...o, [menu.id]: !isOpen(menu.id) })))}
                className={cn(
                  'relative w-full h-10 rounded-[12px] flex items-center px-3 text-[14px] font-medium transition-colors',
                  active ? 'bg-[#1C2A42] text-white' : 'text-slate-300 hover:bg-white/[0.06] hover:text-white',
                  isCollapsed && 'justify-center px-0',
                )}
                aria-expanded={single ? undefined : isOpen(menu.id)}
              >
                {active && <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] bg-flux-orange rounded-r" />}
                <Icon className={cn('h-[18px] w-[18px] shrink-0', active ? 'text-flux-orange' : 'text-slate-400')} strokeWidth={1.75} />
                {!isCollapsed && (
                  <>
                    <span className="ml-3 flex-1 truncate text-left">{t(single ? menu.items[0]!.label : menu.label)}</span>
                    {!single && <ChevronDown className={cn('h-4 w-4 text-slate-500 transition-transform', isOpen(menu.id) && 'rotate-180')} />}
                  </>
                )}
              </button>
              {!single && !isCollapsed && isOpen(menu.id) && (
                <div className="ml-[22px] pl-3 border-l border-slate-700/70 my-1 space-y-0.5">
                  {menu.items.map((item) => {
                    const sub = isActivePath(location.pathname, item.route);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => go(item.route)}
                        className={cn(
                          'w-full text-left py-1.5 px-2.5 rounded-[8px] text-[13px] transition-colors',
                          sub ? 'text-white font-semibold bg-white/[0.05]' : 'text-slate-400 hover:text-white hover:bg-white/[0.03]',
                        )}
                        aria-current={sub ? 'page' : undefined}
                      >
                        {t(item.label)}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
        {!isCollapsed && company && !workspace && (
          <button
            type="button"
            onClick={() => go('/settings/subscription')}
            className="mt-4 w-full rounded-[12px] border border-dashed border-slate-600 px-3 py-2.5 text-left text-[12px] text-slate-300 hover:border-flux-orange hover:text-white"
          >
            <span className="font-semibold text-flux-orange">+ Add modules</span>
            <span className="block text-slate-400">POS, Restaurant, HR, CRM and more</span>
          </button>
        )}
      </nav>

      {/* Footer */}
      {!isMobile && (
        <div className="p-3 border-t border-slate-800 shrink-0 space-y-1">
          {!isCollapsed && (
            <>
              <button onClick={() => go('/admin-center')} className="w-full h-9 rounded-[10px] flex items-center px-3 text-xs font-medium text-slate-400 hover:text-white hover:bg-white/[0.06]">
                <UserPlus className="h-4 w-4 mr-2.5" /> Master Admin
              </button>
              <button onClick={() => go('/settings')} className="w-full h-9 rounded-[10px] flex items-center px-3 text-xs font-medium text-slate-400 hover:text-white hover:bg-white/[0.06]">
                <Settings className="h-4 w-4 mr-2.5" /> Settings
              </button>
            </>
          )}
          {onToggleCollapse && (
            <button
              onClick={onToggleCollapse}
              aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="w-full h-9 rounded-[10px] flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.06]"
            >
              {isCollapsed ? <PanelLeftOpen className="h-5 w-5" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>
          )}
        </div>
      )}
    </aside>
  );
};
