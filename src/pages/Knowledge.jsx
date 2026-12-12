import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, ExternalLink, FlaskConical, Search, ShieldCheck } from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import { RiskBadge } from '../components/RiskBadge';

export default function Knowledge() {
  const { slug } = useParams();
  const { lang } = useApp();

  const [query, setQuery] = useState('');
  const [items, setItems] = useState([]);
  const [chemResults, setChemResults] = useState([]);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (slug) {
      setLoading(true);
      api
        .get(`/ingredients/${encodeURIComponent(slug)}`)
        .then((r) => setDetail(r.data))
        .catch(() => setDetail(null))
        .finally(() => setLoading(false));
    } else {
      setDetail(null);
    }
  }, [slug]);

  useEffect(() => {
    if (slug) return;
    setLoading(true);
    api
      .get(`/ingredients/knowledge?q=${encodeURIComponent(query)}`)
      .then((r) => setItems(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [query, slug]);

  const handlePubChemSearch = async () => {
    if (query.trim().length < 2) return;
    try {
      const res = await api.get(`/chemicals/search?q=${encodeURIComponent(query)}&include_pubchem=true`);
      setChemResults(res.data || []);
    } catch {
      setChemResults([]);
    }
  };

  if (slug) {
    if (loading) return <div className="max-w-4xl mx-auto px-4 py-12 text-sm">Loading monograph...</div>;
    if (!detail) {
      return (
        <div className="max-w-4xl mx-auto px-4 py-12 space-y-4">
          <p className="text-sm font-bold">Ingredient monograph not found.</p>
          <Link to="/knowledge" className="text-xs font-bold text-[#064E3B] dark:text-[#34D399] hover:underline">
            ← Back to Netra Knowledge
          </Link>
        </div>
      );
    }

    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <Link
          to="/knowledge"
          className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full card-surface"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Netra Knowledge
        </Link>

        <div className="card-surface rounded-3xl p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-[#B88B4A] dark:text-[#D4AF77]">
                {detail.category}
              </p>
              <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">
                {lang === 'hi' && detail.name_hi ? detail.name_hi : detail.name}
              </h1>
              {detail.scientific_name && (
                <p className="text-xs text-[#3F4E48] dark:text-[#B7C7C0] mt-1">
                  Scientific Name: {detail.scientific_name}
                </p>
              )}
            </div>
            <RiskBadge classification={detail.risk_classification} />
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            {detail.ins_number && <span className="px-3 py-1 rounded-full bg-black/5 dark:bg-white/10 font-mono">{detail.ins_number}</span>}
            {detail.e_number && <span className="px-3 py-1 rounded-full bg-black/5 dark:bg-white/10 font-mono">{detail.e_number}</span>}
            {detail.cas_number && <span className="px-3 py-1 rounded-full bg-black/5 dark:bg-white/10 font-mono">CAS {detail.cas_number}</span>}
            <span className="px-3 py-1 rounded-full bg-black/5 dark:bg-white/10">Evidence: {detail.evidence_quality}</span>
            <span className="px-3 py-1 rounded-full bg-black/5 dark:bg-white/10">Exposure: {detail.exposure_route}</span>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 text-sm">
            <div className="p-4 rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] space-y-1.5">
              <h2 className="font-extrabold text-xs uppercase tracking-wider text-[#064E3B] dark:text-[#34D399]">
                Simple Explanation
              </h2>
              <p className="text-xs sm:text-sm leading-relaxed">
                {lang === 'hi' && detail.simple_explanation_hi
                  ? detail.simple_explanation_hi
                  : detail.simple_explanation}
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] space-y-1.5">
              <h2 className="font-extrabold text-xs uppercase tracking-wider text-[#B88B4A] dark:text-[#D4AF77]">
                Scientific & Dose Context
              </h2>
              <p className="text-xs sm:text-sm leading-relaxed">{detail.scientific_explanation}</p>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1.5">
              <p><strong>Purpose:</strong> {detail.purpose}</p>
              <p><strong>Common Uses:</strong> {detail.common_uses}</p>
              <p><strong>Potential Benefits:</strong> {detail.potential_benefits}</p>
              <p><strong>Potential Adverse Effects:</strong> {detail.potential_adverse_effects}</p>
            </div>
            <div className="space-y-1.5">
              <p><strong>Inherent Hazard:</strong> {detail.inherent_hazard}</p>
              <p><strong>Dose-Dependent Risks:</strong> {detail.dose_dependent_risks}</p>
              {detail.adi_mg_per_kg_bw && <p><strong>ADI Benchmark:</strong> {detail.adi_mg_per_kg_bw}</p>}
              {detail.vulnerable_populations?.length > 0 && (
                <p><strong>Vulnerable Groups:</strong> {detail.vulnerable_populations.join(', ')}</p>
              )}
            </div>
          </div>

          {detail.regulatory_statuses?.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-sm font-extrabold">Regulatory Status by Authority</h2>
              <div className="grid sm:grid-cols-3 gap-3 text-xs">
                {detail.regulatory_statuses.map((r) => (
                  <div key={r.jurisdiction} className="p-3 rounded-xl card-surface space-y-1">
                    <p className="font-extrabold">{r.jurisdiction}</p>
                    <p className="capitalize text-[#064E3B] dark:text-[#34D399] font-semibold">
                      {r.status.replace(/_/g, ' ')}
                    </p>
                    {r.max_limit_text && <p className="text-[#3F4E48] dark:text-[#B7C7C0]">{r.max_limit_text}</p>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {detail.references?.length > 0 && (
            <div className="space-y-1.5 text-xs">
              <h2 className="text-sm font-extrabold">Verified Scientific References</h2>
              {detail.references.map((ref, idx) => (
                <a
                  key={idx}
                  href={ref.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1.5 text-[#064E3B] dark:text-[#34D399] hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{ref.title} ({ref.authority})</span>
                </a>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="space-y-2 max-w-3xl">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#B88B4A] dark:text-[#D4AF77]">
          <BookOpen className="w-4 h-4" /> Netra Knowledge
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold">
          Chemical & Ingredient Encyclopedia
        </h1>
        <p className="text-sm text-[#3F4E48] dark:text-[#B7C7C0]">
          Search by common name, scientific name, INS number (e.g. INS 621), E-number (E211), or
          CAS number (58-08-2).
        </p>
      </div>

      {/* Hazard vs Exposure Explainer */}
      <div className="card-surface rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#064E3B] dark:text-[#34D399] flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" /> Scientific Principle: Hazard × Exposure = Risk
          </p>
          <p className="text-xs text-[#3F4E48] dark:text-[#B7C7C0]">
            A substance&apos;s intrinsic hazard is distinct from actual consumer risk, which depends
            on concentration, dose (ADI), and route (ingestion vs. rinse-off vs. leave-on).
          </p>
        </div>
        <Link to="/awareness" className="text-xs font-bold text-[#064E3B] dark:text-[#34D399] shrink-0 hover:underline">
          Read Full Guide →
        </Link>
      </div>

      {/* Search Bar */}
      <div className="flex flex-col sm:flex-row gap-2.5 max-w-2xl">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[#3F4E48] dark:text-[#B7C7C0]" />
          <input
            type="text"
            aria-label="Search ingredients, INS numbers, E-numbers, or CAS numbers"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search e.g. INS 621, Tartrazine, 58-08-2, Triclosan, Niacinamide..."
            className="w-full pl-11 pr-4 py-3 rounded-2xl card-surface text-sm"
          />
        </div>
        <button
          type="button"
          onClick={handlePubChemSearch}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl card-surface font-bold text-xs hover:border-[#064E3B] dark:hover:border-[#34D399]"
        >
          <FlaskConical className="w-4 h-4 text-[#059669] dark:text-[#34D399]" />
          Query PubChem
        </button>
      </div>

      {chemResults.length > 0 && (
        <div className="card-surface rounded-2xl p-4 space-y-2">
          <h2 className="text-xs font-extrabold uppercase tracking-wider">Chemical / PubChem Lookup</h2>
          {chemResults.map((c, idx) => (
            <div key={idx} className="text-xs flex flex-wrap justify-between gap-2 py-1.5 border-t border-black/5 dark:border-white/10">
              <span>
                <strong>{c.name}</strong> {c.molecular_formula ? `(${c.molecular_formula})` : ''} — {c.iupac_name}
              </span>
              <span className="text-[#3F4E48] dark:text-[#B7C7C0]">{c.source}</span>
            </div>
          ))}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-[#3F4E48] dark:text-[#B7C7C0]">Searching knowledge base...</p>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((item) => (
            <Link
              key={item.slug}
              to={`/knowledge/${item.slug}`}
              className="card-surface rounded-2xl p-5 flex flex-col justify-between gap-3 hover:border-[#064E3B] dark:hover:border-[#34D399] transition"
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#B88B4A] dark:text-[#D4AF77]">
                    {item.category}
                  </span>
                  {item.ins_number && (
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-black/5 dark:bg-white/10">
                      {item.ins_number}
                    </span>
                  )}
                </div>
                <h2 className="font-bold text-base">
                  {lang === 'hi' && item.name_hi ? item.name_hi : item.name}
                </h2>
                <p className="text-xs text-[#3F4E48] dark:text-[#B7C7C0] line-clamp-3">
                  {lang === 'hi' && item.simple_explanation_hi
                    ? item.simple_explanation_hi
                    : item.simple_explanation}
                </p>
              </div>
              <div className="pt-2">
                <RiskBadge classification={item.risk_classification} />
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
