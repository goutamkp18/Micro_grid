import React from 'react';

export const AmbientBackground: React.FC = () => {
  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
      {/* Base charcoal gradient */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 90% 60% at 50% 0%, rgba(37, 46, 46, 0.55) 0%, #181E1E 72%)',
        }}
      />

      {/* Slowly moving ambient gradient layers */}
      <div
        className="ambient-orb-1 absolute -top-40 -left-32 h-[540px] w-[540px] rounded-full opacity-35 blur-[110px]"
        style={{
          background:
            'radial-gradient(circle, rgba(34, 197, 94, 0.22) 0%, rgba(56, 189, 248, 0.12) 48%, transparent 72%)',
        }}
      />
      <div
        className="ambient-orb-2 absolute top-1/4 -right-36 h-[560px] w-[560px] rounded-full opacity-30 blur-[120px]"
        style={{
          background:
            'radial-gradient(circle, rgba(244, 81, 11, 0.22) 0%, rgba(250, 204, 21, 0.08) 52%, transparent 74%)',
        }}
      />
      <div
        className="ambient-orb-1 absolute -bottom-48 left-1/3 h-[500px] w-[500px] rounded-full opacity-25 blur-[120px]"
        style={{
          background:
            'radial-gradient(circle, rgba(56, 189, 248, 0.18) 0%, rgba(34, 197, 94, 0.08) 55%, transparent 74%)',
        }}
      />

      {/* Subtle technical grid */}
      <div className="ambient-grid absolute inset-0 opacity-75" />

      {/* Minimal SVG noise texture for depth */}
      <svg className="absolute inset-0 h-full w-full opacity-[0.03]" xmlns="http://www.w3.org/2000/svg">
        <filter id="microgrid-noise">
          <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="3" stitchTiles="stitch" />
        </filter>
        <rect width="100%" height="100%" filter="url(#microgrid-noise)" />
      </svg>
    </div>
  );
};
