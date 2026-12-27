import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  Calculator,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ExternalLink,
  GitCompare,
  Heart,
  Info,
  MessageSquare,
  Plus,
  Share2,
  ShieldAlert,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { api, cacheProductOffline, getOfflineCachedProduct, recordGuestScan } from '../services/api';
import { useApp } from '../context/AppContext';
import { formatDateLocale, formatNumberLocale } from '../translations/translations';
import { ScoreGauge } from '../components/ScoreGauge';
import { BandBadge, RiskBadge } from '../components/RiskBadge';
import { ShareCardModal } from '../components/ShareCardModal';

export default function ProductResult() {
  const { barcode, id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, jurisdiction, lang, t, toggleCompareProduct, compareBasket } = useApp();

  const [analysis, setAnalysis] = useState(null);
  const [alternatives, setAlternatives] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorInfo, setErrorInfo] = useState(null);
  const [activeTab, setActiveTab] = useState('overview');
  const [isFavorite, setIsFavorite] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [expandedIng, setExpandedIng] = useState(null);

  // Interactive Quantity Calculator state
  const [qtyAmount, setQtyAmount] = useState('30');
  const [qtyUnit, setQtyUnit] = useState('g');
  const [qtyResult, setQtyResult] = useState(null);
  const [intakeSavedMsg, setIntakeSavedMsg] = useState('');

  // Community review & correction report state
  const [reviewForm, setReviewForm] = useState({ rating: 5, comment: '' });
  const [correctionText, setCorrectionText] = useState('');
  const [statusBanner, setStatusBanner] = useState('');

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
        if (res.data.product.serving_size_g) {
          setQtyAmount(String(res.data.product.serving_size_g));
        }

        recordGuestScan(res.data.product);
        if (res.data.product.barcode) {
          cacheProductOffline(res.data.product.barcode, res.data);
        }

        // Load alternatives & reviews in background
        api
          .post('/recommendations', {
            product_id: res.data.product.id,
            jurisdiction,
            limit: 4,
          })
          .then((r) => active && setAlternatives(r.data.recommendations || []))
          .catch(() => {});

        api
          .get(`/reviews/${res.data.product.id}`)
          .then((r) => active && setReviews(r.data || []))
          .catch(() => {});
      } catch (err) {
        if (!active) return;
        // Offline cache fallback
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
              'Product was not found in local or external databases. Scan the label photo to extract ingredients.',
          });
        } else if (err.response?.status === 400) {
          setErrorInfo({ kind: 'invalid', message: detail || 'Invalid barcode format.' });
        } else {
          setErrorInfo({
            kind: 'network',
            message: 'Network or server error while retrieving product details.',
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

  const handleCalculateQty = async (nextAmt = qtyAmount, nextUnit = qtyUnit) => {
    if (!analysis?.product) return;
    const val = Number(nextAmt);
    if (!val || val <= 0) return;
    try {
      const res = await api.post('/quantity/calculate', {
        product_id: analysis.product.id,
        amount: val,
        unit: nextUnit,
      });
      setQtyResult(res.data);
    } catch {
      // Ignore transient errors
    }
  };

  const handleLogIntake = async () => {
    if (!user) {
      navigate('/auth');
      return;
    }
    try {
      await api.post('/intake', {
        product_id: analysis.product.id,
        quantity_g_or_ml: Number(qtyAmount) || 30,
        unit: qtyUnit,
      });
      setIntakeSavedMsg('Added to your daily nutrition tracker.');
      setTimeout(() => setIntakeSavedMsg(''), 3000);
    } catch (err) {
      setIntakeSavedMsg(err.response?.data?.detail || 'Could not log intake.');
    }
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
      setStatusBanner('Label correction submitted for admin verification.');
    } catch {
      setStatusBanner('Could not submit correction.');
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-12 space-y-6 animate-pulse" aria-busy="true">
        <div className="h-44 rounded-3xl bg-black/5 dark:bg-white/5" />
        <div className="h-32 rounded-3xl bg-black/5 dark:bg-white/5" />
        <div className="h-64 rounded-3xl bg-black/5 dark:bg-white/5" />
      </div>
    );
  }

  if (errorInfo) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-5">
        <div className="card-surface rounded-3xl p-8 space-y-4">
          <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto" />
          <h1 className="text-xl font-extrabold">
            {errorInfo.kind === 'not_found' ? 'Product Not Found' : 'Unable to Load Product'}
          </h1>
          <p className="text-sm text-[#3F4E48] dark:text-[#B7C7C0]">{errorInfo.message}</p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link
              to={`/scan-label${barcode ? `?barcode=${encodeURIComponent(barcode)}` : ''}`}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#064E3B] dark:bg-[#34D399] text-[#F8F5ED] dark:text-[#0B1613] font-bold text-sm"
            >
              <Camera className="w-4 h-4" /> Photograph Label (OCR)
            </Link>
            <Link
              to="/scan"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl card-surface font-bold text-sm"
            >
              Scan Another Barcode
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

  const severityStyles = {
    danger: 'bg-[#2A1216] border-[#F0444F] text-[#FF5A64]',
    warning: 'bg-amber-950/50 border-[#F2B33D]/60 text-[#F2B33D]',
    safe: 'bg-emerald-950/50 border-[#2FBF71]/60 text-[#2FBF71]',
    neutral: 'bg-[#1F1F26] border-[#2C2C34] text-[#CFD0D7]',
  };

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

  const getFlagForMetric = (key) => nutrientFlags.find((f) => f.key === key);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full card-surface text-xs font-bold"
        >
          <ChevronLeft className="w-4 h-4" /> Back
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleFavorite}
            aria-pressed={isFavorite}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full card-surface text-xs font-bold"
          >
            <Heart className={`w-3.5 h-3.5 ${isFavorite ? 'fill-red-500 text-red-500' : ''}`} />
            {isFavorite ? 'Saved' : 'Save'}
          </button>

          <button
            onClick={() => toggleCompareProduct(product)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition ${
              inCompare
                ? 'bg-[#064E3B] text-white border-[#064E3B] dark:bg-[#34D399] dark:text-[#0B1613]'
                : 'card-surface'
            }`}
          >
            <GitCompare className="w-3.5 h-3.5" />
            {inCompare ? 'In Compare' : 'Compare'}
          </button>

          <button
            onClick={() => setShareOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full card-surface text-xs font-bold"
          >
            <Share2 className="w-3.5 h-3.5" /> Share Card
          </button>

          <Link
            to={`/netra-ai?barcode=${encodeURIComponent(product.barcode || '')}&product_id=${product.id}`}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#064E3B] dark:bg-[#34D399] text-[#F8F5ED] dark:text-[#0B1613] text-xs font-bold"
          >
            <Sparkles className="w-3.5 h-3.5" /> {t('askNetra')}
          </Link>
        </div>
      </div>

      {/* Product Header Card */}
      <section className="card-surface rounded-3xl p-5 sm:p-7 grid md:grid-cols-12 gap-6 items-center">
        <div className="md:col-span-3 flex items-center justify-center bg-black/[0.03] dark:bg-white/[0.04] rounded-2xl p-4 h-44">
          {product.image_url ? (
            <img
              src={product.image_url}
              alt={product.name}
              className="max-h-36 object-contain rounded-xl"
            />
          ) : (
            <div className="text-center space-y-1 text-[#3F4E48] dark:text-[#B7C7C0]">
              <Bookmark className="w-8 h-8 mx-auto opacity-50" />
              <p className="text-[11px] font-semibold">{product.category_name}</p>
            </div>
          )}
        </div>

        <div className="md:col-span-9 space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-0.5 rounded-full font-bold bg-[#064E3B]/10 dark:bg-[#34D399]/15 text-[#064E3B] dark:text-[#34D399]">
              {product.category_name}
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-black/5 dark:bg-white/10 font-medium">
              Market: {product.country_market} ({jurisdiction})
            </span>
            {product.barcode && (
              <span className="font-mono text-[11px] text-[#3F4E48] dark:text-[#B7C7C0]">
                Barcode: {product.barcode}
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold leading-tight">{product.name}</h1>
          <p className="text-sm font-semibold text-[#3F4E48] dark:text-[#B7C7C0]">
            {product.brand_name || 'Brand unverified'}
            {product.serving_size_label ? ` • Serving: ${product.serving_size_label}` : ''}
            {product.verified_price_inr ? ` • Verified Ref. Price: ₹${product.verified_price_inr}` : ''}
          </p>

          <div className="flex flex-wrap gap-4 text-[11px] text-[#3F4E48] dark:text-[#B7C7C0]">
            <span>
              Source: <strong>{prov?.source_name || product.source_name}</strong>
              {prov?.source_url && (
                <a href={prov.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center ml-1 text-[#064E3B] dark:text-[#34D399] hover:underline">
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </span>
            <span>
              {t('lastVerified')}: <strong>{formatDateLocale(product.last_verified_at, lang)}</strong>
            </span>
          </div>
        </div>
      </section>

      {/* Recall / Safety Alerts */}
      {recalls?.length > 0 && (
        <section role="alert" className="rounded-2xl p-4 bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-700 space-y-2">
          {recalls.map((r) => (
            <div key={r.id} className="flex items-start gap-2.5 text-xs">
              <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-red-900 dark:text-red-200">{r.title} ({r.authority})</p>
                <p className="text-red-800 dark:text-red-300">{r.reason}</p>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Personalized Warnings (Explicitly Separated from General Analysis) */}
      {notices?.length > 0 && (
        <section className="rounded-2xl p-4 bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 space-y-2">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-900 dark:text-amber-300">
            Personalized Considerations (Based on Your Consented Profile)
          </p>
          {notices.map((n, idx) => (
            <div key={idx} className="text-xs space-y-0.5">
              <p className="font-bold">{n.title}</p>
              <p className="text-[#3F4E48] dark:text-[#B7C7C0]">{n.detail} ({n.basis})</p>
            </div>
          ))}
        </section>
      )}

      {/* Aahar Health Score Gauge */}
      <ScoreGauge healthScore={score} />

      {/* Per-Serving Quantity Recommendation & Harmful Danger Highlights */}
      <section
        aria-label="Per-serving consumption guide and harmful ingredient alerts"
        className="card-surface rounded-2xl p-5 sm:p-6 space-y-4 border-[#2C2C34]"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#FF5A64] flex items-center gap-1.5">
              <Utensils className="w-3.5 h-3.5" aria-hidden="true" />
              Per-Serving Consumption & Harm Check
            </p>
            <h2 className="text-base sm:text-lg font-extrabold text-[#F3F3F5]">
              {product.is_consumable
                ? `How Much to Eat (${qtyResult?.suggested_serving_label || product.serving_size_label || '1 serving'})`
                : 'Usage & Safety Guidance'}
            </h2>
          </div>

          {servingRec?.frequency_badge && (
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
                severityStyles[servingRec.badge_severity || 'neutral']
              }`}
            >
              {servingRec.badge_severity === 'danger' ? (
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : servingRec.badge_severity === 'warning' ? (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{servingRec.frequency_badge}</span>
            </span>
          )}
        </div>

        {/* Concrete Serving Size & Quantity Suggestion */}
        {servingRec && (
          <div className="rounded-2xl p-4 bg-[#1F1F26] border border-[#2C2C34] space-y-1.5">
            <p className="text-sm font-bold text-[#F3F3F5]">
              {servingRec.recommended_serving_text}
            </p>
            {servingRec.max_daily_servings_note && (
              <p className="text-xs text-[#CFD0D7]">{servingRec.max_daily_servings_note}</p>
            )}
          </div>
        )}

        {/* Harm / Danger Highlights (Red Alert for harmful nutrients & high-concern additives) */}
        {dangerNutrients.length > 0 || dangerIngredients.length > 0 ? (
          <div
            role="alert"
            className="rounded-2xl p-4 bg-[#2A1216] border border-[#F0444F] space-y-2.5"
          >
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#FF5A64]">
              <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                Harmful / High-Risk Points Highlighted ({dangerNutrients.length + dangerIngredients.length})
              </span>
            </div>
            <ul className="space-y-2 text-xs sm:text-sm">
              {dangerNutrients.map((f) => (
                <li key={f.key} className="flex items-start gap-2.5 text-[#F3F3F5]">
                  <span className="px-2 py-0.5 rounded bg-[#E11D2E] text-white text-[11px] font-bold shrink-0 mt-0.5">
                    HIGH {f.label.toUpperCase()}
                  </span>
                  <span>{f.reason}</span>
                </li>
              ))}
              {dangerIngredients.map((ing, idx) => (
                <li key={`${ing.name}-${idx}`} className="flex items-start gap-2.5 text-[#F3F3F5]">
                  <span className="px-2 py-0.5 rounded bg-[#E11D2E] text-white text-[11px] font-bold shrink-0 mt-0.5">
                    HARMFUL ADDITIVE
                  </span>
                  <span>
                    <strong>{ing.name}</strong> ({ing.risk_classification}): {ing.classification_rationale}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          product.is_consumable &&
          nutri && (
            <div className="rounded-2xl p-3.5 bg-emerald-950/40 border border-[#2FBF71]/50 text-xs sm:text-sm font-semibold text-[#2FBF71] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>No harmful nutrient excesses or high-concern ingredients flagged at 1 serving.</span>
            </div>
          )
        )}

        {/* Moderate Points & Per-Serving Snapshot */}
        {warningNutrients.length > 0 && (
          <div className="rounded-xl p-3 bg-amber-950/35 border border-[#F2B33D]/50 text-xs text-[#F2B33D] flex flex-wrap items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="font-bold">Watch moderately:</span>
            <span className="text-[#CFD0D7]">
              {warningNutrients.map((w) => `${w.label} (${w.value_text})`).join(' • ')}
            </span>
          </div>
        )}

        {product.is_consumable && nutri && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setActiveTab('overview');
                document.getElementById('qty-calculator-box')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="text-xs font-bold text-[#FF5A64] hover:underline inline-flex items-center gap-1.5"
            >
              <Calculator className="w-3.5 h-3.5" aria-hidden="true" />
              Adjust custom quantity ({qtyAmount} {qtyUnit}) →
            </button>
            <button
              type="button"
              onClick={handleLogIntake}
              className="inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-2 rounded-xl bg-[#E11D2E] hover:bg-[#c81828] text-white transition"
            >
              <Plus className="w-3.5 h-3.5" /> Log 1 Serving to My Day
            </button>
          </div>
        )}
      </section>

      {/* Immediate Healthier Alternatives Preview (always visible without needing to switch tabs) */}
      {alternatives.length > 0 && (
        <section className="card-surface rounded-2xl p-5 space-y-3" aria-label="Healthier alternatives preview">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold flex items-center gap-2 text-[#064E3B] dark:text-[#34D399]">
              <Sparkles className="w-4 h-4" /> Suggested Healthier Alternatives ({alternatives.length})
            </h2>
            <button
              type="button"
              onClick={() => setActiveTab('alternatives')}
              className="text-xs font-bold text-[#064E3B] dark:text-[#34D399] hover:underline inline-flex items-center gap-1"
            >
              View full details <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {alternatives.slice(0, 3).map((alt) => (
              <Link
                key={alt.product_id}
                to={alt.barcode ? `/product/${alt.barcode}` : `/product/id/${alt.product_id}`}
                className="p-3.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/5 dark:border-white/10 hover:border-[#064E3B] dark:hover:border-[#34D399] transition space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    {alt.is_homemade_alternative && (
                      <span className="inline-block mb-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
                        Homemade / Clean
                      </span>
                    )}
                    <p className="font-bold text-xs leading-snug line-clamp-2">{alt.name}</p>
                  </div>
                  <span className="text-sm font-extrabold text-[#064E3B] dark:text-[#34D399] shrink-0">
                    {alt.health_score ? `${Math.round(alt.health_score)}/100` : 'N/A'}
                  </span>
                </div>
                <p className="text-[11px] text-[#3F4E48] dark:text-[#B7C7C0] line-clamp-2">
                  {alt.why_better}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Score Breakdown & Warnings */}
      {(score?.breakdown?.length > 0 || score?.warnings?.length > 0) && (
        <div className="grid md:grid-cols-2 gap-4">
          {score.breakdown?.length > 0 && (
            <div className="card-surface rounded-2xl p-5 space-y-3">
              <h2 className="text-sm font-extrabold">Score Breakdown</h2>
              <div className="space-y-2.5">
                {score.breakdown.map((b) => (
                  <div key={b.factor} className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold">
                      <span>{b.factor}</span>
                      <span>{b.score} / {b.max_score}</span>
                    </div>
                    <div className="h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-[#064E3B] dark:bg-[#34D399] rounded-full"
                        style={{ width: `${Math.min(100, (b.score / b.max_score) * 100)}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-[#3F4E48] dark:text-[#B7C7C0]">{b.note}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="card-surface rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-extrabold">Key Observations & Allergens</h2>
            {product.allergens?.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {product.allergens.map((a) => (
                  <span key={a} className="px-2.5 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200">
                    Allergen: {a}
                  </span>
                ))}
              </div>
            )}
            <ul className="space-y-2 text-xs">
              {score?.warnings?.length > 0 ? (
                score.warnings.map((w) => {
                  const isDangerWarn = /high|excess|exceed|industrial|prohibited|risk|sodium|sugar|saturated|trans/i.test(w);
                  return (
                    <li
                      key={w}
                      className={`flex items-start gap-2 p-2.5 rounded-xl border ${
                        isDangerWarn
                          ? 'bg-[#2A1216] border-[#F0444F] text-[#FF5A64] font-semibold'
                          : 'bg-amber-950/35 border-[#F2B33D]/50 text-[#F2B33D]'
                      }`}
                    >
                      {isDangerWarn ? (
                        <ShieldAlert className="w-4 h-4 text-[#FF5A64] shrink-0 mt-0.5" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-[#F2B33D] shrink-0 mt-0.5" aria-hidden="true" />
                      )}
                      <span>{w}</span>
                    </li>
                  );
                })
              ) : (
                <li className="flex items-center gap-2 text-[#2FBF71]">
                  <Info className="w-3.5 h-3.5" /> No major nutrient threshold flags triggered.
                </li>
              )}
            </ul>
          </div>
        </div>
      )}

      {/* Progressive Disclosure Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-black/10 dark:border-white/10 pb-2" role="tablist">
        {[
          ['overview', 'Nutrition & Quantity Calculator'],
          ['ingredients', `Ingredients (${ingredients.length})`],
          ['alternatives', `Alternatives (${alternatives.length})`],
          ['community', 'Reviews & Corrections'],
        ].map(([tabKey, label]) => (
          <button
            key={tabKey}
            role="tab"
            aria-selected={activeTab === tabKey}
            onClick={() => setActiveTab(tabKey)}
            className={`px-4 py-2 rounded-full text-xs font-bold transition ${
              activeTab === tabKey
                ? 'bg-[#064E3B] text-[#F8F5ED] dark:bg-[#34D399] dark:text-[#0B1613]'
                : 'hover:bg-black/5 dark:hover:bg-white/10'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: NUTRITION & QUANTITY CALCULATOR */}
      {activeTab === 'overview' && (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="card-surface rounded-2xl p-5 space-y-4">
            <h2 className="text-base font-extrabold">
              {product.is_consumable ? `Nutrition Facts (${nutri?.basis || 'per 100 g'})` : 'Product Formulation Profile'}
            </h2>
            {product.is_consumable ? (
              nutri ? (
                <div className="divide-y divide-black/10 dark:divide-white/10 text-sm">
                  {[
                    ['Energy', nutri.energy_kcal, 'kcal'],
                    ['Protein', nutri.protein_g, 'g'],
                    ['Carbohydrates', nutri.carbohydrates_g, 'g'],
                    ['Total Sugar', nutri.total_sugar_g, 'g'],
                    ['Added Sugar', nutri.added_sugar_g, 'g'],
                    ['Dietary Fiber', nutri.fiber_g, 'g'],
                    ['Total Fat', nutri.total_fat_g, 'g'],
                    ['Saturated Fat', nutri.saturated_fat_g, 'g'],
                    ['Trans Fat', nutri.trans_fat_g, 'g'],
                    ['Sodium', nutri.sodium_mg, 'mg'],
                  ].map(([label, val, unit]) => {
                    const sev = getPer100Severity(label, val);
                    return (
                      <div
                        key={label}
                        className={`py-2.5 px-2.5 flex items-center justify-between gap-2 rounded-lg ${
                          sev === 'danger'
                            ? 'bg-[#2A1216] border-l-4 border-[#F0444F] text-[#FF5A64]'
                            : sev === 'warning'
                            ? 'bg-amber-950/30 border-l-4 border-[#F2B33D] text-[#F2B33D]'
                            : sev === 'safe'
                            ? 'bg-emerald-950/25 border-l-4 border-[#2FBF71] text-[#2FBF71]'
                            : ''
                        }`}
                      >
                        <span className="flex items-center gap-1.5 font-medium">
                          {sev === 'danger' && <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                          <span>{label}</span>
                          {sev === 'danger' && (
                            <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#E11D2E] text-white">
                              Harmful Excess
                            </span>
                          )}
                        </span>
                        <span className="font-bold">
                          {val !== null && val !== undefined ? `${formatNumberLocale(val, lang)} ${unit}` : 'Not declared'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-[#3F4E48] dark:text-[#B7C7C0]">
                  Nutrition panel values are not available yet.{' '}
                  <Link to="/scan-label" className="underline font-bold text-[#064E3B] dark:text-[#34D399]">
                    Upload nutrition label photo
                  </Link>
                </p>
              )
            ) : (
              <p className="text-sm text-[#3F4E48] dark:text-[#B7C7C0]">
                This is a non-food consumer product ({product.category_name}). Exposure route and
                intended-use precautions apply instead of nutritional tables.
              </p>
            )}
          </div>

          {/* Interactive Quantity Calculator */}
          <div id="qty-calculator-box" className="card-surface rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-extrabold flex items-center gap-2">
                <Calculator className="w-4 h-4 text-[#FF5A64]" />
                {t('quantityCalc')}
              </h2>
              {product.is_consumable && nutri && (
                <button
                  onClick={handleLogIntake}
                  className="inline-flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-full bg-[#2A1216] border border-[#E11D2E] text-[#FF5A64]"
                >
                  <Plus className="w-3.5 h-3.5" /> Log to Tracker
                </button>
              )}
            </div>

            {intakeSavedMsg && (
              <p className="text-xs font-semibold text-[#2FBF71]">{intakeSavedMsg}</p>
            )}

            {product.is_consumable && nutri ? (
              <>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    ['½ Serving', '0.5', 'serving'],
                    ['1 Serving', '1', 'serving'],
                    ['2 Servings', '2', 'serving'],
                    ['100 g/ml', '100', 'g'],
                  ].map(([lbl, a, u]) => (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => {
                        setQtyAmount(a);
                        setQtyUnit(u);
                        handleCalculateQty(a, u);
                      }}
                      className={`text-xs font-bold px-3 py-1.5 rounded-full border transition ${
                        qtyAmount === a && qtyUnit === u
                          ? 'bg-[#2A1216] border-[#E11D2E] text-[#F3F3F5]'
                          : 'bg-[#1F1F26] border-[#2C2C34] text-[#CFD0D7]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                <div className="flex gap-2">
                  <input
                    type="number"
                    min="1"
                    step="any"
                    aria-label="Consumption amount"
                    value={qtyAmount}
                    onChange={(e) => {
                      setQtyAmount(e.target.value);
                      handleCalculateQty(e.target.value, qtyUnit);
                    }}
                    className="w-28 px-3 py-2 rounded-xl bg-[#0D0D10] border border-[#3A3A44] text-sm font-bold text-[#F3F3F5]"
                  />
                  <select
                    aria-label="Measurement unit"
                    value={qtyUnit}
                    onChange={(e) => {
                      setQtyUnit(e.target.value);
                      handleCalculateQty(qtyAmount, e.target.value);
                    }}
                    className="px-3 py-2 rounded-xl bg-[#0D0D10] border border-[#3A3A44] text-sm font-semibold text-[#F3F3F5]"
                  >
                    <option value="g" className="text-black bg-white">grams (g)</option>
                    <option value="ml" className="text-black bg-white">milliliters (ml)</option>
                    <option value="tsp" className="text-black bg-white">teaspoons (tsp)</option>
                    <option value="serving" className="text-black bg-white">servings</option>
                  </select>
                </div>

                {qtyResult?.serving_recommendation?.recommended_serving_text && (
                  <p className="text-xs font-semibold text-[#CFD0D7] p-2.5 rounded-xl bg-[#1F1F26] border border-[#2C2C34]">
                    {qtyResult.serving_recommendation.recommended_serving_text}
                  </p>
                )}

                {qtyResult?.intake_breakdown && (
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    {[
                      ['Calories', qtyResult.intake_breakdown.calories_kcal, 'kcal', qtyResult.intake_breakdown.calories_pct_daily, 'calories'],
                      ['Sugar', qtyResult.intake_breakdown.added_sugar_g ?? qtyResult.intake_breakdown.total_sugar_g, 'g', qtyResult.intake_breakdown.added_sugar_pct_daily_25g ?? qtyResult.intake_breakdown.sugar_pct_daily_50g, qtyResult.intake_breakdown.added_sugar_g !== null && qtyResult.intake_breakdown.added_sugar_g !== undefined ? 'added_sugar' : 'total_sugar'],
                      ['Sodium', qtyResult.intake_breakdown.sodium_mg, 'mg', qtyResult.intake_breakdown.sodium_pct_daily, 'sodium'],
                      ['Sat. Fat', qtyResult.intake_breakdown.saturated_fat_g, 'g', qtyResult.intake_breakdown.saturated_fat_pct_daily, 'saturated_fat'],
                      ['Trans Fat', qtyResult.intake_breakdown.trans_fat_g, 'g', qtyResult.intake_breakdown.trans_fat_pct_daily, 'trans_fat'],
                      ['Protein', qtyResult.intake_breakdown.protein_g, 'g', qtyResult.intake_breakdown.protein_pct_daily, 'protein'],
                    ].map(([lbl, v, u, pct, flagKey]) => {
                      const f = getFlagForMetric(flagKey);
                      const sev = f?.severity || 'neutral';
                      return (
                        <div
                          key={lbl}
                          className={`p-3 rounded-xl border ${severityStyles[sev]}`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <p className="font-semibold opacity-90">{lbl}</p>
                            {sev === 'danger' && (
                              <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-[#E11D2E] text-white">
                                High Risk
                              </span>
                            )}
                          </div>
                          <p className="text-sm font-extrabold text-[#F3F3F5] mt-0.5">
                            {v !== null && v !== undefined ? `${v} ${u}` : 'N/A'}
                          </p>
                          {pct !== null && pct !== undefined && (
                            <p className="text-[11px] font-semibold mt-0.5">
                              {pct}% of daily limit
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <ul className="text-[11px] space-y-1 text-[#3F4E48] dark:text-[#B7C7C0]">
                  {(qtyResult?.precautions || []).map((p) => (
                    <li key={p}>• {p}</li>
                  ))}
                </ul>
              </>
            ) : (
              <div className="space-y-2 text-xs text-[#3F4E48] dark:text-[#B7C7C0]">
                <p className="font-semibold text-[#0B1613] dark:text-[#F8F5ED]">
                  {qtyResult?.intended_use_note || 'Follow label usage instructions.'}
                </p>
                <p>Usage: {qtyResult?.suggested_usage}</p>
                <ul className="space-y-1">
                  {(qtyResult?.precautions || []).map((p) => (
                    <li key={p}>• {p}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: INGREDIENTS & CHEMICAL INTELLIGENCE */}
      {activeTab === 'ingredients' && (
        <div className="space-y-3">
          {product.ingredients_raw && (
            <div className="card-surface rounded-2xl p-4 text-xs">
              <span className="font-bold">Raw Label Declaration: </span>
              <span className="text-[#3F4E48] dark:text-[#B7C7C0]">{product.ingredients_raw}</span>
            </div>
          )}

          {ingredients.length === 0 ? (
            <div className="card-surface rounded-2xl p-6 text-center text-sm text-[#3F4E48] dark:text-[#B7C7C0]">
              No ingredient list found. Upload the ingredient label via the AI Label Scanner to analyze.
            </div>
          ) : (
            ingredients.map((ing, idx) => {
              const isOpen = expandedIng === idx;
              const isHarmfulIng = /High concern|Restricted/i.test(ing.risk_classification || '');
              return (
                <div
                  key={`${ing.raw_name}-${idx}`}
                  className={`rounded-2xl p-4 space-y-2 border ${
                    isHarmfulIng
                      ? 'bg-[#2A1216]/80 border-[#F0444F]'
                      : 'card-surface'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-sm">{ing.name}</h3>
                        {ing.ins_number && (
                          <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-black/5 dark:bg-white/10">
                            {ing.ins_number}
                          </span>
                        )}
                        {ing.cas_number && (
                          <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-black/5 dark:bg-white/10">
                            CAS {ing.cas_number}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#3F4E48] dark:text-[#B7C7C0]">
                        {ing.category} • Purpose: {ing.purpose}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <RiskBadge classification={ing.risk_classification} />
                      <button
                        onClick={() => setExpandedIng(isOpen ? null : idx)}
                        className="text-xs font-bold text-[#064E3B] dark:text-[#34D399] hover:underline"
                      >
                        {isOpen ? 'Hide details' : 'Scientific details'}
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-[#3F4E48] dark:text-[#B7C7C0]">
                    {lang === 'hi' && ing.simple_explanation_hi ? ing.simple_explanation_hi : ing.simple_explanation}
                  </p>

                  {isOpen && (
                    <div className="pt-3 mt-2 border-t border-black/10 dark:border-white/10 grid sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <p className="font-bold">Scientific Context & Hazard vs. Exposure</p>
                        <p className="text-[#3F4E48] dark:text-[#B7C7C0] mt-1">{ing.scientific_explanation}</p>
                        <p className="mt-1"><strong>Inherent Hazard:</strong> {ing.inherent_hazard}</p>
                        <p><strong>Exposure Route:</strong> {ing.exposure_route}</p>
                        <p><strong>Dose-Dependent Risks:</strong> {ing.dose_dependent_risks}</p>
                        <p><strong>Evidence Quality:</strong> {ing.evidence_quality}</p>
                      </div>
                      <div className="space-y-1.5">
                        <p className="font-bold">Benefits, Adverse Effects & Regulations</p>
                        <p><strong>Potential Benefits:</strong> {ing.potential_benefits}</p>
                        <p><strong>Potential Adverse Effects:</strong> {ing.potential_adverse_effects}</p>
                        {ing.vulnerable_populations?.length > 0 && (
                          <p><strong>Vulnerable Groups:</strong> {ing.vulnerable_populations.join(', ')}</p>
                        )}
                        {ing.regulatory_statuses?.length > 0 && (
                          <div className="space-y-1 pt-1">
                            {ing.regulatory_statuses.map((rs) => (
                              <div key={rs.jurisdiction} className="p-2 rounded-lg bg-black/5 dark:bg-white/5">
                                <strong>{rs.jurisdiction}:</strong> {rs.status} {rs.max_limit_text ? `— ${rs.max_limit_text}` : ''}
                              </div>
                            ))}
                          </div>
                        )}
                        {ing.matched_slug && (
                          <Link
                            to={`/knowledge/${ing.matched_slug}`}
                            className="inline-flex items-center gap-1 font-bold text-[#064E3B] dark:text-[#34D399] hover:underline pt-1"
                          >
                            Open Full Encyclopedia Monograph <ArrowRight className="w-3 h-3" />
                          </Link>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3: ALTERNATIVE RECOMMENDATIONS */}
      {activeTab === 'alternatives' && (
        <div className="grid sm:grid-cols-2 gap-4">
          {alternatives.length === 0 ? (
            <div className="card-surface rounded-2xl p-6 text-sm text-[#3F4E48] dark:text-[#B7C7C0] sm:col-span-2">
              This product already ranks at the top of its indexed category, or no verified higher-scoring alternatives are indexed yet.
            </div>
          ) : (
            alternatives.map((alt) => (
              <div key={alt.product_id} className="card-surface rounded-2xl p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    {alt.is_homemade_alternative && (
                      <span className="inline-block mb-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
                        Homemade / Minimally Processed Option
                      </span>
                    )}
                    <h3 className="font-bold text-base">{alt.name}</h3>
                    <p className="text-xs text-[#3F4E48] dark:text-[#B7C7C0]">{alt.brand_name}</p>
                  </div>
                  <div className="text-right">
                    <span className="text-xl font-extrabold text-[#064E3B] dark:text-[#34D399]">
                      {alt.health_score ? Math.round(alt.health_score) : 'N/A'}
                    </span>
                    <div className="mt-1">
                      <BandBadge band={alt.band} score={alt.health_score} />
                    </div>
                  </div>
                </div>
                <p className="text-xs font-semibold">{alt.why_better}</p>
                <div className="text-xs text-[#3F4E48] dark:text-[#B7C7C0] space-y-1">
                  <p><strong>Advantages:</strong> {alt.advantages.join('; ')}</p>
                  <p><strong>Considerations:</strong> {alt.disadvantages.join('; ')}</p>
                  {alt.verified_price_inr && <p><strong>Verified Price:</strong> ₹{alt.verified_price_inr}</p>}
                </div>
                {alt.barcode && (
                  <Link
                    to={`/product/${alt.barcode}`}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#064E3B] dark:text-[#34D399] hover:underline"
                  >
                    Inspect Alternative <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 4: COMMUNITY REVIEWS & LABEL CORRECTIONS */}
      {activeTab === 'community' && (
        <div className="grid md:grid-cols-2 gap-6">
          <div className="card-surface rounded-2xl p-5 space-y-4">
            <h2 className="text-base font-extrabold flex items-center gap-2">
              <MessageSquare className="w-4 h-4" /> Moderated Community Notes
            </h2>
            {statusBanner && <p className="text-xs font-bold text-[#059669]">{statusBanner}</p>}
            <form onSubmit={handleSubmitReview} className="space-y-2.5 text-xs">
              <div className="flex items-center gap-2">
                <label htmlFor="rev-rating" className="font-bold">Rating:</label>
                <select
                  id="rev-rating"
                  value={reviewForm.rating}
                  onChange={(e) => setReviewForm({ ...reviewForm, rating: Number(e.target.value) })}
                  className="px-2 py-1 rounded-lg card-surface"
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n} className="text-black bg-white">{n} / 5</option>
                  ))}
                </select>
              </div>
              <textarea
                rows={3}
                value={reviewForm.comment}
                onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })}
                placeholder="Share a helpful observation about taste, packaging, or clarity (moderated before publishing)..."
                className="w-full p-3 rounded-xl card-surface"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#064E3B] dark:bg-[#34D399] text-[#F8F5ED] dark:text-[#0B1613] font-bold"
              >
                Submit Review
              </button>
            </form>
            <div className="space-y-2 pt-2">
              {reviews.length === 0 ? (
                <p className="text-xs text-[#3F4E48] dark:text-[#B7C7C0]">No approved community reviews yet.</p>
              ) : (
                reviews.map((r) => (
                  <div key={r.id} className="p-3 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] text-xs">
                    <p className="font-bold">Rating: {r.rating}/5</p>
                    <p>{r.comment}</p>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="card-surface rounded-2xl p-5 space-y-4">
            <h2 className="text-base font-extrabold">Submit Label Correction</h2>
            <p className="text-xs text-[#3F4E48] dark:text-[#B7C7C0]">
              Formulations change across countries and batches. Report an updated ingredient or nutrition value for admin review.
            </p>
            <form onSubmit={handleSubmitCorrection} className="space-y-3 text-xs">
              <textarea
                rows={4}
                value={correctionText}
                onChange={(e) => setCorrectionText(e.target.value)}
                placeholder="Describe the updated ingredients, sugar/sodium numbers, or region variant..."
                className="w-full p-3 rounded-xl card-surface"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl card-surface font-bold border border-[#064E3B] dark:border-[#34D399]"
              >
                Submit Correction
              </button>
            </form>
          </div>
        </div>
      )}

      <ShareCardModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        product={product}
        healthScore={score}
      />
    </div>
  );
}
