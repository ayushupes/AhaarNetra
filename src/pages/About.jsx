import React from 'react';
import { ExternalLink, Eye, ShieldCheck } from 'lucide-react';
import { AaharNetraLogo } from '../components/AaharNetraLogo';

export default function About() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="card-surface rounded-3xl p-7 sm:p-10 space-y-5">
        <div className="flex items-center gap-4">
          <AaharNetraLogo className="w-16 h-16 shrink-0" />
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#B88B4A] dark:text-[#D4AF77]">
              Powered by Trinetra Tandav
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold">About Aahar_Netra</h1>
            <p className="text-sm text-[#3F4E48] dark:text-[#B7C7C0]">
              The Third Eye for What You Consume — Scan. Understand. Choose Wisely.
            </p>
          </div>
        </div>

        <p className="text-sm leading-relaxed text-[#3F4E48] dark:text-[#B7C7C0]">
          <strong>Aahar_Netra</strong> was created and developed by <strong>Ayush Bajpai</strong> in
          collaboration with <strong>Trinetra Tandav</strong> to empower consumers across India and
          worldwide with calm, transparent, science-backed product literacy. Everyday packaged
          foods, beverages, skincare formulations, and household cleaners carry dense labels filled
          with INS/E-numbers, chemical synonyms, and confusing serving claims. Aahar_Netra acts as
          a discerning third eye—separating real dose-dependent risk from alarmist misinformation.
        </p>

        <div className="grid sm:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] space-y-1.5">
            <h2 className="font-extrabold flex items-center gap-1.5 text-[#064E3B] dark:text-[#34D399]">
              <Eye className="w-4 h-4" /> Developer & Collaboration
            </h2>
            <p>
              <strong>Developer:</strong> Ayush Bajpai
            </p>
            <p>
              <strong>Brand Affiliation:</strong> Trinetra Tandav
            </p>
            <a
              href="https://www.instagram.com/trinetra_tandav/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-bold text-[#064E3B] dark:text-[#34D399] hover:underline pt-1"
            >
              Instagram: @trinetra_tandav <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <div className="p-4 rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] space-y-1.5">
            <h2 className="font-extrabold flex items-center gap-1.5 text-[#B88B4A] dark:text-[#D4AF77]">
              <ShieldCheck className="w-4 h-4" /> Core Principles
            </h2>
            <p>• Deterministic scoring rules — never AI-invented scores.</p>
            <p>• Never fabricate missing ingredients, prices, or citations.</p>
            <p>• Clear separation of hazard, concentration, exposure, and regulation.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
