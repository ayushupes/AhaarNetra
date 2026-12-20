import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Camera,
  Check,
  ChevronRight,
  Dumbbell,
  Flame,
  Heart,
  MessageCircle,
  Package,
  ScanBarcode,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';

const FOOD_TYPE_CHIPS = [
  { slug: '', labelEn: 'All', labelHi: 'सभी' },
  { slug: 'packaged-foods', labelEn: 'Packed foods', labelHi: 'पैक्ड फ़ूड' },
  { slug: 'beverages', labelEn: 'Drinks', labelHi: 'ड्रिंक्स' },
  { slug: 'snacks', labelEn: 'Snacks', labelHi: 'स्नैक्स' },
  { slug: 'dairy', labelEn: 'Milk & dairy', labelHi: 'दूध व डेयरी' },
  { slug: 'cooking-oils', labelEn: 'Cooking oils', labelHi: 'कुकिंग ऑयल' },
  { slug: 'chocolates', labelEn: 'Sweets', labelHi: 'मिठाई व चॉकलेट' },
  { slug: 'supplements', labelEn: 'Supplements', labelHi: 'सप्लीमेंट्स' },
  { slug: 'skincare', labelEn: 'Skin & beauty', labelHi: 'स्किन व ब्यूटी' },
];

const VERIFIED_POPULAR_FALLBACK = [
  {
    id: 1,
    barcode: '8901058851755',
    name: 'Masala Instant Noodles',
    brand_name: 'Maggi',
    category_slug: 'packaged-foods',
    category_name: 'Packed food',
    image_url: null,
  },
  {
    id: 2,
    barcode: '5449000000996',
    name: 'Coca-Cola Original Taste',
    brand_name: 'Coca-Cola',
    category_slug: 'beverages',
    category_name: 'Drink',
    image_url: null,
  },
  {
    id: 3,
    barcode: '3017620422003',
    name: 'Nutella Hazelnut Spread',
    brand_name: 'Ferrero',
    category_slug: 'chocolates',
    category_name: 'Sweets',
    image_url: null,
  },
  {
    id: 4,
    barcode: '8906064651015',
    name: 'Crunchy Peanut Butter',
    brand_name: 'Pintola',
    category_slug: 'chocolates',
    category_name: 'Spreads',
    image_url: null,
  },
  {
    id: 5,
    barcode: '8901058000283',
    name: 'Atta Vegetable Noodles',
    brand_name: 'Maggi Nutri-Licious',
    category_slug: 'packaged-foods',
    category_name: 'Packed food',
    image_url: null,
  },
  {
    id: 6,
    barcode: '8901491101837',
    name: 'Nimbu Pani, unsweetened',
    brand_name: 'Homemade reference',
    category_slug: 'beverages',
    category_name: 'Drink',
    image_url: null,
  },
  {
    id: 7,
    barcode: '8901491102124',
    name: 'Classic Salted Potato Chips',
    brand_name: "Lay's",
    category_slug: 'snacks',
    category_name: 'Snacks',
    image_url: null,
  },
  {
    id: 8,
    barcode: '8901030812345',
    name: 'Zinc Oxide Mineral Sunscreen',
    brand_name: 'Minimalist',
    category_slug: 'skincare',
    category_name: 'Skin & beauty',
    image_url: null,
  },
];

function InstagramGlyph({ className = 'w-5 h-5 text-[#FF5A64]' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
    </svg>
  );
}

