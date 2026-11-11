import { Check, Lock } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '@gexpro/ui';
import { formatIndianCurrency, isModuleKey, MODULE_MAP } from '@gexpro/shared';
import { ICONS } from '../components/layout/sidebar';
import { useSession } from '../lib/session';

/** Shown when a user opens a module their company has not bought. */
export function UpgradePage() {
  const { module = '' } = useParams();
  const navigate = useNavigate();
  const { can } = useSession();
  if (!isModuleKey(module)) {
    return <p className="text-muted-foreground">Unknown module.</p>;
  }
  const m = MODULE_MAP[module];
  const Icon = ICONS[m.icon];
  return (
    <div className="max-w-3xl mx-auto">
      <div className="rounded-2xl border border-border bg-card p-6 sm:p-10">
        <div className="flex items-start gap-4">
          <div className="h-14 w-14 shrink-0 rounded-2xl bg-[#FFF3EA] dark:bg-flux-orange/15 grid place-items-center">
            <Icon className="h-7 w-7 text-flux-orange" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              <Lock className="h-3.5 w-3.5" /> Not in your plan
            </p>
            <h1 className="mt-1 text-2xl font-semibold text-foreground">{m.name}</h1>
            <p className="mt-1 text-muted-foreground">{m.tagline}</p>
          </div>
        </div>
        <ul className="mt-8 grid sm:grid-cols-2 gap-3">
          {m.features.map((f) => (
            <li key={f} className="flex gap-2 text-sm text-foreground">
              <Check className="h-4 w-4 mt-0.5 text-ledger-green shrink-0" /> {f}
            </li>
          ))}
        </ul>
        <div className="mt-8 flex flex-col sm:flex-row sm:items-center gap-4 justify-between border-t border-border pt-6">
          <p className="text-sm text-muted-foreground">
            <span className="text-2xl font-semibold text-foreground tabular-nums">{formatIndianCurrency(m.priceMonthlyPaise / 100)}</span> / month + 18% GST
            <span className="block">or {formatIndianCurrency(m.priceYearlyPaise / 100)} / year</span>
          </p>
          {can('subscription.manage') ? (
            <Button onClick={() => navigate(`/settings/subscription?add=${m.key}`)}>Add to plan</Button>
          ) : (
            <p className="text-sm text-muted-foreground">Ask your company owner to add this module.</p>
          )}
        </div>
      </div>
    </div>
  );
}
