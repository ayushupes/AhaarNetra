import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { AppShell } from './components/AppShell';
import { AaharNetraLogo, PoweredByBadge } from './components/AaharNetraLogo';

const Home = lazy(() => import('./pages/Home'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Scan = lazy(() => import('./pages/Scan'));
const ScanLabel = lazy(() => import('./pages/ScanLabel'));
const ProductResult = lazy(() => import('./pages/ProductResult'));
const Knowledge = lazy(() => import('./pages/Knowledge'));
const Compare = lazy(() => import('./pages/Compare'));
const CalculatorPage = lazy(() => import('./pages/Calculator'));
const Alternatives = lazy(() => import('./pages/Alternatives'));
const NetraAI = lazy(() => import('./pages/NetraAI'));
const History = lazy(() => import('./pages/History'));
const Favorites = lazy(() => import('./pages/Favorites'));
const Tracker = lazy(() => import('./pages/Tracker'));
const Awareness = lazy(() => import('./pages/Awareness'));
const Auth = lazy(() => import('./pages/Auth'));
const Onboarding = lazy(() => import('./pages/Onboarding'));
const Profile = lazy(() => import('./pages/Profile'));
const Settings = lazy(() => import('./pages/Settings'));
const About = lazy(() => import('./pages/About'));
const Admin = lazy(() => import('./pages/Admin'));
const HealthHelp = lazy(() => import('./pages/HealthHelp'));
const PrivacyPolicy = lazy(() => import('./pages/Legal').then((m) => ({ default: m.PrivacyPolicy })));
const TermsDisclaimers = lazy(() => import('./pages/Legal').then((m) => ({ default: m.TermsDisclaimers })));

function RouteFallback() {
  return (
    <div className="min-h-[65vh] flex flex-col items-center justify-center gap-4 px-4">
      <AaharNetraLogo className="w-16 h-16 animate-pulse" />
      <p className="font-display uppercase tracking-wide text-2xl text-[#F3F3F5]">
        AAHAR <span className="text-[#E11D2E]">NETRA</span>
      </p>
      <PoweredByBadge />
      <p className="text-[14px] text-[#E8B04B]">ॐ नमः शिवाय</p>
    </div>
  );
}

export function AppRoutes() {
  return (
    <AppShell>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/auth" element={<Auth />} />
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="/scan" element={<Scan />} />
          <Route path="/scan-label" element={<ScanLabel />} />
          <Route path="/product/:barcode" element={<ProductResult />} />
          <Route path="/product/id/:id" element={<ProductResult />} />
          <Route path="/knowledge" element={<Knowledge />} />
          <Route path="/knowledge/:slug" element={<Knowledge />} />
          <Route path="/calculator" element={<CalculatorPage />} />
          <Route path="/alternatives/:barcode" element={<Alternatives />} />
          <Route path="/compare" element={<Compare />} />
          <Route path="/netra-ai" element={<NetraAI />} />
          <Route path="/ahaar" element={<NetraAI />} />
          <Route path="/history" element={<History />} />
          <Route path="/favorites" element={<Favorites />} />
          <Route path="/tracker" element={<Tracker />} />
          <Route path="/awareness" element={<Awareness />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/health-help" element={<HealthHelp />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/about" element={<About />} />
          <Route path="/privacy" element={<PrivacyPolicy />} />
          <Route path="/terms" element={<TermsDisclaimers />} />
          <Route path="/admin" element={<Admin />} />
        </Routes>
      </Suspense>
    </AppShell>
  );
}

function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AppProvider>
  );
}

export default App;