function HeroScanVisual() {
  return (
    <Link
      to="/scan"
      aria-label="Open barcode camera scanner"
      className="group relative w-full h-full min-h-[190px] lg:min-h-[420px] bg-[#1F1F26] flex flex-col items-center justify-center p-6 text-center transition-colors duration-200 hover:bg-[#23232C]"
    >
      {/* Editorial minimalist camera-scanning wireframe */}
      <svg
        viewBox="0 0 260 190"
        fill="none"
        className="w-52 sm:w-60 h-auto mb-3"
        role="img"
        aria-label="Hand scanning a packaged food barcode illustration"
      >
        {/* Food pack silhouette */}
        <rect x="38" y="24" width="128" height="142" rx="14" fill="#17171C" stroke="#3A3A44" strokeWidth="2" />
        <rect x="54" y="42" width="96" height="16" rx="4" fill="#2C2C34" />
        <rect x="54" y="68" width="66" height="10" rx="3" fill="#2C2C34" />
        {/* Barcode bars */}
        <g fill="#CFD0D7">
          <rect x="64" y="102" width="3" height="40" />
          <rect x="70" y="102" width="6" height="40" />
          <rect x="79" y="102" width="2" height="40" />
          <rect x="85" y="102" width="5" height="40" />
          <rect x="94" y="102" width="3" height="40" />
          <rect x="101" y="102" width="7" height="40" />
          <rect x="112" y="102" width="2" height="40" />
          <rect x="118" y="102" width="5" height="40" />
          <rect x="127" y="102" width="4" height="40" />
          <rect x="135" y="102" width="6" height="40" />
        </g>
        {/* Handheld smartphone scanner overlay */}
        <rect x="120" y="54" width="96" height="118" rx="14" fill="#0D0D10" stroke="#C9CCD3" strokeWidth="2.5" />
        {/* Scan corner brackets */}
        <path d="M134 90V80H146M190 80H202V90M134 136V146H146M190 146H202V136" stroke="#F3F3F5" strokeWidth="2.5" strokeLinecap="round" />
        {/* Single clean red laser scan bar */}
        <rect x="132" y="112" width="72" height="3" rx="1.5" fill="#E11D2E" />
      </svg>
      <span className="text-[14px] font-medium text-[#8E909B] group-hover:text-[#CFD0D7] transition-colors">
        Tap to open camera · scan any food pack
      </span>
    </Link>
  );
}

