import * as React from 'react';
import { cn } from '../utils';

export interface TabItem {
  key?: string;
  id?: string;
  label: string;
  count?: number;
}

export interface TabsWithCountsProps {
  tabs: TabItem[];
  activeKey?: string;
  activeTab?: string;
  onChange?: (key: string) => void;
  onTabChange?: (key: string) => void;
  className?: string;
}

export const TabsWithCounts: React.FC<TabsWithCountsProps> = ({
  tabs,
  activeKey,
  activeTab,
  onChange,
  onTabChange,
  className,
}) => {
  const currentActive = activeKey || activeTab || (tabs[0]?.key || tabs[0]?.id || '');
  const handleChange = (k: string) => {
    onChange?.(k);
    onTabChange?.(k);
  };

  return (
    <div
      className={cn(
        'flex items-center border-b border-mist overflow-x-auto no-scrollbar gap-6',
        className,
      )}
    >
      {tabs.map((tab, idx) => {
        const tabKey = tab.key || tab.id || `tab-${idx}`;
        const isActive = tabKey === currentActive;
        return (
          <button
            key={tabKey}
            type="button"
            onClick={() => handleChange(tabKey)}
            className={cn(
              'relative pb-3 text-sm font-medium transition flex items-center gap-1.5 whitespace-nowrap',
              isActive
                ? 'text-slate-900 dark:text-white font-semibold'
                : 'text-text-muted hover:text-slate-700 dark:hover:text-slate-300',
            )}
          >
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span
                className={cn(
                  'text-xs px-1.5 py-0.5 rounded-full tabular-nums',
                  isActive
                    ? 'bg-orange-100 text-flux-orange font-bold dark:bg-orange-950/60'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
                )}
              >
                {tab.count}
              </span>
            )}
            {/* Active 2px Flux-Orange Bottom Indicator */}
            {isActive && (
              <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-flux-orange rounded-t" />
            )}
          </button>
        );
      })}
    </div>
  );
};
