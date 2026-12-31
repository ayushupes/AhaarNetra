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
        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#FF5A64]">
          <Calculator className="w-4 h-4" /> Smart Quantity Guidance
        </span>
        <h1 className="font-display font-bold uppercase text-3xl sm:text-4xl text-[#F3F3F5]">
          Interactive Quantity Calculator
        </h1>
        <p className="text-sm text-[#B4B6C0]">
          Adjust grams, milliliters, teaspoons, or servings to see actual nutrient intake vs. WHO /
          ICMR-NIN daily limits.
        </p>
      </div>

      <div className="card-surface rounded-3xl p-6 space-y-5">
        <div className="grid sm:grid-cols-3 gap-3">
          <div className="sm:col-span-3">
            <label htmlFor="calc-prod" className="block text-xs font-bold mb-1 text-[#CFD0D7]">Select Product</label>
            <select
              id="calc-prod"
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#0D0D10] border border-[#3A3A44] text-sm font-semibold text-[#F3F3F5]"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.category_name})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="calc-amt" className="block text-xs font-bold mb-1 text-[#CFD0D7]">Amount</label>
            <input
              id="calc-amt"
              type="number"
              min="0.5"
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#0D0D10] border border-[#3A3A44] text-sm font-bold text-[#F3F3F5]"
            />
          </div>
          <div>
            <label htmlFor="calc-unit" className="block text-xs font-bold mb-1 text-[#CFD0D7]">Unit</label>
            <select
              id="calc-unit"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#0D0D10] border border-[#3A3A44] text-sm font-semibold text-[#F3F3F5]"
            >
              <option value="g">Grams (g)</option>
              <option value="ml">Milliliters (ml)</option>
              <option value="tsp">Teaspoons (tsp)</option>
              <option value="serving">Servings</option>
            </select>
          </div>
        </div>

        {result && (
          <div className="space-y-4 pt-3 border-t border-[#2C2C34]">
            {result.is_consumable ? (
              <>
                <p className="text-sm font-bold text-[#2FBF71]">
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
                      <div key={lbl} className="p-3 rounded-xl bg-[#1F1F26] border border-[#2C2C34]">
                        <p className="text-[#B4B6C0]">{lbl}</p>
                        <p className="text-base font-extrabold text-[#F3F3F5]">
                          {v !== null && v !== undefined ? `${v} ${u}` : 'N/A'}
                        </p>
                        {pct !== null && pct !== undefined && <p className="text-[11px] text-[#E8B04B]">{pct}% daily ref</p>}
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="p-4 rounded-xl bg-amber-950/40 border border-[#F2B33D]/50 text-xs text-[#CFD0D7] space-y-1">
                <p className="font-bold text-[#F2B33D]">{result.intended_use_note}</p>
                <p>{result.suggested_usage}</p>
              </div>
            )}
            <ul className="text-[11px] space-y-1 text-[#B4B6C0]">
              {(result.precautions || []).map((p) => <li key={p}>• {p}</li>)}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
