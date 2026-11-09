import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import * as React from 'react';
import { cn } from '../utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center whitespace-nowrap rounded-[10px] text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50 select-none',
  {
    variants: {
      variant: {
        primary:
          'bg-midnight text-white hover:bg-slate-800 dark:bg-flux-orange dark:text-white dark:hover:bg-orange-600',
        secondary:
          'bg-white text-slate-900 border border-mist hover:bg-slate-50 dark:bg-midnight dark:text-slate-100 dark:border-mist dark:hover:bg-graphite-blue',
        accent:
          'bg-flux-orange text-white hover:bg-orange-600',
        destructive:
          'bg-danger text-white hover:bg-red-700',
        ghost:
          'hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-graphite-blue dark:hover:text-slate-100',
        outline:
          'border border-mist bg-transparent hover:bg-slate-50 dark:hover:bg-graphite-blue',
      },
      size: {
        default: 'h-10 px-4 py-2',
        sm: 'h-8 rounded-[8px] px-3 text-xs',
        lg: 'h-11 rounded-[10px] px-8 text-base',
        pos: 'h-14 rounded-[12px] px-6 text-base font-semibold', // POS target ≥ 48px
        icon: 'h-10 w-10',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  isLoading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, isLoading = false, children, disabled, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={disabled || isLoading}
        {...props}
      >
        {isLoading ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            {children}
          </>
        ) : (
          children
        )}
      </Comp>
    );
  },
);
Button.displayName = 'Button';

