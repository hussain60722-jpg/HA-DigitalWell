interface BrandLogoProps {
  compact?: boolean;
  onDark?: boolean;
}

export function BrandLogo({ compact = false, onDark = false }: BrandLogoProps) {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        width="32"
        height="32"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="haBrandGrad" x1="2" y1="2" x2="34" y2="34" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#7C3AED" />
            <stop offset="38%" stopColor="#2563EB" />
            <stop offset="72%" stopColor="#06B6D4" />
            <stop offset="100%" stopColor="#DB2777" />
          </linearGradient>
        </defs>
        <path
          d="M18 2.5L31 7.4V17.4C31 24.9 25.4 30.8 18 33.5C10.6 30.8 5 24.9 5 17.4V7.4L18 2.5Z"
          fill="url(#haBrandGrad)"
        />
        <text
          x="18"
          y="22.5"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="12.5"
          fontWeight="800"
          fontFamily="Plus Jakarta Sans, sans-serif"
          letterSpacing="-0.4"
        >
          HA
        </text>
      </svg>
      {!compact && (
        <span
          className={`font-[var(--font-display)] text-[17px] font-bold tracking-tight ${
            onDark ? 'text-white' : 'text-slate-900 dark:text-white'
          }`}
        >
          <span className="bg-gradient-to-r from-violet-600 via-blue-600 to-cyan-500 bg-clip-text text-transparent">
            HA
          </span>{' '}
          DigitalWell
        </span>
      )}
    </span>
  );
}
