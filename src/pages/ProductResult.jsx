import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  Camera,
  Check,
  CheckCircle2,
  ChefHat,
  ChevronDown,
  ChevronLeft,
  Clock,
  ExternalLink,
  GitCompare,
  Heart,
  Info,
  MessageSquare,
  Minus,
  Plus,
  Share2,
  ShieldAlert,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { api, cacheProductOffline, getOfflineCachedProduct, recordGuestScan } from '../services/api';
import { useApp } from '../context/AppContext';
import { formatDateLocale, formatNumberLocale } from '../translations/translations';
import { ScoreGauge } from '../components/ScoreGauge';
import { BandBadge, RiskBadge } from '../components/RiskBadge';
import { ShareCardModal } from '../components/ShareCardModal';
import { addGuestFoodLog, MEAL_SLOTS } from '../utils/intakeStorage';
import { playFeedbackSound, speakShort, stopSpeaking, triggerHaptic } from '../utils/feedback';
import { trackEvent } from '../utils/analytics';

const HUMAN_UNITS = [
  { value: 'serving', label: 'serving', defaultGrams: 30 },
  { value: 'packet', label: 'packet', defaultGrams: 60 },
  { value: 'piece', label: 'piece', defaultGrams: 25 },
  { value: 'biscuit', label: 'biscuit', defaultGrams: 10 },
  { value: 'slice', label: 'slice', defaultGrams: 30 },
  { value: 'roti', label: 'roti', defaultGrams: 40 },
  { value: 'katori', label: 'katori', defaultGrams: 150 },
  { value: 'bowl', label: 'bowl', defaultGrams: 250 },
  { value: 'glass', label: 'glass', defaultGrams: 250 },
  { value: 'cup', label: 'cup', defaultGrams: 240 },
  { value: 'tbsp', label: 'tbsp', defaultGrams: 15 },
  { value: 'tsp', label: 'tsp', defaultGrams: 5 },
  { value: 'plate', label: 'plate', defaultGrams: 350 },
  { value: 'g', label: 'g', defaultGrams: 1 },
  { value: 'ml', label: 'ml', defaultGrams: 1 },
];

function unitToGrams(unit, amount, product) {
  const amt = Math.max(0.25, Number(amount) || 1);
  if (unit === 'serving') return amt * (product?.serving_size_g || 30);
  if (unit === 'packet') return amt * (product?.package_quantity_g || Math.max(product?.serving_size_g || 30, 50));
  const found = HUMAN_UNITS.find((u) => u.value === unit);
  return amt * (found ? found.defaultGrams : 30);
}

