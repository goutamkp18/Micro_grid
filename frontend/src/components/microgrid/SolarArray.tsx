import React from 'react';

interface SolarArrayProps {
  x: number;
  y: number;
  solarKw: number;
}

export const SolarArray: React.FC<SolarArrayProps> = ({ x, y, solarKw }) => {
  const active = solarKw > 0.1;
  const intensity = Math.min(1, solarKw / 90);

  return (
    <g transform={`translate(${x}, ${y})`}>
      {/* Glass isometric platform */}
      <polygon
        points="0,34 86,-10 172,34 86,78"
        fill="rgba(37, 46, 46, 0.78)"
        stroke={active ? 'rgba(250, 204, 21, 0.55)' : 'rgba(243, 240, 232, 0.16)'}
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

      {/* Ambient solar glow */}
      {active && (
        <ellipse
          cx="86"
          cy="24"
          rx="58"
          ry="28"
          fill="rgba(250, 204, 21, 0.22)"
          opacity={0.35 + intensity * 0.65}
        />
      )}

      {/* Isometric Solar Panel Array */}
      <g transform="translate(32, -8)">
        <polygon
          points="8,30 56,4 106,22 58,48"
          fill={active ? 'rgba(250, 204, 21, 0.24)' : 'rgba(56, 189, 248, 0.12)'}
          stroke={active ? '#FACC15' : '#9CAAAA'}
          strokeWidth="1.5"
        />
        {/* Cell grid lines */}
        <line x1="32" y1="17" x2="82" y2="35" stroke="rgba(243, 240, 232, 0.35)" strokeWidth="0.9" />
        <line x1="20" y1="24" x2="70" y2="42" stroke="rgba(243, 240, 232, 0.25)" strokeWidth="0.8" />
        <line x1="44" y1="10" x2="94" y2="28" stroke="rgba(243, 240, 232, 0.25)" strokeWidth="0.8" />
        <line x1="33" y1="39" x2="81" y2="13" stroke="rgba(243, 240, 232, 0.35)" strokeWidth="0.9" />
      </g>

      {/* Telemetry Badge */}
      <g transform="translate(20, 96)">
        <rect
          width="132"
          height="34"
          rx="10"
          fill="rgba(24, 30, 30, 0.88)"
          stroke={active ? 'rgba(250, 204, 21, 0.45)' : 'rgba(243, 240, 232, 0.14)'}
        />
        <text x="66" y="13" textAnchor="middle" fill="#9CAAAA" fontSize="9.5" fontWeight="600">
          SOLAR PV ARRAY
        </text>
        <text
          x="66"
          y="27"
          textAnchor="middle"
          fill={active ? '#FACC15' : '#F3F0E8'}
          fontSize="11.5"
          fontWeight="700"
          fontFamily="JetBrains Mono, monospace"
        >
          {solarKw.toFixed(1)} kW
        </text>
      </g>
    </g>
  );
};
