import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/utils/cn';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors focus:outline-none',
  {
    variants: {
      variant: {
        default: 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink)]',
        success:
          'border-[rgba(52,126,108,0.28)] bg-[rgba(52,126,108,0.1)] text-[var(--green)]',
        warning:
          'border-[rgba(168,117,41,0.28)] bg-[rgba(168,117,41,0.1)] text-[var(--warm)]',
        danger:
          'border-[rgba(197,83,85,0.28)] bg-[rgba(197,83,85,0.1)] text-[var(--red)]',
        info: 'border-[rgba(112,97,201,0.28)] bg-[var(--soft)] text-[var(--accent)]',
        outline: 'border-[var(--line)] bg-transparent text-[var(--muted)]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
