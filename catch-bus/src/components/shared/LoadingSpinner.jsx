const SIZES = {
  sm: 'h-4 w-4 border-2',
  md: 'h-6 w-6 border-2',
  lg: 'h-10 w-10 border-[3px]',
};

export default function LoadingSpinner({
  size = 'md',
  label = '',
  fullScreen = false,
  className = '',
}) {
  const spinner = (
    <div className={`inline-flex flex-col items-center justify-center gap-3 ${className}`}>
      <span
        role="status"
        aria-label={label || 'Loading'}
        className={`inline-block animate-spin rounded-full border-current border-r-transparent ${
          SIZES[size] || SIZES.md
        }`}
      />
      {label && <p className="text-sm font-medium text-slate-600">{label}</p>}
    </div>
  );

  if (fullScreen) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-[#F8FAFC] text-[#2563EB]">
        {spinner}
      </div>
    );
  }

  return spinner;
}

