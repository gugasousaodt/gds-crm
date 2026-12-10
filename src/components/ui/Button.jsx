import { forwardRef } from 'react';

const VARIANTS = {
  primary:
    'bg-brand-black text-brand-ivory hover:bg-brand-graphite border border-brand-black disabled:opacity-50',
  accent:
    'bg-brand-accent text-brand-white hover:bg-brand-accent-hover border border-brand-accent disabled:opacity-50',
  secondary:
    'bg-brand-white text-brand-black hover:bg-surface-subtle border border-brand-stone disabled:opacity-50',
  ghost:
    'bg-transparent text-brand-graphite hover:bg-surface-subtle border border-transparent disabled:opacity-50',
  danger:
    'bg-transparent text-status-error hover:bg-[#FCECEB] border border-[#E6B8B4] disabled:opacity-50',
};

const SIZES = {
  sm: 'h-9 px-3 text-[13px] gap-1.5',
  md: 'h-10 px-4 text-[14px] gap-2',
  lg: 'h-11 px-5 text-[14px] gap-2',
};

export const Button = forwardRef(function Button(
  { variant = 'secondary', size = 'md', type = 'button', className = '', children, ...props },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      className={`inline-flex items-center justify-center rounded-[6px] font-semibold transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap ${VARIANTS[variant] || VARIANTS.secondary} ${SIZES[size] || SIZES.md} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
});
