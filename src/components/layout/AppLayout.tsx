import { useEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { ToastContainer } from '@/src/components/common/ToastContainer';
import { CreateWorkspaceModal } from '@/src/components/workspace/CreateWorkspaceModal';
import { Header } from './Header';
import { MobileDrawer } from './MobileDrawer';

interface AppLayoutProps {
  children: ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [createWorkspaceOpen, setCreateWorkspaceOpen] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [location.pathname]);

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden flex flex-col text-[#2B1752] dark:text-[#F3F4FF] transition-colors duration-300 echo-soft-aurora-bg">
      {/* Subtle Ambient Background Ribbons Strictly Behind UI (Light Lavender & Dark Midnight Aurora) */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none fixed inset-0 z-0 overflow-hidden"
      >
        {/* Light Mode Lavender Wave Ribbons (#4B2E83 · #9671F6 · #F5F2FF) */}
        <svg
          className="echo-aurora-ambient dark:hidden absolute -top-10 right-0 w-[620px] sm:w-[820px] lg:w-[980px] h-[380px] sm:h-[460px] opacity-85"
          viewBox="0 0 980 460"
          fill="none"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id="lightLavenderWaveA" x1="10%" y1="0%" x2="95%" y2="85%">
              <stop offset="0%" stopColor="#9671F6" stopOpacity="0.06" />
              <stop offset="48%" stopColor="#9671F6" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#4B2E83" stopOpacity="0.18" />
            </linearGradient>
            <linearGradient id="lightLavenderWaveB" x1="20%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#F5F2FF" stopOpacity="0.08" />
              <stop offset="55%" stopColor="#9671F6" stopOpacity="0.20" />
              <stop offset="100%" stopColor="#4B2E83" stopOpacity="0.14" />
            </linearGradient>
            <linearGradient id="lightLavenderRim" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#9671F6" stopOpacity="0" />
              <stop offset="50%" stopColor="#9671F6" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#4B2E83" stopOpacity="0.35" />
            </linearGradient>
          </defs>
          <path
            d="M220,0 C390,24 480,130 660,142 C795,152 885,94 980,122 L980,0 Z"
            fill="url(#lightLavenderWaveA)"
          />
          <path
            d="M360,0 C510,48 605,184 770,202 C870,212 925,168 980,188 L980,0 Z"
            fill="url(#lightLavenderWaveB)"
          />
          <path
            d="M450,0 C595,72 685,230 835,252 C905,262 945,240 980,248"
            stroke="url(#lightLavenderRim)"
            strokeWidth="1.5"
            fill="none"
          />
        </svg>

        {/* Dark Mode Midnight Aurora Wave Ribbons */}
        <svg
          className="echo-aurora-ambient hidden dark:block absolute -top-10 right-0 w-[620px] sm:w-[820px] lg:w-[980px] h-[380px] sm:h-[460px] opacity-55"
          viewBox="0 0 980 460"
          fill="none"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id="midnightAuroraWaveA" x1="10%" y1="0%" x2="95%" y2="85%">
              <stop offset="0%" stopColor="#087CF0" stopOpacity="0.04" />
              <stop offset="48%" stopColor="#4936D9" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#923CFF" stopOpacity="0.16" />
            </linearGradient>
            <linearGradient id="midnightAuroraWaveB" x1="20%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#00C99A" stopOpacity="0.03" />
              <stop offset="55%" stopColor="#087CF0" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#4936D9" stopOpacity="0.14" />
            </linearGradient>
            <linearGradient id="midnightAuroraRim" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#087CF0" stopOpacity="0" />
              <stop offset="50%" stopColor="#923CFF" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#F5C477" stopOpacity="0.25" />
            </linearGradient>
          </defs>
          <path
            d="M220,0 C390,24 480,130 660,142 C795,152 885,94 980,122 L980,0 Z"
            fill="url(#midnightAuroraWaveA)"
          />
          <path
            d="M360,0 C510,48 605,184 770,202 C870,212 925,168 980,188 L980,0 Z"
            fill="url(#midnightAuroraWaveB)"
          />
          <path
            d="M450,0 C595,72 685,230 835,252 C905,262 945,240 980,248"
            stroke="url(#midnightAuroraRim)"
            strokeWidth="1.5"
            fill="none"
          />
        </svg>

        {/* Lower subtle horizon glow (Light Lavender & Dark Midnight Aurora) */}
        <svg
          className="dark:hidden absolute bottom-0 left-0 w-full h-[240px] sm:h-[280px] opacity-65"
          viewBox="0 0 1440 280"
          fill="none"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id="lightLavenderHorizon" x1="0%" y1="30%" x2="100%" y2="90%">
              <stop offset="0%" stopColor="#9671F6" stopOpacity="0.20" />
              <stop offset="50%" stopColor="#4B2E83" stopOpacity="0.10" />
              <stop offset="100%" stopColor="#9671F6" stopOpacity="0.18" />
            </linearGradient>
          </defs>
          <path
            d="M0,180 C280,132 540,232 860,204 C1130,178 1295,120 1440,146 L1440,280 L0,280 Z"
            fill="url(#lightLavenderHorizon)"
          />
        </svg>

        <svg
          className="hidden dark:block absolute bottom-0 left-0 w-full h-[240px] sm:h-[280px] opacity-45"
          viewBox="0 0 1440 280"
          fill="none"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id="midnightAuroraHorizon" x1="0%" y1="30%" x2="100%" y2="90%">
              <stop offset="0%" stopColor="#4936D9" stopOpacity="0.18" />
              <stop offset="50%" stopColor="#087CF0" stopOpacity="0.10" />
              <stop offset="100%" stopColor="#00C99A" stopOpacity="0.14" />
            </linearGradient>
          </defs>
          <path
            d="M0,180 C280,132 540,232 860,204 C1130,178 1295,120 1440,146 L1440,280 L0,280 Z"
            fill="url(#midnightAuroraHorizon)"
          />
        </svg>
      </div>

      <MobileDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onOpenCreateWorkspace={() => setCreateWorkspaceOpen(true)}
      />

      <Header onOpenMobileMenu={() => setDrawerOpen((prev) => !prev)} />

      <main className="relative z-10 flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
        <div key={location.pathname} className="echo-page-transition w-full">
          {children}
        </div>
      </main>

      <CreateWorkspaceModal
        open={createWorkspaceOpen}
        onClose={() => setCreateWorkspaceOpen(false)}
      />
      <ToastContainer />
    </div>
  );
}
