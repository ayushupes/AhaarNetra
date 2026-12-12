import React from 'react';
import { HelpCircle, ShieldCheck } from 'lucide-react';
import { BandBadge } from './RiskBadge';

export function ScoreGauge({ healthScore }) {
  if (!healthScore) return null;
  const {
    overall_score: score,
    band,
    data_confidence_label: confLabel,
    data_confidence_score: confScore,
    is_sufficient_data: sufficient,
    rule_version: ruleVersion,
    band_disclaimer: disclaimer,
  } = healthScore;

  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const pct = score !== null && score !== undefined ? Math.max(0, Math.min(100, score)) : 0;
  const dashOffset = circumference - (pct / 100) * circumference;

  let strokeColor = '#94A3B8';
  if (score !== null && score !== undefined) {
    if (score >= 80) strokeColor = '#10B981';
    else if (score >= 60) strokeColor = '#34D399';
    else if (score >= 40) strokeColor = '#F59E0B';
    else strokeColor = '#EF4444';
  }

  return (
    <div
      className="card-surface rounded-2xl p-5 flex flex-col sm:flex-row items-center gap-5"
      role="region"
      aria-label={`Aahar Health Score: ${sufficient ? `${score} out of 100, ${band}` : 'Insufficient data'}`}
    >
      <div className="relative w-28 h-28 shrink-0 flex items-center justify-center">
        <svg className="w-28 h-28 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke="currentColor"
            className="text-black/10 dark:text-white/10"
            strokeWidth="9"
          />
          {sufficient && (
            <circle
              cx="50"
              cy="50"
              r={radius}
              fill="none"
              stroke={strokeColor}
              strokeWidth="9"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-all duration-700 ease-out"
            />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          {sufficient ? (
            <>
              <span className="text-2xl font-extrabold text-[#0B1613] dark:text-[#F8F5ED]">
                {Math.round(score)}
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#3F4E48] dark:text-[#B7C7C0]">
                / 100
              </span>
            </>
          ) : (
            <HelpCircle className="w-7 h-7 text-slate-400" aria-hidden="true" />
          )}
        </div>
      </div>

      <div className="flex-1 space-y-2 text-center sm:text-left">
        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
          <BandBadge band={band} score={score} />
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-black/5 dark:bg-white/10 text-[#3F4E48] dark:text-[#B7C7C0]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#059669] dark:text-[#34D399]" aria-hidden="true" />
            Data Confidence: <strong className="capitalize">{confLabel}</strong> ({confScore}%)
          </span>
          <span className="text-[11px] font-mono text-[#3F4E48] dark:text-[#B7C7C0]">
            Rules {ruleVersion}
          </span>
        </div>

        <p className="text-xs leading-relaxed text-[#3F4E48] dark:text-[#B7C7C0]">
          {disclaimer}
        </p>
      </div>
    </div>
  );
}
