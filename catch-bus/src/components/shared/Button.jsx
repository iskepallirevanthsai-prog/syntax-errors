import LoadingSpinner from './LoadingSpinner';

const VARIANT_CLASSES = {
  primary:
    'bg-gradient-to-b from-[#3B82F6] to-[#2563EB] text-white hover:from-[#2563EB] hover:to-[#1D4ED8] focus-visible:ring-[#2563EB] shadow-[0_8px_18px_-5px_rgba(37,99,235,0.48),inset_0_1px_0_rgba(255,255,255,0.38)]',
  secondary:
    'bg-white/85 backdrop-blur-md text-[#0F172A] border border-slate-200/90 hover:bg-white focus-visible:ring-slate-400 shadow-[0_6px_14px_-6px_rgba(15,23,42,0.14),inset_0_1px_0_rgba(255,255,255,0.9)]',
  danger:
    'bg-gradient-to-b from-[#EF4444] to-[#DC2626] text-white hover:from-[#DC2626] hover:to-[#B91C1C] focus-visible:ring-[#DC2626] shadow-[0_8px_18px_-5px_rgba(220,38,38,0.42),inset_0_1px_0_rgba(255,255,255,0.32)]',
  success:
    'bg-gradient-to-b from-[#22C55E] to-[#16A34A] text-white hover:from-[#16A34A] hover:to-[#15803D] focus-visible:ring-[#16A34A] shadow-[0_8px_18px_-5px_rgba(22,163,74,0.42),inset_0_1px_0_rgba(255,255,255,0.32)]',
  ghost:
    'bg-transparent text-slate-600 hover:bg-slate-100/80 hover:text-[#0F172A] focus-visible:ring-slate-400',
};

const SIZE_CLASSES = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
  lg: 'h-11 px-5 text-sm gap-2',
};

export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  type = 'button',
  className = '',
  ...props
}) {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      className={`inline-flex items-center justify-center rounded-lg font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-55 ${
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary
      } ${SIZE_CLASSES[size] || SIZE_CLASSES.md} ${className}`}
      {...props}
    >
      {loading && <LoadingSpinner size="sm" className="text-current" />}
      {children}
    </button>
  );
}

