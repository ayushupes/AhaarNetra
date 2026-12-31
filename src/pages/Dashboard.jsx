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
          <p className="text-xs font-bold uppercase tracking-widest text-[#FF5A64]">
            {user ? `Welcome back, ${user.full_name}` : 'Verified Food Catalog'}
          </p>
          <h1 className="font-display font-bold uppercase text-3xl sm:text-4xl text-[#F3F3F5]">
            Explore Foods &amp; Insights
          </h1>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link
            to="/scan"
            className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#E11D2E] hover:bg-[#c81828] text-white font-bold text-sm transition"
          >
            <ScanBarcode className="w-4 h-4" />
            {t('primaryCta')}
          </Link>
          <Link
            to="/scan-label"
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl card-surface hover:border-[#E11D2E] font-bold text-sm"
          >
            <FileText className="w-4 h-4 text-[#2FBF71]" />
            Label OCR
          </Link>
          <Link
            to="/netra-ai"
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl card-surface hover:border-[#E11D2E] font-bold text-sm"
          >
            <Sparkles className="w-4 h-4 text-[#FF5A64]" />
            {t('askAhaarBtn')}
          </Link>
        </div>
      </section>

      {/* Search & Categories */}
      <section className="space-y-3">
        <form onSubmit={handleSearchSubmit} className="relative max-w-2xl">
          <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[#8E909B]" />
          <input
            type="text"
            aria-label="Search products, brands, barcodes, or ingredients"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by product name, brand, ingredient, or 8–14 digit barcode..."
            className="w-full min-h-[48px] pl-11 pr-4 py-3 rounded-2xl bg-[#17171C] border border-[#3A3A44] focus:border-[#E11D2E] focus:outline-none text-sm font-medium text-[#F3F3F5] placeholder:text-[#8E909B]"
          />
        </form>

        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          <button
            onClick={() => setSelectedCat('')}
            className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs font-bold shrink-0 border transition ${
              !selectedCat
                ? 'bg-[#2A1216] border-[#E11D2E] text-[#F3F3F5]'
                : 'bg-[#17171C] border-[#2C2C34] text-[#CFD0D7]'
            }`}
          >
            All Categories
          </button>
          {categories.map((c) => (
            <button
              key={c.slug}
              onClick={() => setSelectedCat(c.slug)}
              className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs font-bold shrink-0 border transition ${
                selectedCat === c.slug
                  ? 'bg-[#2A1216] border-[#E11D2E] text-[#F3F3F5]'
                  : 'bg-[#17171C] border-[#2C2C34] text-[#CFD0D7]'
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
          <h2 className="text-lg font-extrabold text-[#F3F3F5]">Verified Product Catalog</h2>
          <Link to="/compare" className="text-xs font-bold text-[#FF5A64] hover:underline">
            Compare Foods →
          </Link>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {products.map((p) => (
            <Link
              key={p.id}
              to={p.barcode ? `/product/${p.barcode}` : `/product/id/${p.id}`}
              className="card-surface rounded-2xl p-4 flex flex-col justify-between gap-3 hover:border-[#E11D2E] transition"
            >
              <div className="space-y-1">
                <span className="text-[11px] font-bold text-[#2FBF71]">
                  {p.category_name}
                </span>
                <h3 className="font-bold text-sm leading-snug text-[#F3F3F5]">{p.name}</h3>
                <p className="text-xs text-[#B4B6C0]">
                  {p.brand_name && p.brand_name !== 'Unknown Brand' ? p.brand_name : 'Verified Product'}
                  {p.barcode ? ` • ${p.barcode}` : ''}
                </p>
              </div>
              <div className="flex items-center justify-between text-xs pt-2 border-t border-[#2C2C34]">
                <span className="text-[#8E909B]">{p.country_market}</span>
                <span className="font-bold text-[#FF5A64] inline-flex items-center gap-1">
                  Inspect <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Bottom 3-Column Insights */}
      <section className="grid lg:grid-cols-3 gap-5">
        <div className="card-surface rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-[#F3F3F5] flex items-center gap-2">
              <History className="w-4 h-4 text-[#2FBF71]" /> {t('recentScans')}
            </h2>
            <Link to="/history" className="text-xs font-bold text-[#FF5A64] hover:underline">View all</Link>
          </div>
          {recentScans.length === 0 ? (
            <p className="text-xs text-[#B4B6C0]">{t('noScans')}</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {recentScans.map((s, idx) => {
                const prod = s.product || s;
                return (
                  <li key={idx}>
                    <Link
                      to={prod.barcode ? `/product/${prod.barcode}` : `/product/id/${prod.id}`}
                      className="flex items-center justify-between p-2 rounded-xl hover:bg-[#1F1F26] text-[#CFD0D7]"
                    >
                      <span className="font-semibold truncate pr-2">{prod.name}</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0 text-[#FF5A64]" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="card-surface rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-[#F3F3F5] flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#E8B04B]" /> Ingredient Spotlight
            </h2>
            <Link to="/knowledge" className="text-xs font-bold text-[#FF5A64] hover:underline">Encyclopedia</Link>
          </div>
          {ingredientOfDay ? (
            <div className="space-y-2 text-xs">
              <p className="font-bold text-sm text-[#F3F3F5]">
                {ingredientOfDay.name}{' '}
                {ingredientOfDay.ins_number ? `(${ingredientOfDay.ins_number})` : ''}
              </p>
              <p className="text-[#B4B6C0] line-clamp-3">
                {ingredientOfDay.simple_explanation}
              </p>
              <Link
                to={`/knowledge/${ingredientOfDay.slug}`}
                className="inline-flex items-center gap-1 font-bold text-[#FF5A64] hover:underline"
              >
                Read scientific profile <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
          ) : (
            <p className="text-xs text-[#B4B6C0]">Loading monograph...</p>
          )}
        </div>

        <div className="card-surface rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-[#F3F3F5] flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#F2B33D]" /> Advisories &amp; Awareness
            </h2>
            <Link to="/awareness" className="text-xs font-bold text-[#FF5A64] hover:underline">More</Link>
          </div>
          <div className="space-y-2 text-xs">
            {recalls.slice(0, 2).map((r) => (
              <div key={r.id} className="p-2.5 rounded-xl bg-amber-950/35 border border-[#F2B33D]/40">
                <p className="font-bold text-[#F3F3F5]">{r.title}</p>
                <p className="text-[11px] text-[#B4B6C0]">{r.authority}</p>
              </div>
            ))}
            {awareness[0] && (
              <Link to="/awareness" className="block p-2.5 rounded-xl bg-[#1F1F26] border border-[#2C2C34] hover:border-[#E11D2E]">
                <p className="font-bold text-[#CFD0D7]">{lang === 'hi' ? awareness[0].title_hi : awareness[0].title}</p>
              </Link>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
