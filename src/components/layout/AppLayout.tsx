import { useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { ToastContainer } from '@/src/components/common/ToastContainer';
import { CreateWorkspaceModal } from '@/src/components/workspace/CreateWorkspaceModal';
import { Header } from './Header';
import { MobileDrawer } from './MobileDrawer';
import { Sidebar } from './Sidebar';

interface AppLayoutProps {
  children: ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [createWorkspaceOpen, setCreateWorkspaceOpen] = useState(false);
  const isDashboard = location.pathname === '/';

  return (
    <div className="h-screen overflow-hidden flex bg-[var(--color-canvas)] text-[var(--color-ink-primary)]">
      <aside className="hidden lg:block w-64 shrink-0 h-screen overflow-hidden">
        <Sidebar onOpenCreateWorkspace={() => setCreateWorkspaceOpen(true)} />
      </aside>

      <MobileDrawer
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        onOpenCreateWorkspace={() => setCreateWorkspaceOpen(true)}
      />

      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        <Header onOpenMobileMenu={() => setMobileMenuOpen(true)} />
        <main
          className={`flex-1 min-h-0 px-4 sm:px-6 lg:px-8 max-w-[1280px] w-full mx-auto ${
            isDashboard
              ? 'py-5 overflow-hidden flex flex-col'
              : 'py-6 lg:py-8 overflow-y-auto'
          }`}
        >
          {children}
        </main>
      </div>

      <CreateWorkspaceModal
        open={createWorkspaceOpen}
        onClose={() => setCreateWorkspaceOpen(false)}
      />
      <ToastContainer />
    </div>
  );
}
