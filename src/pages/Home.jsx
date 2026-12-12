import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Camera,
  Check,
  ChevronDown,
  Eye,
  FileSearch,
  GitCompare,
  Lock,
  ScanBarcode,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AaharNetraLogo } from '../components/AaharNetraLogo';
import { BandBadge, RiskBadge } from '../components/RiskBadge';

const INTERACTIVE_DEMOS = [
  {
    barcode: '8901058851755',
    name: '2-Minute Masala Instant Noodles',
    category: 'Packaged Foods',
    score: 48,
    band: 'Moderate concerns',
    highlights: ['Sodium: 1029 mg / 100 g', 'Refined Wheat Flour (Maida)', 'Palm Oil (~50% sat fat)'],
    sampleIngredient: {
      name: 'Monosodium Glutamate / Flavour Enhancer (INS 621 / 635)',
      classification: 'Low concern',
      note: 'Evaluated by JECFA & EFSA as safe at culinary levels; hazard myths are distinguished from dietary exposure.',
    },
  },
  {
    barcode: '8906064651015',
    name: 'All Natural Unsweetened Peanut Butter',
    category: 'Spreads & Confectionery',
    score: 91,
    band: 'Favorable',
    highlights: ['Protein: 30 g / 100 g', 'Added Sugar: 0 g', 'Single ingredient: 100% Roasted Peanuts'],
    sampleIngredient: {
      name: 'Peanuts (Groundnuts)',
      classification: 'Low concern',
      note: 'Nutrient-dense whole food for tolerant consumers; prominently flagged as a severe allergen if Peanut allergy is enabled.',
    },
  },
  {
    barcode: '8901030812345',
    name: 'Zinc Oxide 20% Mineral Sunscreen',
    category: 'Skincare (Non-Food)',
    score: 88,
    band: 'Favorable',
    highlights: ['Topical leave-on guidance', 'Zinc Oxide mineral UV filter', 'Niacinamide barrier support'],
    sampleIngredient: {
      name: 'Phenoxyethanol (0.6%)',
      classification: 'Low concern',
      note: 'EU SCCS confirms safety up to 1.0% in leave-on cosmetics to prevent microbial spoilage.',
    },
  },
];

