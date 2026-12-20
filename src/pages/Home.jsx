import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Camera,
  Check,
  ChevronDown,
  Eye,
  FileText,
  GitCompare,
  Lock,
  ScanBarcode,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AaharNetraLogo } from '../components/AaharNetraLogo';
import { BandBadge, RiskBadge } from '../components/RiskBadge';
import { SpatialCard3D } from '../components/SpatialCard3D';

const INTERACTIVE_DEMOS = [
  {
    barcode: '8901058851755',
    name: '2-Minute Masala Instant Noodles',
    category: 'Packaged Food',
    score: 68,
    band: 'Generally acceptable',
    highlights: ['Sodium: 1029 mg / 100 g', 'Refined Wheat (Maida)', 'Palm Oil (~50% sat fat)'],
    sampleIngredient: {
      name: 'Flavour Enhancers (INS 621 / 635)',
      classification: 'Low concern',
      note: 'Safe at normal food amounts according to WHO/JECFA & EFSA — we separate real dose risk from myths.',
    },
  },
  {
    barcode: '8906064651015',
    name: 'All Natural Unsweetened Peanut Butter',
    category: 'Spreads',
    score: 91,
    band: 'Favorable',
    highlights: ['Protein: 30 g / 100 g', 'Added Sugar: 0 g', '100% Roasted Peanuts'],
    sampleIngredient: {
      name: 'Peanuts (Groundnuts)',
      classification: 'Low concern',
      note: 'Clean high-protein choice; clearly shows an allergy alert if you turn on Peanut allergy in your profile.',
    },
  },
  {
    barcode: '8901030812345',
    name: 'Zinc Oxide 20% Mineral Sunscreen',
    category: 'Skincare',
    score: 92,
    band: 'Favorable',
    highlights: ['Skin-safe UV filter', 'Niacinamide Vitamin B3', 'Non-food usage guide'],
    sampleIngredient: {
      name: 'Phenoxyethanol (0.6%)',
      classification: 'Low concern',
      note: 'Keeps creams bacteria-free and is well within the safe 1.0% skin limit.',
    },
  },
];

const QUICK_FEATURES = [
  {
    icon: ScanBarcode,
    title: 'Scan Barcode',
    desc: 'Use your phone camera or upload a barcode photo.',
    to: '/scan',
    accent: 'from-emerald-500/20 to-teal-500/5 text-emerald-700 dark:text-emerald-300',
  },
  {
    icon: FileText,
    title: 'Read Any Label',
    desc: 'No barcode? Snap a photo of the ingredients list.',
    to: '/scan-label',
    accent: 'from-amber-500/20 to-orange-500/5 text-amber-700 dark:text-amber-300',
  },
  {
    icon: GitCompare,
    title: 'Compare Side-by-Side',
    desc: 'Put 2–4 products together per 100 g to spot the winner.',
    to: '/compare',
    accent: 'from-sky-500/20 to-cyan-500/5 text-sky-700 dark:text-sky-300',
  },
  {
    icon: Sparkles,
    title: 'Ask Netra AI',
    desc: 'Ask questions in simple English, Hindi, or Hinglish.',
    to: '/netra-ai',
    accent: 'from-purple-500/20 to-fuchsia-500/5 text-purple-700 dark:text-purple-300',
  },
  {
    icon: BookOpen,
    title: 'Ingredient Guide',
    desc: 'Look up any INS number, E-number, or chemical name.',
    to: '/knowledge',
    accent: 'from-emerald-500/15 to-lime-500/5 text-emerald-700 dark:text-emerald-300',
  },
  {
    icon: Activity,
    title: 'Daily Tracker',
    desc: 'Track how much sugar, salt, and calories you had today.',
    to: '/tracker',
    accent: 'from-rose-500/15 to-amber-500/5 text-rose-700 dark:text-rose-300',
  },
];

const FAQS = [
  {
    q: 'Are Aahar Health Scores official medical or government ratings?',
    a: 'No. Scores (0–100) are clear, helpful indicators based on nutrition, ingredients, processing, and how complete the label data is. They never replace doctor advice.',
  },
  {
    q: 'What if a product is not in the database yet?',
    a: 'We never guess missing facts. Just tap "Read Any Label", take a photo of the ingredients & nutrition box, check the text, and get instant results.',
  },
  {
    q: 'Does Aahar_Netra mark every chemical or E-number as bad?',
    a: 'No! Many INS/E-numbers are harmless (like INS 330 Citric Acid from lemon or INS 322 Lecithin). We explain the real science calmly, including how much is safe.',
  },
  {
    q: 'Do I have to sign up to scan products?',
    a: 'Not at all. You can scan, search, compare, and read ingredients right away without an account.',
  },
];

