import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Eye, ShieldCheck } from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import { JURISDICTIONS, SUPPORTED_LANGUAGES } from '../translations/translations';

export default function Onboarding() {
  const { lang, setLang, jurisdiction, setJurisdiction, user, refreshMe } = useApp();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [diet, setDiet] = useState({
    is_vegetarian: false,
    is_vegan: false,
    lactose_intolerant: false,
    gluten_restricted: false,
    sugar_reduction: false,
    sodium_reduction: false,
    allergies: '',
    health_consent_given: false,
  });

  const handleFinish = async () => {
    if (user) {
      const allergyList = diet.allergies
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const hasSensitive =
        allergyList.length > 0 || diet.lactose_intolerant || diet.gluten_restricted;
      if (!hasSensitive || diet.health_consent_given) {
        try {
          await api.put('/auth/profile', {
            preferred_language: lang,
            preferred_jurisdiction: jurisdiction,
            onboarding_completed: true,
            preferences: {
              is_vegetarian: diet.is_vegetarian,
              is_vegan: diet.is_vegan,
              lactose_intolerant: diet.lactose_intolerant,
              gluten_restricted: diet.gluten_restricted,
              sugar_reduction: diet.sugar_reduction,
              sodium_reduction: diet.sodium_reduction,
              allergies: diet.health_consent_given ? allergyList : [],
              health_consent_given: diet.health_consent_given,
            },
          });
          await refreshMe();
        } catch {
          // Non-blocking
        }
      }
    }
    navigate('/scan');
  };

  return (
    <div className="max-w-xl mx-auto px-4 py-12">
      <div className="card-surface rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between text-xs font-bold text-[#B88B4A] dark:text-[#D4AF77]">
          <span className="inline-flex items-center gap-1.5">
            <Eye className="w-4 h-4" /> Step {step} of 3
          </span>
          <button onClick={() => navigate('/scan')} className="hover:underline">
            Skip to Scanner →
          </button>
        </div>

        {step === 1 && (
          <div className="space-y-4">
            <h1 className="text-2xl font-extrabold">Choose Language & Regulatory Region</h1>
            <p className="text-xs text-[#3F4E48] dark:text-[#B7C7C0]">
              Regulations differ between India (FSSAI), USA (FDA), and Europe (EFSA). You can change
              this anytime.
            </p>
            <div className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-bold mb-1">Language</label>
                <select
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
                <label className="block text-xs font-bold mb-1">Regulatory Authority</label>
                <select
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
            </div>
            <button
              onClick={() => setStep(2)}
              className="w-full py-3 rounded-xl bg-[#064E3B] dark:bg-[#34D399] text-[#F8F5ED] dark:text-[#0B1613] font-extrabold text-sm"
            >
              Continue
            </button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h1 className="text-2xl font-extrabold">Optional Dietary & Health Preferences</h1>
            <div className="grid grid-cols-2 gap-2.5 text-xs font-semibold">
              {[
                ['is_vegetarian', 'Vegetarian'],
                ['is_vegan', 'Vegan'],
                ['lactose_intolerant', 'Lactose Intolerant'],
                ['gluten_restricted', 'Gluten Restricted'],
                ['sugar_reduction', 'Sugar Reduction'],
                ['sodium_reduction', 'Sodium Reduction'],
              ].map(([k, lbl]) => (
                <label key={k} className="flex items-center gap-2 p-3 rounded-xl card-surface cursor-pointer">
                  <input
                    type="checkbox"
                    checked={diet[k]}
                    onChange={(e) => setDiet({ ...diet, [k]: e.target.checked })}
                  />
                  <span>{lbl}</span>
                </label>
              ))}
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Food Allergies (comma-separated)</label>
              <input
                value={diet.allergies}
                onChange={(e) => setDiet({ ...diet, allergies: e.target.value })}
                placeholder="e.g. Peanuts, Soy, Tree Nuts"
                className="w-full px-3.5 py-2.5 rounded-xl card-surface text-sm"
              />
            </div>

            <label className="flex items-start gap-2 text-xs p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 cursor-pointer">
              <input
                type="checkbox"
                checked={diet.health_consent_given}
                onChange={(e) => setDiet({ ...diet, health_consent_given: e.target.checked })}
                className="mt-0.5"
              />
              <span>
                I explicitly consent to Aahar_Netra storing my allergy and dietary considerations to
                personalize product warnings (editable & deletable anytime).
              </span>
            </label>

            <div className="flex gap-2">
              <button onClick={() => setStep(1)} className="px-4 py-3 rounded-xl card-surface text-xs font-bold">
                Back
              </button>
              <button
                onClick={() => setStep(3)}
                className="flex-1 py-3 rounded-xl bg-[#064E3B] dark:bg-[#34D399] text-[#F8F5ED] dark:text-[#0B1613] font-extrabold text-sm"
              >
                Continue
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4 text-center">
            <ShieldCheck className="w-12 h-12 text-[#059669] dark:text-[#34D399] mx-auto" />
            <h1 className="text-2xl font-extrabold">Your Third Eye is Ready</h1>
            <p className="text-xs text-[#3F4E48] dark:text-[#B7C7C0] leading-relaxed">
              Scan any barcode or photograph an unfamiliar product label to see deterministic scores,
              evidence-based ingredient profiles, and safer alternatives.
            </p>
            <button
              onClick={handleFinish}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#064E3B] dark:bg-[#34D399] text-[#F8F5ED] dark:text-[#0B1613] font-extrabold text-sm"
            >
              <Check className="w-4 h-4" /> Start Scanning
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
