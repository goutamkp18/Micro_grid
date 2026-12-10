import React from 'react';
import { Loader2 } from 'lucide-react';

interface GlassButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'brand' | 'safe' | 'danger' | 'ghost';
  size?: 'xs' | 'sm' | 'md';
  active?: boolean;
  loading?: boolean;
  icon?: React.ReactNode;
}

export const GlassButton: React.FC<GlassButtonProps> = ({
  children,
  variant = 'default',
  size = 'sm',
  active = false,
  loading = false,
  icon,
  className = '',
  disabled,
  ...rest
}) => {
  const sizeCls =
    size === 'xs'
      ? 'px-2.5 py-1 text-[11px] rounded-lg'
      : size === 'md'
        ? 'px-4 py-2 text-sm rounded-xl'
        : 'px-3 py-1.5 text-xs rounded-xl';

  let variantCls =
    'bg-[#252E2E]/70 text-[#F3F0E8] border border-[#F3F0E8]/12 hover:border-[#F3F0E8]/28 hover:bg-[#303B3B]/80';

  if (variant === 'brand' || active) {
    variantCls = active
      ? 'bg-[#F4510B] text-[#F3F0E8] border border-[#F4510B] shadow-[0_0_20px_rgba(244,81,11,0.35)]'
      : 'bg-[#F4510B]/15 text-[#F4510B] border border-[#F4510B]/40 hover:bg-[#F4510B]/25';
  } else if (variant === 'safe') {
    variantCls =
      'bg-[#22C55E]/15 text-[#22C55E] border border-[#22C55E]/40 hover:bg-[#22C55E]/25';
  } else if (variant === 'danger') {
    variantCls =
      'bg-[#FB7185]/15 text-[#FB7185] border border-[#FB7185]/40 hover:bg-[#FB7185]/25';
  } else if (variant === 'ghost') {
    variantCls =
      'bg-transparent text-[#9CAAAA] border border-transparent hover:text-[#F3F0E8] hover:bg-[#252E2E]/60';
  }

  return (
    <button
      type="button"
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-1.5 font-semibold transition-all duration-150 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed ${sizeCls} ${variantCls} ${className}`}
      {...rest}
    >
      {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : icon}
      <span>{children}</span>
    </button>
  );
};
