import React from 'react';

interface DaylightCameraSceneProps {
  status?: string;
  errorMessage?: string;
  sceneKind?: 'weights' | 'treadmill' | 'rack';
  aiActive?: boolean;
  showLabels?: boolean;
}

export default function DaylightCameraScene({
  status,
  errorMessage,
  sceneKind = 'weights',
  aiActive = false,
  showLabels = false,
}: DaylightCameraSceneProps): React.JSX.Element {
  if (status === 'ERROR') {
    return (
      <svg viewBox="0 0 480 280" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="480" height="280" fill="#F6F8FA" />
        <circle cx="240" cy="112" r="24" fill="#FBEAE8" />
        <path
          d="M233 105l14 14M247 105l-14 14"
          stroke="#A3271B"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <text
          x="240"
          y="158"
          textAnchor="middle"
          fill="#1F3038"
          fontSize="13.5"
          fontWeight="600"
        >
          Mất kết nối luồng RTSP
        </text>
        <text
          x="240"
          y="179"
          textAnchor="middle"
          fill="#566770"
          fontSize="12.5"
        >
          {errorMessage || 'Không đọc được khung hình từ thiết bị'}
        </text>
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 480 280" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="slWallLight" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F6F8FA" />
          <stop offset="100%" stopColor="#EBF0F3" />
        </linearGradient>
      </defs>
      <rect width="480" height="280" fill="url(#slWallLight)" />
      <polygon points="0,280 96,136 384,136 480,280" fill="#E3ECEF" />
      <line x1="96" y1="0" x2="96" y2="136" stroke="#D5E0E5" strokeWidth="1.2" />
      <line x1="384" y1="0" x2="384" y2="136" stroke="#D5E0E5" strokeWidth="1.2" />
      <line x1="96" y1="136" x2="384" y2="136" stroke="#D5E0E5" strokeWidth="1.2" />

      {sceneKind === 'treadmill' ? (
        <g stroke="#C6D4DA" strokeWidth="1.5" fill="#FFFFFF">
          <rect x="74" y="168" width="84" height="22" rx="6" />
          <path d="M142 168l14-42h12l-12 42" fill="#DCE6EB" />
          <rect x="196" y="162" width="84" height="22" rx="6" />
          <path d="M264 162l14-42h12l-12 42" fill="#DCE6EB" />
          <rect x="318" y="156" width="84" height="22" rx="6" />
          <path d="M386 156l14-42h12l-12 42" fill="#DCE6EB" />
        </g>
      ) : (
        <g stroke="#C6D4DA" strokeWidth="1.6" fill="#FFFFFF">
          <path d="M96 92v116M142 92v116M88 118h62" stroke="#8FA3AC" strokeWidth="2.4" />
          <rect x="186" y="174" width="86" height="20" rx="5" />
          <path d="M312 98v110M358 98v110M304 124h62" stroke="#8FA3AC" strokeWidth="2.4" />
          <circle cx="108" cy="196" r="12" fill="#DCE6EB" />
          <circle cx="132" cy="196" r="12" fill="#DCE6EB" />
        </g>
      )}

      {aiActive && (
        <>
          <polygon
            points="62,86 416,78 438,236 44,240"
            fill="rgba(13,116,128,0.10)"
            stroke="#1F3038"
            strokeWidth="1.8"
            strokeDasharray="6 4"
          />
          <rect
            x="144"
            y="108"
            width="42"
            height="86"
            rx="6"
            fill="rgba(13,116,128,0.12)"
            stroke="#0D7480"
            strokeWidth="1.8"
          />
          <rect
            x="256"
            y="102"
            width="40"
            height="84"
            rx="6"
            fill="rgba(13,116,128,0.10)"
            stroke="#0D7480"
            strokeWidth="1.8"
          />
          {showLabels && (
            <>
              <rect x="144" y="90" width="52" height="16" rx="5" fill="#1F3038" />
              <text
                x="170"
                y="101"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="9.5"
                fontWeight="700"
              >
                #104
              </text>
              <rect x="256" y="84" width="52" height="16" rx="5" fill="#0D7480" />
              <text
                x="282"
                y="95"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="9.5"
                fontWeight="700"
              >
                #109
              </text>
            </>
          )}
        </>
      )}
    </svg>
  );
}
