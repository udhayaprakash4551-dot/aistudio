import { useState, type ReactNode } from 'react';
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
  const isHomepage = location.pathname === '/';
  const isAuroraThemePage =
    isHomepage || location.pathname.startsWith('/knowledge');

  return (
    <div
      className={`min-h-screen w-full overflow-x-hidden flex flex-col text-[var(--color-ink-primary)] transition-colors duration-300 ${
        isAuroraThemePage ? 'echo-soft-aurora-bg' : 'bg-[var(--color-canvas)]'
      }`}
    >
      <MobileDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onOpenCreateWorkspace={() => setCreateWorkspaceOpen(true)}
      />

      <Header onOpenMobileMenu={() => setDrawerOpen((prev) => !prev)} />

      <main className="relative flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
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
