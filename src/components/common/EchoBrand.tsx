import { useId } from 'react';

interface EchoBrandProps {
  variant?: 'hero' | 'standard' | 'textOnly';
  className?: string;
}

/**
 * Echo Dual-Theme Brand Component:
 * - Light Mode: Lavender Palette (#4B2E83 text, #4B2E83 -> #9671F6 sparkle gradient)
 * - Dark Mode: Midnight Aurora (#F3F4FF text, #087CF0 -> #923CFF -> #F5C477 sparkle gradient)
 */
export function EchoBrand({
  variant = 'standard',
  className = '',
}: EchoBrandProps) {
  const rawId = useId();
  const cleanId = rawId.replace(/:/g, '');
  const lightGradientId = `echo-logo-lavender-${cleanId}`;
  const darkGradientId = `echo-logo-midnight-${cleanId}`;

  if (variant === 'textOnly') {
    return (
      <span
        className={`font-brand text-lg font-semibold not-italic normal-case tracking-[-0.5px] text-[#4B2E83] dark:text-[#F3F4FF] select-none whitespace-nowrap leading-none dark:drop-shadow-[0_2px_10px_rgba(146,60,255,0.35)] ${className}`}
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
      {/* Light Mode Lavender Sparkle Emblem (#4B2E83 -> #9671F6) */}
      <svg
        width={iconPixelSize}
        height={iconPixelSize}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className={`${
          isHero ? 'w-[50px] h-[50px]' : 'w-[22px] h-[22px]'
        } shrink-0 dark:hidden transition-transform duration-200 ease-in-out drop-shadow-[0_2px_8px_rgba(150,113,246,0.35)]`}
      >
        <defs>
          <linearGradient id={lightGradientId} x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#4B2E83" />
            <stop offset="55%" stopColor="#724BC8" />
            <stop offset="100%" stopColor="#9671F6" />
          </linearGradient>
        </defs>
        <path
          d="M10.5 2.25C10.88 7.15 12.85 9.12 17.75 9.5C12.85 9.88 10.88 11.85 10.5 16.75C10.12 11.85 8.15 9.88 3.25 9.5C8.15 9.12 10.12 7.15 10.5 2.25Z"
          fill={`url(#${lightGradientId})`}
        />
        <path
          d="M18 13.25C18.22 15.85 19.15 16.78 21.75 17C19.15 17.22 18.22 18.15 18 20.75C17.78 18.15 16.85 17.22 14.25 17C16.85 16.78 17.78 15.85 18 13.25Z"
          fill={`url(#${lightGradientId})`}
        />
      </svg>

      {/* Dark Mode Midnight Aurora Sparkle Emblem (#087CF0 -> #923CFF -> #F5C477) */}
      <svg
        width={iconPixelSize}
        height={iconPixelSize}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className={`${
          isHero ? 'w-[50px] h-[50px]' : 'w-[22px] h-[22px]'
        } shrink-0 hidden dark:block transition-transform duration-200 ease-in-out drop-shadow-[0_0_12px_rgba(146,60,255,0.45)]`}
      >
        <defs>
          <linearGradient id={darkGradientId} x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#087CF0" />
            <stop offset="45%" stopColor="#923CFF" />
            <stop offset="78%" stopColor="#E89BFF" />
            <stop offset="100%" stopColor="#F5C477" />
          </linearGradient>
        </defs>
        <path
          d="M10.5 2.25C10.88 7.15 12.85 9.12 17.75 9.5C12.85 9.88 10.88 11.85 10.5 16.75C10.12 11.85 8.15 9.88 3.25 9.5C8.15 9.12 10.12 7.15 10.5 2.25Z"
          fill={`url(#${darkGradientId})`}
        />
        <path
          d="M18 13.25C18.22 15.85 19.15 16.78 21.75 17C19.15 17.22 18.22 18.15 18 20.75C17.78 18.15 16.85 17.22 14.25 17C16.85 16.78 17.78 15.85 18 13.25Z"
          fill={`url(#${darkGradientId})`}
        />
      </svg>

      <span
        className={`font-brand font-semibold not-italic normal-case tracking-[-0.5px] ${
          isHero ? 'text-[50px]' : 'text-[22px]'
        } leading-none text-[#4B2E83] dark:text-[#F3F4FF] dark:drop-shadow-[0_2px_14px_rgba(146,60,255,0.28)]`}
      >
        Echo
      </span>
    </span>
  );
}
