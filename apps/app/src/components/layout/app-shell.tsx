import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { CommandPalette, CommandItem } from '@gexpro/ui';
import { MobileNav } from './mobile-nav';
import { Sidebar } from './sidebar';
import { TopBar } from './top-bar';
import { cn } from '../../utils';

export interface AppShellProps {
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const navigate = useNavigate();
  const [isSidebarCollapsed, setIsSidebarCollapsed] = React.useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = React.useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = React.useState(false);

  const commandItems: CommandItem[] = [
    {
      id: 'cmd-dashboard',
      title: 'Dashboard',
      category: 'Navigation',
      shortcut: 'G D',
      onSelect: () => navigate('/'),
    },
    {
      id: 'cmd-new-invoice',
      title: 'Create Sales Invoice',
      category: 'Sales',
      shortcut: 'N I',
      onSelect: () => navigate('/sales/invoices/new'),
    },
    {
      id: 'cmd-pos',
      title: 'Open POS Register',
      category: 'POS',
      shortcut: 'P O',
      onSelect: () => navigate('/pos'),
    },
    {
      id: 'cmd-invoices',
      title: 'Sales Invoices List',
      category: 'Sales',
      onSelect: () => navigate('/sales/invoices'),
    },
    {
      id: 'cmd-quotations',
      title: 'Quotations & Estimates',
      category: 'Sales',
      onSelect: () => navigate('/sales/quotations'),
    },
    {
      id: 'cmd-parties',
      title: 'Parties (Customers & Vendors)',
      category: 'Masters',
      onSelect: () => navigate('/parties'),
    },
    {
      id: 'cmd-items',
      title: 'Products & Services Catalog',
      category: 'Inventory',
      onSelect: () => navigate('/inventory/items'),
    },
    {
      id: 'cmd-purchases',
      title: 'Purchase Bills',
      category: 'Purchases',
      onSelect: () => navigate('/purchases'),
    },
    {
      id: 'cmd-expenses',
      title: 'Expenses',
      category: 'Purchases',
      onSelect: () => navigate('/expenses'),
    },
    {
      id: 'cmd-restaurant-tables',
      title: 'Restaurant Tables & Floors',
      category: 'Restaurant',
      onSelect: () => navigate('/restaurant/tables'),
    },
    {
      id: 'cmd-restaurant-kds',
      title: 'Kitchen Display System (KDS)',
      category: 'Restaurant',
      onSelect: () => navigate('/restaurant/kds'),
    },
    {
      id: 'cmd-reports',
      title: 'Reports & Analytics',
      category: 'Insights',
      onSelect: () => navigate('/reports'),
    },
    {
      id: 'cmd-settings',
      title: 'Business Settings',
      category: 'System',
      onSelect: () => navigate('/settings'),
    },
    {
      id: 'cmd-dev-ui',
      title: 'UI Component Showcase (/dev/ui)',
      category: 'Development',
      onSelect: () => navigate('/dev/ui'),
    },
  ];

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

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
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

