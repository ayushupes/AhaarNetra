import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronDown,
  Droplets,
  Minus,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import {
  addGuestFoodLog,
  deleteGuestFoodLog,
  getGuestFoodLogs,
  getWaterHistorySummary,
  MEAL_SLOTS,
  summarizeFoodLogs,
  todayIsoDate,
  updateGuestFoodLog,
} from '../utils/intakeStorage';
import { playFeedbackSound, triggerHaptic } from '../utils/feedback';

const QUICK_ADD_FOODS = [
  { id: 1, barcode: '8901058851755', name: 'Masala Instant Noodles', calories: 294, protein_g: 6.3, sugar_g: 2.1, sodium_mg: 720, grams: 70 },
  { id: 4, barcode: '8906064651015', name: 'Unsweetened Peanut Butter', calories: 192, protein_g: 9.0, sugar_g: 1.0, sodium_mg: 3, grams: 30 },
  { id: 6, barcode: '8901491101837', name: 'Nimbu Pani (Unsweetened)', calories: 15, protein_g: 0.2, sugar_g: 1.0, sodium_mg: 90, grams: 250 },
  { id: 5, barcode: '8901058000283', name: 'Atta Vegetable Noodles', calories: 270, protein_g: 7.5, sugar_g: 2.0, sodium_mg: 550, grams: 70 },
];

