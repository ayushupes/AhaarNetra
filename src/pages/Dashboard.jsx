import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  FileText,
  History,
  ScanBarcode,
  Search,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { api, getGuestScanHistory } from '../services/api';
import { useApp } from '../context/AppContext';

export default function Dashboard() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, lang, t } = useApp();

  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [selectedCat, setSelectedCat] = useState('');
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [recalls, setRecalls] = useState([]);
  const [awareness, setAwareness] = useState([]);
  const [recentScans, setRecentScans] = useState([]);
  const [ingredientOfDay, setIngredientOfDay] = useState(null);

  useEffect(() => {
    api.get('/products/categories').then((r) => setCategories(r.data)).catch(() => {});
    api.get('/recalls').then((r) => setRecalls(r.data)).catch(() => {});
    api.get('/awareness').then((r) => setAwareness(r.data)).catch(() => {});
    api
      .get('/ingredients/knowledge')
      .then((r) => {
        if (r.data?.length) {
          const dayIdx = new Date().getDate() % r.data.length;
          setIngredientOfDay(r.data[dayIdx]);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (user) {
      api
        .get('/history')
        .then((r) => setRecentScans(r.data.slice(0, 5)))
        .catch(() => setRecentScans(getGuestScanHistory().slice(0, 5)));
    } else {
      setRecentScans(getGuestScanHistory().slice(0, 5));
    }
  }, [user]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (selectedCat) params.set('category', selectedCat);
    api
      .get(`/products/search?${params.toString()}`)
      .then((r) => setProducts(r.data))
      .catch(() => {});
  }, [query, selectedCat]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (/^\d{8,14}$/.test(query.trim())) {
      navigate(`/product/${query.trim()}`);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Welcome & Quick Actions */}
      <section className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-[#B88B4A] dark:text-[#D4AF77]">
            {user ? `Welcome back, ${user.full_name}` : 'Guest Consumer Intelligence'}
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold">
            {t('appName')} Dashboard
          </h1>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link
            to="/scan"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#064E3B] dark:bg-[#34D399] text-[#F8F5ED] dark:text-[#0B1613] font-bold text-sm shadow-premium"
          >
            <ScanBarcode className="w-4 h-4" />
            {t('primaryCta')}
          </Link>
          <Link
            to="/scan-label"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl card-surface font-bold text-sm"
          >
            <FileText className="w-4 h-4 text-[#059669] dark:text-[#34D399]" />
            Label OCR
          </Link>
          <Link
            to="/netra-ai"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl card-surface font-bold text-sm"
          >
            <Sparkles className="w-4 h-4 text-[#E88B2E]" />
            {t('navNetraAI')}
          </Link>
        </div>
      </section>

      {/* Search & Categories */}
      <section className="space-y-3">
        <form onSubmit={handleSearchSubmit} className="relative max-w-2xl">
          <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[#3F4E48] dark:text-[#B7C7C0]" />
          <input
            type="text"
            aria-label="Search products, brands, barcodes, or ingredients"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by product name, brand, ingredient, or 8–14 digit barcode..."
            className="w-full pl-11 pr-4 py-3 rounded-2xl card-surface text-sm font-medium"
          />
        </form>

        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          <button
            onClick={() => setSelectedCat('')}
            className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 transition ${
              !selectedCat
                ? 'bg-[#064E3B] text-white dark:bg-[#34D399] dark:text-[#0B1613]'
                : 'card-surface'
            }`}
          >
            All Categories
          </button>
          {categories.map((c) => (
            <button
              key={c.slug}
              onClick={() => setSelectedCat(c.slug)}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 transition ${
                selectedCat === c.slug
                  ? 'bg-[#064E3B] text-white dark:bg-[#34D399] dark:text-[#0B1613]'
                  : 'card-surface'
              }`}
            >
              {lang === 'hi' ? c.name_hi : c.name}
            </button>
          ))}
        </div>
      </section>

      {/* Product Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold">Verified Product Catalog</h2>
          <Link to="/compare" className="text-xs font-bold text-[#064E3B] dark:text-[#34D399] hover:underline">
            Compare Products →
          </Link>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {products.map((p) => (
            <Link
              key={p.id}
              to={p.barcode ? `/product/${p.barcode}` : `/product/id/${p.id}`}
              className="card-surface rounded-2xl p-4 flex flex-col justify-between gap-3 hover:border-[#064E3B] dark:hover:border-[#34D399] transition"
            >
              <div className="space-y-1">
                <span className="text-[11px] font-bold text-[#059669] dark:text-[#34D399]">
                  {p.category_name}
                </span>
                <h3 className="font-bold text-sm leading-snug">{p.name}</h3>
                <p className="text-xs text-[#3F4E48] dark:text-[#B7C7C0]">
                  {p.brand_name} {p.barcode ? `• ${p.barcode}` : ''}
                </p>
              </div>
              <div className="flex items-center justify-between text-xs pt-2 border-t border-black/5 dark:border-white/10">
                <span className="text-[#3F4E48] dark:text-[#B7C7C0]">{p.country_market}</span>
                <span className="font-bold text-[#064E3B] dark:text-[#34D399] inline-flex items-center gap-1">
                  Inspect <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Bottom 3-Column Insights: Recent Scans, Ingredient of the Day, Safety Alerts */}
      <section className="grid lg:grid-cols-3 gap-5">
        <div className="card-surface rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold flex items-center gap-2">
              <History className="w-4 h-4 text-[#059669] dark:text-[#34D399]" /> {t('recentScans')}
            </h2>
            <Link to="/history" className="text-xs font-bold hover:underline">View all</Link>
          </div>
          {recentScans.length === 0 ? (
            <p className="text-xs text-[#3F4E48] dark:text-[#B7C7C0]">{t('noScans')}</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {recentScans.map((s, idx) => {
                const prod = s.product || s;
                return (
                  <li key={idx}>
                    <Link
                      to={prod.barcode ? `/product/${prod.barcode}` : `/product/id/${prod.id}`}
                      className="flex items-center justify-between p-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/5"
                    >
                      <span className="font-semibold truncate pr-2">{prod.name}</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="card-surface rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#B88B4A] dark:text-[#D4AF77]" /> Ingredient Spotlight
            </h2>
            <Link to="/knowledge" className="text-xs font-bold hover:underline">Encyclopedia</Link>
          </div>
          {ingredientOfDay ? (
            <div className="space-y-2 text-xs">
              <p className="font-bold text-sm">
                {ingredientOfDay.name}{' '}
                {ingredientOfDay.ins_number ? `(${ingredientOfDay.ins_number})` : ''}
              </p>
              <p className="text-[#3F4E48] dark:text-[#B7C7C0] line-clamp-3">
                {ingredientOfDay.simple_explanation}
              </p>
              <Link
                to={`/knowledge/${ingredientOfDay.slug}`}
                className="inline-flex items-center gap-1 font-bold text-[#064E3B] dark:text-[#34D399] hover:underline"
              >
                Read scientific profile <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
          ) : (
            <p className="text-xs text-[#3F4E48] dark:text-[#B7C7C0]">Loading monograph...</p>
          )}
        </div>

        <div className="card-surface rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-500" /> Advisories & Awareness
            </h2>
            <Link to="/awareness" className="text-xs font-bold hover:underline">More</Link>
          </div>
          <div className="space-y-2 text-xs">
            {recalls.slice(0, 2).map((r) => (
              <div key={r.id} className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800">
                <p className="font-bold">{r.title}</p>
                <p className="text-[11px] text-[#3F4E48] dark:text-[#B7C7C0]">{r.authority}</p>
              </div>
            ))}
            {awareness[0] && (
              <Link to="/awareness" className="block p-2.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] hover:opacity-85">
                <p className="font-bold">{lang === 'hi' ? awareness[0].title_hi : awareness[0].title}</p>
              </Link>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
