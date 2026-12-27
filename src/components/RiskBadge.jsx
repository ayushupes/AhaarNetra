import React from 'react';
import { AlertCircle, AlertTriangle, Ban, CheckCircle2, HelpCircle } from 'lucide-react';

const RISK_STYLES = {
  'Low concern': {
    icon: CheckCircle2,
    classes: 'bg-emerald-950/50 text-[#2FBF71] border-[#2FBF71]/50',
  },
  'Moderate concern': {
    icon: AlertCircle,
    classes: 'bg-amber-950/50 text-[#F2B33D] border-[#F2B33D]/50',
  },
  'High concern': {
    icon: AlertTriangle,
    classes: 'bg-[#2A1216] text-[#FF5A64] border-[#F0444F]',
  },
  'Restricted or prohibited in the selected jurisdiction': {
    icon: Ban,
    classes: 'bg-[#2A1216] text-[#FF5A64] border-[#F0444F]',
  },
  'Insufficient evidence': {
    icon: HelpCircle,
    classes: 'bg-[#1F1F26] text-[#B4B6C0] border-[#2C2C34]',
  },
  'Unknown concentration or exposure': {
    icon: HelpCircle,
    classes: 'bg-[#1F1F26] text-[#B4B6C0] border-[#2C2C34]',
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
  let classes = 'bg-[#1F1F26] text-[#CFD0D7] border-[#2C2C34]';
  let Icon = HelpCircle;

  if (score !== null && score !== undefined) {
    if (score >= 80) {
      classes = 'bg-emerald-950/50 text-[#2FBF71] border-[#2FBF71]/50';
      Icon = CheckCircle2;
    } else if (score >= 60) {
      classes = 'bg-emerald-950/40 text-[#2FBF71] border-[#2FBF71]/40';
      Icon = CheckCircle2;
    } else if (score >= 40) {
      classes = 'bg-amber-950/50 text-[#F2B33D] border-[#F2B33D]/50';
      Icon = AlertCircle;
    } else {
      classes = 'bg-[#2A1216] text-[#FF5A64] border-[#F0444F]';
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
