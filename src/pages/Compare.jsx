import React, { useEffect, useState } from 'react';
import { GitCompare, Plus, Save, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import { BandBadge } from '../components/RiskBadge';

export default function Compare() {
  const { compareBasket, toggleCompareProduct, jurisdiction, user } = useApp();
  const [catalog, setCatalog] = useState([]);
  const [selectedIds, setSelectedIds] = useState(() =>
    compareBasket.map((p) => p.barcode || String(p.id))
  );
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [saveTitle, setSaveTitle] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    api.get('/products/search?page_size=20').then((r) => setCatalog(r.data)).catch(() => {});
  }, []);

  useEffect(() => {
    if (selectedIds.length >= 2) {
      setError('');
      api
        .post('/products/compare', { barcodes_or_ids: selectedIds, jurisdiction })
        .then((r) => setResult(r.data))
        .catch((err) => setError(err.response?.data?.detail || 'Could not compare products.'));
    } else {
      setResult(null);
    }
  }, [selectedIds, jurisdiction]);

  const addProductId = (val) => {
    if (!val || selectedIds.includes(val) || selectedIds.length >= 4) return;
    setSelectedIds((prev) => [...prev, val]);
  };

  const removeProductId = (val) => {
    setSelectedIds((prev) => prev.filter((x) => x !== val));
    const match = compareBasket.find((p) => (p.barcode || String(p.id)) === val);
    if (match) toggleCompareProduct(match);
  };

  const handleSaveComparison = async () => {
    if (!user || !result?.products?.length) return;
    try {
      await api.post('/comparisons', {
        title: saveTitle.trim() || result.products.map((p) => p.name).join(' vs '),
        product_ids: result.products.map((p) => p.product_id),
      });
      setSavedMsg('Comparison saved to your profile.');
      setSaveTitle('');
    } catch {
      setSavedMsg('Could not save comparison.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#FF5A64]">
            <GitCompare className="w-4 h-4" /> Side-by-Side Comparison
          </span>
          <h1 className="font-display font-bold uppercase text-3xl sm:text-4xl text-[#F3F3F5]">Compare 2 to 4 Foods</h1>
          <p className="text-sm text-[#B4B6C0]">
            Nutrients are normalized per 100 g / 100 ml so serving-size tricks never fool you.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Add product to compare"
            defaultValue=""
            onChange={(e) => {
              addProductId(e.target.value);
              e.target.value = '';
            }}
            className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#17171C] border border-[#3A3A44] text-xs font-semibold text-[#F3F3F5]"
          >
            <option value="" disabled>
              + Add product ({selectedIds.length}/4)
            </option>
            {catalog.map((p) => (
              <option key={p.id} value={p.barcode || String(p.id)}>
                {p.name} ({p.brand_name && p.brand_name !== 'Unknown Brand' ? p.brand_name : 'Verified'})
              </option>
            ))}
          </select>
          {selectedIds.length === 0 && (
            <button
              onClick={() => setSelectedIds(['8901058851755', '8901058000283'])}
              className="min-h-[44px] inline-flex items-center gap-1 px-4 py-2.5 rounded-xl bg-[#E11D2E] hover:bg-[#c81828] text-white text-xs font-bold transition"
            >
              <Plus className="w-3.5 h-3.5" /> Load Sample Comparison
            </button>
          )}
        </div>
      </div>

      {selectedIds.length < 2 && (
        <div className="rounded-2xl bg-[#17171C] border border-[#2C2C34] p-6 text-sm text-[#B4B6C0]">
          Select at least 2 products above (or tap Compare on any food result page) to see a side-by-side comparison.
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl bg-[#2A1216] border border-[#F0444F] px-4 py-3 text-xs font-bold text-[#FF5A64]">
          {error}
        </div>
      )}

      {result && (
        <div className="space-y-5">
          {result.highlights?.length > 0 && (
            <div className="rounded-2xl bg-[#17171C] border border-[#2C2C34] p-4 space-y-1.5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#2FBF71]">
                Key Differences
              </p>
              <ul className="text-xs sm:text-sm space-y-1 text-[#CFD0D7]">
                {result.highlights.map((h) => (
                  <li key={h}>• {h}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="overflow-x-auto rounded-2xl bg-[#17171C] border border-[#2C2C34]">
            <table className="w-full text-left text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="border-b border-[#2C2C34]">
                  <th className="p-4 font-extrabold w-44 text-[#F3F3F5]">Metric (per 100 g/ml)</th>
                  {result.products.map((p, i) => (
                    <th key={p.product_id} className="p-4 min-w-[180px] align-top">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-extrabold text-[#F3F3F5]">{p.name}</p>
                          <p className="text-[11px] font-normal text-[#B4B6C0]">
                            {p.brand_name && p.brand_name !== 'Unknown Brand' ? p.brand_name : 'Verified'}
                          </p>
                        </div>
                        <button
                          onClick={() => removeProductId(selectedIds[i])}
                          aria-label={`Remove ${p.name}`}
                          className="p-1.5 rounded-lg hover:bg-[#1F1F26] text-[#B4B6C0] hover:text-[#FF5A64]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2C2C34]">
                <tr>
                  <td className="p-4 font-bold text-[#F3F3F5]">Aahar Score</td>
                  {result.products.map((p) => (
                    <td key={p.product_id} className="p-4 space-y-1">
                      <div className="font-extrabold text-base text-[#F3F3F5]">
                        {p.health_score !== null ? `${p.health_score}/100` : 'N/A'}
                      </div>
                      <BandBadge band={p.band} score={p.health_score} />
                    </td>
                  ))}
                </tr>
                {[
                  ['Calories (kcal)', 'energy_kcal', ''],
                  ['Sugar (g)', 'sugar_g', ' g'],
                  ['Sodium (mg)', 'sodium_mg', ' mg'],
                  ['Saturated Fat (g)', 'saturated_fat_g', ' g'],
                  ['Protein (g)', 'protein_g', ' g'],
                  ['Fiber (g)', 'fiber_g', ' g'],
                ].map(([label, key, suffix]) => (
                  <tr key={key}>
                    <td className="p-4 font-semibold text-[#B4B6C0]">{label}</td>
                    {result.products.map((p) => (
                      <td key={p.product_id} className="p-4 font-bold text-[#F3F3F5]">
                        {p[key] !== null && p[key] !== undefined ? `${p[key]}${suffix}` : '—'}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <td className="p-4 font-semibold text-[#B4B6C0]">Additives</td>
                  {result.products.map((p) => (
                    <td key={p.product_id} className="p-4 text-xs text-[#CFD0D7]">
                      {p.additives?.length ? p.additives.join(', ') : 'None declared'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-4 font-semibold text-[#B4B6C0]">Allergens</td>
                  {result.products.map((p) => (
                    <td key={p.product_id} className="p-4 text-xs text-[#CFD0D7]">
                      {p.allergens?.length ? p.allergens.join(', ') : 'None declared'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-4 font-semibold text-[#B4B6C0]">Verified Price / 100 g</td>
                  {result.products.map((p) => (
                    <td key={p.product_id} className="p-4 text-xs text-[#CFD0D7]">
                      {p.price_per_100g_or_ml_inr ? `₹${p.price_per_100g_or_ml_inr}` : 'Not verified'}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>

          {user && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                placeholder="Comparison title (optional)"
                value={saveTitle}
                onChange={(e) => setSaveTitle(e.target.value)}
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#0D0D10] border border-[#3A3A44] text-xs text-[#F3F3F5]"
              />
              <button
                onClick={handleSaveComparison}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E11D2E] hover:bg-[#c81828] text-white text-xs font-bold"
              >
                <Save className="w-3.5 h-3.5" /> Save Comparison
              </button>
              {savedMsg && <span className="text-xs font-semibold text-[#2FBF71]">{savedMsg}</span>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
