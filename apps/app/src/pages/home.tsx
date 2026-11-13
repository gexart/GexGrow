import { ArrowRight, Lock, ShieldCheck, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { formatIndianCurrency, MODULE_MAP, WORKSPACES } from '@gexpro/shared';
import { ICONS } from '../components/layout/sidebar';
import { useSession } from '../lib/session';

/**
 * Module Home: one big card per module. Clicking a bought module opens ONLY that module;
 * modules not in the plan show a lock and lead to the upgrade page.
 */
export function HomePage() {
  const navigate = useNavigate();
  const { company, user, can } = useSession();
  if (!company) return null;
  const owned = WORKSPACES.filter((w) => company.modules.includes(w.primary));
  const locked = WORKSPACES.filter((w) => !company.modules.includes(w.primary));
  const sub = company.subscription;
  const firstName = (user?.name ?? '').split(' ')[0];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-foreground">{firstName ? `Welcome, ${firstName}` : 'Welcome'}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {company.name} · choose a module to open it
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {sub?.status === 'TRIAL' && sub.daysLeft !== null && (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFF3EA] dark:bg-flux-orange/15 px-3 py-2 text-sm font-medium text-[#C2410C] dark:text-flux-orange">
              <Sparkles className="h-4 w-4" /> Trial: {sub.daysLeft} days left
            </span>
          )}
          {can('user.manage') && (
            <button
              type="button"
              onClick={() => navigate('/admin-center')}
              className="inline-flex items-center gap-2 rounded-[10px] bg-midnight px-4 py-2 text-sm font-semibold text-white hover:bg-[#1C2A42]"
            >
              <ShieldCheck className="h-4 w-4" /> Master Admin
            </button>
          )}
        </div>
      </div>

      <section aria-labelledby="my-modules">
        <h2 id="my-modules" className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground mb-3">
          Your modules
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {owned.map((w) => {
            const Icon = ICONS[w.icon];
            const addOns = w.modules.filter((m) => m !== w.primary && company.modules.includes(m));
            return (
              <button
                key={w.key}
                type="button"
                onClick={() => navigate(w.home)}
                className="group text-left rounded-2xl border border-border bg-card p-6 min-h-[180px] flex flex-col shadow-[0_1px_2px_rgba(16,24,40,.04)] hover:border-flux-orange hover:shadow-md transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-flux-orange"
              >
                <span
                  className="h-14 w-14 rounded-2xl grid place-items-center"
                  style={{ backgroundColor: `${w.accent}1F`, color: w.accent }}
                >
                  <Icon className="h-7 w-7" strokeWidth={1.75} />
                </span>
                <span className="mt-4 text-lg font-semibold text-foreground">{w.name}</span>
                <span className="mt-1 text-sm text-muted-foreground flex-1">{w.tagline}</span>
                {addOns.length > 0 && (
                  <span className="mt-3 flex flex-wrap gap-1.5">
                    {addOns.map((m) => (
                      <span key={m} className="rounded-md bg-muted px-2 py-0.5 text-[12px] font-medium text-muted-foreground">
                        + {MODULE_MAP[m].name}
                      </span>
                    ))}
                  </span>
                )}
                <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-flux-orange">
                  Open <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {locked.length > 0 && (
        <section aria-labelledby="more-modules">
          <h2 id="more-modules" className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground mb-3">
            Add more modules
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {locked.map((w) => {
              const Icon = ICONS[w.icon];
              const m = MODULE_MAP[w.primary];
              return (
                <button
                  key={w.key}
                  type="button"
                  onClick={() => navigate(`/upgrade/${w.primary}`)}
                  className="text-left rounded-2xl border border-dashed border-border bg-card/60 p-5 flex gap-4 items-start hover:border-flux-orange transition-colors"
                >
                  <span className="h-11 w-11 shrink-0 rounded-xl grid place-items-center bg-muted text-muted-foreground">
                    <Icon className="h-5 w-5" strokeWidth={1.75} />
                  </span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5 font-semibold text-foreground">
                      {w.name} <Lock className="h-3.5 w-3.5 text-muted-foreground" />
                    </span>
                    <span className="block text-sm text-muted-foreground">{w.tagline}</span>
                    <span className="mt-1 block text-sm font-medium text-foreground tabular-nums">
                      {formatIndianCurrency(m.priceMonthlyPaise / 100)}/month + GST
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
