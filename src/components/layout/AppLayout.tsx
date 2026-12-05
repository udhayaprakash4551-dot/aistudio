import { useState, type ReactNode } from 'react';
import { ToastContainer } from '@/src/components/common/ToastContainer';
import { CreateWorkspaceModal } from '@/src/components/workspace/CreateWorkspaceModal';
import { Header } from './Header';
import { MobileDrawer } from './MobileDrawer';
import { Sidebar } from './Sidebar';

interface AppLayoutProps {
  children: ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [createWorkspaceOpen, setCreateWorkspaceOpen] = useState(false);

  return (
    <div className="min-h-screen flex bg-[var(--color-canvas)] text-[var(--color-ink-primary)]">
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        <Sidebar onOpenCreateWorkspace={() => setCreateWorkspaceOpen(true)} />
      </aside>

      <MobileDrawer
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        onOpenCreateWorkspace={() => setCreateWorkspaceOpen(true)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Header onOpenMobileMenu={() => setMobileMenuOpen(true)} />
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 lg:py-8 max-w-[1280px] w-full mx-auto">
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
