import React from 'react';
import { ExternalLink, Eye, ShieldCheck } from 'lucide-react';
import { AaharNetraLogo, PoweredByBadge } from '../components/AaharNetraLogo';

export default function About() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <div className="rounded-3xl bg-[#17171C] border border-[#2C2C34] p-6 sm:p-10 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <AaharNetraLogo className="w-16 h-16 shrink-0" />
            <div>
              <p className="text-[12px] font-bold uppercase tracking-widest text-[#E11D2E]">
                IN COLLAB WITH TRINETRA_TANDAV
              </p>
              <h1 className="font-display font-bold uppercase text-3xl sm:text-4xl text-[#F3F3F5] leading-none mt-1">
                ABOUT <span className="text-[#E11D2E]">AAHAR NETRA</span>
              </h1>
              <p className="text-[16px] text-[#CFD0D7] mt-1">
                Look at your food, truly. Scan. Understand. Choose Wisely.
              </p>
            </div>
          </div>

          <PoweredByBadge />
        </div>

        <p className="text-[17px] leading-relaxed text-[#CFD0D7]">
          <strong className="text-[#F3F3F5]">Aahar Netra</strong> was created and developed by{' '}
          <strong className="text-[#F3F3F5]">Ayush Bajpai</strong>, powered by{' '}
          <strong className="text-[#F3F3F5]">Trinetra_Tandav</strong>, to give Indian and global
          consumers calm, transparent, science-backed clarity on what is inside packaged foods,
          beverages, and daily essentials.
        </p>

        <div className="grid sm:grid-cols-2 gap-4 text-[15px]">
          <div className="p-5 rounded-2xl bg-[#1F1F26] border border-[#2C2C34] space-y-2 text-[#CFD0D7]">
            <h2 className="font-bold flex items-center gap-2 text-[#F3F3F5]">
              <Eye className="w-4 h-4 text-[#FF5A64]" /> Developer & Collaboration
            </h2>
            <p>
              <strong className="text-[#F3F3F5]">Developer:</strong> Ayush Bajpai
            </p>
            <p>
              <strong className="text-[#F3F3F5]">Brand Affiliation:</strong> Trinetra_Tandav
            </p>
            <a
              href="https://www.instagram.com/trinetra_tandav/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 font-bold text-[#FF5A64] hover:underline pt-1"
            >
              Instagram: @trinetra_tandav <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className="p-5 rounded-2xl bg-[#1F1F26] border border-[#2C2C34] space-y-2 text-[#CFD0D7]">
            <h2 className="font-bold flex items-center gap-2 text-[#F3F3F5]">
              <ShieldCheck className="w-4 h-4 text-[#2FBF71]" /> Core Principles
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
