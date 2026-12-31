import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Camera,
  ChevronRight,
  Droplets,
  Dumbbell,
  Flame,
  Heart,
  Mic,
  Package,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import { getGuestFoodLogs, summarizeFoodLogs } from '../utils/intakeStorage';
import { playFeedbackSound, triggerHaptic } from '../utils/feedback';

const QUICK_POPULAR = [
  { id: 1, barcode: '8901058851755', name: 'Masala Instant Noodles', brand_name: 'Maggi', category_name: 'Packed food' },
  { id: 4, barcode: '8906064651015', name: 'Crunchy Peanut Butter', brand_name: 'Pintola', category_name: 'Spreads' },
  { id: 3, barcode: '3017620422003', name: 'Nutella Hazelnut Spread', brand_name: 'Ferrero', category_name: 'Sweets' },
  { id: 2, barcode: '5449000000996', name: 'Coca-Cola Original Taste', brand_name: 'Coca-Cola', category_name: 'Drink' },
];

const GOAL_META = {
  lose_fat: { label: 'Lose fat', calTarget: 1700, proteinTarget: 85, icon: Flame },
  build_muscle: { label: 'Build muscle', calTarget: 2400, proteinTarget: 110, icon: Dumbbell },
  eat_better: { label: 'Eat better', calTarget: 2000, proteinTarget: 70, icon: Sparkles },
  stay_healthy: { label: 'Stay healthy', calTarget: 2000, proteinTarget: 65, icon: Heart },
};

