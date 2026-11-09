import { Inbox } from 'lucide-react';
import * as React from 'react';
import { cn } from '../utils';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  helper?: string;
  helperText?: string;
  action?: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  helper,
  helperText,
  action,
  actionLabel,
  onAction,
  className,
}) => {
  const displayHelper = helper || helperText;

  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center p-8 text-center py-12',
        className,
      )}
    >
      <div className="h-14 w-14 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 mb-4">
        {icon || <Inbox className="h-6 w-6" />}
      </div>
      <h3 className="text-base font-semibold text-text">{title}</h3>
      {displayHelper && (
        <p className="mt-1 text-sm text-text-muted max-w-sm">{displayHelper}</p>
      )}
      {action ? (
        <div className="mt-5">{action}</div>
      ) : actionLabel && onAction ? (
        <div className="mt-5">
          <button
            type="button"
            onClick={onAction}
            className="inline-flex items-center justify-center px-4 py-2 rounded-xl text-xs font-semibold bg-[#111C2E] hover:bg-[#1C2A42] text-white shadow-xs dark:bg-slate-800 dark:hover:bg-slate-700 transition"
          >
            {actionLabel}
          </button>
        </div>
      ) : null}
    </div>
  );
};
