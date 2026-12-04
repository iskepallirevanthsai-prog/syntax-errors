import LoadingSpinner from './LoadingSpinner';

const VARIANT_CLASSES = {
  primary:
    'bg-[#2563EB] text-white hover:bg-blue-700 focus-visible:ring-[#2563EB] shadow-sm',
  secondary:
    'bg-white text-[#0F172A] border border-slate-300 hover:bg-slate-50 focus-visible:ring-slate-400',
  danger:
    'bg-[#DC2626] text-white hover:bg-red-700 focus-visible:ring-[#DC2626] shadow-sm',
  success:
    'bg-[#16A34A] text-white hover:bg-green-700 focus-visible:ring-[#16A34A] shadow-sm',
  ghost:
    'bg-transparent text-slate-600 hover:bg-slate-100 hover:text-[#0F172A] focus-visible:ring-slate-400',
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

