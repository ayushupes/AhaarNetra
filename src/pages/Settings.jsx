import React from 'react';
import { Settings as SettingsIcon } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { JURISDICTIONS, SUPPORTED_LANGUAGES } from '../translations/translations';

export default function Settings() {
  const {
    theme,
    setTheme,
    lang,
    setLang,
    jurisdiction,
    setJurisdiction,
    textSize,
    setTextSize,
    reducedMotion,
    setReducedMotion,
  } = useApp();

  const clearOfflineCache = () => {
    localStorage.removeItem('aahar_offline_products_v1');
    localStorage.removeItem('aahar_guest_history_v1');
    window.alert('Offline cached product data cleared.');
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="space-y-1">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#B88B4A] dark:text-[#D4AF77]">
          <SettingsIcon className="w-4 h-4" /> Preferences & Accessibility
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold">Settings</h1>
      </div>

      <div className="card-surface rounded-3xl p-6 space-y-5 text-sm">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold mb-1" htmlFor="set-theme">Appearance Theme</label>
            <select
              id="set-theme"
              value={theme}
              onChange={(e) => setTheme(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl card-surface"
            >
              <option value="system" className="text-black bg-white">System Preference</option>
              <option value="light" className="text-black bg-white">Warm Ivory (Light)</option>
              <option value="dark" className="text-black bg-white">Obsidian Forest (Dark)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1" htmlFor="set-lang">Language</label>
            <select
              id="set-lang"
              value={lang}
              onChange={(e) => setLang(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl card-surface"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code} className="text-black bg-white">
                  {l.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1" htmlFor="set-jur">Regulatory Jurisdiction</label>
            <select
              id="set-jur"
              value={jurisdiction}
              onChange={(e) => setJurisdiction(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl card-surface"
            >
              {JURISDICTIONS.map((j) => (
                <option key={j.code} value={j.code} className="text-black bg-white">
                  {j.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1" htmlFor="set-txt">Readable Text Sizing</label>
            <select
              id="set-txt"
              value={textSize}
              onChange={(e) => setTextSize(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl card-surface"
            >
              <option value="normal" className="text-black bg-white">Default (100%)</option>
              <option value="large" className="text-black bg-white">Large (112.5%)</option>
              <option value="xl" className="text-black bg-white">Extra Large (125%)</option>
            </select>
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-xs font-semibold cursor-pointer pt-2">
          <input
            type="checkbox"
            checked={reducedMotion}
            onChange={(e) => setReducedMotion(e.target.checked)}
          />
          <span>Reduce Motion & Animations (Accessibility)</span>
        </label>

        <div className="pt-4 border-t border-black/10 dark:border-white/10 flex items-center justify-between">
          <span className="text-xs text-[#3F4E48] dark:text-[#B7C7C0]">
            Offline Cached Public Products
          </span>
          <button
            onClick={clearOfflineCache}
            className="px-4 py-2 rounded-xl card-surface text-xs font-bold hover:opacity-80"
          >
            Clear Offline Cache
          </button>
        </div>
      </div>
    </div>
  );
}
