import * as React from 'react';
import { cn } from '../utils';

export interface StickyTotalsBarProps {
  total?: string;
  totalAmount?: string;
  paid?: string;
  paidAmount?: string;
  pending?: string;
  pendingAmount?: string;
  pageInfo?: string; // e.g. "1 / 3"
  currentPage?: number;
  totalPages?: number;
  onPrevPage?: () => void;
  onNextPage?: () => void;
  hasPrevPage?: boolean;
  hasNextPage?: boolean;
  className?: string;
}

export const StickyTotalsBar: React.FC<StickyTotalsBarProps> = ({
  total,
  totalAmount,
  paid,
  paidAmount,
  pending,
  pendingAmount,
  pageInfo,
  currentPage,
  totalPages,
  onPrevPage,
  onNextPage,
  hasPrevPage,
  hasNextPage,
  className,
}) => {
  const displayTotal = total || totalAmount || '₹0.00';
  const displayPaid = paid || paidAmount || '₹0.00';
  const displayPending = pending || pendingAmount || '₹0.00';
  const displayPageInfo =
    pageInfo || (currentPage && totalPages ? `${currentPage} / ${totalPages}` : undefined);
  const canGoPrev = hasPrevPage ?? (currentPage ? currentPage > 1 : false);
  const canGoNext = hasNextPage ?? (currentPage && totalPages ? currentPage < totalPages : false);

  return (
    <div
      className={cn(
        'sticky bottom-0 z-20 flex flex-wrap items-center justify-between gap-3 bg-midnight/90 backdrop-blur-md px-6 py-3 rounded-[12px] text-white shadow-lg border border-slate-700/60',
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
        <span className="px-3 py-1.5 rounded-[6px] bg-slate-800 text-slate-200 border border-slate-700">
          Total <span className="font-bold text-white tabular-nums">{displayTotal}</span>
        </span>
        <span className="px-3 py-1.5 rounded-[6px] bg-emerald-950/80 text-emerald-400 border border-emerald-800/80">
          Paid <span className="font-bold text-emerald-300 tabular-nums">{displayPaid}</span>
        </span>
        <span className="px-3 py-1.5 rounded-[6px] bg-amber-950/80 text-amber-400 border border-amber-800/80">
          Pending <span className="font-bold text-amber-300 tabular-nums">{displayPending}</span>
        </span>
      </div>

      {displayPageInfo && (
        <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
          <span>{displayPageInfo}</span>
          <div className="flex items-center gap-1">
            <button
              onClick={onPrevPage}
              disabled={!canGoPrev}
              className="p-1 rounded hover:bg-slate-700 disabled:opacity-40 disabled:hover:bg-transparent"
              aria-label="Previous Page"
            >
              &larr;
            </button>
            <button
              onClick={onNextPage}
              disabled={!canGoNext}
              className="p-1 rounded hover:bg-slate-700 disabled:opacity-40 disabled:hover:bg-transparent"
              aria-label="Next Page"
            >
              &rarr;
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
