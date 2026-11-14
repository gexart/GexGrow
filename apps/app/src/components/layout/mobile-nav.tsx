import { useLanguage } from '../../lib/language';
import { Home, MoreHorizontal, X } from 'lucide-react';
import * as React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { buildWorkspaceNavigation } from '@gexpro/shared';
import { useSession } from '../../lib/session';
import { useWorkspace } from '../../lib/workspace';
import { cn } from '../../utils';
import { ICONS, Sidebar } from './sidebar';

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
  const { t } = useLanguage();
  const navigate = useNavigate();

  const { company } = useSession();
  const { workspace, sharing } = useWorkspace();
  // Bottom tabs: Home (all modules) + the first 3 screens of the open module + More.
  const moduleTabs =
    company && workspace
      ? buildWorkspaceNavigation(workspace, { modules: company.modules, permissions: company.permissions, sharing })
          .flatMap((m) => m.items.map((i) => ({ item: i, icon: m.icon })))
          .slice(0, 3)
          .map(({ item, icon }) => {
            const Icon = ICONS[icon];
            return { id: item.id, label: t(item.label).split(' ')[0] ?? item.label, icon: <Icon className="h-5 w-5" />, path: item.route };
          })
      : [];
  const tabs: { id: string; label: string; icon: React.ReactNode; path?: string; action?: () => void }[] = [
    { id: 'home', label: 'Modules', icon: <Home className="h-5 w-5" />, path: '/' },
    ...moduleTabs,
    { id: 'more', label: 'More', icon: <MoreHorizontal className="h-5 w-5" />, action: onOpenDrawer },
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