export default function Home() {
  const { lang, user, goal, setGoal, todayWaterMl, adjustWater, intakeVersion, t } = useApp();
  const navigate = useNavigate();

  const [searchInput, setSearchInput] = useState('');
  const [todaySummary, setTodaySummary] = useState(() => summarizeFoodLogs(getGuestFoodLogs()).today_totals);
  const [popularFoods, setPopularFoods] = useState(QUICK_POPULAR);

  const firstName = useMemo(() => {
    const raw = user?.full_name?.trim();
    return raw ? raw.split(/\s+/)[0] : '';
  }, [user]);

  const activeGoalKey = useMemo(() => {
    const ng = user?.nutrition_goal?.goal_type;
    const pg = user?.preferences?.weight_goal;
    const pick = ng || pg;
    if (pick && GOAL_META[pick]) return pick;
    return goal && GOAL_META[goal] ? goal : 'build_muscle';
  }, [user, goal]);

  const goalInfo = useMemo(() => {
    const base = GOAL_META[activeGoalKey] || GOAL_META.stay_healthy;
    const ng = user?.nutrition_goal;
    if (ng) {
      return {
        ...base,
        calTarget: ng.daily_calories_kcal || base.calTarget,
        proteinTarget: ng.daily_protein_g || base.proteinTarget,
      };
    }
    return base;
  }, [activeGoalKey, user]);

  useEffect(() => {
    if (user) {
      api
        .get('/intake?days=1')
        .then((r) => {
          if (r.data?.today_totals) setTodaySummary(r.data.today_totals);
        })
        .catch(() => setTodaySummary(summarizeFoodLogs(getGuestFoodLogs()).today_totals));
    } else {
      setTodaySummary(summarizeFoodLogs(getGuestFoodLogs()).today_totals);
    }
  }, [user, intakeVersion]);

  useEffect(() => {
    api
      .get('/products/search?page_size=4')
      .then((r) => {
        if (Array.isArray(r.data) && r.data.length > 0) {
          setPopularFoods(r.data.slice(0, 4));
        }
      })
      .catch(() => {});
  }, []);

  const handleQuickSearch = (e) => {
    e.preventDefault();
    const val = searchInput.trim();
    if (!val) return;
    if (/^[A-Za-z0-9-]{4,32}$/.test(val) && /\d/.test(val)) {
      navigate(`/product/${encodeURIComponent(val)}`);
    } else {
      navigate(`/dashboard?q=${encodeURIComponent(val)}`);
    }
  };

  const handleWaterPlus = () => {
    adjustWater(250);
    triggerHaptic(25);
    playFeedbackSound('logged');
  };

  const calPct = Math.min(100, Math.round(((todaySummary.calories || 0) / goalInfo.calTarget) * 100));
  const protPct = Math.min(100, Math.round(((todaySummary.protein_g || 0) / goalInfo.proteinTarget) * 100));
  const waterGlasses = Math.round((todayWaterMl || 0) / 250);

  return (
    <div className="max-w-[960px] mx-auto px-4 sm:px-6 pt-5 sm:pt-8 pb-10 space-y-6 sm:space-y-8">
      {/* 1. CALM PERSONAL COMPANION HERO */}
      <section aria-labelledby="home-greeting" className="rounded-[26px] bg-[#17171C] border border-[#2C2C34] p-5 sm:p-8 space-y-5">
        <div className="space-y-2">
          <p className="text-[15px] sm:text-[17px] font-medium text-[#CFD0D7]">
            <span className="text-[#E8B04B] font-semibold">ॐ नमः शिवाय</span>
            <span className="text-[#8E909B] mx-2" aria-hidden="true">·</span>
            <span>
              {t('namaste')}
              {firstName ? `, ${firstName}` : ''}
            </span>
          </p>

          <h1
            id="home-greeting"
            className="font-display font-bold uppercase text-[42px] sm:text-[58px] leading-[0.94] tracking-tight text-[#F3F3F5]"
          >
            {t('homeQuestion')}
          </h1>

          <p className="text-[16px] sm:text-[18px] text-[#B4B6C0] max-w-xl">
            {t('heroSupport')}
          </p>
        </div>

        {/* Dominant Primary + Voice Secondary Actions */}
        <div className="grid sm:grid-cols-12 gap-3">
          <Link
            to="/scan"
            className="sm:col-span-7 min-h-[64px] rounded-2xl bg-[#E11D2E] hover:bg-[#c81828] active:scale-[0.99] text-white font-bold text-[19px] inline-flex items-center justify-center gap-3 px-6 transition duration-150"
          >
            <Camera className="w-6 h-6 shrink-0" aria-hidden="true" />
            <span>{t('scanFoodBtn')}</span>
          </Link>

          <Link
            to="/netra-ai?voice=1"
            className="sm:col-span-5 min-h-[64px] rounded-2xl bg-[#1F1F26] hover:bg-[#272730] border border-[#2C2C34] hover:border-[#E11D2E] text-[#F3F3F5] font-bold text-[18px] inline-flex items-center justify-center gap-2.5 px-5 transition duration-150"
          >
            <Mic className="w-5 h-5 text-[#FF5A64] shrink-0" aria-hidden="true" />
            <span>{t('askAhaarBtn')}</span>
          </Link>
        </div>

        {/* Fast Search / Photo Label Fallback */}
        <form onSubmit={handleQuickSearch} className="space-y-2">
          <div className="relative flex items-center">
            <Search className="w-5 h-5 text-[#8E909B] absolute left-4 pointer-events-none" aria-hidden="true" />
            <input
              type="text"
              aria-label={t('searchLabel')}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={t('manualPlaceholder')}
              className="w-full min-h-[50px] pl-12 pr-24 py-2.5 rounded-2xl bg-[#0D0D10] border border-[#3A3A44] focus:border-[#E11D2E] focus:outline-none text-[16px] text-[#F3F3F5] placeholder:text-[#8E909B]"
            />
            <button
              type="submit"
              className="absolute right-1.5 min-h-[40px] px-4 rounded-xl bg-[#1F1F26] hover:bg-[#2C2C34] text-[14px] font-bold text-[#F3F3F5]"
            >
              {t('searchButton')}
            </button>
          </div>
          <div className="flex items-center justify-between text-[14px] text-[#B4B6C0] pt-0.5">
            <Link to="/scan-label" className="hover:text-[#F3F3F5] font-semibold">
              {t('scanLabelLink')}
            </Link>
            <Link to="/compare" className="hover:text-[#F3F3F5] font-semibold">
              {t('compareTwoFoods')} →
            </Link>
          </div>
        </form>
      </section>

      {/* 2. COMPACT "TODAY" PROGRESS */}
      <section aria-labelledby="today-heading" className="rounded-[24px] bg-[#17171C] border border-[#2C2C34] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h2 id="today-heading" className="font-display font-bold uppercase text-[28px] leading-none text-[#F3F3F5]">
              {t('todayTitle')}
            </h2>
            <button
              type="button"
              onClick={() => {
                const order = ['lose_fat', 'build_muscle', 'eat_better', 'stay_healthy'];
                const next = order[(order.indexOf(activeGoalKey) + 1) % order.length];
                setGoal(next);
              }}
              className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#2A1216] border border-[#E11D2E]/60 text-[13px] font-bold text-[#F3F3F5]"
              title="Tap to switch goal"
            >
              <goalInfo.icon className="w-3.5 h-3.5 text-[#FF5A64]" aria-hidden="true" />
              <span>{goalInfo.label}</span>
            </button>
          </div>

          <Link
            to="/tracker"
            className="min-h-[44px] inline-flex items-center gap-1 text-[15px] font-bold text-[#FF5A64] hover:underline"
          >
            <span>{t('viewMyDay')}</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
          {/* Calories */}
          <div className="rounded-2xl bg-[#1F1F26] border border-[#2C2C34] p-3.5 space-y-1.5">
            <p className="text-[13px] font-semibold text-[#B4B6C0]">{t('caloriesLabel')}</p>
            <p className="text-[19px] sm:text-[22px] font-extrabold text-[#F3F3F5] leading-tight">
              {todaySummary.calories || 0}
              <span className="text-[12px] font-normal text-[#8E909B]"> / {goalInfo.calTarget}</span>
            </p>
            <div className="h-1.5 rounded-full bg-[#0D0D10] overflow-hidden">
              <div className="h-full bg-[#E11D2E] rounded-full transition-all" style={{ width: `${calPct}%` }} />
            </div>
          </div>

          {/* Protein */}
          <div className="rounded-2xl bg-[#1F1F26] border border-[#2C2C34] p-3.5 space-y-1.5">
            <p className="text-[13px] font-semibold text-[#B4B6C0]">{t('protein')}</p>
            <p className="text-[19px] sm:text-[22px] font-extrabold text-[#F3F3F5] leading-tight">
              {todaySummary.protein_g || 0}g
              <span className="text-[12px] font-normal text-[#8E909B]"> / {goalInfo.proteinTarget}g</span>
            </p>
            <div className="h-1.5 rounded-full bg-[#0D0D10] overflow-hidden">
              <div className="h-full bg-[#2FBF71] rounded-full transition-all" style={{ width: `${protPct}%` }} />
            </div>
          </div>

          {/* Water with 1-tap +1 glass */}
          <div className="rounded-2xl bg-[#1F1F26] border border-[#2C2C34] p-3.5 flex flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between gap-1">
              <p className="text-[13px] font-semibold text-[#B4B6C0] flex items-center gap-1">
                <Droplets className="w-3.5 h-3.5 text-[#38BDF8]" aria-hidden="true" />
                {t('waterLabel')}
              </p>
            </div>
            <div className="flex items-center justify-between gap-1">
              <p className="text-[18px] sm:text-[20px] font-extrabold text-[#F3F3F5]">
                {waterGlasses} <span className="text-[12px] font-normal text-[#8E909B]">/ 8</span>
              </p>
              <button
                type="button"
                onClick={handleWaterPlus}
                aria-label="Add one glass of water"
                className="min-w-[36px] min-h-[36px] rounded-xl bg-[#0D0D10] border border-[#3A3A44] hover:border-[#2FBF71] text-[#2FBF71] flex items-center justify-center"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 3. QUICK CHECKS (4 Popular Foods) + COMPACT TRINETRA_TANDAV LINK */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold uppercase text-[26px] leading-none text-[#F3F3F5]">
            {t('popularFoodsTitle')}
          </h2>
          <Link to="/dashboard" className="text-[14px] font-bold text-[#FF5A64] hover:underline">
            {t('seeAll')} →
          </Link>
        </div>

        <div className="grid sm:grid-cols-2 gap-2.5">
          {popularFoods.map((p) => (
            <Link
              key={p.id || p.barcode}
              to={p.barcode ? `/product/${p.barcode}` : `/product/id/${p.id}`}
              className="tandav-tile min-h-[72px] rounded-2xl p-3.5 flex items-center gap-3"
            >
              <div className="w-12 h-12 rounded-xl bg-[#1F1F26] border border-[#2C2C34] flex items-center justify-center shrink-0 overflow-hidden">
                {p.image_url ? (
                  <img src={p.image_url} alt={p.name} className="w-full h-full object-cover" loading="lazy" />
                ) : (
                  <Package className="w-5 h-5 text-[#8E909B]" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[16px] font-bold text-[#F3F3F5] truncate">
                  {lang === 'hi' && p.name_hi ? p.name_hi : p.name}
                </p>
                <p className="text-[13px] text-[#B4B6C0] truncate">
                  {p.brand_name && p.brand_name !== 'Unknown Brand' ? p.brand_name : 'Verified Product'} · {p.category_name}
                </p>
              </div>
              <ChevronRight className="w-5 h-5 text-[#8E909B] shrink-0" aria-hidden="true" />
            </Link>
          ))}
        </div>
      </section>

      {/* Subtle Brand Collab Card */}
      <section className="rounded-2xl bg-[#17171C] border border-[#2C2C34] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <img
            src="/trinetra-tandav-logo.jpg"
            alt="Trinetra_Tandav"
            className="w-12 h-12 rounded-full object-cover ring-2 ring-[#E11D2E] shrink-0"
          />
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#E11D2E]">
              {t('inCollabLabel')} TRINETRA_TANDAV · BY AYUSH BAJPAI
            </p>
            <p className="text-[15px] font-semibold text-[#CFD0D7]">
              Train hard. Eat honest. Honest label checks &amp; gym food picks.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <Link
            to="/dashboard?q=protein"
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-[#1F1F26] border border-[#2C2C34] hover:border-[#E11D2E] text-[14px] font-bold text-[#F3F3F5]"
          >
            <Sparkles className="w-4 h-4 text-[#FF5A64]" /> Gym picks
          </Link>
          <a
            href="https://www.instagram.com/trinetra_tandav/"
            target="_blank"
            rel="noreferrer"
            className="min-h-[44px] inline-flex items-center px-4 rounded-xl border border-[#E11D2E] hover:bg-[#2A1216] text-[14px] font-bold text-[#F3F3F5]"
          >
            @trinetra_tandav
          </a>
        </div>
      </section>
    </div>
  );
}
