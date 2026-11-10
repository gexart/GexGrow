import {
  BarChart3,
  BookOpen,
  Boxes,
  Building2,
  ChevronDown,
  ChevronRight,
  CreditCard,
  Factory,
  FileText,
  HelpCircle,
  LayoutDashboard,
  Lock,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Store,
  TrendingUp,
  UserPlus,
  Users,
  UtensilsCrossed,
  Warehouse,
  WifiOff,
} from 'lucide-react';
import * as React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { cn } from '../../utils';

export interface NavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  path: string;
  isLocked?: boolean;
  badge?: string;
  subItems?: { id: string; label: string; path: string }[];
}

export interface NavGroup {
  section?: string;
  items: NavItem[];
}

const navGroups: NavGroup[] = [
  {
    items: [
      {
        id: 'dashboard',
        label: 'Dashboard',
        icon: <LayoutDashboard className="h-[18px] w-[18px]" />,
        path: '/',
      },
    ],
  },
  {
    section: 'SELL',
    items: [
      {
        id: 'sales',
        label: 'Sales',
        icon: <FileText className="h-[18px] w-[18px]" />,
        path: '/sales',
        subItems: [
          { id: 'invoices', label: 'Invoices', path: '/sales/invoices' },
          { id: 'quotations', label: 'Quotations', path: '/sales/quotations' },
          { id: 'credit-notes', label: 'Credit Notes', path: '/sales/credit-notes' },
          { id: 'payments-in', label: 'Payments In', path: '/sales/payments-in' },
        ],
      },
      {
        id: 'pos',
        label: 'Retail POS',
        icon: <Store className="h-[18px] w-[18px]" />,
        path: '/pos',
      },
      {
        id: 'restaurant',
        label: 'Restaurant',
        icon: <UtensilsCrossed className="h-[18px] w-[18px]" />,
        path: '/restaurant',
        subItems: [
          { id: 'tables', label: 'Tables & Floors', path: '/restaurant/tables' },
          { id: 'kds', label: 'Kitchen Display (KDS)', path: '/restaurant/kds' },
          { id: 'menu', label: 'Menu & Recipes', path: '/restaurant/menu' },
          { id: 'online-orders', label: 'Online Orders (Swiggy/Zomato)', path: '/restaurant/online-orders' },
        ],
      },
      {
        id: 'ecommerce',
        label: 'Online Store (E-Com)',
        icon: <ShoppingBag className="h-[18px] w-[18px]" />,
        path: '/ecommerce',
        subItems: [
          { id: 'ecom-orders', label: 'Web Orders', path: '/ecommerce/orders' },
          { id: 'ecom-catalog', label: 'Published Catalog', path: '/ecommerce/catalog' },
          { id: 'ecom-settings', label: 'Store & Domain', path: '/ecommerce/settings' },
          { id: 'ecom-coupons', label: 'Promo Coupons', path: '/ecommerce/coupons' },
          { id: 'ecom-abandoned', label: 'Abandoned Carts', path: '/ecommerce/abandoned-carts' },
        ],
      },
    ],
  },
  {
    section: 'BUY',
    items: [
      {
        id: 'purchases',
        label: 'Purchases',
        icon: <ShoppingCart className="h-[18px] w-[18px]" />,
        path: '/purchases',
        subItems: [
          { id: 'bills', label: 'Purchase Bills', path: '/purchases/bills' },
          { id: 'po', label: 'Purchase Orders', path: '/purchases/orders' },
          { id: 'debit-notes', label: 'Debit Notes', path: '/purchases/debit-notes' },
          { id: 'payments-out', label: 'Payments Out', path: '/purchases/payments-out' },
        ],
      },
      {
        id: 'expenses',
        label: 'Expenses',
        icon: <Receipt className="h-[18px] w-[18px]" />,
        path: '/expenses',
      },
    ],
  },
  {
    section: 'STOCK',
    items: [
      {
        id: 'items',
        label: 'Products & Services',
        icon: <Boxes className="h-[18px] w-[18px]" />,
        path: '/items',
      },
      {
        id: 'inventory',
        label: 'Inventory',
        icon: <Warehouse className="h-[18px] w-[18px]" />,
        path: '/inventory',
        subItems: [
          { id: 'stock', label: 'Stock Summary', path: '/inventory/stock' },
          { id: 'warehouses', label: 'Warehouses', path: '/inventory/warehouses' },
          { id: 'adjustments', label: 'Adjustments', path: '/inventory/adjustments' },
          { id: 'transfers', label: 'Transfers', path: '/inventory/transfers' },
        ],
      },
      {
        id: 'mfg',
        label: 'Manufacturing & Costing',
        icon: <Factory className="h-[18px] w-[18px]" />,
        path: '/mfg',
        subItems: [
          { id: 'boms', label: 'BOM Recipes', path: '/mfg/boms' },
          { id: 'orders', label: 'Production Orders', path: '/mfg/orders' },
          { id: 'job-work', label: 'Job Work Out/In', path: '/mfg/job-work' },
          { id: 'mrp-lite', label: 'MRP-Lite Shortages', path: '/mfg/mrp-lite' },
          { id: 'costing', label: 'Food Cost & Variance', path: '/mfg/costing' },
          { id: 'menu-matrix', label: 'Menu Engineering', path: '/mfg/menu-matrix' },
        ],
      },
    ],
  },
  {
    section: 'PEOPLE',
    items: [
      {
        id: 'parties',
        label: 'Customers & Vendors',
        icon: <Users className="h-[18px] w-[18px]" />,
        path: '/parties',
      },
      {
        id: 'crm',
        label: 'CRM & Growth',
        icon: <TrendingUp className="h-[18px] w-[18px]" />,
        path: '/crm',
        subItems: [
          { id: 'overview', label: 'CRM Overview', path: '/crm' },
          { id: 'pipeline', label: 'Sales Pipeline', path: '/crm/pipeline' },
          { id: 'leads', label: 'Leads & Funnel', path: '/crm/leads' },
          { id: 'loyalty', label: 'Loyalty & Rewards', path: '/crm/loyalty' },
          { id: 'campaigns', label: 'WhatsApp Campaigns', path: '/crm/campaigns' },
          { id: 'feedback', label: 'Customer Reviews', path: '/crm/feedback' },
        ],
      },
      {
        id: 'hr',
        label: 'HR & Payroll',
        icon: <Users className="h-[18px] w-[18px]" />,
        path: '/hr',
        subItems: [
          { id: 'employees', label: 'Staff Directory', path: '/hr' },
          { id: 'attendance', label: 'Daily Attendance', path: '/hr/attendance' },
          { id: 'leaves', label: 'Leaves & Holidays', path: '/hr/leaves' },
          { id: 'payroll', label: 'Payroll & Taxes', path: '/hr/payroll' },
          { id: 'payslips', label: 'Employee Payslip', path: '/hr/payslips' },
        ],
      },
    ],
  },
  {
    section: 'MONEY',
    items: [
      {
        id: 'accounting',
        label: 'Accounting',
        icon: <BookOpen className="h-[18px] w-[18px]" />,
        path: '/accounting',
        subItems: [
          { id: 'trial-balance', label: 'Trial Balance', path: '/accounting/trial-balance' },
          { id: 'chart-of-accounts', label: 'Chart of Accounts', path: '/accounting/chart-of-accounts' },
          { id: 'vouchers', label: 'Vouchers & Journals', path: '/accounting/vouchers' },
          { id: 'bank-recon', label: 'Bank Reconciliation', path: '/accounting/bank-recon' },
          { id: 'cheques', label: 'Cheques & TDS', path: '/accounting/cheques' },
          { id: 'gst-returns', label: 'GST Returns (1, 3B, 2B)', path: '/accounting/gst-returns' },
          { id: 'tally-export', label: 'Tally XML Export', path: '/accounting/tally-export' },
          { id: 'fixed-assets', label: 'Fixed Assets & Costs', path: '/accounting/fixed-assets' },
          { id: 'period-lock', label: 'Period Lock & Close', path: '/accounting/period-lock' },
          { id: 'bank-accounts', label: 'Bank & Cash Accounts', path: '/accounting/banks' },
        ],
      },
      {
        id: 'reports',
        label: 'Reports',
        icon: <BarChart3 className="h-[18px] w-[18px]" />,
        path: '/reports',
      },
    ],
  },
  {
    section: 'SYSTEM',
    items: [
      {
        id: 'users',
        label: 'Users & Roles',
        icon: <Users className="h-[18px] w-[18px]" />,
        path: '/settings/users',
      },
      {
        id: 'branches',
        label: 'Branches',
        icon: <Building2 className="h-[18px] w-[18px]" />,
        path: '/settings/branches',
      },
      {
        id: 'settings',
        label: 'Settings',
        icon: <Settings className="h-[18px] w-[18px]" />,
        path: '/settings',
      },
      {
        id: 'offline',
        label: 'Offline & POS Sync',
        icon: <WifiOff className="h-[18px] w-[18px]" />,
        path: '/settings/offline',
      },
      {
        id: 'subscription',
        label: 'Subscription',
        icon: <CreditCard className="h-[18px] w-[18px]" />,
        path: '/settings/subscription',
      },
    ],
  },
];

