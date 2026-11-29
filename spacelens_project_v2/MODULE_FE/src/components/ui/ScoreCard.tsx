import React, { useId } from 'react';

export interface ScoreCardProps {
  label: string;
  value: string | number;
  valueSuffix?: string;
  subLabel?: string;
  context: string;
  foot?: React.ReactNode;
  dialColor?: string;
  progress?: number; // 0 to 100; if undefined, renders no-progress dial with icon
  icon?: React.ReactNode;
  showArrow?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
}

export default function ScoreCard({
  label,
  value,
  valueSuffix,
  subLabel,
  context,
  foot,
  dialColor = '#0d7480',
  progress,
  icon,
  showArrow = false,
  onClick,
  ariaLabel,
}: ScoreCardProps): React.JSX.Element {
  const gradientId = useId();
  const hasProgress = typeof progress === 'number';
  const clampedProgress = hasProgress ? Math.max(0, Math.min(100, progress)) : 0;

  const content = (
    <>
      <span className="score-label">{label}</span>
      {showArrow && (
        <span className="score-detail-arrow" aria-hidden="true">
          ↗
        </span>
      )}
      <span className={`dial ${hasProgress ? '' : 'no-progress'}`}>
        <svg viewBox="0 0 140 140" aria-hidden="true">
          {hasProgress && (
            <defs>
              <linearGradient id={gradientId} x1="5%" y1="0%" x2="95%" y2="100%">
                <stop offset="0%" stopColor={dialColor} stopOpacity="0.66" />
                <stop offset="100%" stopColor={dialColor} stopOpacity="1" />
              </linearGradient>
            </defs>
          )}
          <circle className="track" cx="70" cy="70" r="59" />
          {hasProgress && (
            <circle
              className="value"
              style={{ stroke: `url(#${gradientId})` }}
              cx="70"
              cy="70"
              r="59"
              pathLength={100}
              strokeDasharray={`${clampedProgress.toFixed(4)} 100`}
            />
          )}
        </svg>
        <span className="dialcenter">
          {!hasProgress && icon && <span className="tiny-icon">{icon}</span>}
          <strong>
            {value}
            {valueSuffix && <small>{valueSuffix}</small>}
          </strong>
          {subLabel && <small>{subLabel}</small>}
        </span>
      </span>
      <span className="score-context">{context}</span>
      {foot && <span className="score-foot">{foot}</span>}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        className="scorecard"
        style={{ '--dialcolor': dialColor } as React.CSSProperties}
        onClick={onClick}
        aria-label={ariaLabel || `Xem chi tiết: ${label}`}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      className="scorecard"
      style={{ '--dialcolor': dialColor } as React.CSSProperties}
    >
      {content}
    </div>
  );
}
