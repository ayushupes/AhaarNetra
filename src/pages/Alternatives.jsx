import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ChefHat, Sparkles } from 'lucide-react';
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
        className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-bold px-4 py-2 rounded-full bg-[#17171C] border border-[#2C2C34] text-[#F3F3F5]"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Food Result
      </Link>

      <div>
        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#FF5A64]">
          <Sparkles className="w-4 h-4" /> Better Options
        </span>
        <h1 className="font-display font-bold uppercase text-3xl sm:text-4xl text-[#F3F3F5] mt-1">
          Cleaner &amp; Homemade Swaps
        </h1>
      </div>

      {loading ? (
        <p className="text-sm text-[#B4B6C0]">Finding better options...</p>
      ) : recs.length === 0 ? (
        <div className="rounded-2xl bg-[#17171C] border border-[#2C2C34] p-6 text-sm text-[#B4B6C0]">
          No higher-scoring alternatives indexed for this item yet.
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 gap-4">
          {recs.map((alt) => (
            <div key={alt.product_id} className="rounded-2xl bg-[#17171C] border border-[#2C2C34] p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  {alt.is_homemade_alternative && (
                    <span className="inline-flex items-center gap-1 mb-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-950/50 border border-[#2FBF71]/50 text-[#2FBF71]">
                      <ChefHat className="w-3 h-3" /> Make it at home
                    </span>
                  )}
                  <h2 className="font-bold text-base text-[#F3F3F5]">{alt.name}</h2>
                  <p className="text-xs text-[#B4B6C0]">{alt.brand_name}</p>
                </div>
                <BandBadge band={alt.band} score={alt.health_score} />
              </div>
              <p className="text-sm text-[#CFD0D7]">{alt.why_better}</p>
              <p className="text-xs text-[#2FBF71]">
                <strong>Better because:</strong> {alt.advantages.join('; ')}
              </p>
              {alt.barcode && (
                <Link
                  to={`/product/${alt.barcode}`}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#FF5A64] hover:underline"
                >
                  Open details <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
