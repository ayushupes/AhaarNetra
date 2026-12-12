import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Sparkles } from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import { BandBadge } from '../components/RiskBadge';

export default function Alternatives() {
  const { barcode } = useParams();
  const { jurisdiction } = useApp();
  const [recs, setRecs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .post('/recommendations', { barcode, jurisdiction, limit: 8 })
      .then((r) => setRecs(r.data.recommendations || []))
      .catch(() => setRecs([]))
      .finally(() => setLoading(false));
  }, [barcode, jurisdiction]);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <Link
        to={`/product/${encodeURIComponent(barcode)}`}
        className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full card-surface"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Product Analysis
      </Link>

      <div>
        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#B88B4A] dark:text-[#D4AF77]">
          <Sparkles className="w-4 h-4" /> Smart Alternative Recommendations
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">
          Cleaner & Minimally Processed Options
        </h1>
      </div>

      {loading ? (
        <p className="text-sm text-[#3F4E48] dark:text-[#B7C7C0]">Ranking alternatives...</p>
      ) : recs.length === 0 ? (
        <div className="card-surface rounded-2xl p-6 text-sm text-[#3F4E48] dark:text-[#B7C7C0]">
          No higher-scoring indexed alternatives found for this category yet.
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 gap-4">
          {recs.map((alt) => (
            <div key={alt.product_id} className="card-surface rounded-2xl p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  {alt.is_homemade_alternative && (
                    <span className="inline-block mb-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
                      Homemade / Minimally Processed
                    </span>
                  )}
                  <h2 className="font-bold text-base">{alt.name}</h2>
                  <p className="text-xs text-[#3F4E48] dark:text-[#B7C7C0]">{alt.brand_name}</p>
                </div>
                <div className="text-right">
                  <div className="text-xl font-extrabold text-[#064E3B] dark:text-[#34D399]">
                    {alt.health_score ? Math.round(alt.health_score) : 'N/A'}
                  </div>
                  <BandBadge band={alt.band} score={alt.health_score} />
                </div>
              </div>
              <p className="text-xs font-semibold">{alt.why_better}</p>
              <p className="text-xs text-[#3F4E48] dark:text-[#B7C7C0]">
                <strong>Advantages:</strong> {alt.advantages.join('; ')}
              </p>
              <p className="text-xs text-[#3F4E48] dark:text-[#B7C7C0]">
                <strong>Considerations:</strong> {alt.disadvantages.join('; ')}
              </p>
              {alt.barcode && (
                <Link
                  to={`/product/${alt.barcode}`}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#064E3B] dark:text-[#34D399] hover:underline"
                >
                  Open Analysis <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
