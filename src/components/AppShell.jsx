import React from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  Activity,
  BookOpen,
  Compass,
  GitCompare,
  Home,
  Moon,
  ScanBarcode,
  ShieldAlert,
  Sparkles,
  Sun,
  User,
  WifiOff,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BrandWordmark } from './AaharNetraLogo';
import LanguageToggle from './LanguageToggle';

export function AppShell({ children }) {
  const { theme, setTheme, user, isOnline, compareBasket, t } = useApp();
  const location = useLocation();
  const isLanding = location.pathname === '/';

  const cycleTheme = () => {
    if (theme === 'system') setTheme('dark');
    else if (theme === 'dark') setTheme('light');
    else setTheme('system');
  };

  const desktopLinks = [
    { to: '/dashboard', label: t('navHome'), icon: Home },
    { to: '/knowledge', label: t('navExplore'), icon: BookOpen },
    { to: '/scan', label: t('navScan'), icon: ScanBarcode },
    { to: '/compare', label: `${t('navCompare')}${compareBasket.length ? ` (${compareBasket.length})` : ''}`, icon: GitCompare },
    { to: '/netra-ai', label: t('navNetraAI'), icon: Sparkles },
    { to: '/tracker', label: t('navTracker'), icon: Activity },
    { to: '/awareness', label: t('navAwareness'), icon: Compass },
  ];

  if (user && (user.role === 'admin' || user.role === 'moderator')) {
    desktopLinks.push({ to: '/admin', label: t('navAdmin'), icon: ShieldAlert });
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F5ED] dark:bg-[#0B1613] text-[#0B1613] dark:text-[#F8F5ED]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-[#064E3B] focus:text-white focus:px-4 focus:py-2 focus:rounded-lg"
      >
        Skip to main content
      </a>

      {!isOnline && (
        <div
          role="status"
          className="bg-amber-600 text-white text-xs font-semibold px-4 py-2 text-center flex items-center justify-center gap-2"
        >
          <WifiOff className="w-4 h-4" />
          <span>{t('offlineBanner')}</span>
        </div>
      )}

      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-black/10 dark:border-white/10 bg-[#F8F5ED]/90 dark:bg-[#0B1613]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link to={isLanding ? '/' : '/dashboard'} className="shrink-0">
            <BrandWordmark showTagline={false} />
          </Link>

          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1">
            {desktopLinks.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                    isActive
                      ? 'bg-[#064E3B] text-[#F8F5ED] dark:bg-[#34D399] dark:text-[#0B1613]'
                      : 'text-[#3F4E48] dark:text-[#B7C7C0] hover:bg-black/5 dark:hover:bg-white/10'
                  }`
                }
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <div>
              <LanguageToggle compact />
            </div>
            <button
              onClick={cycleTheme}
              aria-label={`Theme mode: ${theme}. Click to switch.`}
              title={`Theme: ${theme}`}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full card-surface hover:opacity-85 transition"
            >
              {theme === 'dark' ? (
                <Moon className="w-4 h-4 text-[#D4AF77]" />
              ) : (
                <Sun className="w-4 h-4 text-[#E88B2E]" />
              )}
            </button>

            <Link
              to={user ? '/profile' : '/auth'}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-full text-xs font-bold bg-[#064E3B] text-[#F8F5ED] dark:bg-[#34D399] dark:text-[#0B1613] hover:opacity-90 transition shadow-sm"
            >
              <User className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{user ? user.full_name.split(' ')[0] : t('login')}</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="main-content" className="flex-1 pb-24 lg:pb-10">
        {children}
      </main>

      {/* Footer (desktop & non-intrusive) */}
      <footer className="border-t border-black/10 dark:border-white/10 py-8 px-4 sm:px-6 text-xs text-[#3F4E48] dark:text-[#B7C7C0] mb-16 lg:mb-0">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-center sm:text-left space-y-1">
            <p className="font-bold text-[#0B1613] dark:text-[#F8F5ED]">
              Aahar_Netra — {t('tagline')} ({t('poweredBy')})
            </p>
            <p>{t('disclaimer')}</p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4 font-semibold">
            <Link to="/about" className="hover:underline">About Trinetra Tandav</Link>
            <Link to="/privacy" className="hover:underline">Privacy</Link>
            <Link to="/terms" className="hover:underline">Terms</Link>
            <a
              href="https://www.instagram.com/trinetra_tandav/"
              target="_blank"
              rel="noreferrer"
              className="text-[#064E3B] dark:text-[#34D399] hover:underline"
            >
              @trinetra_tandav
            </a>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation: Home | Explore | Scan (Central Prominent) | Netra AI | Profile */}
      <nav
        aria-label="Mobile bottom navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-black/10 dark:border-white/10 bg-[#F8F5ED]/95 dark:bg-[#0B1613]/95 backdrop-blur-md px-2 pt-1.5 pb-safe shadow-[0_-8px_24px_-8px_rgba(0,0,0,0.18)]"
      >
        <div className="max-w-md mx-auto grid grid-cols-5 items-end text-[11px] font-semibold">
          <NavLink
            to="/dashboard"
            className={({ isActive }) =>
              `min-h-[44px] flex flex-col items-center justify-center gap-0.5 py-1 ${
                isActive ? 'text-[#064E3B] dark:text-[#34D399]' : 'text-[#3F4E48] dark:text-[#B7C7C0]'
              }`
            }
          >
            <Home className="w-5 h-5" />
            <span>{t('navHome')}</span>
          </NavLink>

          <NavLink
            to="/knowledge"
            className={({ isActive }) =>
              `min-h-[44px] flex flex-col items-center justify-center gap-0.5 py-1 ${
                isActive ? 'text-[#064E3B] dark:text-[#34D399]' : 'text-[#3F4E48] dark:text-[#B7C7C0]'
              }`
            }
          >
            <BookOpen className="w-5 h-5" />
            <span>{t('navExplore')}</span>
          </NavLink>

          <NavLink
            to="/scan"
            className="flex flex-col items-center -mt-6 active:scale-95 transition-transform"
            aria-label={t('navScan')}
          >
            <span className="w-14 h-14 rounded-2xl rotate-3 bg-gradient-to-br from-[#064E3B] to-[#0B1613] dark:from-[#34D399] dark:to-[#10B981] text-[#F8F5ED] dark:text-[#0B1613] shadow-[0_10px_24px_-6px_rgba(6,78,59,0.65)] flex items-center justify-center ring-4 ring-[#F8F5ED] dark:ring-[#0B1613]">
              <ScanBarcode className="w-6 h-6 -rotate-3" />
            </span>
            <span className="mt-1 font-extrabold text-[#064E3B] dark:text-[#34D399]">{t('navScan')}</span>
          </NavLink>

          <NavLink
            to="/netra-ai"
            className={({ isActive }) =>
              `min-h-[44px] flex flex-col items-center justify-center gap-0.5 py-1 ${
                isActive ? 'text-[#064E3B] dark:text-[#34D399]' : 'text-[#3F4E48] dark:text-[#B7C7C0]'
              }`
            }
          >
            <Sparkles className="w-5 h-5" />
            <span>{t('navNetraAI')}</span>
          </NavLink>

          <NavLink
            to={user ? '/profile' : '/auth'}
            className={({ isActive }) =>
              `min-h-[44px] flex flex-col items-center justify-center gap-0.5 py-1 ${
                isActive ? 'text-[#064E3B] dark:text-[#34D399]' : 'text-[#3F4E48] dark:text-[#B7C7C0]'
              }`
            }
          >
            <User className="w-5 h-5" />
            <span>{t('navProfile')}</span>
          </NavLink>
        </div>
      </nav>
    </div>
  );
}
