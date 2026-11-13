import * as React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { CommandPalette, CommandItem } from '@gexpro/ui';
import { MobileNav } from './mobile-nav';
import { Sidebar } from './sidebar';
import { TopBar } from './top-bar';
import { buildQuickCreate, buildWorkspaceNavigation, buildWorkspaceQuickCreate, enabledWorkspaces } from '@gexpro/shared';
import { useSession } from '../../lib/session';
import { useWorkspace } from '../../lib/workspace';
import { cn } from '../../utils';

export interface AppShellProps {
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const navigate = useNavigate();
  const [isSidebarCollapsed, setIsSidebarCollapsed] = React.useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = React.useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = React.useState(false);
  const [loadError, setLoadError] = React.useState<number | null>(null);
  const location = useLocation();
  React.useEffect(() => setLoadError(null), [location.pathname]);
  React.useEffect(() => {
    const onErr = (e: Event) => setLoadError((e as CustomEvent<{ status?: number }>).detail?.status ?? 0);
    window.addEventListener('gexgrow:load-error', onErr);
    return () => window.removeEventListener('gexgrow:load-error', onErr);
  }, []);

  const { company } = useSession();
  const { workspace, sharing } = useWorkspace();
  const commandItems: CommandItem[] = React.useMemo(() => {
    if (!company) return [];
    const vis = { modules: company.modules, permissions: company.permissions, sharing };
    // Search covers the open module only; on Module Home it lists the modules themselves.
    const modules = enabledWorkspaces(company.modules).map((w) => ({
      id: `ws-${w.key}`, title: w.name, category: 'Modules', onSelect: () => navigate(w.home),
    }));
    const nav = workspace
      ? buildWorkspaceNavigation(workspace, vis).flatMap((m) =>
          m.items.map((i) => ({ id: `nav-${i.id}`, title: i.label, category: m.label, onSelect: () => navigate(i.route) })),
        )
      : [];
    const create = (workspace ? buildWorkspaceQuickCreate(workspace, vis) : buildQuickCreate(vis)).map((q) => ({
      id: `new-${q.id}`, title: `New ${q.label}`, category: 'Create', onSelect: () => navigate(q.route),
    }));
    return [
      ...create,
      ...nav,
      ...modules,
      { id: 'nav-admin', title: 'Master Admin: users & data sharing', category: 'Settings', onSelect: () => navigate('/admin-center') },
      { id: 'nav-subscription', title: 'Subscription & modules', category: 'Settings', onSelect: () => navigate('/settings/subscription') },
    ];
  }, [company, navigate, workspace, sharing]);

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B111D] text-foreground font-sans flex flex-col antialiased selection:bg-orange-500 selection:text-white">
      {/* Desktop Sidebar */}
      <div className="hidden lg:block">
        <Sidebar
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
        />
      </div>

      {/* Mobile Drawer & Bottom Tab Bar */}
      <MobileNav
        isDrawerOpen={isMobileDrawerOpen}
        onCloseDrawer={() => setIsMobileDrawerOpen(false)}
        onOpenDrawer={() => setIsMobileDrawerOpen(true)}
      />

      {/* Main Layout Area */}
      <div
        className={cn(
          'flex flex-col flex-1 min-w-0 transition-all duration-300 pb-16 lg:pb-0',
          isSidebarCollapsed ? 'lg:pl-[72px]' : 'lg:pl-[264px]',
        )}
      >
        <TopBar
          onToggleSidebar={() => setIsMobileDrawerOpen(true)}
          onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 w-full mx-auto">
          {loadError !== null && (
            <div role="alert" className="mb-4 flex items-center gap-3 rounded-xl border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">
              <span className="flex-1">
                {loadError === 402
                  ? 'Your plan has expired — data is read-only. Renew from Subscription to make changes.'
                  : 'Some data could not be loaded. Check your connection and refresh the page.'}
              </span>
              <button className="font-semibold underline" onClick={() => window.location.reload()}>Retry</button>
            </div>
          )}
          {children}
        </main>
      </div>

      {/* Ctrl+K Command Palette */}
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        items={commandItems}
      />
    </div>
  );
};