export default function Home() {
  const { t } = useApp();
  const navigate = useNavigate();
  const [barcodeInput, setBarcodeInput] = useState('');
  const [demoIndex, setDemoIndex] = useState(0);

  const activeDemo = INTERACTIVE_DEMOS[demoIndex];

  const handleQuickCheck = (e) => {
    e.preventDefault();
    const val = barcodeInput.trim();
    if (!val) return;
    if (/^[A-Za-z0-9-]{4,32}$/.test(val) && /\d/.test(val)) {
      navigate(`/product/${val}`);
    } else {
      navigate(`/dashboard?q=${encodeURIComponent(val)}`);
    }
  };

  return (
    <div className="relative overflow-hidden space-y-14 sm:space-y-20 py-6 sm:py-12">
      {/* Subtle Ambient Spatial Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[90vw] max-w-4xl h-72 rounded-full bg-gradient-to-r from-[#34D399]/15 via-[#D4AF77]/10 to-[#064E3B]/15 blur-3xl -z-10"
      />

      {/* HERO SECTION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 grid lg:grid-cols-12 gap-8 lg:gap-10 items-center">
        <div className="lg:col-span-6 space-y-5">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold bg-[#064E3B]/10 dark:bg-[#34D399]/15 text-[#064E3B] dark:text-[#34D399] border border-[#064E3B]/20 dark:border-[#34D399]/30">
            <Eye className="w-4 h-4 text-[#E88B2E] shrink-0" aria-hidden="true" />
            <span>{t('tagline')}</span>
          </div>

          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.08] text-[#0B1613] dark:text-[#F8F5ED]">
            {t('heroHeadline')}
          </h1>

          <p className="text-sm sm:text-lg text-[#3F4E48] dark:text-[#B7C7C0] leading-relaxed max-w-xl">
            {t('heroSupport')}
          </p>

          {/* Mobile-friendly Search / Barcode Input */}
          <form onSubmit={handleQuickCheck} className="flex flex-col sm:flex-row gap-2.5 max-w-lg">
            <label htmlFor="hero-search" className="sr-only">
              Barcode or product name
            </label>
            <input
              id="hero-search"
              type="text"
              value={barcodeInput}
              onChange={(e) => setBarcodeInput(e.target.value)}
              placeholder={t('manualPlaceholder')}
              className="flex-1 min-h-[48px] px-4 py-3 rounded-2xl card-surface text-sm font-medium focus:ring-2 focus:ring-[#34D399]"
            />
            <button
              type="submit"
              className="min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-[#0B1613] dark:bg-[#F8F5ED] text-[#F8F5ED] dark:text-[#0B1613] font-bold text-sm hover:opacity-90 active:scale-[0.98] transition"
            >
              <span>{t('searchButton')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Primary Thumb-Friendly Actions */}
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 pt-1">
            <Link
              to="/scan"
              className="min-h-[48px] inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-3.5 rounded-2xl bg-gradient-to-br from-[#064E3B] to-[#0B1613] dark:from-[#34D399] dark:to-[#10B981] text-[#F8F5ED] dark:text-[#0B1613] font-extrabold text-sm shadow-[0_12px_28px_-8px_rgba(6,78,59,0.55)] active:scale-[0.98] transition"
            >
              <Camera className="w-4 h-4 shrink-0" />
              <span>{t('primaryCta')}</span>
            </Link>
            <Link
              to="/dashboard"
              className="min-h-[48px] inline-flex items-center justify-center gap-2 px-4 sm:px-6 py-3.5 rounded-2xl card-surface font-bold text-sm hover:border-[#064E3B] dark:hover:border-[#34D399] active:scale-[0.98] transition"
            >
              <span>{t('secondaryCta')}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </Link>
          </div>

          {/* Try one-tap samples on phone */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-[#3F4E48] dark:text-[#B7C7C0]">Try now:</span>
            {[
              ['8901058851755', 'Noodles'],
              ['3017620422003', 'Nutella'],
              ['5449000000996', 'Coca-Cola'],
              ['8906064651015', 'Peanut Butter'],
            ].map(([code, lbl]) => (
              <Link
                key={code}
                to={`/product/${code}`}
                className="px-3 py-1.5 rounded-full card-surface font-semibold hover:border-[#34D399] transition"
              >
                {lbl}
              </Link>
            ))}
          </div>

          <div className="flex flex-wrap gap-3 text-xs font-semibold text-[#3F4E48] dark:text-[#B7C7C0]">
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-4 h-4 text-[#059669] dark:text-[#34D399]" /> Free & no sign-up needed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-4 h-4 text-[#059669] dark:text-[#34D399]" /> Clear 0–100 score
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-4 h-4 text-[#059669] dark:text-[#34D399]" /> Food, Skincare & Home
            </span>
          </div>
        </div>

        {/* Interactive 3D Spatial Preview Card */}
        <div className="lg:col-span-6">
          <SpatialCard3D className="rounded-3xl bg-gradient-to-br from-white via-[#FBF9F4] to-[#F1ECE0] dark:from-[#132822] dark:via-[#0F201B] dark:to-[#0B1613] border border-black/10 dark:border-[#34D399]/25 p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between gap-2 flex-wrap spatial-layer-1">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-[#B88B4A] dark:text-[#D4AF77]">
                  Live 3D Preview
                </p>
                <h2 className="text-base sm:text-lg font-extrabold">Tap a Product to Preview</h2>
              </div>
              <div className="flex gap-1.5">
                {INTERACTIVE_DEMOS.map((d, idx) => (
                  <button
                    key={d.barcode}
                    onClick={() => setDemoIndex(idx)}
                    className={`min-h-[34px] px-3 py-1 rounded-full text-xs font-bold transition ${
                      idx === demoIndex
                        ? 'bg-[#064E3B] text-[#F8F5ED] dark:bg-[#34D399] dark:text-[#0B1613] shadow-sm'
                        : 'bg-black/5 dark:bg-white/10 hover:opacity-80'
                    }`}
                  >
                    {idx === 0 ? 'Noodles' : idx === 1 ? 'Peanut Butter' : 'Sunscreen'}
                  </button>
                ))}
              </div>
            </div>

            <div className="spatial-layer-2 rounded-2xl p-4 bg-white/85 dark:bg-[#0B1613]/75 backdrop-blur-md border border-black/10 dark:border-white/10 space-y-3 shadow-lg">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold text-[#059669] dark:text-[#34D399]">
                    {activeDemo.category}
                  </span>
                  <h3 className="text-sm sm:text-base font-extrabold">{activeDemo.name}</h3>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-2xl font-extrabold text-[#064E3B] dark:text-[#34D399]">
                    {activeDemo.score}/100
                  </div>
                  <BandBadge band={activeDemo.band} score={activeDemo.score} />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {activeDemo.highlights.map((h) => (
                  <div
                    key={h}
                    className="text-xs font-semibold px-3 py-2 rounded-xl bg-black/[0.03] dark:bg-white/[0.05] border border-black/5 dark:border-white/5"
                  >
                    {h}
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-black/10 dark:border-white/10 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold">{activeDemo.sampleIngredient.name}</span>
                  <RiskBadge classification={activeDemo.sampleIngredient.classification} />
                </div>
                <p className="text-xs text-[#3F4E48] dark:text-[#B7C7C0] leading-relaxed">
                  {activeDemo.sampleIngredient.note}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between spatial-layer-1">
              <span className="text-xs text-[#3F4E48] dark:text-[#B7C7C0]">
                Code: <code className="font-mono">{activeDemo.barcode}</code>
              </span>
              <Link
                to={`/product/${activeDemo.barcode}`}
                className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#064E3B] dark:text-[#34D399] hover:underline py-1"
              >
                Open Full Check <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </SpatialCard3D>
        </div>
      </section>

      {/* EASY-TO-ACCESS MOBILE-FIRST FEATURES GRID */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#B88B4A] dark:text-[#D4AF77]">
              Everything in One Tap
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold">
              Simple Tools for Smart Everyday Choices
            </h2>
          </div>
          <Link to="/onboarding" className="text-xs font-bold text-[#064E3B] dark:text-[#34D399] hover:underline">
            Set allergies & preferences →
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {QUICK_FEATURES.map(({ icon: Icon, title, desc, to, accent }) => (
            <Link
              key={title}
              to={to}
              className="card-surface rounded-2xl p-5 flex items-start gap-4 hover:border-[#064E3B] dark:hover:border-[#34D399] hover:-translate-y-0.5 active:scale-[0.99] transition group shadow-sm"
            >
              <div
                className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${accent} flex items-center justify-center shrink-0 shadow-inner`}
              >
                <Icon className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-1 flex-1 min-w-0">
                <h3 className="font-extrabold text-base flex items-center justify-between gap-2 group-hover:text-[#064E3B] dark:group-hover:text-[#34D399]">
                  <span>{title}</span>
                  <ArrowRight className="w-4 h-4 opacity-50 group-hover:opacity-100 shrink-0" />
                </h3>
                <p className="text-xs leading-relaxed text-[#3F4E48] dark:text-[#B7C7C0]">{desc}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 3 SIMPLE STEPS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="card-surface rounded-3xl p-6 sm:p-8 grid md:grid-cols-3 gap-6">
          {[
            ['1. Scan or Snap', 'Point your camera at the barcode, upload a photo, or snap the ingredients label.'],
            ['2. Read in Plain Words', 'See the 0–100 score, sugar/salt per spoon or serving, and real ingredient facts.'],
            ['3. Pick Better Swaps', 'Discover cleaner Indian, global, and homemade options that fit your preferences.'],
          ].map(([heading, body]) => (
            <div key={heading} className="space-y-1.5">
              <h3 className="font-extrabold text-base text-[#064E3B] dark:text-[#34D399]">{heading}</h3>
              <p className="text-xs sm:text-sm text-[#3F4E48] dark:text-[#B7C7C0] leading-relaxed">{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* TRUST & PRIVACY */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 grid md:grid-cols-2 gap-5">
        <div className="card-surface rounded-3xl p-6 space-y-3">
          <div className="flex items-center gap-2 text-[#064E3B] dark:text-[#34D399]">
            <BookOpen className="w-5 h-5" />
            <h2 className="text-lg font-extrabold">Honest Facts, Zero Guesswork</h2>
          </div>
          <p className="text-xs sm:text-sm text-[#3F4E48] dark:text-[#B7C7C0] leading-relaxed">
            Scores come from clear, fixed rules—never AI guesses. If a label is missing info, we
            tell you openly instead of making up numbers.
          </p>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {['FSSAI', 'WHO / JECFA', 'ICMR-NIN', 'EFSA', 'US FDA', 'PubChem', 'Open Food Facts'].map(
              (src) => (
                <span key={src} className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-black/5 dark:bg-white/10">
                  {src}
                </span>
              )
            )}
          </div>
        </div>

        <div className="card-surface rounded-3xl p-6 space-y-3">
          <div className="flex items-center gap-2 text-[#B88B4A] dark:text-[#D4AF77]">
            <Lock className="w-5 h-5" />
            <h2 className="text-lg font-extrabold">Your Privacy Comes First</h2>
          </div>
          <p className="text-xs sm:text-sm text-[#3F4E48] dark:text-[#B7C7C0] leading-relaxed">
            Allergy and diet settings are only saved if you agree. You can download or delete all of
            your data anytime, and shared product cards never reveal personal details.
          </p>
          <div className="flex gap-4 text-xs font-bold">
            <Link to="/privacy" className="text-[#064E3B] dark:text-[#34D399] hover:underline">
              Privacy Policy →
            </Link>
            <Link to="/terms" className="text-[#064E3B] dark:text-[#34D399] hover:underline">
              Terms →
            </Link>
          </div>
        </div>
      </section>

      {/* TRINETRA TANDAV BRAND ATTRIBUTION */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6">
        <SpatialCard3D className="rounded-3xl bg-gradient-to-br from-[#0B1613] via-[#0F241E] to-[#064E3B] text-[#F8F5ED] border border-[#D4AF77]/35 p-6 sm:p-10 flex flex-col md:flex-row items-center gap-6 sm:gap-8">
          <AaharNetraLogo className="w-16 h-16 sm:w-20 sm:h-20 shrink-0 spatial-layer-2" />
          <div className="space-y-3 text-center md:text-left flex-1 spatial-layer-1">
            <span className="inline-block text-[11px] font-bold uppercase tracking-widest text-[#D4AF77]">
              Powered by Trinetra Tandav • Built by Ayush Bajpai
            </span>
            <h2 className="text-xl sm:text-2xl font-extrabold">
              The Third Eye for Everyday Consumer Awareness
            </h2>
            <p className="text-xs sm:text-sm text-[#B7C7C0] leading-relaxed">
              Created to help families read crowded product labels in seconds—separating real health
              facts from confusing marketing claims.
            </p>
            <div className="flex flex-wrap justify-center md:justify-start gap-3 pt-1">
              <a
                href="https://www.instagram.com/trinetra_tandav/"
                target="_blank"
                rel="noreferrer"
                className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#34D399] text-[#0B1613] font-bold text-xs hover:bg-emerald-400 transition"
              >
                Follow @trinetra_tandav on Instagram
              </a>
              <Link
                to="/about"
                className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-[#F8F5ED] font-semibold text-xs transition"
              >
                About Us
              </Link>
            </div>
          </div>
        </SpatialCard3D>
      </section>

      {/* FAQ */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 space-y-4">
        <h2 className="text-xl sm:text-2xl font-extrabold text-center">Common Questions</h2>
        <div className="space-y-2.5">
          {FAQS.map((item) => (
            <details key={item.q} className="card-surface rounded-2xl p-4 group">
              <summary className="flex items-center justify-between gap-3 cursor-pointer font-bold text-sm list-none">
                <span>{item.q}</span>
                <ChevronDown className="w-4 h-4 shrink-0 transition group-open:rotate-180" />
              </summary>
              <p className="mt-3 text-xs sm:text-sm text-[#3F4E48] dark:text-[#B7C7C0] leading-relaxed">
                {item.a}
              </p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
