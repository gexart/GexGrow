import * as React from 'react';
import { cn } from '../utils';

export interface KpiCardProps {
  label?: string;
  title?: string;
  value: string | number;
  icon: React.ReactNode;
  helper?: string;
  helperText?: string;
  badge?: string;
  className?: string;
}

export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  title,
  value,
  icon,
  helper,
  helperText,
  badge,
  className,
}) => {
  const displayLabel = label || title || '';
  const displayHelper = helper || helperText;

  return (
    <div
      className={cn(
        'bg-card rounded-[12px] border border-mist p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] dark:bg-midnight flex items-start gap-4 transition hover:border-slate-300 dark:hover:border-slate-700',
        className,
      )}
    >
      <div className="h-10 w-10 shrink-0 rounded-[10px] bg-[#FFF3EA] dark:bg-orange-950/40 flex items-center justify-center text-flux-orange">
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-1">
          <p className="text-sm font-medium text-text-muted truncate">{displayLabel}</p>
          {badge && (
            <span className="text-[11px] font-semibold text-flux-orange bg-orange-50 dark:bg-orange-950/50 px-1.5 py-0.5 rounded">
              {badge}
            </span>
          )}
        </div>
        <p className="mt-1 text-2xl font-semibold text-text tracking-tight tabular-nums">
          {value}
        </p>
        {displayHelper && (
          <p className="mt-1 text-[13px] text-text-muted truncate">
            {displayHelper}
          </p>
        )}
      </div>
    </div>
  );
};
