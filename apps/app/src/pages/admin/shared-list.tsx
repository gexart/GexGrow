import { Lock } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { sharedListAccess, WORKSPACE_MAP } from '@gexpro/shared';
import { useWorkspace } from '../../lib/workspace';
import { PartiesPage } from '../parties';
import { ItemsPage } from '../items';

/**
 * The shared Customers / Vendors / Products list shown inside a module (POS, Restaurant, CRM…).
 * Same master list as Billing; shown only if the Master Admin granted this module access.
 */
export function SharedListPage() {
  const { pathname } = useLocation();
  const { sharing } = useWorkspace();
  const access = sharedListAccess(pathname, sharing);
  if (!access || access.level === 'none') {
    return (
      <div className="rounded-2xl border border-border bg-card p-8 text-center">
        <Lock className="h-8 w-8 mx-auto text-muted-foreground" />
        <p className="mt-3 font-semibold text-foreground">This list is not shared with this module.</p>
        <p className="mt-1 text-sm text-muted-foreground">Ask your Master Admin to allow it under Master Admin → Data sharing.</p>
      </div>
    );
  }
  const wsName = WORKSPACE_MAP[access.workspace].name;
  return (
    <div className="space-y-4">
      <p className="rounded-lg border border-border bg-card px-4 py-2.5 text-[13px] text-muted-foreground">
        Shared master list · same {access.list} as Billing · {wsName} access:{' '}
        <span className="font-semibold text-foreground">
          {access.level === 'view' ? 'view only' : access.level === 'add' ? 'view and add' : 'full edit'}
        </span>
      </p>
      {access.list === 'products' ? (
        <ItemsPage canAdd={access.level !== 'view'} />
      ) : (
        <PartiesPage defaultType={access.list === 'vendors' ? 'VENDOR' : 'CUSTOMER'} canAdd={access.level !== 'view'} />
      )}
    </div>
  );
}