export interface SidebarProps {
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  businessName?: string;
  isMobile?: boolean;
  onNavigate?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  isCollapsed = false,
  onToggleCollapse,
  businessName = 'Gexart Ventures',
  isMobile = false,
  onNavigate,
}) => {
  const location = useLocation();
  const navigate = useNavigate();
  const [openGroups, setOpenGroups] = React.useState<Record<string, boolean>>({
    sales: true,
    restaurant: true,
  });

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleNavigate = (path: string) => {
    navigate(path);
    onNavigate?.();
  };

  return (
    <aside
      className={cn(
        'bg-midnight text-white flex flex-col transition-all duration-300 border-r border-slate-800',
        isMobile
          ? 'w-full h-full'
          : cn('fixed top-0 bottom-0 left-0 z-40', isCollapsed ? 'w-[72px]' : 'w-[264px]'),
      )}
    >
      {/* Brand & Business Switcher Header */}
      {!isMobile && (
        <div className="h-[72px] px-4 flex items-center justify-between border-b border-slate-800/80 shrink-0">
          {!isCollapsed ? (
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-9 w-9 shrink-0 bg-flux-orange/15 rounded-[10px] flex items-center justify-center font-bold text-flux-orange text-lg">
                G
              </div>
              <div className="min-w-0">
                <span className="font-bold text-lg tracking-tight text-white block truncate leading-none">
                  Gex<span className="text-flux-orange">Pro</span>
                </span>
                <span className="text-[12px] text-slate-400 truncate block mt-1">
                  {businessName}
                </span>
              </div>
            </div>
          ) : (
            <div className="h-9 w-9 mx-auto bg-flux-orange/15 rounded-[10px] flex items-center justify-center font-bold text-flux-orange text-lg">
              G
            </div>
          )}
        </div>
      )}

      {/* Nav List */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6 no-scrollbar">
        {navGroups.map((group, groupIdx) => (
          <div key={groupIdx} className="space-y-1">
            {!isCollapsed && group.section && (
              <p className="px-3 text-[11px] font-semibold text-slate-400 uppercase tracking-[0.12em] mb-2">
                {group.section}
              </p>
            )}

            {group.items.map((item) => {
              const isActive =
                location.pathname === item.path ||
                (item.path !== '/' && location.pathname.startsWith(item.path));
              const hasSubItems = item.subItems && item.subItems.length > 0;
              const isGroupOpen = openGroups[item.id];

              return (
                <div key={item.id} className="space-y-1">
                  <button
                    onClick={() => {
                      if (hasSubItems && !isCollapsed) {
                        toggleGroup(item.id);
                      } else {
                        handleNavigate(item.path);
                      }
                    }}
                    title={isCollapsed ? item.label : undefined}
                    className={cn(
                      'w-full h-10 rounded-[12px] flex items-center px-3 text-[15px] font-medium transition-all relative group select-none',
                      isActive
                        ? 'bg-[#1C2A42] text-white font-semibold'
                        : 'text-slate-300 hover:bg-white/[0.06] hover:text-white',
                      isCollapsed && 'justify-center px-0',
                    )}
                  >
                    {/* Active 3px Flux-Orange Indicator */}
                    {isActive && (
                      <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] bg-flux-orange rounded-r" />
                    )}

                    <span
                      className={cn(
                        'shrink-0',
                        isActive ? 'text-flux-orange' : 'text-slate-400 group-hover:text-slate-200',
                      )}
                    >
                      {item.icon}
                    </span>

                    {!isCollapsed && (
                      <>
                        <span className="ml-3 truncate flex-1 text-left">{item.label}</span>
                        {item.isLocked && (
                          <Lock className="h-3.5 w-3.5 text-slate-500 mr-1" />
                        )}
                        {hasSubItems && (
                          <span className="text-slate-500 group-hover:text-slate-300">
                            {isGroupOpen ? (
                              <ChevronDown className="h-4 w-4" />
                            ) : (
                              <ChevronRight className="h-4 w-4" />
                            )}
                          </span>
                        )}
                      </>
                    )}
                  </button>

                  {/* Sub-menu items */}
                  {!isCollapsed && hasSubItems && isGroupOpen && (
                    <div className="pl-9 pr-2 space-y-1 pt-0.5">
                      {item.subItems!.map((sub) => {
                        const isSubActive = location.pathname === sub.path;
                        return (
                          <button
                            key={sub.id}
                            onClick={() => handleNavigate(sub.path)}
                            className={cn(
                              'w-full text-left py-1.5 px-2.5 rounded-[8px] text-[13px] font-medium transition',
                              isSubActive
                                ? 'text-flux-orange bg-white/[0.04] font-semibold'
                                : 'text-slate-400 hover:text-white hover:bg-white/[0.03]',
                            )}
                          >
                            {sub.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* Sidebar Footer */}
      {!isMobile && (
        <div className="p-3 border-t border-slate-800 shrink-0 space-y-1">
          {!isCollapsed ? (
            <>
              <button
                onClick={() => handleNavigate('/settings/users')}
                className="w-full h-9 rounded-[10px] flex items-center px-3 text-xs font-medium text-slate-400 hover:text-white hover:bg-white/[0.06] transition"
              >
                <UserPlus className="h-4 w-4 mr-2.5 text-slate-400" />
                <span>Invite team members</span>
              </button>
              <button
                onClick={() => handleNavigate('/settings')}
                className="w-full h-9 rounded-[10px] flex items-center px-3 text-xs font-medium text-slate-400 hover:text-white hover:bg-white/[0.06] transition"
              >
                <Settings className="h-4 w-4 mr-2.5 text-slate-400" />
                <span>Settings</span>
              </button>
              {onToggleCollapse && (
                <button
                  onClick={onToggleCollapse}
                  aria-label="Collapse sidebar"
                  className="w-full h-9 rounded-[10px] flex items-center justify-between px-3 text-xs font-medium text-slate-400 hover:text-white hover:bg-white/[0.06] transition mt-2"
                >
                  <div className="flex items-center">
                    <HelpCircle className="h-4 w-4 mr-2.5 text-slate-400" />
                    <span>Help & Guides</span>
                  </div>
                  <PanelLeftClose className="h-4 w-4" />
                </button>
              )}
            </>
          ) : (
            onToggleCollapse && (
              <button
                onClick={onToggleCollapse}
                aria-label="Expand sidebar"
                className="w-full h-10 rounded-[10px] flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.06] transition"
              >
                <PanelLeftOpen className="h-5 w-5" />
              </button>
            )
          )}
        </div>
      )}
    </aside>
  );
};
