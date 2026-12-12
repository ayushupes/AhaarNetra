import React, { useEffect, useState } from 'react';
import { Calculator } from 'lucide-react';
import { api } from '../services/api';

export default function CalculatorPage() {
  const [products, setProducts] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [amount, setAmount] = useState('30');
  const [unit, setUnit] = useState('g');
  const [result, setResult] = useState(null);

  useEffect(() => {
    api.get('/products/search?page_size=25').then((r) => {
      setProducts(r.data || []);
      if (r.data?.[0]) setSelectedId(String(r.data[0].id));
    });
  }, []);

  useEffect(() => {
    if (!selectedId || !Number(amount)) return;
    api
      .post('/quantity/calculate', {
        product_id: Number(selectedId),
        amount: Number(amount),
        unit,
      })
      .then((r) => setResult(r.data))
      .catch(() => setResult(null));
  }, [selectedId, amount, unit]);

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="space-y-1">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#B88B4A] dark:text-[#D4AF77]">
          <Calculator className="w-4 h-4" /> Smart Quantity Guidance
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold">Interactive Quantity Calculator</h1>
        <p className="text-sm text-[#3F4E48] dark:text-[#B7C7C0]">
          Adjust grams, milliliters, teaspoons, or servings to see real nutrient intake vs. WHO /
          ICMR-NIN daily limits.
        </p>
      </div>

      <div className="card-surface rounded-3xl p-6 space-y-5">
        <div className="grid sm:grid-cols-3 gap-3">
          <div className="sm:col-span-3">
            <label htmlFor="calc-prod" className="block text-xs font-bold mb-1">Select Product</label>
            <select
              id="calc-prod"
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl card-surface text-sm font-semibold"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id} className="text-black bg-white">
                  {p.name} ({p.category_name})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="calc-amt" className="block text-xs font-bold mb-1">Amount</label>
            <input
              id="calc-amt"
              type="number"
              min="0.5"
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl card-surface text-sm font-bold"
            />
          </div>
          <div>
            <label htmlFor="calc-unit" className="block text-xs font-bold mb-1">Unit</label>
            <select
              id="calc-unit"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl card-surface text-sm font-semibold"
            >
              <option value="g" className="text-black bg-white">Grams (g)</option>
              <option value="ml" className="text-black bg-white">Milliliters (ml)</option>
              <option value="tsp" className="text-black bg-white">Teaspoons (tsp)</option>
              <option value="serving" className="text-black bg-white">Servings</option>
            </select>
          </div>
        </div>

        {result && (
          <div className="space-y-4 pt-2 border-t border-black/10 dark:border-white/10">
            {result.is_consumable ? (
              <>
                <p className="text-sm font-bold text-[#064E3B] dark:text-[#34D399]">
                  {result.frequency_guidance}
                </p>
                {result.intake_breakdown && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    {[
                      ['Calories', result.intake_breakdown.calories_kcal, 'kcal', result.intake_breakdown.calories_pct_daily],
                      ['Total Sugar', result.intake_breakdown.total_sugar_g, 'g', result.intake_breakdown.sugar_pct_daily_50g],
                      ['Sugar (tsp)', result.intake_breakdown.sugar_teaspoons_approx, 'tsp', null],
                      ['Sodium', result.intake_breakdown.sodium_mg, 'mg', result.intake_breakdown.sodium_pct_daily],
                      ['Sat. Fat', result.intake_breakdown.saturated_fat_g, 'g', result.intake_breakdown.saturated_fat_pct_daily],
                      ['Protein', result.intake_breakdown.protein_g, 'g', result.intake_breakdown.protein_pct_daily],
                    ].map(([lbl, v, u, pct]) => (
                      <div key={lbl} className="p-3 rounded-xl bg-black/[0.03] dark:bg-white/[0.04]">
                        <p className="text-[#3F4E48] dark:text-[#B7C7C0]">{lbl}</p>
                        <p className="text-base font-extrabold">{v !== null && v !== undefined ? `${v} ${u}` : 'N/A'}</p>
                        {pct !== null && pct !== undefined && <p className="text-[11px] text-[#B88B4A]">{pct}% daily ref</p>}
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-xs space-y-1">
                <p className="font-bold">{result.intended_use_note}</p>
                <p>{result.suggested_usage}</p>
              </div>
            )}
            <ul className="text-[11px] space-y-1 text-[#3F4E48] dark:text-[#B7C7C0]">
              {(result.precautions || []).map((p) => <li key={p}>• {p}</li>)}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
