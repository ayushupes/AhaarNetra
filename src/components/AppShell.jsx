import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  Activity,
  Dumbbell,
  GitCompare,
  HelpCircle,
  Home,
  Languages,
  ScanBarcode,
  ShieldAlert,
  User,
  WifiOff,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BrandWordmark } from './AaharNetraLogo';

function getInitials(fullName) {
  if (!fullName) return '';
  const parts = String(fullName).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AppShell({ children }) {
  const { lang, setLang, textSize, setTextSize, user, isOnline, compareBasket, t } = useApp();

  const isBiggerText = textSize !== 'normal';
  const toggleBiggerText = () => {
    setTextSize(isBiggerText ? 'normal' : 'large');
  };

  const toggleLanguage = () => {
    setLang(lang === 'hi' ? 'en' : 'hi');
  };

  const desktopLinks = [
    { to: '/', label: t('navHome'), icon: Home, end: true },
    { to: '/scan', label: t('navScan'), icon: ScanBarcode },
    {
      to: '/compare',
      label: `${t('navCompare')}${compareBasket.length ? ` (${compareBasket.length})` : ''}`,
      icon: GitCompare,
    },
    { to: '/tracker', label: t('navTracker'), icon: Activity },
    { to: '/awareness', label: t('navAwareness'), icon: HelpCircle },
  ];

  if (user && (user.role === 'admin' || user.role === 'moderator')) {
    desktopLinks.push({ to: '/admin', label: t('navAdmin'), icon: ShieldAlert });
  }

  const userInitials = getInitials(user?.full_name);

  return (
    <div className="min-h-screen flex flex-col bg-[#0D0D10] text-[#F3F3F5]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-[#E11D2E] focus:text-white focus:px-4 focus:py-2 focus:rounded-lg"
      >
        Skip to main content
      </a>

      {!isOnline && (
        <div
          role="status"
          className="bg-[#2A1216] border-b border-[#E11D2E]/50 text-[#F3F3F5] text-sm font-semibold px-4 py-2 text-center flex items-center justify-center gap-2"
        >
          <WifiOff className="w-4 h-4 text-[#FF5A64]" aria-hidden="true" />
          <span>{t('offlineBanner')}</span>
        </div>
      )}

      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-[#2C2C34] bg-[#0D0D10]/95 backdrop-blur-md">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 min-h-[72px] flex items-center justify-between gap-3">
          <Link to="/" className="shrink-0" aria-label="Aahar Netra home">
            <BrandWordmark />
          </Link>

          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1.5">
            {desktopLinks.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `min-h-[48px] inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[16px] font-semibold transition-colors duration-150 ${
                    isActive
                      ? 'bg-[#1F1F26] text-[#F3F3F5] border border-[#2C2C34]'
                      : 'text-[#B4B6C0] hover:text-[#F3F3F5] hover:bg-[#17171C]'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>

          {/* Header Accessibility & Auth Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleBiggerText}
              aria-pressed={isBiggerText}
              aria-label="Aa Bigger text"
              className={`min-h-[48px] min-w-[48px] inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 rounded-xl border text-[15px] font-bold transition-colors duration-150 ${
                isBiggerText
                  ? 'bg-[#2A1216] border-[#E11D2E] text-[#F3F3F5]'
                  : 'bg-[#17171C] border-[#2C2C34] text-[#F3F3F5] hover:bg-[#1F1F26]'
              }`}
            >
              <span>Aa</span>
              <span className="hidden sm:inline">{t('biggerText')}</span>
            </button>

            <button
              type="button"
              onClick={toggleLanguage}
              aria-label="Switch language between English and Hindi"
              className="min-h-[48px] min-w-[48px] inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 rounded-xl bg-[#17171C] border border-[#2C2C34] text-[#F3F3F5] hover:bg-[#1F1F26] text-[15px] font-bold transition-colors duration-150"
            >
              <Languages className="w-4 h-4 text-[#C9CCD3] shrink-0 sm:hidden" aria-hidden="true" />
              <span className="sm:hidden">{lang === 'hi' ? 'EN' : 'हिं'}</span>
              <span className="hidden sm:inline">
                {lang === 'hi' ? 'हिंदी / English' : 'English / हिंदी'}
              </span>
            </button>

            <Link
              to={user ? '/profile' : '/auth'}
              className="hidden lg:inline-flex min-h-[48px] items-center gap-2 px-4 py-2 rounded-xl bg-[#17171C] border border-[#2C2C34] hover:border-[#E11D2E] text-[15px] font-bold text-[#F3F3F5] transition-colors duration-150"
            >
              {user && userInitials ? (
                <>
                  <span className="w-7 h-7 rounded-full bg-[#2A1216] border border-[#E11D2E] text-[#F3F3F5] text-xs font-extrabold inline-flex items-center justify-center">
                    {userInitials}
                  </span>
                  <span>{t('navProfile')}</span>
                </>
              ) : (
                <>
                  <User className="w-4 h-4 text-[#FF5A64]" aria-hidden="true" />
                  <span>{t('navProfile')}</span>
                </>
              )}
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="main-content" className="flex-1 pb-24 lg:pb-10">
        {children}
      </main>

      {/* Tandav Footer */}
      <footer className="max-w-[1240px] w-full mx-auto px-4 sm:px-6 pt-6 pb-8 text-[15px] text-[#B4B6C0] mb-20 lg:mb-0">
        {/* Red fading divider + small silver dumbbell */}
        <div className="flex items-center gap-4 mb-6" aria-hidden="true">
          <div className="h-[1px] flex-1 bg-gradient-to-r from-transparent to-[#E11D2E]" />
          <Dumbbell className="w-5 h-5 text-[#C9CCD3] shrink-0" />
          <div className="h-[1px] flex-1 bg-gradient-to-l from-transparent to-[#E11D2E]" />
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
          <div className="space-y-1">
            <p className="text-[#CFD0D7] font-medium">
              आहार नेत्र — {t('tagline')}
            </p>
            <p className="text-[13px] text-[#8E909B]">{t('disclaimer')}</p>
          </div>

          <div className="flex flex-col sm:items-end gap-2">
            <p className="font-semibold text-[#CFD0D7]">
              Aahar Netra × Trinetra_Tandav ·{' '}
              <span className="text-[#E8B04B]">हर हर महादेव</span>
            </p>
            <div className="flex flex-wrap items-center justify-center sm:justify-end gap-4 text-[14px] font-semibold">
              <Link to="/about" className="hover:text-[#F3F3F5] py-1">About</Link>
              <Link to="/knowledge" className="hover:text-[#F3F3F5] py-1">Ingredients</Link>
              <Link to="/netra-ai" className="hover:text-[#F3F3F5] py-1">Netra AI</Link>
              <Link to="/privacy" className="hover:text-[#F3F3F5] py-1">Privacy</Link>
              <Link to="/terms" className="hover:text-[#F3F3F5] py-1">Terms</Link>
            </div>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Tab Bar: Home | Compare | Raised Red Scan | My Day | Help */}
      <nav
        aria-label="Mobile bottom navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[#2C2C34] bg-[#131317] px-2 pt-1.5 pb-safe"
      >
        <div className="max-w-md mx-auto grid grid-cols-5 items-end text-[12px] font-semibold">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `min-h-[52px] flex flex-col items-center justify-center gap-0.5 py-1 transition-colors ${
                isActive ? 'text-[#FF5A64]' : 'text-[#B4B6C0]'
              }`
            }
          >
            <Home className="w-5 h-5" aria-hidden="true" />
            <span>{t('navHome')}</span>
          </NavLink>

          <NavLink
            to="/compare"
            className={({ isActive }) =>
              `min-h-[52px] flex flex-col items-center justify-center gap-0.5 py-1 transition-colors ${
                isActive ? 'text-[#FF5A64]' : 'text-[#B4B6C0]'
              }`
            }
          >
            <GitCompare className="w-5 h-5" aria-hidden="true" />
            <span>{t('navCompare')}</span>
          </NavLink>

          <NavLink
            to="/scan"
            className="flex flex-col items-center justify-center -mt-6 pb-1 active:scale-95 transition-transform"
          >
            <span className="w-14 h-14 rounded-full bg-[#E11D2E] text-white flex items-center justify-center ring-4 ring-[#131317] border border-[#FF5A64]/40">
              <ScanBarcode className="w-6 h-6" aria-hidden="true" />
            </span>
            <span className="mt-1 font-bold text-[#F3F3F5]">{t('navScan')}</span>
          </NavLink>

          <NavLink
            to="/tracker"
            className={({ isActive }) =>
              `min-h-[52px] flex flex-col items-center justify-center gap-0.5 py-1 transition-colors ${
                isActive ? 'text-[#FF5A64]' : 'text-[#B4B6C0]'
              }`
            }
          >
            <Activity className="w-5 h-5" aria-hidden="true" />
            <span>{t('navTracker')}</span>
          </NavLink>

          <NavLink
            to="/awareness"
            className={({ isActive }) =>
              `min-h-[52px] flex flex-col items-center justify-center gap-0.5 py-1 transition-colors ${
                isActive ? 'text-[#FF5A64]' : 'text-[#B4B6C0]'
              }`
            }
          >
            <HelpCircle className="w-5 h-5" aria-hidden="true" />
            <span>{t('navAwareness')}</span>
          </NavLink>
        </div>
      </nav>
    </div>
  );
}
