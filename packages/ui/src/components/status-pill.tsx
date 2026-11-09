import * as React from 'react';
import { cn } from '../utils';

export type StatusType =
  | 'paid'
  | 'partially_paid'
  | 'unpaid'
  | 'pending'
  | 'overdue'
  | 'draft'
  | 'cancelled';

export type StatusVariant = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export interface StatusPillProps {
  status?: StatusType;
  label?: string;
  variant?: StatusVariant;
  overdueText?: string; // e.g. "since 7 days"
  overdueDays?: number;
  className?: string;
}

const statusConfig: Record<
  StatusType,
  { label: string; bg: string; text: string; lineThrough?: boolean }
> = {
  paid: {
    label: 'paid',
    bg: 'bg-[#E7F8EF] dark:bg-emerald-950/50',
    text: 'text-[#0E8A50] dark:text-emerald-400',
  },
  partially_paid: {
    label: 'partially paid',
    bg: 'bg-[#FEF3E2] dark:bg-amber-950/50',
    text: 'text-[#B45309] dark:text-amber-400',
  },
  unpaid: {
    label: 'unpaid',
    bg: 'bg-[#FFF1E7] dark:bg-orange-950/50',
    text: 'text-[#C2410C] dark:text-orange-400',
  },
  pending: {
    label: 'pending',
    bg: 'bg-[#FFF1E7] dark:bg-orange-950/50',
    text: 'text-[#C2410C] dark:text-orange-400',
  },
  overdue: {
    label: 'overdue',
    bg: 'bg-[#FDECEC] dark:bg-red-950/50',
    text: 'text-[#C62828] dark:text-red-400',
  },
  draft: {
    label: 'draft',
    bg: 'bg-[#EEF1F5] dark:bg-slate-800',
    text: 'text-[#64748B] dark:text-slate-300',
  },
  cancelled: {
    label: 'cancelled',
    bg: 'bg-[#F1F5F9] dark:bg-slate-800',
    text: 'text-[#94A3B8] dark:text-slate-500',
    lineThrough: true,
  },
};

const variantConfig: Record<StatusVariant, { bg: string; text: string }> = {
  success: {
    bg: 'bg-[#E7F8EF] dark:bg-emerald-950/50',
    text: 'text-[#0E8A50] dark:text-emerald-400',
  },
  warning: {
    bg: 'bg-[#FEF3E2] dark:bg-amber-950/50',
    text: 'text-[#B45309] dark:text-amber-400',
  },
  danger: {
    bg: 'bg-[#FDECEC] dark:bg-red-950/50',
    text: 'text-[#C62828] dark:text-red-400',
  },
  info: {
    bg: 'bg-blue-50 dark:bg-blue-950/50',
    text: 'text-blue-700 dark:text-blue-400',
  },
  neutral: {
    bg: 'bg-[#EEF1F5] dark:bg-slate-800',
    text: 'text-[#64748B] dark:text-slate-300',
  },
};

export const StatusPill: React.FC<StatusPillProps> = ({
  status,
  label,
  variant,
  overdueText,
  overdueDays,
  className,
}) => {
  if (label) {
    const vConfig = variantConfig[variant || 'neutral'];
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wider',
          vConfig.bg,
          vConfig.text,
          className,
        )}
      >
        <span>{label}</span>
      </span>
    );
  }

  const effectiveStatus = status || 'draft';
  const config = statusConfig[effectiveStatus] || statusConfig.draft;
  const isOverdue = effectiveStatus === 'overdue';
  const computedOverdue =
    overdueText || (overdueDays ? `since ${overdueDays} days` : undefined);

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wider',
        config.bg,
        config.text,
        config.lineThrough && 'line-through',
        className,
      )}
    >
      <span>{config.label}</span>
      {isOverdue && computedOverdue && (
        <span className="text-[10px] font-normal opacity-85 lowercase">
          ({computedOverdue})
        </span>
      )}
    </span>
  );
};
