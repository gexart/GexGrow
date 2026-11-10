import {
  Building,
  DollarSign,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  Settings,
  Shield,
  Tag,
  TrendingUp,
} from 'lucide-react';
import * as React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { cn } from '../../utils';

export interface AdminSidebarProps {
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  isMobile?: boolean;
  onNavigate?: () => void;
}

export const AdminSidebar: React.FC<AdminSidebarProps> = ({
  isCollapsed = false,
  onToggleCollapse,
  isMobile = false,
  onNavigate,
}) => {
  const location = useLocation();
  const navigate = useNavigate();

  const handleNav = (path: string) => {
    navigate(path);
    onNavigate?.();
  };

  const navItems = [
    {
      id: 'dashboard',
      label: 'Admin Overview',
      icon: <LayoutDashboard className="h-[18px] w-[18px]" />,
      path: '/',
    },
    {
      id: 'businesses',
      label: 'Businesses',
      icon: <Building className="h-[18px] w-[18px]" />,
      path: '/businesses',
    },
    {
      id: 'subscriptions',
      label: 'MRR & Subscriptions',
      icon: <DollarSign className="h-[18px] w-[18px]" />,
      path: '/subscriptions',
    },
    {
      id: 'pricing',
      label: 'Modules & Pricing',
      icon: <Receipt className="h-[18px] w-[18px]" />,
      path: '/pricing',
    },
    {
      id: 'growth',
      label: 'Growth & Partners',
      icon: <TrendingUp className="h-[18px] w-[18px]" />,
      path: '/growth',
    },
    {
      id: 'coupons',
      label: 'Coupons & Promos',
      icon: <Tag className="h-[18px] w-[18px]" />,
      path: '/coupons',
    },
    {
      id: 'audit-logs',
      label: 'System Audit Logs',
      icon: <Shield className="h-[18px] w-[18px]" />,
      path: '/audit-logs',
    },
    {
      id: 'settings',
      label: 'Admin Settings',
      icon: <Settings className="h-[18px] w-[18px]" />,
      path: '/settings',
    },
  ];

  return (
    <aside
      className={cn(
        'bg-[#0D1524] text-white flex flex-col transition-all duration-300 border-r border-slate-800',
        isMobile
          ? 'w-full h-full'
          : cn('fixed top-0 bottom-0 left-0 z-40', isCollapsed ? 'w-[72px]' : 'w-[264px]'),
      )}
    >
      {/* Header */}
      <div className="h-[72px] px-4 flex items-center justify-between border-b border-slate-800 shrink-0">
        {!isCollapsed ? (
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 shrink-0 bg-flux-orange/20 rounded-[10px] flex items-center justify-center font-bold text-flux-orange text-lg">
              G
            </div>
            <div className="min-w-0">
              <span className="font-bold text-lg tracking-tight text-white block truncate leading-none">
                Gex<span className="text-flux-orange">Pro</span>
              </span>
              <span className="text-[11px] font-semibold text-amber-400 uppercase tracking-wider block mt-1">
                SUPER ADMIN
              </span>
            </div>
          </div>
        ) : (
          <div className="h-9 w-9 mx-auto bg-flux-orange/20 rounded-[10px] flex items-center justify-center font-bold text-flux-orange text-lg">
            G
          </div>
        )}
      </div>

      {/* Nav Items */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-1.5">
        {navItems.map((item) => {
          const isActive =
            location.pathname === item.path ||
            (item.path !== '/' && location.pathname.startsWith(item.path));

          return (
            <button
              key={item.id}
              onClick={() => handleNav(item.path)}
              title={isCollapsed ? item.label : undefined}
              className={cn(
                'w-full h-10 rounded-[12px] flex items-center px-3 text-[14px] font-medium transition-all relative group select-none',
                isActive
                  ? 'bg-[#1A263B] text-white font-semibold'
                  : 'text-slate-300 hover:bg-white/[0.06] hover:text-white',
                isCollapsed && 'justify-center px-0',
              )}
            >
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
              {!isCollapsed && <span className="ml-3 truncate">{item.label}</span>}
            </button>
          );
        })}
      </div>

      {/* Collapse footer */}
      {!isMobile && onToggleCollapse && (
        <div className="p-3 border-t border-slate-800 shrink-0">
          <button
            onClick={onToggleCollapse}
            aria-label="Toggle sidebar collapse"
            className="w-full h-9 rounded-[10px] flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.06] transition"
          >
            {isCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>
      )}
    </aside>
  );
};
