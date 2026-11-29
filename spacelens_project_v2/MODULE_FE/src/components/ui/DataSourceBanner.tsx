import React from 'react';
import { AlertTriangle, CheckCircle2, Info, ServerOff } from 'lucide-react';
import { cn } from '@/utils/cn';

export type DataSourceVariant = 'live' | 'partial' | 'unavailable' | 'error';

interface DataSourceBannerProps {
  variant: DataSourceVariant;
  title: string;
  description: string;
  badgeLabel?: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  className?: string;
}

const VARIANT_META: Record<
  DataSourceVariant,
  { icon: React.ReactNode; defaultBadge: string; tagClass: string }
> = {
  live: {
    icon: <CheckCircle2 size={16} />,
    defaultBadge: 'Dữ liệu thực',
    tagClass: 'good',
  },
  partial: {
    icon: <Info size={16} />,
    defaultBadge: 'Đồng bộ một phần',
    tagClass: '',
  },
  unavailable: {
    icon: <AlertTriangle size={16} />,
    defaultBadge: 'Chưa có Backend',
    tagClass: 'warn',
  },
  error: {
    icon: <ServerOff size={16} />,
    defaultBadge: 'Lỗi kết nối API',
    tagClass: 'bad',
  },
};

export default function DataSourceBanner({
  variant,
  title,
  description,
  badgeLabel,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
  className,
}: DataSourceBannerProps): React.JSX.Element {
  const meta = VARIANT_META[variant];

  return (
    <div
      className={cn('sl-data-banner', `sl-data-banner--${variant}`, className)}
      role={variant === 'error' ? 'alert' : 'status'}
    >
      <div className="sl-data-banner__body">
        <span className="sl-data-banner__icon" aria-hidden="true">
          {meta.icon}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <strong className="text-xs font-semibold text-[var(--ink)]">{title}</strong>
            <span className={`tag ${meta.tagClass}`}>
              {badgeLabel || meta.defaultBadge}
            </span>
          </div>
          <p className="text-xs text-[var(--muted)] leading-relaxed">{description}</p>
        </div>
      </div>

      {(actionLabel || secondaryActionLabel) && (
        <div className="actions shrink-0">
          {secondaryActionLabel && onSecondaryAction && (
            <button type="button" onClick={onSecondaryAction}>
              {secondaryActionLabel}
            </button>
          )}
          {actionLabel && onAction && (
            <button type="button" onClick={onAction}>
              {actionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
