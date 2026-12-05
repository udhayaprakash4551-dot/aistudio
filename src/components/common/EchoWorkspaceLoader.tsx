interface EchoWorkspaceLoaderProps {
  message?: string;
  overlay?: boolean;
}

/**
 * Premium dark (#17131F) workspace loading screen featuring:
 * - Echo logo at the top
 * - Three sequential bouncing dots in the centre:
 *   Dot 1: Instagram Purple (#833AB4)
 *   Dot 2: Instagram Pink (#E1306C)
 *   Dot 3: Instagram Orange (#F77737)
 * - "Preparing your workspace..." label below the dots
 */
export function EchoWorkspaceLoader({
  message = 'Preparing your workspace...',
  overlay = false,
}: EchoWorkspaceLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={message}
      className={`${
        overlay ? 'fixed inset-0 z-50' : 'min-h-screen w-full'
      } bg-[#17131F] text-white flex flex-col items-center justify-center p-6 select-none transition-opacity duration-300 ease-in-out`}
    >
      <div className="flex flex-col items-center justify-center gap-7 max-w-xs text-center">
        {/* Echo Logo at the top of the animation */}
        <div className="inline-flex items-center gap-2.5">
          <svg
            width="30"
            height="30"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="w-[30px] h-[30px] shrink-0 drop-shadow-[0_0_12px_rgba(225,48,108,0.35)]"
          >
            <defs>
              <linearGradient
                id="echo-loader-logo-grad"
                x1="0%"
                y1="100%"
                x2="0%"
                y2="0%"
              >
                <stop offset="0%" stopColor="#9CA3AF" />
                <stop offset="40%" stopColor="#E2E8F0" />
                <stop offset="100%" stopColor="#FFFFFF" />
              </linearGradient>
            </defs>
            <path
              d="M10.5 2.25C10.88 7.15 12.85 9.12 17.75 9.5C12.85 9.88 10.88 11.85 10.5 16.75C10.12 11.85 8.15 9.88 3.25 9.5C8.15 9.12 10.12 7.15 10.5 2.25Z"
              fill="url(#echo-loader-logo-grad)"
            />
            <path
              d="M18 13.25C18.22 15.85 19.15 16.78 21.75 17C19.15 17.22 18.22 18.15 18 20.75C17.78 18.15 16.85 17.22 14.25 17C16.85 16.78 17.78 15.85 18 13.25Z"
              fill="url(#echo-loader-logo-grad)"
              fillOpacity="0.82"
            />
          </svg>
          <span className="font-brand text-[28px] font-semibold tracking-[-0.5px] text-white leading-none">
            Echo
          </span>
        </div>

        {/* Three-Colour Bouncing Dots in the centre */}
        <div
          aria-hidden="true"
          className="flex items-center justify-center gap-3.5 h-8"
        >
          {/* Dot 1: Instagram Purple (#833AB4) */}
          <span
            className="echo-bouncing-dot w-3.5 h-3.5 rounded-full shrink-0"
            style={{
              backgroundColor: '#833AB4',
              boxShadow: '0 0 14px rgba(131, 58, 180, 0.72)',
              animationDelay: '0ms',
            }}
          />
          {/* Dot 2: Instagram Pink (#E1306C) */}
          <span
            className="echo-bouncing-dot w-3.5 h-3.5 rounded-full shrink-0"
            style={{
              backgroundColor: '#E1306C',
              boxShadow: '0 0 14px rgba(225, 48, 108, 0.72)',
              animationDelay: '160ms',
            }}
          />
          {/* Dot 3: Instagram Orange (#F77737) */}
          <span
            className="echo-bouncing-dot w-3.5 h-3.5 rounded-full shrink-0"
            style={{
              backgroundColor: '#F77737',
              boxShadow: '0 0 14px rgba(247, 119, 55, 0.72)',
              animationDelay: '320ms',
            }}
          />
        </div>

        {/* Status Text below the dots */}
        <p className="font-display text-sm font-medium tracking-tight text-zinc-300">
          {message}
        </p>
      </div>
    </div>
  );
}
