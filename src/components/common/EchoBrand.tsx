import { useId } from 'react';

interface EchoBrandProps {
  variant?: 'hero' | 'standard' | 'textOnly';
  className?: string;
}

/**
 * Echo brand component:
 * - Uses Space Grotesk Semi-Bold (600), normal style (not italic), normal case ("Echo"),
 *   letter-spacing -0.5px, and near-black #111111 color.
 * - Header ('hero') size is 50px.
 * - Logo features a partial rising gray gradient at the bottom only, transitioning into #111111.
 */
export function EchoBrand({
  variant = 'standard',
  className = '',
}: EchoBrandProps) {
  const rawId = useId();
  const gradientId = `echo-logo-rising-gray-${rawId.replace(/:/g, '')}`;

  if (variant === 'textOnly') {
    return (
      <span
        className={`font-brand text-lg font-semibold not-italic normal-case tracking-[-0.5px] text-[#111111] dark:text-slate-100 select-none whitespace-nowrap leading-none ${className}`}
      >
        Echo
      </span>
    );
  }

  const isHero = variant === 'hero';
  const iconPixelSize = isHero ? 50 : 22;

  return (
    <span
      className={`inline-flex items-center ${
        isHero ? 'gap-3' : 'gap-2'
      } select-none whitespace-nowrap leading-none ${className}`}
    >
      <svg
        width={iconPixelSize}
        height={iconPixelSize}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className={`${
          isHero ? 'w-[50px] h-[50px]' : 'w-[22px] h-[22px]'
        } shrink-0 transition-transform duration-200 ease-in-out`}
      >
        <defs>
          {/* Rising gray at the bottom only, transitioning to near-black #111111 above the lower portion */}
          <linearGradient id={gradientId} x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="#9ca3af" />
            <stop offset="26%" stopColor="#525866" />
            <stop offset="48%" stopColor="#111111" />
            <stop offset="100%" stopColor="#111111" />
          </linearGradient>
        </defs>
        {/* Primary curved four-point sparkle */}
        <path
          d="M10.5 2.25C10.88 7.15 12.85 9.12 17.75 9.5C12.85 9.88 10.88 11.85 10.5 16.75C10.12 11.85 8.15 9.88 3.25 9.5C8.15 9.12 10.12 7.15 10.5 2.25Z"
          fill={`url(#${gradientId})`}
        />
        {/* Secondary companion four-point sparkle */}
        <path
          d="M18 13.25C18.22 15.85 19.15 16.78 21.75 17C19.15 17.22 18.22 18.15 18 20.75C17.78 18.15 16.85 17.22 14.25 17C16.85 16.78 17.78 15.85 18 13.25Z"
          fill={`url(#${gradientId})`}
        />
      </svg>
      <span
        className={`font-brand font-semibold not-italic normal-case tracking-[-0.5px] ${
          isHero ? 'text-[50px]' : 'text-[22px]'
        } leading-none text-[#111111] dark:text-slate-100 drop-shadow-[0_1px_1.5px_rgba(17,17,17,0.08)]`}
      >
        Echo
      </span>
    </span>
  );
}
