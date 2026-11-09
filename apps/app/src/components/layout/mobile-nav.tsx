import {
  Boxes,
  FileText,
  Home,
  MoreHorizontal,
  ShoppingCart,
  X,
} from 'lucide-react';
import * as React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { cn } from '../../utils';
import { Sidebar } from './sidebar';

export interface MobileNavProps {
  isDrawerOpen: boolean;
  onCloseDrawer: () => void;
  onOpenDrawer: () => void;
}

export const MobileNav: React.FC<MobileNavProps> = ({
  isDrawerOpen,
  onCloseDrawer,
  onOpenDrawer,
}) => {
  const location = useLocation();
  const navigate = useNavigate();

  const tabs = [
    {
      id: 'home',
      label: 'Home',
      icon: <Home className="h-5 w-5" />,
      path: '/',
    },
    {
      id: 'sales',
      label: 'Sales',
      icon: <FileText className="h-5 w-5" />,
      path: '/sales',
    },
    {
      id: 'pos',
      label: 'POS',
      icon: <ShoppingCart className="h-5 w-5" />,
      path: '/pos',
    },
    {
      id: 'items',
      label: 'Items',
      icon: <Boxes className="h-5 w-5" />,
      path: '/inventory/items',
    },
    {
      id: 'more',
      label: 'More',
      icon: <MoreHorizontal className="h-5 w-5" />,
      action: onOpenDrawer,
    },
  ];

  const isTabActive = (path?: string) => {
    if (!path) return false;
    if (path === '/') return location.pathname === '/';
    return location.pathname.startsWith(path);
  };

  return (
    <>
      {/* Mobile Backdrop & Drawer */}
      {isDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          {/* Overlay */}
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity animate-in fade-in"
            onClick={onCloseDrawer}
          />

          {/* Drawer content */}
          <div className="fixed inset-y-0 left-0 z-50 w-[280px] bg-[#111C2E] shadow-2xl transition-transform animate-in slide-in-from-left">
            <div className="flex h-14 items-center justify-between px-4 border-b border-slate-800">
              <span className="text-sm font-semibold text-white tracking-wide">
                Menu
              </span>
              <button
                type="button"
                onClick={onCloseDrawer}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="h-[calc(100vh-56px)] overflow-y-auto">
              <Sidebar isMobile onNavigate={onCloseDrawer} />
            </div>
          </div>
        </div>
      )}

      {/* 5-Item Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 flex h-16 w-full items-center justify-around border-t border-border bg-card/95 backdrop-blur-md px-2 py-1 lg:hidden dark:bg-slate-900/95"
      >
        {tabs.map((tab) => {
          const active = isTabActive(tab.path);
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                if (tab.action) {
                  tab.action();
                } else if (tab.path) {
                  navigate(tab.path);
                }
              }}
              className={cn(
                'flex flex-1 flex-col items-center justify-center py-1 transition-colors min-w-[56px]',
                active
                  ? 'text-flux-orange font-semibold'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <div
                className={cn(
                  'flex items-center justify-center transition-transform',
                  active && 'scale-110',
                )}
              >
                {tab.icon}
              </div>
              <span className="text-[11px] mt-0.5 tracking-tight">
                {tab.label}
              </span>
            </button>
          );
        })}
      </nav>
    </>
  );
};
