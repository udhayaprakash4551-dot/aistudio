import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Bell, Menu, Moon, Search, Sun } from 'lucide-react';
import { EchoBrand } from '@/src/components/common/EchoBrand';
import { useAppContext } from '@/src/contexts/AppContext';

interface HeaderProps {
  onOpenMobileMenu: () => void;
}

export function Header({ onOpenMobileMenu }: HeaderProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, updatePreferences } = useAppContext();
  const [quickSearch, setQuickSearch] = useState('');
  const isHomepage = location.pathname === '/';

  const handleQuickSearchSubmit = (event: FormEvent) => {
    event.preventDefault();
    navigate('/documents');
  };

  const isDarkActive =
    user.preferences.theme === 'dark' ||
    (user.preferences.theme === 'system' &&
      typeof document !== 'undefined' &&
      document.documentElement.classList.contains('dark'));

  const handleToggleTheme = () => {
    updatePreferences({ theme: isDarkActive ? 'light' : 'dark' });
  };

  const userInitial = (
    user.displayName?.trim()?.[0] ||
    user.email?.trim()?.[0] ||
    'E'
  ).toUpperCase();

  return (
    <header
      className={`relative z-20 ${
        isHomepage ? 'min-h-[84px] py-2.5' : 'h-16'
      } bg-[#F5F2FF]/88 dark:bg-[#0B1030]/75 backdrop-blur-xl border-b border-[#9671F6]/35 dark:border-[#923CFF]/25 shadow-[0_8px_28px_-10px_rgba(75,46,131,0.14),inset_0_-1px_0_rgba(150,113,246,0.22)] dark:shadow-[0_8px_32px_-8px_rgba(5,7,22,0.85),inset_0_-1px_0_rgba(146,60,255,0.18)] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 shrink-0 transition-all duration-200 ease-in-out`}
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Toggle navigation menu"
          title="Toggle navigation menu"
          className="p-2.5 -ml-2 rounded-xl text-[#4B2E83] dark:text-[#A5ACCC] hover:text-[#4B2E83] dark:hover:text-[#F3F4FF] hover:bg-[#9671F6]/18 dark:hover:bg-[#4936D9]/25 border border-transparent hover:border-[#9671F6]/40 dark:hover:border-[#923CFF]/30 transition-all duration-200 ease-in-out cursor-pointer shrink-0"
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

      {/* Top Navigation Premium Search, Theme Switch & Controls */}
      <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
        <form
          onSubmit={handleQuickSearchSubmit}
          className="hidden md:flex items-center relative w-64 lg:w-72"
        >
          <Search
            className="w-3.5 h-3.5 text-[#6E589E] dark:text-[#A5ACCC] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={quickSearch}
            onChange={(e) => setQuickSearch(e.target.value)}
            placeholder="Search workspace intelligence..."
            aria-label="Search workspace intelligence"
            className="w-full h-9 pl-9 pr-3.5 rounded-xl border border-[#9671F6]/40 dark:border-[#923CFF]/28 bg-white/90 dark:bg-[#050716]/70 text-xs text-[#4B2E83] dark:text-[#F3F4FF] placeholder:text-[#765CA8] dark:placeholder:text-[#A5ACCC] focus:border-[#4B2E83] dark:focus:border-[#087CF0] transition-all duration-200"
          />
        </form>

        <button
          type="button"
          onClick={handleToggleTheme}
          aria-label={isDarkActive ? 'Switch to light mode' : 'Switch to dark mode'}
          title={isDarkActive ? 'Switch to Lavender Light Mode' : 'Switch to Midnight Aurora Dark Mode'}
          className="relative inline-flex items-center justify-center w-9 h-9 rounded-xl border border-[#9671F6]/40 dark:border-[#923CFF]/30 bg-white/90 dark:bg-[#0B1030]/80 text-[#4B2E83] dark:text-[#F3F4FF] hover:border-[#4B2E83] dark:hover:border-[#F5C477]/60 hover:bg-[#F5F2FF] dark:hover:bg-[#4936D9]/25 shadow-[0_4px_14px_-4px_rgba(75,46,131,0.16)] dark:shadow-[0_4px_16px_-4px_rgba(5,7,22,0.7),inset_0_1px_0_rgba(255,255,255,0.12)] transition-all duration-200 ease-in-out shrink-0 cursor-pointer"
        >
          {isDarkActive ? (
            <Sun className="w-4 h-4 text-[#F5C477]" strokeWidth={1.85} />
          ) : (
            <Moon className="w-4 h-4 text-[#4B2E83]" strokeWidth={1.85} />
          )}
        </button>

        <button
          type="button"
          aria-label="Notifications"
          title="Notifications"
          className="relative inline-flex items-center justify-center w-9 h-9 rounded-xl border border-[#9671F6]/40 dark:border-[#923CFF]/30 bg-white/90 dark:bg-[#0B1030]/80 text-[#4B2E83] dark:text-[#F3F4FF] hover:border-[#4B2E83] dark:hover:border-[#F5C477]/60 hover:bg-[#F5F2FF] dark:hover:bg-[#4936D9]/25 shadow-[0_4px_14px_-4px_rgba(75,46,131,0.16)] dark:shadow-[0_4px_16px_-4px_rgba(5,7,22,0.7),inset_0_1px_0_rgba(255,255,255,0.12)] transition-all duration-200 ease-in-out shrink-0 cursor-pointer"
        >
          <Bell className="w-4 h-4 text-[#4B2E83] dark:text-[#F3F4FF]" strokeWidth={1.75} />
          <span
            aria-hidden="true"
            className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-[#9671F6] dark:bg-[#F5C477] shadow-[0_0_8px_#9671F6] dark:shadow-[0_0_8px_#F5C477]"
          />
        </button>

        <Link
          to="/settings"
          title={user.email || user.displayName || 'Account settings'}
          aria-label="Account settings"
          className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-[#9671F6]/50 dark:border-[#923CFF]/35 bg-gradient-to-br from-[#4B2E83] to-[#9671F6] dark:from-[#4936D9]/70 dark:via-[#923CFF]/60 dark:to-[#087CF0]/60 text-xs font-semibold text-white dark:text-[#F3F4FF] shadow-[0_4px_16px_-4px_rgba(75,46,131,0.38)] dark:shadow-[0_4px_16px_-4px_rgba(146,60,255,0.45),inset_0_1px_0_rgba(255,255,255,0.22)] hover:brightness-110 transition-all duration-200 shrink-0"
        >
          {userInitial}
        </Link>
      </div>
    </header>
  );
}
