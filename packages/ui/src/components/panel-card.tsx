import * as React from 'react';
import { cn } from '../utils';

export interface PanelCardProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export const PanelCard: React.FC<PanelCardProps> = ({
  title,
  subtitle,
  icon,
  action,
  children,
  className,
}) => {
  return (
    <div
      className={cn(
        'bg-card rounded-[12px] border border-mist shadow-[0_1px_2px_rgba(16,24,40,0.04)] dark:bg-midnight flex flex-col',
        className,
      )}
    >
      <div className="flex items-center justify-between p-5 pb-4">
        <div className="flex items-center gap-3">
          {icon && (
            <div className="h-9 w-9 shrink-0 rounded-[8px] bg-[#FFF3EA] dark:bg-orange-950/40 flex items-center justify-center text-flux-orange">
              {icon}
            </div>
          )}
          <div>
            <h3 className="text-base font-semibold text-text leading-tight">{title}</h3>
            {subtitle && (
              <p className="text-xs text-text-muted mt-0.5">{subtitle}</p>
            )}
          </div>
        </div>
        {action && <div>{action}</div>}
      </div>
      <div className="border-t border-mist dark:border-slate-800" />
      <div className="p-5 flex-1">{children}</div>
    </div>
  );
};

