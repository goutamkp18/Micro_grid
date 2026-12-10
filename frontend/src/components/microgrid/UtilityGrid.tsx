import React from 'react';

interface UtilityGridProps {
  x: number;
  y: number;
  netGridKw: number;
}

export const UtilityGrid: React.FC<UtilityGridProps> = ({ x, y, netGridKw }) => {
  const importing = netGridKw > 0.05;
  const exporting = netGridKw < -0.05;
  const accent = exporting ? '#22C55E' : importing ? '#FB7185' : '#9CAAAA';

  return (
    <g transform={`translate(${x}, ${y})`}>
      {/* Glass isometric platform */}
      <polygon
        points="0,34 86,-10 172,34 86,78"
        fill="rgba(37, 46, 46, 0.78)"
        stroke={importing || exporting ? accent : 'rgba(243, 240, 232, 0.16)'}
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

      {/* Transmission Tower Silhouette */}
      <g transform="translate(64, -36)" stroke={accent} strokeWidth="1.6" fill="none">
        <path d="M 10 72 L 18 10 L 26 10 L 34 72" />
        <line x1="4" y1="24" x2="40" y2="24" />
        <line x1="0" y1="40" x2="44" y2="40" />
        <line x1="12" y1="54" x2="32" y2="54" />
        <line x1="14" y1="36" x2="30" y2="54" strokeOpacity="0.65" />
        <line x1="30" y1="36" x2="14" y2="54" strokeOpacity="0.65" />
        <circle cx="22" cy="8" r="3" fill={accent} />
      </g>

      {/* Telemetry Badge */}
      <g transform="translate(16, 96)">
        <rect
          width="140"
          height="34"
          rx="10"
          fill="rgba(24, 30, 30, 0.88)"
          stroke={accent}
          strokeOpacity={0.45}
        />
        <text x="70" y="13" textAnchor="middle" fill="#9CAAAA" fontSize="9.5" fontWeight="600">
          {exporting ? 'GRID EXPORT' : importing ? 'GRID IMPORT' : 'UTILITY GRID'}
        </text>
        <text
          x="70"
          y="27"
          textAnchor="middle"
          fill={accent}
          fontSize="11.5"
          fontWeight="700"
          fontFamily="JetBrains Mono, monospace"
        >
          {netGridKw > 0 ? `+${netGridKw.toFixed(1)}` : netGridKw.toFixed(1)} kW
        </text>
      </g>
    </g>
  );
};
