import React from 'react';

interface BatteryStorageProps {
  x: number;
  y: number;
  socPct: number;
  batteryKw: number;
}

export const BatteryStorage: React.FC<BatteryStorageProps> = ({
  x,
  y,
  socPct,
  batteryKw,
}) => {
  const charging = batteryKw > 0.05;
  const discharging = batteryKw < -0.05;
  const violation = socPct < 19.99 || socPct > 90.01;
  const accent = violation ? '#FB7185' : charging ? '#38BDF8' : discharging ? '#22C55E' : '#9CAAAA';
  const fillRatio = Math.max(0.06, Math.min(0.96, socPct / 100));
  const fillHeight = 36 * fillRatio;

  return (
    <g transform={`translate(${x}, ${y})`}>
      {/* Glass isometric platform */}
      <polygon
        points="0,34 86,-10 172,34 86,78"
        fill="rgba(37, 46, 46, 0.78)"
        stroke={accent}
        strokeOpacity={0.55}
        strokeWidth="1.4"
      />
      <polygon
        points="0,34 86,78 86,88 0,44"
        fill="rgba(24, 30, 30, 0.88)"
        stroke="rgba(243, 240, 232, 0.12)"
      />
      <polygon
        points="86,78 172,34 172,44 86,88"
        fill="rgba(48, 59, 59, 0.72)"
        stroke="rgba(243, 240, 232, 0.12)"
      />

      {/* Isometric BESS Enclosure */}
      <g transform="translate(50, -18)">
        <rect
          x="10"
          y="6"
          width="52"
          height="46"
          rx="8"
          fill="rgba(24, 30, 30, 0.85)"
          stroke={accent}
          strokeWidth="1.6"
        />
        {/* Internal live energy level */}
        <rect
          x="15"
          y={47 - fillHeight}
          width="42"
          height={fillHeight}
          rx="4"
          fill={accent}
          fillOpacity="0.45"
        />
        {/* Cap */}
        <rect x="26" y="1" width="20" height="5" rx="2" fill={accent} fillOpacity="0.7" />
        <text
          x="36"
          y="33"
          textAnchor="middle"
          fill="#F3F0E8"
          fontSize="11"
          fontWeight="700"
          fontFamily="JetBrains Mono, monospace"
        >
          {socPct.toFixed(0)}%
        </text>
      </g>

      {/* Telemetry Badge */}
      <g transform="translate(8, 96)">
        <rect
          width="156"
          height="36"
          rx="10"
          fill="rgba(24, 30, 30, 0.88)"
          stroke={accent}
          strokeOpacity={0.5}
        />
        <text x="78" y="13" textAnchor="middle" fill="#9CAAAA" fontSize="9.5" fontWeight="600">
          BATTERY STORAGE ({socPct.toFixed(0)}%)
        </text>
        <text
          x="78"
          y="28"
          textAnchor="middle"
          fill={accent}
          fontSize="11"
          fontWeight="700"
          fontFamily="JetBrains Mono, monospace"
        >
          {charging
            ? `CHARGING +${batteryKw.toFixed(1)} kW`
            : discharging
              ? `DISCHARGING ${batteryKw.toFixed(1)} kW`
              : 'IDLE 0.0 kW'}
        </text>
      </g>
    </g>
  );
};