const FAQS = [
  {
    q: 'Are Aahar Health Scores official FSSAI, FDA, or medical ratings?',
    a: 'No. Scores (0–100) are transparent, deterministic application-specific indicators calculated from nutrition panels, ingredient evidence, processing level, and data completeness. They never replace medical advice or official regulatory certifications.',
  },
  {
    q: 'What happens if a barcode is missing from the database?',
    a: 'Aahar_Netra checks the local database, cached records, Open Food Facts, Open Beauty Facts, and Open Products Facts. If unavailable, we never fabricate product data—you can photograph the ingredient & nutrition label with our AI Label Scanner and verify the extracted text.',
  },
  {
    q: 'Does Aahar_Netra treat every synthetic or E-numbered chemical as harmful?',
    a: 'No. We separate inherent hazard from concentration, exposure route, and dose using FSSAI, WHO/JECFA, EFSA, FDA, IARC, and PubChem references. For example, Citric Acid (INS 330) and Lecithin (INS 322) are classified as Low concern.',
  },
  {
    q: 'Can I scan products without creating an account?',
    a: 'Yes. Guest users can scan barcodes, inspect ingredient intelligence, calculate quantities, compare products, and browse Netra Knowledge without registering.',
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
    <div className="space-y-20 py-8 sm:py-12">
      {/* HERO SECTION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 grid lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-6 space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold bg-[#064E3B]/10 dark:bg-[#34D399]/15 text-[#064E3B] dark:text-[#34D399] border border-[#064E3B]/20 dark:border-[#34D399]/30">
            <Eye className="w-4 h-4 text-[#E88B2E]" aria-hidden="true" />
            <span>{t('tagline')} • {t('poweredBy')}</span>
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.08] text-[#0B1613] dark:text-[#F8F5ED]">
            {t('heroHeadline')}
          </h1>

          <p className="text-base sm:text-lg text-[#3F4E48] dark:text-[#B7C7C0] leading-relaxed max-w-xl">
            {t('heroSupport')}
          </p>

          {/* Quick Search Bar */}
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
              className="flex-1 px-4 py-3 rounded-2xl card-surface text-sm font-medium focus:ring-2 focus:ring-[#34D399]"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-[#0B1613] dark:bg-[#F8F5ED] text-[#F8F5ED] dark:text-[#0B1613] font-bold text-sm hover:opacity-90 transition"
            >
              <span>{t('searchButton')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Primary & Secondary CTAs */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              to="/scan"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-[#064E3B] hover:bg-[#053d2e] dark:bg-[#34D399] dark:hover:bg-emerald-400 text-[#F8F5ED] dark:text-[#0B1613] font-extrabold text-sm shadow-premium transition"
            >
              <Camera className="w-4 h-4" />
              <span>{t('primaryCta')}</span>
            </Link>
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl card-surface font-bold text-sm hover:border-[#064E3B] dark:hover:border-[#34D399] transition"
            >
              <span>{t('secondaryCta')}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/onboarding"
              className="text-xs font-semibold text-[#064E3B] dark:text-[#D4AF77] hover:underline px-2"
            >
              Personalize Setup →
            </Link>
          </div>

          <div className="flex flex-wrap gap-3 text-xs font-semibold text-[#3F4E48] dark:text-[#B7C7C0] pt-1">
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-4 h-4 text-[#059669] dark:text-[#34D399]" /> Guest scan ready
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-4 h-4 text-[#059669] dark:text-[#34D399]" /> Deterministic scoring
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-4 h-4 text-[#059669] dark:text-[#34D399]" /> Food, Skincare & Household
            </span>
          </div>
        </div>

        {/* Interactive Product Analysis Demonstration */}
        <div className="lg:col-span-6">
          <div className="card-surface rounded-3xl p-6 shadow-premium dark:shadow-darkPremium space-y-5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-[#B88B4A] dark:text-[#D4AF77]">
                  Interactive Live Preview
                </p>
                <h2 className="text-lg font-extrabold">See How Aahar_Netra Analyzes</h2>
              </div>
              <div className="flex gap-1.5">
                {INTERACTIVE_DEMOS.map((d, idx) => (
                  <button
                    key={d.barcode}
                    onClick={() => setDemoIndex(idx)}
                    className={`px-3 py-1 rounded-full text-xs font-bold transition ${
                      idx === demoIndex
                        ? 'bg-[#064E3B] text-[#F8F5ED] dark:bg-[#34D399] dark:text-[#0B1613]'
                        : 'bg-black/5 dark:bg-white/10 hover:opacity-80'
                    }`}
                  >
                    {idx === 0 ? 'Noodles' : idx === 1 ? 'Peanut Butter' : 'Sunscreen'}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl p-4 bg-black/[0.03] dark:bg-white/[0.04] border border-black/5 dark:border-white/10 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[11px] font-semibold text-[#059669] dark:text-[#34D399]">
                    {activeDemo.category}
                  </span>
                  <h3 className="text-base font-extrabold">{activeDemo.name}</h3>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-2xl font-extrabold text-[#064E3B] dark:text-[#34D399]">
                    {activeDemo.score}/100
                  </div>
                  <BandBadge band={activeDemo.band} score={activeDemo.score} />
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-2">
                {activeDemo.highlights.map((h) => (
                  <div
                    key={h}
                    className="text-xs font-medium px-3 py-2 rounded-xl card-surface"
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
                <p className="text-xs text-[#3F4E48] dark:text-[#B7C7C0]">
                  {activeDemo.sampleIngredient.note}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs text-[#3F4E48] dark:text-[#B7C7C0]">
                Barcode: <code className="font-mono">{activeDemo.barcode}</code>
              </span>
              <Link
                to={`/product/${activeDemo.barcode}`}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#064E3B] dark:text-[#34D399] hover:underline"
              >
                Open Full Analysis <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* CORE CAPABILITIES GRID */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-bold uppercase tracking-widest text-[#B88B4A] dark:text-[#D4AF77]">
            Platform Architecture
          </p>
          <h2 className="text-2xl sm:text-3xl font-extrabold">
            Built for Scientific Clarity, Not Fearmongering
          </h2>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            {
              icon: ScanBarcode,
              title: 'Multi-Source Barcode & OCR',
              desc: 'Live EAN-13/UPC scanning, photo upload, and AI-assisted label OCR with mandatory user verification.',
              to: '/scan-label',
            },
            {
              icon: FileSearch,
              title: 'Hazard vs. Exposure Engine',
              desc: 'INS/E-numbers, CAS lookup, dose-dependent context, and FSSAI vs. FDA vs. EFSA regulatory views.',
              to: '/knowledge',
            },
            {
              icon: GitCompare,
              title: 'Normalized Comparison',
              desc: 'Compare up to 4 products per 100 g / 100 ml alongside smarter Indian, global, and homemade options.',
              to: '/compare',
            },
            {
              icon: Sparkles,
              title: 'Netra AI Assistant',
              desc: 'Ask questions in English, Hindi, or Hinglish with RAG citations and transparent uncertainty handling.',
              to: '/netra-ai',
            },
          ].map(({ icon: Icon, title, desc, to }) => (
            <Link
              key={title}
              to={to}
              className="card-surface rounded-2xl p-5 space-y-3 hover:border-[#064E3B] dark:hover:border-[#34D399] transition group"
            >
              <div className="w-10 h-10 rounded-xl bg-[#064E3B]/10 dark:bg-[#34D399]/15 text-[#064E3B] dark:text-[#34D399] flex items-center justify-center">
                <Icon className="w-5 h-5" aria-hidden="true" />
              </div>
              <h3 className="font-bold text-base group-hover:text-[#064E3B] dark:group-hover:text-[#34D399]">
                {title}
              </h3>
              <p className="text-xs leading-relaxed text-[#3F4E48] dark:text-[#B7C7C0]">{desc}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* SCIENTIFIC TRANSPARENCY & PRIVACY */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 grid md:grid-cols-2 gap-6">
        <div className="card-surface rounded-3xl p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-2 text-[#064E3B] dark:text-[#34D399]">
            <BookOpen className="w-5 h-5" />
            <h2 className="text-xl font-extrabold">Scientific Transparency</h2>
          </div>
          <p className="text-sm text-[#3F4E48] dark:text-[#B7C7C0] leading-relaxed">
            Every health score uses deterministic, version-controlled rules rather than unverified AI
            guesses. When essential nutrition or ingredient fields are missing, Aahar_Netra clearly
            reports <strong>Insufficient data</strong> instead of inventing numbers.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            {['FSSAI', 'WHO / JECFA', 'ICMR-NIN', 'EFSA', 'US FDA', 'IARC', 'PubChem', 'Open Food Facts'].map(
              (src) => (
                <span
                  key={src}
                  className="px-3 py-1 rounded-full text-xs font-semibold bg-black/5 dark:bg-white/10"
                >
                  {src}
                </span>
              )
            )}
          </div>
        </div>

        <div className="card-surface rounded-3xl p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-2 text-[#B88B4A] dark:text-[#D4AF77]">
            <Lock className="w-5 h-5" />
            <h2 className="text-xl font-extrabold">Privacy & Consent First</h2>
          </div>
          <p className="text-sm text-[#3F4E48] dark:text-[#B7C7C0] leading-relaxed">
            Sensitive allergy and dietary preferences are never stored without your explicit consent.
            You can export your complete data as JSON or permanently delete your account at any time.
            Shared product cards omit all personal health details.
          </p>
          <div className="flex gap-4 text-xs font-bold">
            <Link to="/privacy" className="text-[#064E3B] dark:text-[#34D399] hover:underline">
              Read Privacy Policy →
            </Link>
            <Link to="/terms" className="text-[#064E3B] dark:text-[#34D399] hover:underline">
              Terms & Disclaimers →
            </Link>
          </div>
        </div>
      </section>

      {/* TRINETRA TANDAV BRAND ATTRIBUTION */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6">
        <div className="rounded-3xl bg-[#0B1613] text-[#F8F5ED] border border-[#D4AF77]/30 p-7 sm:p-10 flex flex-col md:flex-row items-center gap-8">
          <AaharNetraLogo className="w-20 h-20 shrink-0" />
          <div className="space-y-3 text-center md:text-left flex-1">
            <span className="inline-block text-[11px] font-bold uppercase tracking-widest text-[#D4AF77]">
              Powered by Trinetra Tandav
            </span>
            <h2 className="text-2xl font-extrabold">
              The Third Eye for Everyday Consumer Awareness
            </h2>
            <p className="text-sm text-[#B7C7C0] leading-relaxed">
              Inspired by the clarity of Trinetra — seeing what ordinary eyes overlook on crowded
              packaging. Founded to bring calm, disciplined, evidence-based literacy to households in
              India and around the world.
            </p>
            <div className="flex flex-wrap justify-center md:justify-start gap-3 pt-1">
              <a
                href="https://www.instagram.com/trinetra_tandav/"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#34D399] text-[#0B1613] font-bold text-xs hover:bg-emerald-400 transition"
              >
                Follow @trinetra_tandav on Instagram
              </a>
              <Link
                to="/about"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-[#F8F5ED] font-semibold text-xs transition"
              >
                About Trinetra Tandav
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 space-y-4">
        <h2 className="text-2xl font-extrabold text-center">Frequently Asked Questions</h2>
        <div className="space-y-2.5">
          {FAQS.map((item) => (
            <details key={item.q} className="card-surface rounded-2xl p-4 group">
              <summary className="flex items-center justify-between cursor-pointer font-bold text-sm list-none">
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
