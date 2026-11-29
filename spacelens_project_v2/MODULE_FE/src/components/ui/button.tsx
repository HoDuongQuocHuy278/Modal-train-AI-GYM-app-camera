import React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/utils/cn';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-xs font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer',
  {
    variants: {
      variant: {
        default:
          'bg-[var(--ink)] text-[var(--surface)] border border-[var(--ink)] font-semibold hover:opacity-90',
        destructive:
          'bg-[rgba(197,83,85,0.1)] text-[var(--red)] border border-[rgba(197,83,85,0.3)] hover:bg-[rgba(197,83,85,0.16)]',
        outline:
          'border border-[var(--line)] bg-transparent text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)]',
        secondary:
          'bg-[var(--surface)] text-[var(--ink)] border border-[var(--line)] hover:border-[var(--accent)]',
        ghost:
          'text-[var(--muted)] hover:bg-[var(--soft)] hover:text-[var(--accent)]',
        link: 'text-[var(--accent)] underline-offset-4 hover:underline',
      },
      size: {
        default: 'min-h-[38px] px-3.5 py-2',
        sm: 'min-h-[32px] rounded-md px-2.5 text-[11px]',
        lg: 'min-h-[42px] rounded-lg px-5 text-sm',
        icon: 'h-9 w-9',
        'icon-sm': 'h-8 w-8',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';

export { Button, buttonVariants };
