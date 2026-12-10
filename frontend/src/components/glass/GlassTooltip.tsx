import React, { useState } from 'react';

interface GlassTooltipProps {
  content: string;
  children: React.ReactNode;
}

export const GlassTooltip: React.FC<GlassTooltipProps> = ({ content, children }) => {
  const [open, setOpen] = useState(false);

  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      {children}
      {open && (
        <span
          role="tooltip"
          className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 -translate-x-1/2 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-medium text-[#F3F0E8] glass-elevated border border-[#F4510B]/35 shadow-xl"
        >
          {content}
        </span>
      )}
    </span>
  );
};
