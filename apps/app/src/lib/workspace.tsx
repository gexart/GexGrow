import * as React from 'react';
import { useLocation } from 'react-router-dom';
import {
  defaultDataSharing,
  isWorkspaceKey,
  normalizeDataSharing,
  workspaceForRoute,
  type DataSharing,
  type WorkspaceKey,
} from '@gexpro/shared';
import { api } from './api';
import { useSession } from './session';

interface WorkspaceState {
  /** Workspace the user is in; null on Module Home. */
  workspace: WorkspaceKey | null;
  sharing: DataSharing;
  reloadSharing: () => Promise<void>;
}

const WorkspaceContext = React.createContext<WorkspaceState>({
  workspace: null,
  sharing: defaultDataSharing(),
  reloadSharing: async () => undefined,
});

const STORAGE_KEY = 'gexgrow:workspace';

function readStored(): WorkspaceKey | null {
  try {
    const v = sessionStorage.getItem(STORAGE_KEY);
    return v && isWorkspaceKey(v) ? v : null;
  } catch {
    return null;
  }
}

/** Tracks which module workspace is open (from the URL) and the Master Admin's data-sharing rules. */
export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  const { company } = useSession();
  const lastRef = React.useRef<WorkspaceKey | null>(readStored());
  const workspace = workspaceForRoute(pathname, lastRef.current);
  if (workspace && workspace !== lastRef.current) {
    lastRef.current = workspace;
    try {
      sessionStorage.setItem(STORAGE_KEY, workspace);
    } catch {
      /* storage unavailable — workspace still follows the URL */
    }
  }

  const [sharing, setSharing] = React.useState<DataSharing>(defaultDataSharing());
  const reloadSharing = React.useCallback(async () => {
    try {
      const res = await api<{ sharing: unknown }>('/api/settings/data-sharing');
      setSharing(normalizeDataSharing(res.sharing));
    } catch {
      setSharing(defaultDataSharing());
    }
  }, []);
  React.useEffect(() => {
    if (company) void reloadSharing();
  }, [company, reloadSharing]);

  const value = React.useMemo(() => ({ workspace, sharing, reloadSharing }), [workspace, sharing, reloadSharing]);
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceState {
  return React.useContext(WorkspaceContext);
}
