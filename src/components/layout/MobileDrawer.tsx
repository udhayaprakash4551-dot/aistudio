import { useEffect } from 'react';
import { Sidebar } from './Sidebar';

interface MobileDrawerProps {
  open: boolean;
  onClose: () => void;
  onOpenCreateWorkspace?: () => void;
}

export function MobileDrawer({
  open,
  onClose,
  onOpenCreateWorkspace,
}: MobileDrawerProps) {
  useEffect(() => {
    if (!open) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  return (
    <div
      className={`fixed inset-0 z-50 flex transition-visibility duration-250 ${
        open ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
      role="dialog"
      aria-modal={open ? 'true' : undefined}
      aria-hidden={!open}
      aria-label="Sidebar navigation drawer"
    >
      {/* Transparent dark overlay behind the drawer with outside-click closing */}
      <div
        onClick={onClose}
        aria-hidden="true"
        className={`fixed inset-0 bg-slate-950/45 backdrop-blur-[1px] transition-opacity duration-250 ease-in-out ${
          open ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Left-to-right sliding drawer panel without visible X button */}
      <aside
        className={`relative w-72 sm:w-80 max-w-[85vw] h-full z-10 shadow-2xl transform transition-transform duration-250 ease-in-out will-change-transform ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <Sidebar
          onNavigate={onClose}
          onOpenCreateWorkspace={onOpenCreateWorkspace}
        />
      </aside>
    </div>
  );
}
