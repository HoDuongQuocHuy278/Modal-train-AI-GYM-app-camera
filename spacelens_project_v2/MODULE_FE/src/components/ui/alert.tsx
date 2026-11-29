import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/utils/cn';

const alertVariants = cva(
  'relative w-full rounded-xl border p-3.5 flex gap-3 text-sm transition-colors',
  {
    variants: {
      variant: {
        default: 'bg-[var(--bg)] border-[var(--line)] text-[var(--ink)]',
        destructive:
          'bg-[rgba(197,83,85,0.08)] border-[rgba(197,83,85,0.32)] text-[var(--red)]',
        success:
          'bg-[rgba(52,126,108,0.08)] border-[rgba(52,126,108,0.32)] text-[var(--green)]',
        warning:
          'bg-[rgba(168,117,41,0.09)] border-[rgba(168,117,41,0.32)] text-[var(--warm)]',
        info: 'bg-[var(--soft)] border-[rgba(112,97,201,0.28)] text-[var(--accent)]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

const Alert = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & VariantProps<typeof alertVariants>
>(({ className, variant, ...props }, ref) => (
  <div
    ref={ref}
    role="alert"
    className={cn(alertVariants({ variant }), className)}
    {...props}
  />
));
Alert.displayName = 'Alert';

const AlertIcon = ({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) => <span className={cn('shrink-0 mt-0.5', className)}>{children}</span>;
AlertIcon.displayName = 'AlertIcon';

const AlertContent = ({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) => <div className={cn('flex-1 min-w-0', className)}>{children}</div>;
AlertContent.displayName = 'AlertContent';

const AlertTitle = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLHeadingElement>
>(({ className, ...props }, ref) => (
  <h5
    ref={ref}
    className={cn('font-semibold leading-tight mb-0.5 text-xs', className)}
    {...props}
  />
));
AlertTitle.displayName = 'AlertTitle';

const AlertDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <p
    ref={ref}
    className={cn('text-xs leading-relaxed text-[var(--ink)] opacity-90', className)}
    {...props}
  />
));
AlertDescription.displayName = 'AlertDescription';

export { Alert, AlertIcon, AlertContent, AlertTitle, AlertDescription };
