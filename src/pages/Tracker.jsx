import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';

export default function Tracker() {
  const { user } = useApp();
  const [data, setData] = useState(null);

  const load = () => {
    if (!user) return;
    api.get('/intake?days=7').then((r) => setData(r.data)).catch(() => {});
  };

  useEffect(() => {
    load();
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-14 text-center">
        <div className="card-surface rounded-3xl p-8 space-y-4">
          <Activity className="w-10 h-10 text-[#064E3B] dark:text-[#34D399] mx-auto" />
          <h1 className="text-xl font-extrabold">Daily Nutrition & Weekly Insights</h1>
          <p className="text-xs text-[#3F4E48] dark:text-[#B7C7C0]">
            Sign in to log servings from any scanned food product and monitor daily sugar, sodium,
            calories, and protein.
          </p>
          <Link
            to="/auth"
            className="inline-block px-6 py-2.5 rounded-xl bg-[#064E3B] dark:bg-[#34D399] text-[#F8F5ED] dark:text-[#0B1613] text-xs font-bold"
          >
            Sign In to Track
          </Link>
        </div>
      </div>
    );
  }

  const today = data?.today_totals || {};
  const week = data?.period_totals || {};

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#B88B4A] dark:text-[#D4AF77]">
          <Activity className="w-4 h-4" /> Intake Telemetry
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">
          Daily Nutrition Tracker & 7-Day Insights
        </h1>
      </div>

      {/* Today Totals vs WHO Reference */}
      <div className="grid sm:grid-cols-4 gap-4">
        {[
          ['Calories Today', today.calories ?? 0, 'kcal', 2000],
          ['Sugar Today', today.sugar_g ?? 0, 'g', 50],
          ['Sodium Today', today.sodium_mg ?? 0, 'mg', 2000],
          ['Protein Today', today.protein_g ?? 0, 'g', 54],
        ].map(([label, val, unit, limit]) => {
          const pct = Math.min(100, Math.round((val / limit) * 100));
          return (
            <div key={label} className="card-surface rounded-2xl p-4 space-y-2">
              <p className="text-xs text-[#3F4E48] dark:text-[#B7C7C0]">{label}</p>
              <p className="text-xl font-extrabold">
                {val} <span className="text-xs font-normal">/ {limit} {unit}</span>
              </p>
              <div className="h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    pct > 90 && label !== 'Protein Today' ? 'bg-amber-500' : 'bg-[#064E3B] dark:bg-[#34D399]'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* 7-Day Summary */}
      <div className="card-surface rounded-2xl p-5 flex flex-wrap gap-6 text-xs">
        <div>
          <span className="text-[#3F4E48] dark:text-[#B7C7C0]">7-Day Calories:</span>{' '}
          <strong>{week.calories ?? 0} kcal</strong>
        </div>
        <div>
          <span className="text-[#3F4E48] dark:text-[#B7C7C0]">7-Day Sugar:</span>{' '}
          <strong>{week.sugar_g ?? 0} g</strong>
        </div>
        <div>
          <span className="text-[#3F4E48] dark:text-[#B7C7C0]">7-Day Sodium:</span>{' '}
          <strong>{week.sodium_mg ?? 0} mg</strong>
        </div>
        <div>
          <span className="text-[#3F4E48] dark:text-[#B7C7C0]">7-Day Protein:</span>{' '}
          <strong>{week.protein_g ?? 0} g</strong>
        </div>
      </div>

      {/* Logged Items */}
      <div className="card-surface rounded-2xl p-5 space-y-3">
        <h2 className="text-sm font-extrabold">Logged Servings (Last 7 Days)</h2>
        {!data?.logs?.length ? (
          <p className="text-xs text-[#3F4E48] dark:text-[#B7C7C0]">
            No servings logged yet. Open any consumable product and click &ldquo;Log to Tracker&rdquo;.
          </p>
        ) : (
          <div className="divide-y divide-black/10 dark:divide-white/10 text-xs">
            {data.logs.map((l) => (
              <div key={l.id} className="py-2.5 flex items-center justify-between gap-3">
                <div>
                  <p className="font-bold">{l.product_name}</p>
                  <p className="text-[#3F4E48] dark:text-[#B7C7C0]">
                    {l.logged_date} • {l.quantity} g/ml • {l.calories ?? 0} kcal • Sugar {l.sugar_g ?? 0} g
                  </p>
                </div>
                <button
                  onClick={async () => {
                    await api.delete(`/intake/${l.id}`);
                    load();
                  }}
                  aria-label="Delete log"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
