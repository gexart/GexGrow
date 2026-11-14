import * as React from 'react';
import { api, ApiError, getToken, setToken } from './api';

export interface AdminUser {
  id: string;
  name: string;
  email: string | null;
}

interface Session {
  user: AdminUser | null;
  ready: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => void;
}

const Ctx = React.createContext<Session | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<AdminUser | null>(null);
  const [ready, setReady] = React.useState(false);

  React.useEffect(() => {
    if (!getToken()) {
      setReady(true);
      return;
    }
    // Token present: confirm it is still a super-admin
    api<{ user: AdminUser & { isSuperAdmin?: boolean } }>('/api/auth/me')
      .then((r) => setUser(r.user?.isSuperAdmin ? r.user : null))
      .catch(() => setUser(null))
      .finally(() => setReady(true));
    const off = () => setUser(null);
    window.addEventListener('gexgrow-admin-signed-out', off);
    return () => window.removeEventListener('gexgrow-admin-signed-out', off);
  }, []);

  const signIn = async (email: string, password: string) => {
    const r = await api<{ accessToken: string; user: AdminUser & { isSuperAdmin?: boolean } }>('/api/auth/password/login', { body: { email, password } });
    if (!r.user?.isSuperAdmin) {
      setToken(null);
      throw new ApiError(403, 'This account is not a GexGrow platform admin.');
    }
    setToken(r.accessToken);
    setUser(r.user);
  };
  const signOut = () => {
    void fetch('/api/auth/logout', { method: 'POST', credentials: 'include', headers: { 'X-Requested-With': 'gexpro' } }).catch(() => undefined);
    setToken(null);
    setUser(null);
  };
  return <Ctx.Provider value={{ user, ready, signIn, signOut }}>{children}</Ctx.Provider>;
}

export function useSession() {
  const s = React.useContext(Ctx);
  if (!s) throw new Error('useSession outside SessionProvider');
  return s;
}
