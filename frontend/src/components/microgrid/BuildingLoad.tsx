import React from 'react';

interface BuildingLoadProps {
  x: number;
  y: number;
  loadKw: number;
}

export const BuildingLoad: React.FC<BuildingLoadProps> = ({ x, y, loadKw }) => {
  return (
    <g transform={`translate(${x}, ${y})`}>
      {/* Glass isometric platform */}
      <polygon
        points="0,34 86,-10 172,34 86,78"
        fill="rgba(37, 46, 46, 0.78)"
        stroke="rgba(56, 189, 248, 0.5)"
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

      {/* Isometric Smart Commercial Building */}
      <g transform="translate(46, -24)">
        {/* Left face */}
        <polygon
          points="10,24 40,40 40,74 10,58"
          fill="rgba(37, 46, 46, 0.92)"
          stroke="#38BDF8"
          strokeOpacity="0.6"
          strokeWidth="1.2"
        />
        {/* Right face */}
        <polygon
          points="40,40 70,24 70,58 40,74"
          fill="rgba(48, 59, 59, 0.92)"
          stroke="#38BDF8"
          strokeOpacity="0.6"
          strokeWidth="1.2"
        />
        {/* Roof */}
        <polygon
          points="10,24 40,8 70,24 40,40"
          fill="rgba(56, 189, 248, 0.25)"
          stroke="#38BDF8"
          strokeWidth="1.4"
        />
        {/* Illuminated windows */}
        <line x1="17" y1="36" x2="33" y2="44" stroke="#38BDF8" strokeWidth="2" strokeOpacity="0.8" />
        <line x1="17" y1="45" x2="33" y2="53" stroke="#38BDF8" strokeWidth="2" strokeOpacity="0.6" />
        <line x1="47" y1="44" x2="63" y2="36" stroke="#FACC15" strokeWidth="2" strokeOpacity="0.7" />
        <line x1="47" y1="53" x2="63" y2="45" stroke="#38BDF8" strokeWidth="2" strokeOpacity="0.7" />
      </g>

      {/* Telemetry Badge */}
      <g transform="translate(16, 96)">
        <rect
          width="140"
          height="34"
          rx="10"
          fill="rgba(24, 30, 30, 0.88)"
          stroke="rgba(56, 189, 248, 0.45)"
        />
        <text x="70" y="13" textAnchor="middle" fill="#9CAAAA" fontSize="9.5" fontWeight="600">
          BUILDING LOAD
        </text>
        <text
          x="70"
          y="27"
          textAnchor="middle"
          fill="#38BDF8"
          fontSize="11.5"
          fontWeight="700"
          fontFamily="JetBrains Mono, monospace"
        >
          {loadKw.toFixed(1)} kW
        </text>
      </g>
    </g>
  );
};
