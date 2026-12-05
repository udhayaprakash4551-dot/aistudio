import { Link, useLocation } from 'react-router-dom';
import { Bell, Menu } from 'lucide-react';
import { EchoBrand } from '@/src/components/common/EchoBrand';

interface HeaderProps {
  onOpenMobileMenu: () => void;
}

export function Header({ onOpenMobileMenu }: HeaderProps) {
  const location = useLocation();
  const isHomepage = location.pathname === '/';

  return (
    <header
      className={`${
        isHomepage
          ? 'min-h-[82px] py-2.5 bg-white/75 dark:bg-slate-900/90 backdrop-blur-md border-b border-purple-200/50 dark:border-slate-800 shadow-[0_2px_16px_-6px_rgba(124,92,224,0.07)]'
          : 'h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-b border-slate-200/80 dark:border-slate-800'
      } px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 shrink-0 transition-all duration-200 ease-in-out`}
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Toggle navigation menu"
          title="Toggle navigation menu"
          className="p-2.5 -ml-2 rounded-lg text-slate-700 hover:text-slate-950 hover:bg-purple-50/70 dark:text-slate-300 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-all duration-200 ease-in-out cursor-pointer shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>

        <Link
          to="/"
          aria-label="Echo home"
          className="inline-flex items-center shrink-0 transition-opacity duration-200 hover:opacity-90"
        >
          <EchoBrand variant={isHomepage ? 'hero' : 'standard'} />
        </Link>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          aria-label="Notifications"
          title="Notifications"
          className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-purple-200/60 dark:border-slate-800 bg-white/85 dark:bg-slate-800/60 text-slate-700 hover:text-slate-950 hover:bg-purple-50/60 dark:text-slate-300 dark:hover:text-slate-100 dark:hover:bg-slate-800 shadow-2xs transition-all duration-200 ease-in-out shrink-0 cursor-pointer"
        >
          <Bell className="w-4 h-4" strokeWidth={1.75} />
        </button>
      </div>
    </header>
  );
}
