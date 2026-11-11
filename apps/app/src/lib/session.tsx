import * as React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { moduleForRoute, MODULE_MAP, type ModuleKey } from '@gexpro/shared';
import { api, getCurrentBusinessId, logout as apiLogout, restoreSession, setCurrentBusinessId } from './api';

export interface Company {
  id: string;
  name: string;
  legalName: string;
  gstin: string | null;
  stateCode: string;
  businessType: string;
  logoUrl: string | null;
  role: string;
  permissions: string[];
  modules: ModuleKey[];
  subscription: {
    status: string;
    mode: 'full' | 'read_only' | 'locked' | 'none';
    interval: string | null;
    currentPeriodEnd: string | null;
    daysLeft: number | null;
    trialUsed: boolean;
    nextPeriodModules: ModuleKey[] | null;
  } | null;
}

export interface SessionUser {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  isSuperAdmin: boolean;
  hasPassword: boolean;
}

interface SessionState {
  status: 'loading' | 'anonymous' | 'ready';
  user: SessionUser | null;
  companies: Company[];
  company: Company | null;
  reload: () => Promise<void>;
  switchCompany: (id: string) => void;
  logout: () => Promise<void>;
  can: (permission?: string) => boolean;
  hasModule: (key: ModuleKey) => boolean;
}

const SessionContext = React.createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = React.useState<SessionState['status']>('loading');
  const [user, setUser] = React.useState<SessionUser | null>(null);
  const [companies, setCompanies] = React.useState<Company[]>([]);
  const [currentId, setCurrentId] = React.useState<string | null>(getCurrentBusinessId());

  const reload = React.useCallback(async () => {
    if (!(await restoreSession())) {
      setStatus('anonymous');
      return;
    }
    try {
      const me = await api<{ user: SessionUser; companies: Company[] }>('/api/auth/me', { noBusiness: true });
      setUser(me.user);
      setCompanies(me.companies);
      const pick = me.companies.find((c) => c.id === getCurrentBusinessId()) ?? me.companies[0] ?? null;
      setCurrentBusinessId(pick?.id ?? null);
      setCurrentId(pick?.id ?? null);
      setStatus('ready');
    } catch {
      setStatus('anonymous');
    }
  }, []);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  const company = companies.find((c) => c.id === currentId) ?? null;
  const value: SessionState = {
    status,
    user,
    companies,
    company,
    reload,
    switchCompany: (id) => {
      setCurrentBusinessId(id);
      setCurrentId(id);
    },
    logout: async () => {
      await apiLogout();
      setUser(null);
      setCompanies([]);
      setStatus('anonymous');
    },
    can: (perm) => !perm || !!company && (company.permissions.includes('*') || company.permissions.includes(perm)),
    hasModule: (key) => !!company?.modules.includes(key),
  };
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionState {
  const ctx = React.useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside SessionProvider');
  return ctx;
}

/**
 * Route guard for the workspace:
 *  not signed in → /login · no company → /signup (company step) · no plan → /signup (modules step)
 *  route of a module not bought → /upgrade/:module
 */
export function RequireWorkspace({ children }: { children: React.ReactNode }) {
  const { status, company, companies } = useSession();
  const location = useLocation();
  if (status === 'loading') {
    return (
      <div className="min-h-screen grid place-items-center bg-background" aria-busy="true">
        <div className="h-8 w-8 rounded-full border-2 border-flux-orange border-t-transparent animate-spin" />
      </div>
    );
  }
  if (status === 'anonymous') return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  if (companies.length === 0 || !company) return <Navigate to="/signup?step=company" replace />;
  if (!company.subscription) return <Navigate to="/signup?step=modules" replace />;
  const owner = moduleForRoute(location.pathname);
  if (!company.modules.includes(owner) && MODULE_MAP[owner]) return <Navigate to={`/upgrade/${owner}`} replace />;
  return <>{children}</>;
}
