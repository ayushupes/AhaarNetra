import React from 'react';
import { Globe } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { JURISDICTIONS, SUPPORTED_LANGUAGES } from '../translations/translations';

export default function LanguageToggle({ compact = false }) {
  const { lang, setLang, jurisdiction, setJurisdiction } = useApp();

  return (
    <div className="flex items-center gap-2">
      <label className="sr-only" htmlFor="lang-select">
        Select Language
      </label>
      <div className="inline-flex items-center gap-1.5 card-surface rounded-full px-2.5 py-1 text-xs font-semibold">
        <Globe className="w-3.5 h-3.5 text-[#059669] dark:text-[#34D399]" aria-hidden="true" />
        <select
          id="lang-select"
          value={lang}
          onChange={(e) => setLang(e.target.value)}
          className="bg-transparent focus:outline-none cursor-pointer pr-1"
          aria-label="Language selector"
        >
          {SUPPORTED_LANGUAGES.map((l) => (
            <option key={l.code} value={l.code} className="text-black bg-white">
              {compact ? l.native : l.label}
            </option>
          ))}
        </select>
      </div>

      {!compact && (
        <>
          <label className="sr-only" htmlFor="jur-select">
            Select Regulatory Jurisdiction
          </label>
          <select
            id="jur-select"
            value={jurisdiction}
            onChange={(e) => setJurisdiction(e.target.value)}
            className="card-surface rounded-full px-2.5 py-1 text-xs font-semibold focus:outline-none cursor-pointer"
            aria-label="Regulatory jurisdiction selector"
          >
            {JURISDICTIONS.map((j) => (
              <option key={j.code} value={j.code} className="text-black bg-white">
                {j.name}
              </option>
            ))}
          </select>
        </>
      )}
    </div>
  );
}
