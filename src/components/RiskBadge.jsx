import React from 'react';
import { AlertCircle, AlertTriangle, Ban, CheckCircle2, HelpCircle } from 'lucide-react';

const RISK_STYLES = {
  'Low concern': {
    icon: CheckCircle2,
    classes:
      'bg-emerald-50 text-emerald-900 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-700',
  },
  'Moderate concern': {
    icon: AlertCircle,
    classes:
      'bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-700',
  },
  'High concern': {
    icon: AlertTriangle,
    classes:
      'bg-red-50 text-red-900 border-red-300 dark:bg-red-950/60 dark:text-red-200 dark:border-red-700',
  },
  'Restricted or prohibited in the selected jurisdiction': {
    icon: Ban,
    classes:
      'bg-rose-100 text-rose-950 border-rose-400 dark:bg-rose-950/80 dark:text-rose-200 dark:border-rose-600',
  },
  'Insufficient evidence': {
    icon: HelpCircle,
    classes:
      'bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800/70 dark:text-slate-200 dark:border-slate-600',
  },
  'Unknown concentration or exposure': {
    icon: HelpCircle,
    classes:
      'bg-stone-100 text-stone-800 border-stone-300 dark:bg-stone-800/70 dark:text-stone-200 dark:border-stone-600',
  },
};

export function RiskBadge({ classification }) {
  const meta = RISK_STYLES[classification] || RISK_STYLES['Insufficient evidence'];
  const Icon = meta.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${meta.classes}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{classification}</span>
    </span>
  );
}

export function BandBadge({ band, score }) {
  let classes =
    'bg-stone-100 text-stone-800 border-stone-300 dark:bg-stone-800 dark:text-stone-200 dark:border-stone-600';
  let Icon = HelpCircle;

  if (score !== null && score !== undefined) {
    if (score >= 80) {
      classes =
        'bg-emerald-50 text-emerald-900 border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-200 dark:border-emerald-700';
      Icon = CheckCircle2;
    } else if (score >= 60) {
      classes =
        'bg-teal-50 text-teal-900 border-teal-300 dark:bg-teal-950/70 dark:text-teal-200 dark:border-teal-700';
      Icon = CheckCircle2;
    } else if (score >= 40) {
      classes =
        'bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-700';
      Icon = AlertCircle;
    } else {
      classes =
        'bg-red-50 text-red-900 border-red-300 dark:bg-red-950/70 dark:text-red-200 dark:border-red-700';
      Icon = AlertTriangle;
    }
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${classes}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{band}</span>
    </span>
  );
}