export default function Tracker() {
  const { user, goal, todayWaterMl, adjustWater, bumpIntakeVersion, intakeVersion } = useApp();
  const [logs, setLogs] = useState([]);
  const [summary, setSummary] = useState(() => summarizeFoodLogs([]));
  const [quickMeal, setQuickMeal] = useState('breakfast');
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [showFullReport, setShowFullReport] = useState(false);

  const targets = useMemo(() => {
    if (goal === 'lose_fat') return { calories: 1700, protein: 85 };
    if (goal === 'build_muscle') return { calories: 2400, protein: 110 };
    return { calories: 2000, protein: 60 };
  }, [goal]);

  const loadLogs = useCallback(async () => {
    if (user) {
      try {
        const res = await api.get('/intake?days=7');
        const list = res.data?.logs || [];
        setLogs(list);
        setSummary({
          today_totals: res.data.today_totals || summarizeFoodLogs(list).today_totals,
          period_totals: res.data.period_totals || summarizeFoodLogs(list).period_totals,
          active_days: new Set(list.map((l) => l.logged_date)).size,
        });
        return;
      } catch {
        // Fallback to local
      }
    }
    const localList = getGuestFoodLogs();
    setLogs(localList);
    setSummary(summarizeFoodLogs(localList));
  }, [user]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs, intakeVersion]);

  const todayDate = todayIsoDate();
  const todayLogs = useMemo(() => logs.filter((l) => l.logged_date === todayDate), [logs, todayDate]);
  const pastLogs = useMemo(() => logs.filter((l) => l.logged_date !== todayDate).slice(0, 6), [logs, todayDate]);

  const waterSummary = getWaterHistorySummary();
  const proteinWeekPct = Math.min(100, Math.round(((summary.period_totals?.protein_g || 0) / (targets.protein * 7)) * 100));
  const daysOnTrack = Math.min(7, summary.active_days || (todayLogs.length > 0 ? 1 : 0));

  let ahaarNoticed = 'Log your first meal or glass of water today to start your weekly rhythm.';
  if (todayLogs.length > 0 || summary.period_totals?.calories > 0) {
    if ((todayWaterMl || 0) < 1250 && (summary.today_totals?.protein_g || 0) >= targets.protein * 0.6) {
      ahaarNoticed = 'Your protein choices are strong today. Adding 2 more glasses of water will keep hydration on track.';
    } else if ((summary.today_totals?.protein_g || 0) < targets.protein * 0.4) {
      ahaarNoticed = 'Protein is running a bit light so far — peanut butter, hung curd, or chana can balance your day.';
    } else {
      ahaarNoticed = 'Steady balance across your meals this week. Keep checking labels for hidden added sugar.';
    }
  }

  const handleAdjustQuantity = async (item, multiplier) => {
    const nextQty = Math.max(10, Math.round(Number(item.quantity || 30) * multiplier * 10) / 10);
    if (user && typeof item.id === 'number') {
      await api.patch(`/intake/${item.id}`, { quantity_g_or_ml: nextQty }).catch(() => {});
    } else {
      const factor = nextQty / (Number(item.quantity) || 30);
      updateGuestFoodLog(item.id, {
        quantity: nextQty,
        calories: item.calories != null ? Math.round(item.calories * factor) : null,
        protein_g: item.protein_g != null ? Math.round(item.protein_g * factor * 10) / 10 : null,
        sugar_g: item.sugar_g != null ? Math.round(item.sugar_g * factor * 10) / 10 : null,
        sodium_mg: item.sodium_mg != null ? Math.round(item.sodium_mg * factor) : null,
      });
    }
    bumpIntakeVersion();
    loadLogs();
  };

  const handleMoveMeal = async (item, nextMeal) => {
    if (user && typeof item.id === 'number') {
      await api.patch(`/intake/${item.id}`, { meal_type: nextMeal }).catch(() => {});
    } else {
      updateGuestFoodLog(item.id, { meal_type: nextMeal });
    }
    loadLogs();
  };

  const handleDeleteLog = async (item) => {
    if (user && typeof item.id === 'number') {
      await api.delete(`/intake/${item.id}`).catch(() => {});
    } else {
      deleteGuestFoodLog(item.id);
    }
    bumpIntakeVersion();
    loadLogs();
  };

  const handleRepeatOrQuickAdd = async (food, slot = quickMeal) => {
    if (user && food.product_id) {
      await api.post('/intake', {
        product_id: food.product_id,
        quantity_g_or_ml: Number(food.quantity || food.grams || 30),
        unit: 'g',
        meal_type: slot,
      }).catch(() => {});
    } else if (user && food.id && !String(food.id).startsWith('g-')) {
      await api.post('/intake', {
        product_id: food.id,
        quantity_g_or_ml: Number(food.grams || 30),
        unit: 'g',
        meal_type: slot,
      }).catch(() => {});
    } else {
      addGuestFoodLog({
        product_id: food.product_id || food.id,
        barcode: food.barcode,
        product_name: food.product_name || food.name,
        meal_type: slot,
        amount: 1,
        unit: 'serving',
        grams: food.quantity || food.grams || 30,
        calories: food.calories,
        protein_g: food.protein_g,
        sugar_g: food.sugar_g,
        sodium_mg: food.sodium_mg,
      });
    }
    playFeedbackSound('logged');
    triggerHaptic(30);
    bumpIntakeVersion();
    setShowQuickAdd(false);
    loadLogs();
  };

  const todayCal = summary.today_totals?.calories || 0;
  const todayProt = summary.today_totals?.protein_g || 0;
  const waterGlasses = Math.round((todayWaterMl || 0) / 250);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold uppercase text-4xl sm:text-5xl text-[#F3F3F5] leading-none">
            YOUR <span className="text-[#E11D2E]">PROGRESS</span>
          </h1>
          <p className="text-sm text-[#B4B6C0] mt-1">
            Simple daily balance — no guilt, just clarity.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowQuickAdd((v) => !v)}
          className="min-h-[48px] inline-flex items-center gap-2 px-4 rounded-2xl bg-[#E11D2E] hover:bg-[#c81828] text-white text-sm font-bold transition"
        >
          <Plus className="w-4 h-4" /> Quick add food
        </button>
      </div>

      {/* Quick Add Drawer */}
      {showQuickAdd && (
        <section className="rounded-3xl bg-[#17171C] border border-[#E11D2E]/60 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-[#F3F3F5]">Add common food quickly</h2>
            <div className="flex gap-1.5">
              {MEAL_SLOTS.map((slot) => (
                <button
                  key={slot}
                  type="button"
                  onClick={() => setQuickMeal(slot)}
                  className={`px-3 py-1 rounded-full text-xs font-bold capitalize border ${
                    quickMeal === slot
                      ? 'bg-[#2A1216] border-[#E11D2E] text-[#F3F3F5]'
                      : 'bg-[#1F1F26] border-[#2C2C34] text-[#B4B6C0]'
                  }`}
                >
                  {slot}
                </button>
              ))}
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-2.5">
            {QUICK_ADD_FOODS.map((f) => (
              <button
                key={f.name}
                type="button"
                onClick={() => handleRepeatOrQuickAdd(f, quickMeal)}
                className="min-h-[56px] p-3 rounded-2xl bg-[#1F1F26] border border-[#2C2C34] hover:border-[#2FBF71] flex items-center justify-between text-left"
              >
                <div>
                  <p className="text-sm font-bold text-[#F3F3F5]">{f.name}</p>
                  <p className="text-xs text-[#B4B6C0]">{f.calories} kcal · {f.protein_g}g protein</p>
                </div>
                <Plus className="w-4 h-4 text-[#2FBF71]" />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 1. YOUR WEEK STORY CARD */}
      <section className="rounded-3xl bg-[#17171C] border border-[#2C2C34] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#B4B6C0]">Your week</p>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#F3F3F5]">
              {daysOnTrack}/7 days active
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setShowFullReport((v) => !v)}
            className="min-h-[40px] inline-flex items-center gap-1.5 text-xs font-bold text-[#FF5A64] hover:underline"
          >
            <span>See full report</span>
            <ChevronDown className={`w-4 h-4 transition ${showFullReport ? 'rotate-180' : ''}`} />
          </button>
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          <div className="rounded-2xl bg-[#1F1F26] border border-[#2C2C34] p-3.5 space-y-1.5">
            <div className="flex justify-between text-xs font-bold">
              <span className="text-[#B4B6C0]">Today&apos;s calories</span>
              <span className="text-[#F3F3F5]">{todayCal} / {targets.calories} kcal</span>
            </div>
            <div className="h-2 rounded-full bg-[#0D0D10] overflow-hidden">
              <div
                className="h-full bg-[#E11D2E] rounded-full"
                style={{ width: `${Math.min(100, Math.round((todayCal / targets.calories) * 100))}%` }}
              />
            </div>
          </div>

          <div className="rounded-2xl bg-[#1F1F26] border border-[#2C2C34] p-3.5 space-y-1.5">
            <div className="flex justify-between text-xs font-bold">
              <span className="text-[#B4B6C0]">Protein this week</span>
              <span className="text-[#2FBF71]">{proteinWeekPct}%</span>
            </div>
            <div className="h-2 rounded-full bg-[#0D0D10] overflow-hidden">
              <div className="h-full bg-[#2FBF71] rounded-full" style={{ width: `${proteinWeekPct}%` }} />
            </div>
          </div>

          <div className="rounded-2xl bg-[#1F1F26] border border-[#2C2C34] p-3.5 flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-[#B4B6C0] flex items-center gap-1">
                <Droplets className="w-3.5 h-3.5 text-[#38BDF8]" /> Water today
              </p>
              <p className="text-base font-extrabold text-[#F3F3F5]">
                {waterGlasses} glasses ({todayWaterMl} ml)
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Remove water glass"
                onClick={() => adjustWater(-250)}
                className="min-w-[36px] min-h-[36px] rounded-xl bg-[#0D0D10] border border-[#3A3A44] flex items-center justify-center"
              >
                <Minus className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Add water glass"
                onClick={() => {
                  adjustWater(250);
                  playFeedbackSound('logged');
                }}
                className="min-w-[36px] min-h-[36px] rounded-xl bg-[#0D0D10] border border-[#2FBF71]/60 text-[#2FBF71] flex items-center justify-center"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Ahaar noticed */}
        <div className="rounded-2xl bg-[#2A1216]/70 border border-[#E11D2E]/40 p-4 flex items-start gap-3">
          <Sparkles className="w-5 h-5 text-[#FF5A64] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-0.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#FF5A64]">Ahaar noticed</p>
            <p className="text-sm text-[#F3F3F5] leading-relaxed">{ahaarNoticed}</p>
          </div>
        </div>

        {showFullReport && (
          <div className="pt-2 border-t border-[#2C2C34] grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[#1F1F26]">
              <p className="text-[#B4B6C0]">Today Protein</p>
              <p className="text-base font-extrabold text-[#F3F3F5]">{todayProt}g</p>
            </div>
            <div className="p-3 rounded-xl bg-[#1F1F26]">
              <p className="text-[#B4B6C0]">Today Sugar</p>
              <p className="text-base font-extrabold text-[#F3F3F5]">{summary.today_totals?.sugar_g || 0}g</p>
            </div>
            <div className="p-3 rounded-xl bg-[#1F1F26]">
              <p className="text-[#B4B6C0]">Today Sodium</p>
              <p className="text-base font-extrabold text-[#F3F3F5]">{summary.today_totals?.sodium_mg || 0}mg</p>
            </div>
            <div className="p-3 rounded-xl bg-[#1F1F26]">
              <p className="text-[#B4B6C0]">7-Day Water Avg</p>
              <p className="text-base font-extrabold text-[#F3F3F5]">{waterSummary.avgPct}%</p>
            </div>
          </div>
        )}
      </section>

      {/* 2. TODAY'S MEALS: Breakfast | Lunch | Snacks | Dinner */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold uppercase text-2xl text-[#F3F3F5]">
            TODAY&apos;S FOOD LOG
          </h2>
          <Link to="/scan" className="text-xs font-bold text-[#FF5A64] hover:underline">
            + Scan to add food
          </Link>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          {MEAL_SLOTS.map((slot) => {
            const slotItems = todayLogs.filter((i) => (i.meal_type || 'snacks') === slot);
            return (
              <div key={slot} className="rounded-2xl bg-[#17171C] border border-[#2C2C34] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-sm uppercase tracking-wider text-[#F3F3F5]">
                    {slot}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickMeal(slot);
                      setShowQuickAdd(true);
                    }}
                    className="text-xs font-bold text-[#FF5A64] hover:underline"
                  >
                    + Add
                  </button>
                </div>

                {slotItems.length === 0 ? (
                  <p className="text-xs text-[#8E909B]">Nothing logged for {slot} yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {slotItems.map((item) => (
                      <div key={item.id} className="p-3 rounded-xl bg-[#1F1F26] border border-[#2C2C34] space-y-2 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-bold text-[#F3F3F5]">{item.product_name}</p>
                            <p className="text-[#B4B6C0]">
                              {item.quantity}g · {item.calories ?? 0} kcal · {item.protein_g ?? 0}g protein
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteLog(item)}
                            aria-label={`Remove ${item.product_name}`}
                            className="p-1.5 text-[#8E909B] hover:text-[#FF5A64]"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleAdjustQuantity(item, 0.5)}
                              className="px-2 py-1 rounded bg-[#0D0D10] border border-[#3A3A44] text-[11px] font-bold"
                            >
                              ½×
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAdjustQuantity(item, 1.5)}
                              className="px-2 py-1 rounded bg-[#0D0D10] border border-[#3A3A44] text-[11px] font-bold"
                            >
                              +50%
                            </button>
                          </div>
                          <select
                            aria-label={`Move ${item.product_name} meal slot`}
                            value={item.meal_type || 'snacks'}
                            onChange={(e) => handleMoveMeal(item, e.target.value)}
                            className="px-2 py-1 rounded bg-[#0D0D10] border border-[#3A3A44] text-[11px] font-semibold text-[#CFD0D7]"
                          >
                            {MEAL_SLOTS.map((m) => (
                              <option key={m} value={m}>
                                Move: {m}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Repeat Previous Meals */}
      {pastLogs.length > 0 && (
        <section className="rounded-2xl bg-[#17171C] border border-[#2C2C34] p-4 space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#B4B6C0]">
            Repeat from earlier this week
          </h3>
          <div className="flex flex-wrap gap-2">
            {pastLogs.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleRepeatOrQuickAdd(item, item.meal_type || 'snacks')}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1F1F26] border border-[#2C2C34] hover:border-[#2FBF71] text-xs font-semibold text-[#F3F3F5]"
              >
                <RefreshCw className="w-3 h-3 text-[#2FBF71]" />
                <span>{item.product_name}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
