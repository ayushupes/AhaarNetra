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
            <option value="" disabled className="text-black bg-white">
              + Add verified product ({selectedIds.length}/4)
            </option>
            {catalog.map((p) => (
              <option key={p.id} value={p.barcode || String(p.id)} className="text-black bg-white">
                {p.name} ({p.brand_name})
              </option>
            ))}
          </select>
          {selectedIds.length === 0 && (
            <button
              onClick={() => setSelectedIds(['8901058851755', '8901058000283'])}
              className="inline-flex items-center gap-1 px-3.5 py-2.5 rounded-xl bg-[#064E3B] dark:bg-[#34D399] text-[#F8F5ED] dark:text-[#0B1613] text-xs font-bold"
            >
              <Plus className="w-3.5 h-3.5" /> Load Sample Comparison
            </button>
          )}
        </div>
      </div>

      {selectedIds.length < 2 && (
        <div className="card-surface rounded-2xl p-6 text-sm text-[#3F4E48] dark:text-[#B7C7C0]">
          Select at least 2 products above (or click Compare on any product page) to view a side-by-side breakdown.
        </div>
      )}

      {error && <p role="alert" className="text-xs font-bold text-red-500">{error}</p>}

      {result && (
        <div className="space-y-5">
          {result.highlights?.length > 0 && (
            <div className="card-surface rounded-2xl p-4 space-y-1.5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#064E3B] dark:text-[#34D399]">
                Key Differences Highlighted
              </p>
              <ul className="text-xs sm:text-sm space-y-1">
                {result.highlights.map((h) => (
                  <li key={h}>• {h}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="overflow-x-auto card-surface rounded-2xl">
            <table className="w-full text-left text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="border-b border-black/10 dark:border-white/10">
                  <th className="p-4 font-extrabold w-44">Metric (per 100 g/ml)</th>
                  {result.products.map((p, i) => (
                    <th key={p.product_id} className="p-4 min-w-[180px] align-top">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-extrabold">{p.name}</p>
                          <p className="text-[11px] font-normal text-[#3F4E48] dark:text-[#B7C7C0]">
                            {p.brand_name}
                          </p>
                        </div>
                        <button
                          onClick={() => removeProductId(selectedIds[i])}
                          aria-label={`Remove ${p.name}`}
                          className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-black/10 dark:divide-white/10">
                <tr>
                  <td className="p-4 font-bold">Aahar Score</td>
                  {result.products.map((p) => (
                    <td key={p.product_id} className="p-4 space-y-1">
                      <div className="font-extrabold text-base">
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
                    <td className="p-4 font-semibold text-[#3F4E48] dark:text-[#B7C7C0]">{label}</td>
                    {result.products.map((p) => (
                      <td key={p.product_id} className="p-4 font-bold">
                        {p[key] !== null && p[key] !== undefined ? `${p[key]}${suffix}` : '—'}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <td className="p-4 font-semibold text-[#3F4E48] dark:text-[#B7C7C0]">Additives</td>
                  {result.products.map((p) => (
                    <td key={p.product_id} className="p-4 text-xs">
                      {p.additives?.length ? p.additives.join(', ') : 'None declared'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-4 font-semibold text-[#3F4E48] dark:text-[#B7C7C0]">Allergens</td>
                  {result.products.map((p) => (
                    <td key={p.product_id} className="p-4 text-xs">
                      {p.allergens?.length ? p.allergens.join(', ') : 'None declared'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-4 font-semibold text-[#3F4E48] dark:text-[#B7C7C0]">Verified Price / 100 g</td>
                  {result.products.map((p) => (
                    <td key={p.product_id} className="p-4 text-xs">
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
                className="px-3.5 py-2 rounded-xl card-surface text-xs"
              />
              <button
                onClick={handleSaveComparison}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#064E3B] dark:bg-[#34D399] text-[#F8F5ED] dark:text-[#0B1613] text-xs font-bold"
              >
                <Save className="w-3.5 h-3.5" /> Save Comparison
              </button>
              {savedMsg && <span className="text-xs font-semibold text-[#059669]">{savedMsg}</span>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