export default function ProductResult() {
  const { barcode, id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, jurisdiction, lang, t, toggleCompareProduct, compareBasket, bumpIntakeVersion } = useApp();

  const [analysis, setAnalysis] = useState(null);
  const [alternatives, setAlternatives] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorInfo, setErrorInfo] = useState(null);
  const [activeTab, setActiveTab] = useState('alternatives'); // 'alternatives' | 'nutrition' | 'ingredients' | 'details' | 'community'
  const [isFavorite, setIsFavorite] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [expandedIng, setExpandedIng] = useState(null);
  const [speakingId, setSpeakingId] = useState(null);

  // Consumed Quantity State (defaults to 1 serving, never 100g)
  const [qtyAmount, setQtyAmount] = useState(1);
  const [qtyUnit, setQtyUnit] = useState('serving');
  const [customInputOpen, setCustomInputOpen] = useState(false);
  const [quantityConfirmed, setQuantityConfirmed] = useState(false);
  const [qtyResult, setQtyResult] = useState(null);

  // Add to My Day state
  const [mealType, setMealType] = useState(() => {
    const h = new Date().getHours();
    if (h < 11) return 'breakfast';
    if (h < 16) return 'lunch';
    if (h < 19) return 'snacks';
    return 'dinner';
  });
  const [intakeSavedMsg, setIntakeSavedMsg] = useState('');

  // Community review & correction state
  const [reviewForm, setReviewForm] = useState({ rating: 5, comment: '' });
  const [correctionText, setCorrectionText] = useState('');
  const [statusBanner, setStatusBanner] = useState('');

  useEffect(() => {
    return () => stopSpeaking();
  }, []);

  useEffect(() => {
    let active = true;
    const loadProduct = async () => {
      setLoading(true);
      setErrorInfo(null);
      const scanMethod = searchParams.get('method') || 'manual';

      try {
        const endpoint = barcode
          ? `/products/barcode/${encodeURIComponent(barcode)}?jurisdiction=${jurisdiction}&scan_method=${scanMethod}`
          : `/products/${id}?jurisdiction=${jurisdiction}`;
        const res = await api.get(endpoint);
        if (!active) return;

        setAnalysis(res.data);
        setQtyResult(res.data.quantity_guidance);
        const prod = res.data.product;
        const defaultUnit = prod?.category_slug === 'beverages' ? 'glass' : 'serving';
        setQtyUnit(defaultUnit);
        setQtyAmount(1);
        setQuantityConfirmed(false);

        trackEvent('result_viewed', { category: prod?.category_slug || 'unknown', method: scanMethod });
        recordGuestScan(prod);
        if (prod?.barcode) {
          cacheProductOffline(prod.barcode, res.data);
        }

        // Recalculate for 1 default unit cleanly
        api
          .post('/quantity/calculate', {
            product_id: prod.id,
            amount: 1,
            unit: defaultUnit,
          })
          .then((qr) => active && setQtyResult(qr.data))
          .catch(() => {});

        api
          .post('/recommendations', { product_id: prod.id, jurisdiction, limit: 6 })
          .then((r) => active && setAlternatives(r.data.recommendations || []))
          .catch(() => {});

        api
          .get(`/reviews/${prod.id}`)
          .then((r) => active && setReviews(r.data || []))
          .catch(() => {});
      } catch (err) {
        if (!active) return;
        if (barcode && !navigator.onLine) {
          const cached = getOfflineCachedProduct(barcode);
          if (cached) {
            setAnalysis(cached);
            setQtyResult(cached.quantity_guidance);
            setLoading(false);
            return;
          }
        }
        const detail = err.response?.data?.detail;
        if (err.response?.status === 404) {
          setErrorInfo({
            kind: 'not_found',
            message:
              detail?.message ||
              "We couldn't find this barcode yet. Snap a photo of the nutrition label so we can read it for you.",
          });
        } else if (err.response?.status === 400) {
          setErrorInfo({ kind: 'invalid', message: detail || 'That barcode looks incomplete. Check the digits and try again.' });
        } else {
          setErrorInfo({
            kind: 'network',
            message: 'Could not reach the server right now. Check your internet and tap Try again.',
          });
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    loadProduct();
    return () => {
      active = false;
    };
  }, [barcode, id, jurisdiction, searchParams]);

  const recalcQuantity = async (nextAmt, nextUnit) => {
    const val = Number(nextAmt);
    if (!analysis?.product || !val || val <= 0) return;
    setQuantityConfirmed(true);
    trackEvent('quantity_changed', { unit: nextUnit });
    try {
      const res = await api.post('/quantity/calculate', {
        product_id: analysis.product.id,
        amount: val,
        unit: nextUnit,
      });
      setQtyResult(res.data);
    } catch {
      // Deterministic client preview remains active
    }
  };

  const applyQuantity = (nextAmt, nextUnit = qtyUnit) => {
    const clamped = Math.max(0.25, Math.min(5000, Math.round(Number(nextAmt) * 100) / 100));
    setQtyAmount(clamped);
    setQtyUnit(nextUnit);
    recalcQuantity(clamped, nextUnit);
  };

  const consumedGrams = useMemo(
    () => Math.round(unitToGrams(qtyUnit, qtyAmount, analysis?.product) * 10) / 10,
    [qtyUnit, qtyAmount, analysis]
  );

  // Instant deterministic consumed nutrition (synced with backend qtyResult when available)
  const consumedNutrition = useMemo(() => {
    const nutri = analysis?.product?.nutrition;
    if (!nutri) return null;
    const f = consumedGrams / 100;
    const calc = (v) => (v !== null && v !== undefined ? Math.round(Number(v) * f * 10) / 10 : null);
    return {
      calories: calc(nutri.energy_kcal),
      protein: calc(nutri.protein_g),
      fiber: calc(nutri.fiber_g),
      sugar: calc(nutri.added_sugar_g ?? nutri.total_sugar_g),
      addedSugar: calc(nutri.added_sugar_g),
      totalSugar: calc(nutri.total_sugar_g),
      sodium: calc(nutri.sodium_mg),
      satFat: calc(nutri.saturated_fat_g),
      transFat: calc(nutri.trans_fat_g),
    };
  }, [analysis, consumedGrams]);

  const handleLogIntake = async (targetProd = null, customGrams = null, customAmt = null, customUnit = null, customMeal = mealType) => {
    const prod = targetProd || analysis?.product;
    if (!prod) return;
    const grams = customGrams || consumedGrams;
    const factor = grams / 100;
    const n = prod.nutrition || {};
    const cal = n.energy_kcal != null ? Math.round(n.energy_kcal * factor) : consumedNutrition?.calories ?? null;
    const prot = n.protein_g != null ? Math.round(n.protein_g * factor * 10) / 10 : consumedNutrition?.protein ?? null;
    const sug = (n.added_sugar_g ?? n.total_sugar_g) != null ? Math.round((n.added_sugar_g ?? n.total_sugar_g) * factor * 10) / 10 : consumedNutrition?.sugar ?? null;
    const sod = n.sodium_mg != null ? Math.round(n.sodium_mg * factor) : consumedNutrition?.sodium ?? null;

    if (user) {
      try {
        await api.post('/intake', {
          product_id: prod.id,
          quantity_g_or_ml: customAmt || qtyAmount,
          unit: customUnit || qtyUnit,
          meal_type: customMeal,
        });
      } catch {
        // Fallback to local guest log if offline
        addGuestFoodLog({
          product_id: prod.id,
          barcode: prod.barcode,
          product_name: prod.name,
          meal_type: customMeal,
          amount: customAmt || qtyAmount,
          unit: customUnit || qtyUnit,
          grams,
          calories: cal,
          protein_g: prot,
          sugar_g: sug,
          sodium_mg: sod,
        });
      }
    } else {
      addGuestFoodLog({
        product_id: prod.id,
        barcode: prod.barcode,
        product_name: prod.name,
        meal_type: customMeal,
        amount: customAmt || qtyAmount,
        unit: customUnit || qtyUnit,
        grams,
        calories: cal,
        protein_g: prot,
        sugar_g: sug,
        sodium_mg: sod,
      });
    }

    bumpIntakeVersion();
    playFeedbackSound('logged');
    triggerHaptic([30, 30, 40]);
    trackEvent('food_logged', { meal_type: customMeal, category: prod.category_slug });
    setIntakeSavedMsg(`Added to ${customMeal} (${grams}g) ✓`);
    setTimeout(() => setIntakeSavedMsg(''), 3500);
  };

  const handleFavorite = async () => {
    if (!user) {
      navigate('/auth');
      return;
    }
    try {
      if (isFavorite) {
        await api.delete(`/favorites/${analysis.product.id}`);
        setIsFavorite(false);
      } else {
        await api.post(`/favorites/${analysis.product.id}`);
        setIsFavorite(true);
      }
    } catch {
      // Ignore
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!user) return navigate('/auth');
    try {
      await api.post(`/reviews/${analysis.product.id}`, reviewForm);
      setReviewForm({ rating: 5, comment: '' });
      setStatusBanner('Review submitted for moderation.');
    } catch {
      setStatusBanner('Failed to submit review.');
    }
  };

  const handleSubmitCorrection = async (e) => {
    e.preventDefault();
    if (!correctionText.trim()) return;
    try {
      await api.post('/reports', {
        product_id: analysis.product.id,
        barcode: analysis.product.barcode,
        report_type: 'correction',
        payload: { note: correctionText.trim() },
      });
      setCorrectionText('');
      setStatusBanner('Label correction submitted for verification.');
    } catch {
      setStatusBanner('Could not submit correction.');
    }
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-5 animate-pulse" aria-busy="true">
        <div className="h-32 rounded-3xl bg-[#17171C] border border-[#2C2C34]" />
        <div className="h-52 rounded-3xl bg-[#17171C] border border-[#2C2C34]" />
        <p className="text-center text-sm text-[#B4B6C0]">Checking food & serving details...</p>
      </div>
    );
  }

  if (errorInfo) {
    return (
      <div className="max-w-lg mx-auto px-4 py-14 text-center">
        <div className="rounded-3xl bg-[#17171C] border border-[#2C2C34] p-7 space-y-4">
          <AlertTriangle className="w-10 h-10 text-[#F2B33D] mx-auto" />
          <h1 className="text-xl font-extrabold text-[#F3F3F5]">
            {errorInfo.kind === 'not_found' ? "Couldn't find this barcode" : 'Unable to load food'}
          </h1>
          <p className="text-sm text-[#B4B6C0]">{errorInfo.message}</p>
          <div className="flex flex-col sm:flex-row justify-center gap-3 pt-2">
            <Link
              to={`/scan-label${barcode ? `?barcode=${encodeURIComponent(barcode)}` : ''}`}
              className="min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-[#E11D2E] text-white font-bold text-sm"
            >
              <Camera className="w-4 h-4" /> Take Photo of Label
            </Link>
            <Link
              to="/scan"
              className="min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-[#1F1F26] border border-[#2C2C34] font-bold text-sm text-[#F3F3F5]"
            >
              Try Another Scan
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const { product, health_score: score, ingredients_analysis: ingredients, personalized_notices: notices, recall_alerts: recalls, data_provenance: prov } = analysis;
  const inCompare = compareBasket.some((p) => p.id === product.id);
  const nutri = product.nutrition;

  const nutrientFlags = qtyResult?.nutrient_flags || [];
  const dangerNutrients = nutrientFlags.filter((f) => f.severity === 'danger');
  const warningNutrients = nutrientFlags.filter((f) => f.severity === 'warning');
  const dangerIngredients = (ingredients || []).filter((i) =>
    /High concern|Restricted/i.test(i.risk_classification || '')
  );
  const servingRec = qtyResult?.serving_recommendation;

  // Simple Contextual Verdict
  let fitLabel = 'Consider an alternative';
  let fitTone = 'bg-[#2A1216] border-[#F0444F] text-[#FF5A64]';
  let FitIcon = ShieldAlert;
  if (score?.is_sufficient_data === false) {
    fitLabel = 'Verify full label';
    fitTone = 'bg-[#1F1F26] border-[#2C2C34] text-[#CFD0D7]';
    FitIcon = Info;
  } else if (score?.overall_score >= 70 && dangerNutrients.length === 0) {
    fitLabel = 'Good fit';
    fitTone = 'bg-emerald-950/50 border-[#2FBF71]/60 text-[#2FBF71]';
    FitIcon = CheckCircle2;
  } else if (score?.overall_score >= 48 && dangerNutrients.length <= 1) {
    fitLabel = 'Okay occasionally';
    fitTone = 'bg-amber-950/50 border-[#F2B33D]/60 text-[#F2B33D]';
    FitIcon = AlertTriangle;
  }

  // What's Good (clean factual points)
  const goodPoints = [];
  if (consumedNutrition?.protein >= 5) goodPoints.push(`${consumedNutrition.protein}g protein`);
  if (consumedNutrition?.fiber >= 2.5) goodPoints.push(`${consumedNutrition.fiber}g useful fiber`);
  if (nutri?.trans_fat_g !== null && nutri?.trans_fat_g !== undefined && nutri.trans_fat_g <= 0.1) {
    goodPoints.push('no industrial trans fat');
  }
  if (consumedNutrition?.sugar !== null && consumedNutrition.sugar <= 3) {
    goodPoints.push('low in sugar');
  }
  if (goodPoints.length === 0 && product.is_homemade_alternative) {
    goodPoints.push('whole homemade ingredients');
  }

  // Watch Out (harmful points first with danger severity)
  const watchOutPoints = [
    ...dangerNutrients.map((f) => ({ text: `${f.label}: ${f.value_text} (${f.daily_pct ?? '?'}% of day)`, danger: true, detail: f.reason })),
    ...dangerIngredients.map((i) => ({ text: `${i.name} (${i.risk_classification})`, danger: true, detail: i.classification_rationale })),
    ...warningNutrients.map((f) => ({ text: `${f.label}: ${f.value_text}`, danger: false, detail: f.reason })),
  ];

  const handleListenExplanation = () => {
    if (speakingId === 'main') {
      stopSpeaking();
      setSpeakingId(null);
      return;
    }
    const servingTxt = `${qtyAmount} ${qtyUnit} (${consumedGrams} grams)`;
    const calTxt = consumedNutrition?.calories != null ? `${consumedNutrition.calories} calories` : '';
    const watchTxt = watchOutPoints.length
      ? `Watch out for: ${watchOutPoints.slice(0, 2).map((w) => w.text).join(', ')}.`
      : 'No major nutrient excesses flagged at this serving.';
    const goodTxt = goodPoints.length ? `Good points: ${goodPoints.join(', ')}.` : '';
    const recTxt = servingRec?.recommended_serving_text || '';
    const speech = `${product.name}. For ${servingTxt}${calTxt ? `, about ${calTxt}` : ''}. Verdict: ${fitLabel}. ${goodTxt} ${watchTxt} ${recTxt}`;
    setSpeakingId('main');
    trackEvent('voice_explanation_played', { target: 'product_result' });
    speakShort(speech, lang, () => setSpeakingId(null));
  };

  // Partition Alternatives into Best Match, Budget Choice, Make it at home
  const homemadeAlts = alternatives.filter((a) => a.is_homemade_alternative);
  const packagedAlts = alternatives.filter((a) => !a.is_homemade_alternative);
  const bestMatchAlt = packagedAlts[0] || alternatives[0] || null;
  const budgetAlt = packagedAlts
    .filter((a) => a.verified_price_inr != null)
    .sort((a, b) => a.verified_price_inr - b.verified_price_inr)[0] || null;

  const getPer100Severity = (key, val) => {
    if (val === null || val === undefined) return 'neutral';
    const n = Number(val);
    if (key === 'Added Sugar') return n >= 15 ? 'danger' : n >= 5 ? 'warning' : 'neutral';
    if (key === 'Total Sugar') return n >= 22.5 ? 'danger' : n >= 10 ? 'warning' : 'neutral';
    if (key === 'Sodium') return n >= 600 ? 'danger' : n >= 300 ? 'warning' : 'neutral';
    if (key === 'Saturated Fat') return n >= 5 ? 'danger' : n >= 2.5 ? 'warning' : 'neutral';
    if (key === 'Trans Fat') return n >= 1.0 ? 'danger' : n > 0.1 ? 'warning' : 'neutral';
    if (key === 'Protein') return n >= 10 ? 'safe' : 'neutral';
    if (key === 'Dietary Fiber') return n >= 6 ? 'safe' : 'neutral';
    return 'neutral';
  };

  const severityStyles = {
    danger: 'bg-[#2A1216] border-[#F0444F] text-[#FF5A64]',
    warning: 'bg-amber-950/45 border-[#F2B33D]/60 text-[#F2B33D]',
    safe: 'bg-emerald-950/45 border-[#2FBF71]/60 text-[#2FBF71]',
    neutral: 'bg-[#1F1F26] border-[#2C2C34] text-[#CFD0D7]',
  };

  const consumedUnitSummary = `${qtyAmount} ${qtyUnit} · ${consumedGrams}${product.category_slug === 'beverages' ? 'ml' : 'g'}`;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-5">
      {/* Top Action Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          onClick={() => navigate(-1)}
          className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#17171C] border border-[#2C2C34] text-xs font-bold text-[#F3F3F5]"
        >
          <ChevronLeft className="w-4 h-4" /> Back
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleFavorite}
            aria-pressed={isFavorite}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#17171C] border border-[#2C2C34] text-xs font-bold text-[#F3F3F5]"
          >
            <Heart className={`w-3.5 h-3.5 ${isFavorite ? 'fill-[#E11D2E] text-[#E11D2E]' : ''}`} />
            {isFavorite ? 'Saved' : 'Save'}
          </button>

          <button
            onClick={() => toggleCompareProduct(product)}
            className={`min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold border transition ${
              inCompare
                ? 'bg-[#2A1216] text-[#F3F3F5] border-[#E11D2E]'
                : 'bg-[#17171C] border-[#2C2C34] text-[#CFD0D7]'
            }`}
          >
            <GitCompare className="w-3.5 h-3.5" />
            {inCompare ? 'In Compare' : 'Compare'}
          </button>

          <button
            onClick={() => setShareOpen(true)}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#17171C] border border-[#2C2C34] text-xs font-bold text-[#F3F3F5]"
          >
            <Share2 className="w-3.5 h-3.5" /> Share
          </button>
        </div>
      </div>

      {/* 1. COMPACT FOOD HEADER + RECALL/PERSONAL ALERTS */}
      <section className="rounded-3xl bg-[#17171C] border border-[#2C2C34] p-5 sm:p-6 flex items-center gap-4">
        <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-[#1F1F26] border border-[#2C2C34] flex items-center justify-center shrink-0 overflow-hidden p-1.5">
          {product.image_url ? (
            <img src={product.image_url} alt={product.name} className="max-h-full object-contain rounded-xl" />
          ) : (
            <Bookmark className="w-7 h-7 text-[#8E909B]" aria-hidden="true" />
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-0.5 rounded-full font-bold bg-[#1F1F26] border border-[#2C2C34] text-[#CFD0D7]">
              {product.category_name}
            </span>
            <span className={`inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full font-bold border ${fitTone}`}>
              <FitIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{fitLabel}</span>
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#F3F3F5] leading-snug">
            {product.name}
          </h1>
          <p className="text-xs sm:text-sm text-[#B4B6C0]">
            {product.brand_name && product.brand_name !== 'Unknown Brand'
              ? product.brand_name
              : 'Verified Product'}
            {product.verified_price_inr ? ` · ₹${product.verified_price_inr}` : ''}
          </p>
        </div>
      </section>

      {recalls?.length > 0 && (
        <section role="alert" className="rounded-2xl p-4 bg-[#2A1216] border border-[#F0444F] space-y-2">
          {recalls.map((r) => (
            <div key={r.id} className="flex items-start gap-2.5 text-xs text-[#F3F3F5]">
              <ShieldAlert className="w-4 h-4 text-[#FF5A64] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-[#FF5A64]">{r.title} ({r.authority})</p>
                <p>{r.reason}</p>
              </div>
            </div>
          ))}
        </section>
      )}

      {notices?.length > 0 && (
        <section className="rounded-2xl p-4 bg-amber-950/40 border border-[#F2B33D]/50 space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#F2B33D]">
            Personal Fit Notice
          </p>
          {notices.map((n, idx) => (
            <p key={idx} className="text-xs text-[#F3F3F5]">
              <strong>{n.title}:</strong> {n.detail}
            </p>
          ))}
        </section>
      )}

      {/* 2. CONSUMED QUANTITY + SIMPLE FIRST RESULT VIEW */}
      {product.is_consumable ? (
        <section className="rounded-3xl bg-[#17171C] border border-[#2C2C34] p-5 sm:p-6 space-y-5">
          {/* Quantity Controls */}
          <div className="space-y-3 pb-4 border-b border-[#2C2C34]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#B4B6C0]">
                  {quantityConfirmed ? 'Consumed quantity' : 'Estimated quantity'}
                </p>
                <p className="text-lg sm:text-xl font-extrabold text-[#F3F3F5]">
                  {consumedUnitSummary}
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  onClick={() => applyQuantity(Math.max(0.5, Number(qtyAmount) - 0.5))}
                  className="min-w-[44px] min-h-[44px] rounded-xl bg-[#1F1F26] border border-[#2C2C34] hover:border-[#E11D2E] flex items-center justify-center text-[#F3F3F5]"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  onClick={() => applyQuantity(Number(qtyAmount) + 0.5)}
                  className="min-w-[44px] min-h-[44px] rounded-xl bg-[#1F1F26] border border-[#2C2C34] hover:border-[#E11D2E] flex items-center justify-center text-[#F3F3F5]"
                >
                  <Plus className="w-4 h-4" />
                </button>
                <select
                  aria-label="Quantity unit"
                  value={qtyUnit}
                  onChange={(e) => applyQuantity(qtyAmount, e.target.value)}
                  className="min-h-[44px] px-3 rounded-xl bg-[#0D0D10] border border-[#3A3A44] text-sm font-bold text-[#F3F3F5]"
                >
                  {HUMAN_UNITS.map((u) => (
                    <option key={u.value} value={u.value}>
                      {u.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Quick Half / 1 / 1.5 / 2 / Custom Presets */}
            <div className="flex flex-wrap items-center gap-2">
              {[
                ['½', 0.5],
                ['1', 1],
                ['1½', 1.5],
                ['2', 2],
              ].map(([lbl, val]) => (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => {
                    setCustomInputOpen(false);
                    applyQuantity(val);
                  }}
                  className={`min-h-[40px] px-4 rounded-xl text-sm font-bold border transition ${
                    Number(qtyAmount) === val && !customInputOpen
                      ? 'bg-[#2A1216] border-[#E11D2E] text-[#F3F3F5]'
                      : 'bg-[#1F1F26] border-[#2C2C34] text-[#CFD0D7]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setCustomInputOpen((v) => !v)}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold border transition ${
                  customInputOpen
                    ? 'bg-[#2A1216] border-[#E11D2E] text-[#F3F3F5]'
                    : 'bg-[#1F1F26] border-[#2C2C34] text-[#CFD0D7]'
                }`}
              >
                Change amount
              </button>
              {customInputOpen && (
                <input
                  type="number"
                  min="0.25"
                  step="any"
                  aria-label="Custom quantity amount"
                  value={qtyAmount}
                  onChange={(e) => applyQuantity(e.target.value)}
                  className="w-24 min-h-[40px] px-3 rounded-xl bg-[#0D0D10] border border-[#E11D2E] text-sm font-bold text-[#F3F3F5]"
                />
              )}
            </div>
          </div>

          {/* Primary Consumed Result (Calories + Good + Watch Out) */}
          {nutri ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="font-display font-bold text-[44px] sm:text-[52px] leading-none text-[#F3F3F5]">
                    {consumedNutrition?.calories ?? '—'}{' '}
                    <span className="text-xl text-[#B4B6C0] font-sans font-bold">kcal</span>
                  </p>
                  <p className="text-xs text-[#B4B6C0] mt-1">
                    {servingRec?.recommended_serving_text || `Calculated deterministically for ${consumedUnitSummary}`}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleListenExplanation}
                  className="min-h-[48px] inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-[#1F1F26] border border-[#2C2C34] hover:border-[#E11D2E] text-sm font-bold text-[#F3F3F5] transition"
                >
                  {speakingId === 'main' ? (
                    <>
                      <VolumeX className="w-4 h-4 text-[#FF5A64]" /> Stop listening
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-4 h-4 text-[#FF5A64]" /> Explain this to me
                    </>
                  )}
                </button>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                {/* WHAT'S GOOD */}
                <div className="rounded-2xl p-4 bg-[#1F1F26] border border-[#2C2C34] space-y-2">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#2FBF71]">
                    WHAT&apos;S GOOD
                  </p>
                  {goodPoints.length > 0 ? (
                    <ul className="space-y-1.5 text-sm text-[#F3F3F5]">
                      {goodPoints.map((pt) => (
                        <li key={pt} className="flex items-center gap-2">
                          <Check className="w-4 h-4 text-[#2FBF71] shrink-0" />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-[#B4B6C0]">Quick energy for occasional cravings.</p>
                  )}
                </div>

                {/* WATCH OUT (Danger Highlights) */}
                <div
                  className={`rounded-2xl p-4 border space-y-2 ${
                    dangerNutrients.length > 0 || dangerIngredients.length > 0
                      ? 'bg-[#2A1216] border-[#F0444F]'
                      : 'bg-[#1F1F26] border-[#2C2C34]'
                  }`}
                >
                  <p
                    className={`text-xs font-extrabold uppercase tracking-wider ${
                      dangerNutrients.length > 0 || dangerIngredients.length > 0
                        ? 'text-[#FF5A64]'
                        : 'text-[#F2B33D]'
                    }`}
                  >
                    WATCH OUT
                  </p>
                  {watchOutPoints.length > 0 ? (
                    <ul className="space-y-1.5 text-sm">
                      {watchOutPoints.slice(0, 4).map((w, i) => (
                        <li
                          key={i}
                          className={`flex items-start gap-2 ${w.danger ? 'text-[#FF5A64] font-bold' : 'text-[#F2B33D]'}`}
                        >
                          <span aria-hidden="true">↑</span>
                          <span>{w.text}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-[#2FBF71]">No high sugar, sodium, or additive excesses at this portion.</p>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl p-4 bg-[#1F1F26] border border-[#2C2C34] flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-[#CFD0D7]">Nutrition panel is missing for this pack.</p>
              <Link to="/scan-label" className="min-h-[44px] inline-flex items-center px-4 rounded-xl bg-[#E11D2E] text-white text-xs font-bold">
                Photo nutrition box
              </Link>
            </div>
          )}

          {/* Primary & Secondary Actions */}
          <div className="space-y-3 pt-1">
            <div className="grid sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('alternatives');
                  trackEvent('alternative_opened', { source_category: product.category_slug });
                  document.getElementById('details-section')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="min-h-[52px] w-full rounded-2xl bg-[#E11D2E] hover:bg-[#c81828] text-white font-bold text-[16px] inline-flex items-center justify-center gap-2 transition"
              >
                <Sparkles className="w-4 h-4" />
                Find a better option
              </button>

              <button
                type="button"
                onClick={() => handleLogIntake()}
                className="min-h-[52px] w-full rounded-2xl bg-[#1F1F26] hover:bg-[#272730] border border-[#2C2C34] hover:border-[#2FBF71] text-[#F3F3F5] font-bold text-[16px] inline-flex items-center justify-center gap-2 transition"
              >
                <Plus className="w-4 h-4 text-[#2FBF71]" />
                Add to my day ({mealType})
              </button>
            </div>

            {/* Meal Slot Selector */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Meal slot">
                {MEAL_SLOTS.map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setMealType(slot)}
                    className={`min-h-[36px] px-3 py-1 rounded-full text-xs font-bold capitalize border transition ${
                      mealType === slot
                        ? 'bg-[#2A1216] border-[#E11D2E] text-[#F3F3F5]'
                        : 'bg-[#1F1F26] border-[#2C2C34] text-[#B4B6C0]'
                    }`}
                  >
                    {slot}
                  </button>
                ))}
              </div>
              {intakeSavedMsg && (
                <p role="status" className="text-xs font-bold text-[#2FBF71]">
                  {intakeSavedMsg}
                </p>
              )}
            </div>
          </div>
        </section>
      ) : (
        <section className="rounded-3xl bg-[#17171C] border border-[#2C2C34] p-5 space-y-2 text-sm text-[#CFD0D7]">
          <p className="font-bold text-[#F3F3F5]">{qtyResult?.intended_use_note || 'External consumer product.'}</p>
          <p>{qtyResult?.suggested_usage}</p>
        </section>
      )}

      {/* 3. PROGRESSIVE DISCLOSURE TABS (Better Options | Full Nutrition | Ingredients | Score & Source | Reviews) */}
      <div id="details-section" className="space-y-4">
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1" role="tablist">
          {[
            ['alternatives', `Better Options (${alternatives.length})`],
            ['nutrition', 'Full Nutrition & Per 100g'],
            ['ingredients', `Ingredients (${ingredients.length})`],
            ['details', 'Why? & Source'],
            ['community', 'Reviews & Fix'],
          ].map(([tabKey, label]) => (
            <button
              key={tabKey}
              role="tab"
              aria-selected={activeTab === tabKey}
              onClick={() => setActiveTab(tabKey)}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold shrink-0 border transition ${
                activeTab === tabKey
                  ? 'bg-[#E11D2E] border-[#E11D2E] text-white'
                  : 'bg-[#17171C] border-[#2C2C34] text-[#CFD0D7]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* TAB 1: STRUCTURED ALTERNATIVES (Best Match | Budget Choice | Make It At Home) */}
        {activeTab === 'alternatives' && (
          <div className="space-y-4">
            {alternatives.length === 0 ? (
              <div className="rounded-2xl bg-[#17171C] border border-[#2C2C34] p-6 text-sm text-[#B4B6C0]">
                This food already ranks well in its group, or ask Ahaar for quick home ideas.
              </div>
            ) : (
              <>
                {bestMatchAlt && (
                  <div className="rounded-2xl bg-[#17171C] border border-[#2C2C34] p-5 space-y-3">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#2FBF71]">
                      Best match for you
                    </span>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-lg font-extrabold text-[#F3F3F5]">{bestMatchAlt.name}</h3>
                        <p className="text-xs text-[#B4B6C0]">{bestMatchAlt.brand_name}</p>
                      </div>
                      <BandBadge band={bestMatchAlt.band} score={bestMatchAlt.health_score} />
                    </div>
                    <p className="text-sm text-[#CFD0D7]">{bestMatchAlt.why_better}</p>
                    <ul className="text-xs text-[#2FBF71] space-y-1">
                      {(bestMatchAlt.advantages || []).slice(0, 3).map((adv) => (
                        <li key={adv}>✓ {adv}</li>
                      ))}
                    </ul>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {bestMatchAlt.barcode && (
                        <Link
                          to={`/product/${bestMatchAlt.barcode}`}
                          onClick={() => trackEvent('alternative_clicked', { type: 'best_match' })}
                          className="min-h-[42px] px-4 rounded-xl bg-[#E11D2E] text-white text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          See this food <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          toggleCompareProduct({ id: bestMatchAlt.product_id, barcode: bestMatchAlt.barcode, name: bestMatchAlt.name });
                          navigate('/compare');
                        }}
                        className="min-h-[42px] px-4 rounded-xl bg-[#1F1F26] border border-[#2C2C34] text-xs font-bold text-[#F3F3F5]"
                      >
                        Compare
                      </button>
                    </div>
                  </div>
                )}

                {budgetAlt && budgetAlt.product_id !== bestMatchAlt?.product_id && (
                  <div className="rounded-2xl bg-[#17171C] border border-[#2C2C34] p-5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#F2B33D]">
                        Budget choice
                      </span>
                      <span className="text-xs font-bold text-[#F3F3F5]">₹{budgetAlt.verified_price_inr}</span>
                    </div>
                    <h3 className="text-base font-extrabold text-[#F3F3F5]">{budgetAlt.name}</h3>
                    <p className="text-xs text-[#CFD0D7]">{budgetAlt.why_better}</p>
                    {budgetAlt.barcode && (
                      <Link
                        to={`/product/${budgetAlt.barcode}`}
                        onClick={() => trackEvent('alternative_clicked', { type: 'budget' })}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#FF5A64] hover:underline"
                      >
                        Inspect budget choice <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    )}
                  </div>
                )}

                {homemadeAlts.map((alt) => (
                  <div key={alt.product_id} className="rounded-2xl bg-[#17171C] border border-[#2C2C34] p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#2FBF71]">
                        <ChefHat className="w-3.5 h-3.5" /> Make it at home
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs text-[#B4B6C0]">
                        <Clock className="w-3.5 h-3.5" /> ~10 mins · 1 serving
                      </span>
                    </div>
                    <h3 className="text-base font-extrabold text-[#F3F3F5]">{alt.name}</h3>
                    <p className="text-xs text-[#CFD0D7]">{alt.why_better}</p>
                    <p className="text-xs text-[#B4B6C0]">
                      Mix fresh whole ingredients directly without refined oils or excess salt; adjust spice/herbs to taste.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (speakingId === alt.product_id) {
                            stopSpeaking();
                            setSpeakingId(null);
                          } else {
                            setSpeakingId(alt.product_id);
                            speakShort(
                              `Homemade option: ${alt.name}. ${alt.why_better}. Takes about 10 minutes with fresh kitchen ingredients.`,
                              lang,
                              () => setSpeakingId(null)
                            );
                          }
                        }}
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-[#1F1F26] border border-[#2C2C34] text-xs font-bold text-[#F3F3F5]"
                      >
                        <Volume2 className="w-3.5 h-3.5 text-[#FF5A64]" />
                        {speakingId === alt.product_id ? 'Stop audio' : 'Listen to recipe'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleLogIntake(
                            { id: alt.product_id, barcode: alt.barcode, name: alt.name, category_slug: product.category_slug },
                            100,
                            1,
                            'serving',
                            mealType
                          )
                        }
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-[#1F1F26] border border-[#2C2C34] hover:border-[#2FBF71] text-xs font-bold text-[#2FBF71]"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add to my day
                      </button>
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>
        )}

        {/* TAB 2: FULL NUTRITION (Consumed + Per 100g Reference) */}
        {activeTab === 'nutrition' && nutri && (
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-[#17171C] border border-[#2C2C34] p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-[#F3F3F5]">
                In what you consumed ({consumedUnitSummary})
              </h3>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                {[
                  ['Calories', qtyResult?.intake_breakdown?.calories_kcal ?? consumedNutrition?.calories, 'kcal', qtyResult?.intake_breakdown?.calories_pct_daily, 'calories'],
                  ['Sugar', qtyResult?.intake_breakdown?.added_sugar_g ?? qtyResult?.intake_breakdown?.total_sugar_g ?? consumedNutrition?.sugar, 'g', qtyResult?.intake_breakdown?.added_sugar_pct_daily_25g ?? qtyResult?.intake_breakdown?.sugar_pct_daily_50g, qtyResult?.intake_breakdown?.added_sugar_g != null ? 'added_sugar' : 'total_sugar'],
                  ['Sodium', qtyResult?.intake_breakdown?.sodium_mg ?? consumedNutrition?.sodium, 'mg', qtyResult?.intake_breakdown?.sodium_pct_daily, 'sodium'],
                  ['Sat. Fat', qtyResult?.intake_breakdown?.saturated_fat_g ?? consumedNutrition?.satFat, 'g', qtyResult?.intake_breakdown?.saturated_fat_pct_daily, 'saturated_fat'],
                  ['Trans Fat', qtyResult?.intake_breakdown?.trans_fat_g ?? consumedNutrition?.transFat, 'g', qtyResult?.intake_breakdown?.trans_fat_pct_daily, 'trans_fat'],
                  ['Protein', qtyResult?.intake_breakdown?.protein_g ?? consumedNutrition?.protein, 'g', qtyResult?.intake_breakdown?.protein_pct_daily, 'protein'],
                ].map(([lbl, v, u, pct, fKey]) => {
                  const fl = nutrientFlags.find((x) => x.key === fKey);
                  const sev = fl?.severity || 'neutral';
                  return (
                    <div key={lbl} className={`p-3 rounded-xl border ${severityStyles[sev]}`}>
                      <p className="font-semibold opacity-90">{lbl}</p>
                      <p className="text-sm font-extrabold text-[#F3F3F5]">
                        {v !== null && v !== undefined ? `${v} ${u}` : 'N/A'}
                      </p>
                      {pct !== null && pct !== undefined && <p className="text-[11px]">{pct}% of day</p>}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl bg-[#17171C] border border-[#2C2C34] p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-[#F3F3F5]">
                Reference label ({nutri.basis || 'per 100g'})
              </h3>
              <div className="divide-y divide-[#2C2C34] text-xs">
                {[
                  ['Energy', nutri.energy_kcal, 'kcal'],
                  ['Protein', nutri.protein_g, 'g'],
                  ['Total Sugar', nutri.total_sugar_g, 'g'],
                  ['Added Sugar', nutri.added_sugar_g, 'g'],
                  ['Dietary Fiber', nutri.fiber_g, 'g'],
                  ['Saturated Fat', nutri.saturated_fat_g, 'g'],
                  ['Trans Fat', nutri.trans_fat_g, 'g'],
                  ['Sodium', nutri.sodium_mg, 'mg'],
                ].map(([label, val, unit]) => {
                  const sev = getPer100Severity(label, val);
                  return (
                    <div
                      key={label}
                      className={`py-2 px-2 flex justify-between items-center rounded ${
                        sev === 'danger' ? 'bg-[#2A1216] border-l-4 border-[#F0444F] text-[#FF5A64]' : ''
                      }`}
                    >
                      <span className="font-medium">{label}</span>
                      <span className="font-bold">
                        {val !== null && val !== undefined ? `${formatNumberLocale(val, lang)} ${unit}` : 'Not declared'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: INGREDIENTS */}
        {activeTab === 'ingredients' && (
          <div className="space-y-3">
            {product.ingredients_raw && (
              <div className="rounded-2xl bg-[#17171C] border border-[#2C2C34] p-4 text-xs text-[#CFD0D7]">
                <strong className="text-[#F3F3F5]">Label list: </strong>
                {product.ingredients_raw}
              </div>
            )}
            {ingredients.map((ing, idx) => {
              const isOpen = expandedIng === idx;
              const isHarmfulIng = /High concern|Restricted/i.test(ing.risk_classification || '');
              return (
                <div
                  key={`${ing.raw_name}-${idx}`}
                  className={`rounded-2xl p-4 border space-y-2 ${
                    isHarmfulIng ? 'bg-[#2A1216]/80 border-[#F0444F]' : 'bg-[#17171C] border-[#2C2C34]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-sm text-[#F3F3F5]">{ing.name}</h3>
                      <p className="text-xs text-[#B4B6C0]">{ing.purpose}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <RiskBadge classification={ing.risk_classification} />
                      <button
                        type="button"
                        onClick={() => setExpandedIng(isOpen ? null : idx)}
                        className="text-xs font-bold text-[#FF5A64] hover:underline inline-flex items-center gap-1"
                      >
                        {isOpen ? 'Hide' : 'Why?'} <ChevronDown className={`w-3.5 h-3.5 transition ${isOpen ? 'rotate-180' : ''}`} />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-[#CFD0D7]">
                    {lang === 'hi' && ing.simple_explanation_hi ? ing.simple_explanation_hi : ing.simple_explanation}
                  </p>
                  {isOpen && (
                    <div className="pt-2 border-t border-[#2C2C34] text-xs text-[#B4B6C0] space-y-1">
                      <p>{ing.scientific_explanation}</p>
                      <p><strong className="text-[#F3F3F5]">Dose context:</strong> {ing.dose_dependent_risks}</p>
                      {ing.matched_slug && (
                        <Link to={`/knowledge/${ing.matched_slug}`} className="inline-flex items-center gap-1 font-bold text-[#FF5A64] pt-1">
                          Read full ingredient guide <ArrowRight className="w-3 h-3" />
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 4: WHY? / SCORE / SOURCE PROVENANCE */}
        {activeTab === 'details' && (
          <div className="space-y-4">
            <ScoreGauge healthScore={score} />
            <div className="rounded-2xl bg-[#17171C] border border-[#2C2C34] p-5 text-xs text-[#CFD0D7] space-y-2">
              <p>
                <strong className="text-[#F3F3F5]">Data source:</strong> {prov?.source_name || product.source_name}
                {prov?.source_url && (
                  <a href={prov.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center ml-1.5 text-[#FF5A64]">
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </p>
              <p>
                <strong className="text-[#F3F3F5]">Last verified:</strong> {formatDateLocale(product.last_verified_at, lang)} · Rules {score?.rule_version}
              </p>
              <p className="text-[#8E909B]">
                Nutrition calculations are performed deterministically from label data—never invented by AI.
              </p>
            </div>
          </div>
        )}

        {/* TAB 5: COMMUNITY REVIEWS & LABEL CORRECTIONS */}
        {activeTab === 'community' && (
          <div className="grid md:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-[#17171C] border border-[#2C2C34] p-5 space-y-3">
              <h3 className="text-sm font-extrabold flex items-center gap-2 text-[#F3F3F5]">
                <MessageSquare className="w-4 h-4 text-[#FF5A64]" /> Community Notes
              </h3>
              {statusBanner && <p className="text-xs font-bold text-[#2FBF71]">{statusBanner}</p>}
              <form onSubmit={handleSubmitReview} className="space-y-2 text-xs">
                <select
                  value={reviewForm.rating}
                  onChange={(e) => setReviewForm({ ...reviewForm, rating: Number(e.target.value) })}
                  className="px-3 py-1.5 rounded-lg bg-[#0D0D10] border border-[#3A3A44] text-[#F3F3F5]"
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>{n} / 5</option>
                  ))}
                </select>
                <textarea
                  rows={3}
                  value={reviewForm.comment}
                  onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })}
                  placeholder="Share a helpful note about this pack..."
                  className="w-full p-3 rounded-xl bg-[#0D0D10] border border-[#3A3A44] text-[#F3F3F5]"
                />
                <button type="submit" className="min-h-[40px] px-4 rounded-xl bg-[#E11D2E] text-white font-bold">
                  Submit Note
                </button>
              </form>
              {reviews.map((r) => (
                <div key={r.id} className="p-3 rounded-xl bg-[#1F1F26] text-xs text-[#CFD0D7]">
                  <p className="font-bold text-[#F3F3F5]">Rating: {r.rating}/5</p>
                  <p>{r.comment}</p>
                </div>
              ))}
            </div>

            <div className="rounded-2xl bg-[#17171C] border border-[#2C2C34] p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-[#F3F3F5]">Report Label Change</h3>
              <form onSubmit={handleSubmitCorrection} className="space-y-2.5 text-xs">
                <textarea
                  rows={4}
                  value={correctionText}
                  onChange={(e) => setCorrectionText(e.target.value)}
                  placeholder="Did ingredients, sugar, or sodium change on a newer batch?"
                  className="w-full p-3 rounded-xl bg-[#0D0D10] border border-[#3A3A44] text-[#F3F3F5]"
                />
                <button type="submit" className="min-h-[40px] px-4 rounded-xl bg-[#1F1F26] border border-[#2C2C34] hover:border-[#E11D2E] font-bold text-[#F3F3F5]">
                  Send Correction
                </button>
              </form>
            </div>
          </div>
        )}
      </div>

      <ShareCardModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        product={product}
        healthScore={score}
        servingSummary={consumedUnitSummary}
        fitLabel={fitLabel}
        insights={[
          consumedNutrition?.calories != null ? `${consumedNutrition.calories} kcal in ${consumedUnitSummary}` : '',
          watchOutPoints[0]?.text || goodPoints[0] || '',
          servingRec?.frequency_badge || '',
        ].filter(Boolean)}
      />
    </div>
  );
}
