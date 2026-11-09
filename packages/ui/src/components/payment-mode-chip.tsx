import * as React from 'react';
import { cn } from '../utils';

export type PaymentMode =
  | 'CASH'
  | 'UPI'
  | 'CARD'
  | 'NET_BANKING'
  | 'CHEQUE'
  | 'CREDIT';

const paymentModeLabels: Record<PaymentMode, string> = {
  CASH: 'Cash',
  UPI: 'UPI',
  CARD: 'Card',
  NET_BANKING: 'Net Banking',
  CHEQUE: 'Cheque',
  CREDIT: 'Credit',
};

export interface PaymentModeChipProps {
  mode: PaymentMode | string;
  className?: string;
}

export const PaymentModeChip: React.FC<PaymentModeChipProps> = ({ mode, className }) => {
  const normalized = mode.toUpperCase().replace(/\s+/g, '_') as PaymentMode;
  const label = paymentModeLabels[normalized] || mode;

  return (
    <span
      className={cn(
        'inline-flex items-center px-2.5 py-1 rounded-[6px] text-xs font-medium bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700',
        className,
      )}
    >
      {label}
    </span>
  );
};

