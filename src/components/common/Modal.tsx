import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  maxWidthClass?: string;
}

export function Modal({
  open,
  title,
  description,
  onClose,
  children,
  maxWidthClass = 'max-w-lg',
}: ModalProps) {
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

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#4B2E83]/35 dark:bg-[#050716]/75 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className={`w-full ${maxWidthClass} rounded-2xl echo-glass-card overflow-hidden`}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[#9671F6]/30 dark:border-[#923CFF]/25">
          <div className="min-w-0">
            <h2
              id="modal-title"
              className="text-base font-semibold text-[#4B2E83] dark:text-[#F3F4FF]"
            >
              {title}
            </h2>
            {description && (
              <p className="mt-1 text-sm text-[#6E589E] dark:text-[#A5ACCC]">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-lg text-[#6E589E] dark:text-[#A5ACCC] hover:text-[#4B2E83] dark:hover:text-[#F3F4FF] hover:bg-[#9671F6]/15 dark:hover:bg-[#4936D9]/25 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-6 py-5 text-[#2B1752] dark:text-[#F3F4FF]">{children}</div>
      </div>
    </div>
  );
}
