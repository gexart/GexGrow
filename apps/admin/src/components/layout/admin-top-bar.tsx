import { useSession } from '../../lib/session';
import {
  LogOut,
  Menu,
  Moon,
  Search,
  ShieldAlert,
  Sun,
} from 'lucide-react';
import * as React from 'react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@gexpro/ui';
import { useTheme } from '../../context/theme-context';

export interface AdminTopBarProps {
  onToggleSidebar?: () => void;
}

export const AdminTopBar: React.FC<AdminTopBarProps> = ({ onToggleSidebar }) => {
  const { user, signOut } = useSession();
  const { theme, toggleTheme } = useTheme();

  return (
    <header className="sticky top-0 z-30 flex h-[72px] w-full items-center justify-between border-b border-border bg-card px-4 sm:px-6 transition-colors dark:bg-slate-900">
      <div className="flex items-center gap-3 flex-1 max-w-xl">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="lg:hidden p-2 rounded-lg text-muted-foreground hover:bg-muted transition-colors"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="flex h-10 w-full max-w-md items-center gap-2 rounded-xl border border-input bg-background/60 px-3.5 text-sm text-muted-foreground shadow-xs">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="flex-1 truncate text-xs sm:text-sm">
            Search businesses, subscriptions, audit logs...
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <div className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800">
          <ShieldAlert className="h-3.5 w-3.5" />
          <span>Gexart Global Admin</span>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          className="flex h-10 w-10 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted transition-colors"
          aria-label="Toggle theme"
        >
          {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
        </button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex items-center gap-2 pl-1 pr-1.5 py-1 rounded-xl hover:bg-muted transition-colors group cursor-pointer focus:outline-hidden"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0D1524] text-xs font-semibold text-flux-orange ring-2 ring-slate-200 dark:ring-slate-700">
                {(user?.name ?? 'A').slice(0, 2).toUpperCase()}
              </div>
              <span className="hidden xl:inline text-xs font-medium text-foreground">
                {user?.name}
              </span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52 p-1.5">
            <div className="px-2 py-1.5">
              <span className="text-xs font-semibold block">{user?.name}</span>
              <span className="text-[11px] text-muted-foreground block">{user?.email}</span>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={signOut}
              className="cursor-pointer gap-2 text-xs py-2 text-rose-600 focus:text-rose-600 focus:bg-rose-50 dark:focus:bg-rose-950/30"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
};
