import * as React from 'react';
import { AdminSidebar } from './admin-sidebar';
import { AdminTopBar } from './admin-top-bar';
import { cn } from '../../utils';

export interface AdminShellProps {
  children: React.ReactNode;
}

export const AdminShell: React.FC<AdminShellProps> = ({ children }) => {
  const [isCollapsed, setIsCollapsed] = React.useState(false);
  const [isMobileOpen, setIsMobileOpen] = React.useState(false);

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#080D17] text-foreground font-sans flex flex-col antialiased">
      {/* Desktop Sidebar */}
      <div className="hidden lg:block">
        <AdminSidebar
          isCollapsed={isCollapsed}
          onToggleCollapse={() => setIsCollapsed((prev) => !prev)}
        />
      </div>

      {/* Mobile Drawer */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setIsMobileOpen(false)}
          />
          <div className="fixed inset-y-0 left-0 z-50 w-[280px] bg-[#0D1524]">
            <AdminSidebar isMobile onNavigate={() => setIsMobileOpen(false)} />
          </div>
        </div>
      )}

      {/* Main Layout Area */}
      <div
        className={cn(
          'flex flex-col flex-1 min-w-0 transition-all duration-300',
          isCollapsed ? 'lg:pl-[72px]' : 'lg:pl-[264px]',
        )}
      >
        <AdminTopBar onToggleSidebar={() => setIsMobileOpen(true)} />
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};