export default function Home() {
  const { lang, user, goal, setGoal, refreshMe, t } = useApp();
  const navigate = useNavigate();

  const [searchInput, setSearchInput] = useState('');
  const [selectedType, setSelectedType] = useState('');
  const [catalogProducts, setCatalogProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);

  const firstName = useMemo(() => {
    const raw = user?.full_name?.trim();
    if (!raw) return '';
    return raw.split(/\s+/)[0];
  }, [user]);

  const activeGoal = useMemo(() => {
    const profileGoal = user?.preferences?.weight_goal;
    if (profileGoal === 'lose_fat' || profileGoal === 'build_muscle' || profileGoal === 'stay_healthy') {
      return profileGoal;
    }
    return goal || 'build_muscle';
  }, [user, goal]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    params.set('page_size', '8');
    if (selectedType) params.set('category', selectedType);

    api
      .get(`/products/search?${params.toString()}`)
      .then((res) => {
        if (!active) return;
        setCatalogProducts(Array.isArray(res.data) ? res.data : []);
      })
      .catch(() => {
        if (!active) return;
        setCatalogProducts([]);
      })
      .finally(() => {
        if (active) setLoadingProducts(false);
      });

    return () => {
      active = false;
    };
  }, [selectedType]);

  const displayedFoods = useMemo(() => {
    if (catalogProducts.length > 0) return catalogProducts.slice(0, 8);
    if (!selectedType) return VERIFIED_POPULAR_FALLBACK.slice(0, 5);
    const filtered = VERIFIED_POPULAR_FALLBACK.filter((item) => item.category_slug === selectedType);
    return filtered.length > 0 ? filtered : VERIFIED_POPULAR_FALLBACK.slice(0, 4);
  }, [catalogProducts, selectedType]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const val = searchInput.trim();
    if (!val) return;
    if (/^[A-Za-z0-9-]{4,32}$/.test(val) && /\d/.test(val)) {
      navigate(`/product/${encodeURIComponent(val)}`);
    } else {
      navigate(`/dashboard?q=${encodeURIComponent(val)}`);
    }
  };

  const handleSelectGoal = async (nextGoal) => {
    setGoal(nextGoal);
    if (!user) return;
    try {
      const existing = user.preferences || {};
      await api.put('/auth/profile', {
        preferences: {
          ...existing,
          weight_goal: nextGoal,
          fitness_goals: [nextGoal],
        },
      });
      await refreshMe();
    } catch {
      // Local goal state remains preserved even if network update fails
    }
  };

  const goalChoices = [
    { id: 'lose_fat', label: t('goalLoseFat'), icon: Flame },
    { id: 'build_muscle', label: t('goalBuildMuscle'), icon: Dumbbell },
    { id: 'stay_healthy', label: t('goalStayHealthy'), icon: Heart },
  ];

  return (
    <div className="max-w-[1240px] mx-auto px-4 sm:px-6 pt-4 sm:pt-7 pb-8 space-y-7 sm:space-y-8">
      {/* 1. HERO CARD */}
      <section aria-labelledby="hero-heading">
        <div className="rounded-[24px] bg-[#17171C] border border-[#2C2C34] border-t-2 border-t-[#E11D2E] overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Photo right on desktop, top on mobile */}
          <div className="order-1 lg:order-2 lg:col-span-5 border-b lg:border-b-0 lg:border-l border-[#2C2C34]">
            <HeroScanVisual />
          </div>

          {/* Text & Primary Actions */}
          <div className="order-2 lg:order-1 lg:col-span-7 p-5 sm:p-8 lg:p-10 flex flex-col justify-center space-y-5">
            <p className="text-[16px] sm:text-[18px] font-medium text-[#CFD0D7]">
              <span className="text-[#E8B04B] font-semibold">ॐ नमः शिवाय</span>
              <span className="text-[#8E909B] mx-2" aria-hidden="true">·</span>
              <span>
                {t('namaste')}
                {firstName ? `, ${firstName}` : ''}
              </span>
            </p>

            <h1
              id="hero-heading"
              className="font-display font-bold uppercase text-[44px] sm:text-[62px] lg:text-[84px] leading-[0.9] tracking-tight text-[#F3F3F5]"
            >
              <span>{t('heroTitleLead')}</span>
              <br />
              <span className="text-[#E11D2E]">{t('heroTitleAccent')}</span>
            </h1>

            <p className="text-[18px] sm:text-[19px] text-[#CFD0D7] leading-relaxed max-w-xl">
              {t('heroSupport')}
            </p>

            {/* Mobile primary full-width 64px button */}
            <div className="lg:hidden pt-1">
              <Link
                to="/scan"
                className="w-full min-h-[64px] inline-flex items-center justify-center gap-3 px-6 py-4 rounded-2xl bg-[#E11D2E] hover:bg-[#c81828] active:scale-[0.99] text-white text-[18px] font-bold transition duration-150"
              >
                <ScanBarcode className="w-6 h-6 shrink-0" aria-hidden="true" />
                <span>{t('scanPackCta')}</span>
              </Link>
            </div>

            {/* Desktop 3 action buttons side-by-side */}
            <div className="hidden lg:flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/scan"
                className="min-h-[54px] inline-flex items-center justify-center gap-2.5 px-7 py-3 rounded-2xl bg-[#E11D2E] hover:bg-[#c81828] hover:-translate-y-0.5 text-white text-[18px] font-bold transition duration-150"
              >
                <ScanBarcode className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>{t('scanPackCta')}</span>
              </Link>
              <Link
                to="/scan-label"
                className="min-h-[54px] inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-2xl bg-[#1F1F26] hover:bg-[#272730] border border-[#2C2C34] hover:-translate-y-0.5 text-[#F3F3F5] text-[18px] font-semibold transition duration-150"
              >
                <Camera className="w-5 h-5 text-[#C9CCD3] shrink-0" aria-hidden="true" />
                <span>{t('photoLabelCta')}</span>
              </Link>
              <Link
                to="/netra-ai"
                className="min-h-[54px] inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-2xl bg-[#1F1F26] hover:bg-[#272730] border border-[#2C2C34] hover:-translate-y-0.5 text-[#F3F3F5] text-[18px] font-semibold transition duration-150"
              >
                <MessageCircle className="w-5 h-5 text-[#C9CCD3] shrink-0" aria-hidden="true" />
                <span>{t('askQuestionCta')}</span>
              </Link>
            </div>

            {/* Desktop Search */}
            <form onSubmit={handleSearchSubmit} className="hidden lg:block pt-2 max-w-xl">
              <label htmlFor="hero-search-desktop" className="block text-[16px] font-medium text-[#B4B6C0] mb-2">
                {t('searchLabel')}
              </label>
              <div className="relative flex items-center">
                <Search className="w-5 h-5 text-[#8E909B] absolute left-4 pointer-events-none" aria-hidden="true" />
                <input
                  id="hero-search-desktop"
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder={t('manualPlaceholder')}
                  className="w-full min-h-[52px] pl-12 pr-28 py-3 rounded-2xl bg-[#0D0D10] border border-[#3A3A44] focus:border-[#E11D2E] focus:outline-none text-[18px] text-[#F3F3F5] placeholder:text-[#8E909B]"
                />
                <button
                  type="submit"
                  className="absolute right-1.5 min-h-[44px] px-4 rounded-xl bg-[#1F1F26] hover:bg-[#2C2C34] text-[#F3F3F5] text-[15px] font-bold transition-colors"
                >
                  {t('searchButton')}
                </button>
              </div>
            </form>
          </div>
        </div>
      </section>

      {/* 2. MOBILE TWO TILES + MOBILE SEARCH */}
      <section className="lg:hidden space-y-5">
        <div className="grid grid-cols-2 gap-3">
          <Link
            to="/scan-label"
            className="tandav-tile min-h-[84px] rounded-2xl p-4 flex flex-col items-start justify-center gap-2"
          >
            <Camera className="w-5 h-5 text-[#C9CCD3]" aria-hidden="true" />
            <span className="text-[17px] font-bold text-[#F3F3F5] leading-snug">
              {t('photoLabelCta')}
            </span>
          </Link>

          <Link
            to="/netra-ai"
            className="tandav-tile min-h-[84px] rounded-2xl p-4 flex flex-col items-start justify-center gap-2"
          >
            <MessageCircle className="w-5 h-5 text-[#C9CCD3]" aria-hidden="true" />
            <span className="text-[17px] font-bold text-[#F3F3F5] leading-snug">
              {t('askQuestionCta')}
            </span>
          </Link>
        </div>

        <form onSubmit={handleSearchSubmit}>
          <label htmlFor="hero-search-mobile" className="block text-[16px] font-semibold text-[#CFD0D7] mb-2">
            {t('searchLabel')}
          </label>
          <div className="relative flex items-center">
            <Search className="w-5 h-5 text-[#8E909B] absolute left-4 pointer-events-none" aria-hidden="true" />
            <input
              id="hero-search-mobile"
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={t('manualPlaceholder')}
              className="w-full min-h-[52px] pl-12 pr-24 py-3 rounded-2xl bg-[#17171C] border border-[#3A3A44] focus:border-[#E11D2E] focus:outline-none text-[18px] text-[#F3F3F5] placeholder:text-[#8E909B]"
            />
            <button
              type="submit"
              className="absolute right-1.5 min-h-[44px] px-4 rounded-xl bg-[#1F1F26] hover:bg-[#2C2C34] text-[#F3F3F5] text-[15px] font-bold"
            >
              {t('searchButton')}
            </button>
          </div>
        </form>
      </section>

      {/* 3. GOAL + COLOURS + TRINETRA_TANDAV CORNER */}
      <section className="flex flex-col lg:grid lg:grid-cols-12 gap-6 items-stretch">
        {/* Left wrapper on desktop: Goal + Colour Guide inside one unified card; on mobile `contents` splits order cleanly */}
        <div className="contents lg:flex lg:flex-col lg:justify-between lg:col-span-6 lg:bg-[#17171C] lg:border lg:border-[#2C2C34] lg:rounded-3xl lg:p-7 lg:gap-7">
          {/* GOAL PICKER */}
          <div className="order-1 space-y-3">
            <h2 className="font-display font-bold uppercase text-[28px] sm:text-[32px] tracking-wide leading-none text-[#F3F3F5]">
              {t('goalTitle')}
            </h2>

            <div className="grid grid-cols-3 gap-2.5 sm:gap-3" role="group" aria-label={t('goalTitle')}>
              {goalChoices.map(({ id, label, icon: Icon }) => {
                const selected = activeGoal === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => handleSelectGoal(id)}
                    className={`min-h-[82px] rounded-2xl px-2.5 py-3 border flex flex-col items-center justify-center gap-1.5 text-center transition duration-150 ${
                      selected
                        ? 'bg-[#2A1216] border-[#E11D2E] text-[#F3F3F5]'
                        : 'bg-[#17171C] lg:bg-[#1F1F26] border-[#2C2C34] text-[#CFD0D7] hover:bg-[#25252E]'
                    }`}
                  >
                    <Icon
                      className={`w-5 h-5 shrink-0 ${selected ? 'text-[#FF5A64]' : 'text-[#C9CCD3]'}`}
                      aria-hidden="true"
                    />
                    <span className="text-[15px] sm:text-[16px] font-bold leading-tight">{label}</span>
                  </button>
                );
              })}
            </div>

            <p className="text-[15px] text-[#B4B6C0]">{t('goalHelper')}</p>
          </div>

          {/* HOW TO READ OUR COLOURS */}
          <div className="order-3 rounded-3xl lg:rounded-none bg-[#17171C] lg:bg-transparent border border-[#2C2C34] lg:border-0 p-5 lg:p-0 space-y-3">
            <h2 className="font-display font-bold uppercase text-[26px] lg:text-[24px] tracking-wide leading-none text-[#F3F3F5]">
              {t('coloursTitle')}
            </h2>

            <div className="flex flex-col lg:flex-row lg:flex-wrap gap-2.5">
              <div className="min-h-[48px] flex items-center gap-3 lg:bg-[#1F1F26] lg:border lg:border-[#2C2C34] lg:px-4 lg:py-2 lg:rounded-2xl">
                <span
                  aria-hidden="true"
                  className="w-7 h-7 rounded-full bg-[#2FBF71] text-[#0D0D10] flex items-center justify-center shrink-0"
                >
                  <Check className="w-4 h-4 stroke-[3]" />
                </span>
                <p className="text-[16px] sm:text-[17px] text-[#CFD0D7]">
                  <strong className="text-[#F3F3F5]">{t('greenLabel')}</strong>
                  <span className="lg:hidden"> — {t('greenMobileDesc')}</span>
                  <span className="hidden lg:inline"> {t('greenDesktopDesc')}</span>
                </p>
              </div>

              <div className="min-h-[48px] flex items-center gap-3 lg:bg-[#1F1F26] lg:border lg:border-[#2C2C34] lg:px-4 lg:py-2 lg:rounded-2xl">
                <span
                  aria-hidden="true"
                  className="w-7 h-7 rounded-full bg-[#F2B33D] text-[#0D0D10] font-extrabold text-sm flex items-center justify-center shrink-0"
                >
                  !
                </span>
                <p className="text-[16px] sm:text-[17px] text-[#CFD0D7]">
                  <strong className="text-[#F3F3F5]">{t('yellowLabel')}</strong>
                  <span className="lg:hidden"> — {t('yellowMobileDesc')}</span>
                  <span className="hidden lg:inline"> {t('yellowDesktopDesc')}</span>
                </p>
              </div>

              <div className="min-h-[48px] flex items-center gap-3 lg:bg-[#1F1F26] lg:border lg:border-[#2C2C34] lg:px-4 lg:py-2 lg:rounded-2xl">
                <span
                  aria-hidden="true"
                  className="w-7 h-7 rounded-full bg-[#F0444F] text-white flex items-center justify-center shrink-0"
                >
                  <X className="w-4 h-4 stroke-[3]" />
                </span>
                <p className="text-[16px] sm:text-[17px] text-[#CFD0D7]">
                  <strong className="text-[#F3F3F5]">{t('redLabel')}</strong>
                  <span className="lg:hidden"> — {t('redMobileDesc')}</span>
                  <span className="hidden lg:inline"> {t('redDesktopDesc')}</span>
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* TRINETRA_TANDAV CORNER */}
        <article className="order-2 lg:order-none lg:col-span-6 rounded-3xl bg-[#17171C] border border-[#2C2C34] p-5 sm:p-7 flex flex-col justify-between gap-5">
          <div className="flex flex-col lg:flex-row lg:items-start gap-5">
            {/* Desktop Large Round Logo + Mobile Header Row */}
            <div className="flex items-center gap-3.5 lg:block shrink-0">
              <div className="p-0.5 rounded-full bg-[#C9CCD3] shrink-0">
                <img
                  src="/trinetra-tandav-logo.jpg"
                  alt="Trinetra_Tandav official fitness logo"
                  className="w-16 h-16 lg:w-32 lg:h-32 rounded-full object-cover ring-2 ring-[#E11D2E]"
                />
              </div>
              <div className="lg:hidden">
                <p className="text-[12px] sm:text-[13px] font-bold tracking-wider uppercase text-[#E11D2E]">
                  {t('inCollabLabel')}
                </p>
                <p className="text-[13px] font-bold tracking-wider uppercase text-[#C9CCD3]">
                  TRINETRA_TANDAV by Ayush Bajpai
                </p>
                <h2 className="font-display font-bold uppercase text-[32px] leading-[0.94] mt-0.5">
                  <span className="text-[#F3F3F5]">{t('collabTitleLead')} </span>
                  <span className="text-[#E11D2E]">{t('collabTitleAccent')}</span>
                </h2>
              </div>
            </div>

            {/* Desktop Text & Shared Action Rows */}
            <div className="flex-1 space-y-4">
              <div className="hidden lg:block">
                <p className="text-[13px] font-bold tracking-wider uppercase text-[#E11D2E]">
                  {t('inCollabLabel')}
                </p>
                <p className="text-[14px] font-bold tracking-wider uppercase text-[#C9CCD3] mt-0.5">
                  TRINETRA_TANDAV by Ayush Bajpai
                </p>
                <h2 className="font-display font-bold uppercase text-[40px] leading-[0.92] mt-1">
                  <span className="text-[#F3F3F5]">{t('collabTitleLead')}</span>
                  <br />
                  <span className="text-[#E11D2E]">{t('collabTitleAccent')}</span>
                </h2>
              </div>

              {/* Latest Reel thumbnail slot on mobile */}
              <a
                href="https://www.instagram.com/trinetra_tandav/"
                target="_blank"
                rel="noreferrer"
                className="lg:hidden block rounded-2xl bg-[#1F1F26] border border-[#2C2C34] overflow-hidden hover:border-[#E11D2E] transition"
              >
                <div className="h-36 flex flex-col items-center justify-center gap-2 px-4 text-center">
                  <InstagramGlyph className="w-7 h-7 text-[#FF5A64]" />
                  <span className="text-[15px] font-semibold text-[#CFD0D7]">
                    Watch honest label checks on Instagram
                  </span>
                </div>
              </a>

              <p className="text-[16px] sm:text-[17px] text-[#CFD0D7] leading-relaxed">
                {t('collabDesc')}
              </p>

              <div className="space-y-2.5">
                <Link
                  to="/dashboard?q=protein"
                  className="tandav-tile min-h-[50px] px-4 py-2.5 rounded-xl bg-[#1F1F26] flex items-center justify-between gap-3 text-[16px] font-semibold text-[#F3F3F5]"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Dumbbell className="w-4 h-4 text-[#FF5A64] shrink-0" aria-hidden="true" />
                    <span>{t('collabRow1')}</span>
                  </span>
                  <ChevronRight className="w-5 h-5 text-[#8E909B]" aria-hidden="true" />
                </Link>

                <Link
                  to="/awareness"
                  className="tandav-tile min-h-[50px] px-4 py-2.5 rounded-xl bg-[#1F1F26] flex items-center justify-between gap-3 text-[16px] font-semibold text-[#F3F3F5]"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <SlidersHorizontal className="w-4 h-4 text-[#FF5A64] shrink-0" aria-hidden="true" />
                    <span>{t('collabRow2')}</span>
                  </span>
                  <ChevronRight className="w-5 h-5 text-[#8E909B]" aria-hidden="true" />
                </Link>
              </div>

              <a
                href="https://www.instagram.com/trinetra_tandav/"
                target="_blank"
                rel="noreferrer"
                className="min-h-[48px] w-full lg:w-auto inline-flex items-center justify-center gap-2.5 px-5 py-2.5 rounded-xl border border-[#E11D2E] hover:bg-[#2A1216] text-[16px] font-bold text-[#F3F3F5] transition duration-150"
              >
                <InstagramGlyph className="w-5 h-5 text-[#FF5A64] shrink-0" />
                <span>{t('followInsta')}</span>
              </a>
            </div>
          </div>
        </article>
      </section>

      {/* 4. FOOD TYPES & POPULAR FOODS */}
      <section aria-labelledby="popular-foods-heading" className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <h2
            id="popular-foods-heading"
            className="hidden lg:block font-display font-bold uppercase text-[42px] leading-none text-[#F3F3F5]"
          >
            {t('popularFoodsTitle')}
          </h2>
          <Link
            to="/compare"
            className="hidden lg:inline-flex items-center gap-1 min-h-[48px] text-[16px] font-bold text-[#FF5A64] hover:underline"
          >
            <span>{t('compareTwoFoods')}</span>
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>

        {/* Food Types Label (Mobile) + Horizontally Scrolling Chips */}
        <div className="space-y-2.5">
          <h3 className="lg:hidden font-display font-bold uppercase text-[28px] leading-none text-[#F3F3F5]">
            {t('foodTypesTitle')}
          </h3>

          <div
            className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1"
            role="tablist"
            aria-label={t('foodTypesTitle')}
          >
            {FOOD_TYPE_CHIPS.map((chip) => {
              const active = selectedType === chip.slug;
              return (
                <button
                  key={chip.slug || 'all'}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setSelectedType(chip.slug)}
                  className={`min-h-[48px] px-4 py-2 rounded-xl text-[16px] font-bold shrink-0 transition duration-150 ${
                    active
                      ? 'bg-[#F3F3F5] text-[#0D0D10]'
                      : 'bg-[#17171C] border border-[#2C2C34] text-[#CFD0D7] hover:bg-[#1F1F26]'
                  }`}
                >
                  {lang === 'hi' ? chip.labelHi : chip.labelEn}
                </button>
              );
            })}
          </div>
        </div>

        {/* Mobile Popular Foods Header */}
        <div className="flex lg:hidden items-center justify-between pt-1">
          <h3 className="font-display font-bold uppercase text-[28px] leading-none text-[#F3F3F5]">
            {t('popularFoodsTitle')}
          </h3>
          <Link
            to="/dashboard"
            className="min-h-[48px] inline-flex items-center text-[15px] font-bold text-[#FF5A64]"
          >
            {t('seeAll')}
          </Link>
        </div>

        {/* Mobile List Rows */}
        <div className="md:hidden space-y-3">
          {displayedFoods.map((p) => {
            const target = p.barcode ? `/product/${p.barcode}` : `/product/id/${p.id}`;
            return (
              <Link
                key={p.id || p.barcode}
                to={target}
                className="tandav-tile min-h-[84px] rounded-2xl p-3 flex items-center gap-3.5"
              >
                <div className="w-16 h-16 rounded-xl bg-[#1F1F26] border border-[#2C2C34] flex items-center justify-center overflow-hidden shrink-0">
                  {p.image_url ? (
                    <img src={p.image_url} alt={p.name} className="w-full h-full object-cover" loading="lazy" />
                  ) : (
                    <span className="flex flex-col items-center text-[11px] font-semibold text-[#8E909B]">
                      <Package className="w-4 h-4 mb-0.5" aria-hidden="true" />
                      Pack
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[18px] font-bold text-[#F3F3F5] leading-snug truncate">
                    {lang === 'hi' && p.name_hi ? p.name_hi : p.name}
                  </p>
                  <p className="text-[15px] text-[#B4B6C0] truncate">
                    {p.brand_name || 'Verified'} · {p.category_name}
                  </p>
                </div>
                <ChevronRight className="w-5 h-5 text-[#8E909B] shrink-0" aria-hidden="true" />
              </Link>
            );
          })}
        </div>

        {/* Desktop 4-Column Product Grid */}
        <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-4 gap-4">
          {displayedFoods.slice(0, 4).map((p) => {
            const target = p.barcode ? `/product/${p.barcode}` : `/product/id/${p.id}`;
            return (
              <Link
                key={p.id || p.barcode}
                to={target}
                className="tandav-tile rounded-2xl overflow-hidden flex flex-col justify-between"
              >
                <div className="h-44 bg-[#1F1F26] border-b border-[#2C2C34] flex items-center justify-center overflow-hidden">
                  {p.image_url ? (
                    <img src={p.image_url} alt={p.name} className="w-full h-full object-cover" loading="lazy" />
                  ) : (
                    <span className="flex flex-col items-center gap-1 text-[14px] font-medium text-[#8E909B]">
                      <Package className="w-6 h-6" aria-hidden="true" />
                      Pack photo
                    </span>
                  )}
                </div>
                <div className="p-4 space-y-1.5">
                  <p className="text-[14px] text-[#B4B6C0] truncate">
                    {p.brand_name || 'Verified'} · {p.category_name}
                  </p>
                  <h3 className="text-[18px] font-bold text-[#F3F3F5] leading-snug line-clamp-2">
                    {lang === 'hi' && p.name_hi ? p.name_hi : p.name}
                  </h3>
                  <span className="pt-1 inline-flex items-center gap-1 text-[15px] font-semibold text-[#FF5A64]">
                    <span>{t('seeHealthyLink')}</span>
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>

        {loadingProducts && catalogProducts.length === 0 && (
          <p className="sr-only" role="status">
            Loading verified products...
          </p>
        )}
      </section>
    </div>
  );
}
