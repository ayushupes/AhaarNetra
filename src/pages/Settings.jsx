import React from 'react';
import { Settings as SettingsIcon, Volume2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { JURISDICTIONS, SUPPORTED_LANGUAGES } from '../translations/translations';
import { playFeedbackSound } from '../utils/feedback';

export default function Settings() {
  const {
    lang,
    setLang,
    jurisdiction,
    setJurisdiction,
    textSize,
    setTextSize,
    reducedMotion,
    setReducedMotion,
    soundEnabled,
    setSoundEnabled,
  } = useApp();
  const [cacheNotice, setCacheNotice] = React.useState('');

  const clearOfflineCache = () => {
    localStorage.removeItem('aahar_offline_products_v1');
    localStorage.removeItem('aahar_guest_history_v1');
    setCacheNotice('Offline cached product data cleared.');
    setTimeout(() => setCacheNotice(''), 3000);
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="space-y-1">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#FF5A64]">
          <SettingsIcon className="w-4 h-4" /> App Preferences
        </span>
        <h1 className="font-display font-bold uppercase text-3xl sm:text-4xl text-[#F3F3F5]">
          Settings &amp; Accessibility
        </h1>
      </div>

      <div className="rounded-3xl bg-[#17171C] border border-[#2C2C34] p-6 space-y-5 text-sm">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold mb-1 text-[#CFD0D7]" htmlFor="set-lang">
              Language
            </label>
            <select
              id="set-lang"
              value={lang}
              onChange={(e) => setLang(e.target.value)}
              className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#0D0D10] border border-[#3A3A44] text-[#F3F3F5]"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1 text-[#CFD0D7]" htmlFor="set-jur">
              Food Standards Region
            </label>
            <select
              id="set-jur"
              value={jurisdiction}
              onChange={(e) => setJurisdiction(e.target.value)}
              className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#0D0D10] border border-[#3A3A44] text-[#F3F3F5]"
            >
              {JURISDICTIONS.map((j) => (
                <option key={j.code} value={j.code}>
                  {j.name}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-bold mb-1 text-[#CFD0D7]" htmlFor="set-txt">
              Text Size (Aa)
            </label>
            <select
              id="set-txt"
              value={textSize}
              onChange={(e) => setTextSize(e.target.value)}
              className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#0D0D10] border border-[#3A3A44] text-[#F3F3F5]"
            >
              <option value="normal">Standard (100%)</option>
              <option value="large">Bigger Text (115%)</option>
              <option value="xl">Extra Large (125%)</option>
            </select>
          </div>
        </div>

        <div className="space-y-2.5 pt-2">
          <label className="flex items-center justify-between p-3.5 rounded-2xl bg-[#1F1F26] border border-[#2C2C34] cursor-pointer">
            <span className="flex items-center gap-2.5 text-sm font-semibold text-[#F3F3F5]">
              <Volume2 className="w-4 h-4 text-[#FF5A64]" />
              <span>Subtle scan &amp; meal-logged sounds</span>
            </span>
            <input
              type="checkbox"
              checked={soundEnabled}
              onChange={(e) => {
                setSoundEnabled(e.target.checked);
                if (e.target.checked) setTimeout(() => playFeedbackSound('identified'), 50);
              }}
            />
          </label>

          <label className="flex items-center justify-between p-3.5 rounded-2xl bg-[#1F1F26] border border-[#2C2C34] cursor-pointer">
            <span className="text-sm font-semibold text-[#F3F3F5]">
              Reduce motion &amp; animations
            </span>
            <input
              type="checkbox"
              checked={reducedMotion}
              onChange={(e) => setReducedMotion(e.target.checked)}
            />
          </label>
        </div>

        <div className="pt-4 border-t border-[#2C2C34] flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-xs text-[#B4B6C0] block">Offline Cached Foods</span>
            {cacheNotice && (
              <span className="text-xs font-bold text-[#2FBF71]">{cacheNotice}</span>
            )}
          </div>
          <button
            onClick={clearOfflineCache}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#1F1F26] border border-[#2C2C34] hover:border-[#E11D2E] text-xs font-bold text-[#F3F3F5]"
          >
            Clear Offline Cache
          </button>
        </div>
      </div>
    </div>
  );
}
