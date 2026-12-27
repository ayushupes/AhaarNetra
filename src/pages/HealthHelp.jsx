import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ClipboardList,
  HeartPulse,
  MapPin,
  PhoneCall,
  Stethoscope,
} from 'lucide-react';

const CHECKLIST_ITEMS = [
  'When your discomfort started and what makes it better or worse',
  'Any packaged foods, supplements, or medicines you started recently',
  'Known food allergies or reactions in your family',
  'Your recent food log summary from Progress if food-related',
];

export default function HealthHelp() {
  const [selectedTopic, setSelectedTopic] = useState('unwell');

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <Link
        to="/profile"
        className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-bold px-4 py-2 rounded-full bg-[#17171C] border border-[#2C2C34] text-[#F3F3F5]"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Back to You
      </Link>

      <div className="space-y-1">
        <p className="text-xs font-bold uppercase tracking-widest text-[#FF5A64]">
          You → Health Help
        </p>
        <h1 className="font-display font-bold uppercase text-3xl sm:text-4xl text-[#F3F3F5]">
          CARE &amp; DOCTOR GUIDANCE
        </h1>
        <p className="text-sm text-[#B4B6C0]">
          Calm next steps when you are not feeling well. AaharNetra does not diagnose medical conditions.
        </p>
      </div>

      {/* Urgent Red-Flag Banner Always Visible */}
      <section
        role="alert"
        className="rounded-2xl bg-[#2A1216] border border-[#F0444F] p-4 sm:p-5 flex items-start gap-3"
      >
        <AlertTriangle className="w-6 h-6 text-[#FF5A64] shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1 text-sm">
          <p className="font-extrabold text-[#FF5A64]">
            Emergency / Urgent Red-Flag Signs
          </p>
          <p className="text-[#F3F3F5]">
            If you or someone nearby has chest pain, trouble breathing, swelling of the lips/face,
            severe dizziness, or high fever that won&apos;t drop — do not wait for app advice.
            Call emergency services (<strong>112</strong> in India) or visit the nearest hospital right away.
          </p>
        </div>
      </section>

      {/* Structured Topics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {[
          ['unwell', 'Not feeling well', HeartPulse],
          ['doctor', 'Which doctor?', Stethoscope],
          ['prepare', 'Prepare for visit', ClipboardList],
          ['nearby', 'Care nearby', MapPin],
        ].map(([key, lbl, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSelectedTopic(key)}
            className={`min-h-[68px] p-3 rounded-2xl border flex flex-col items-start justify-center gap-1.5 text-left transition ${
              selectedTopic === key
                ? 'bg-[#2A1216] border-[#E11D2E] text-[#F3F3F5]'
                : 'bg-[#17171C] border-[#2C2C34] text-[#CFD0D7]'
            }`}
          >
            <Icon className="w-4 h-4 text-[#FF5A64]" aria-hidden="true" />
            <span className="text-xs sm:text-sm font-bold leading-snug">{lbl}</span>
          </button>
        ))}
      </div>

      <section className="rounded-3xl bg-[#17171C] border border-[#2C2C34] p-5 sm:p-6 space-y-4">
        {selectedTopic === 'unwell' && (
          <div className="space-y-2.5 text-sm text-[#CFD0D7]">
            <h2 className="text-lg font-extrabold text-[#F3F3F5]">I am not feeling well</h2>
            <p>
              For mild tiredness, stomach upset, or headache, start with clean water/hydration,
              light plain food, and rest. Avoid self-medicating repeatedly without speaking to a qualified doctor.
            </p>
            <p className="text-[#F3F3F5] font-semibold">
              A general physician may be an appropriate starting point if symptoms last more than 1–2 days.
            </p>
          </div>
        )}

        {selectedTopic === 'doctor' && (
          <div className="space-y-3 text-sm text-[#CFD0D7]">
            <h2 className="text-lg font-extrabold text-[#F3F3F5]">What type of doctor should I consider?</h2>
            <p>
              <strong className="text-[#F3F3F5]">A general physician</strong> may be an appropriate starting point for most day-to-day symptoms. Depending on your situation, they may refer you to:
            </p>
            <ul className="space-y-1.5 text-xs sm:text-sm">
              <li>• <strong>Registered Dietitian / Nutritionist:</strong> weight, muscle, diabetes, or food planning.</li>
              <li>• <strong>Gastroenterologist:</strong> ongoing acidity, bloating, or severe digestive reactions.</li>
              <li>• <strong>Dermatologist:</strong> skin rashes after skincare, haircare, or food allergies.</li>
            </ul>
          </div>
        )}

        {selectedTopic === 'prepare' && (
          <div className="space-y-3 text-sm text-[#CFD0D7]">
            <h2 className="text-lg font-extrabold text-[#F3F3F5]">Prepare for a doctor visit</h2>
            <ul className="space-y-2">
              {CHECKLIST_ITEMS.map((item) => (
                <li key={item} className="p-3 rounded-xl bg-[#1F1F26] border border-[#2C2C34] text-xs sm:text-sm">
                  ✓ {item}
                </li>
              ))}
            </ul>
          </div>
        )}

        {selectedTopic === 'nearby' && (
          <div className="space-y-3 text-sm text-[#CFD0D7]">
            <h2 className="text-lg font-extrabold text-[#F3F3F5]">Find care nearby</h2>
            <p>
              Verified local clinic directory integration is planned cleanly under this section. For immediate help in India, dial <strong className="text-[#F3F3F5]">112</strong> or <strong className="text-[#F3F3F5]">108</strong>, or search your city&apos;s nearest government/accredited clinic.
            </p>
            <a
              href="tel:112"
              className="min-h-[48px] inline-flex items-center gap-2 px-5 rounded-xl bg-[#E11D2E] text-white text-sm font-bold"
            >
              <PhoneCall className="w-4 h-4" /> Emergency Helpline (112)
            </a>
          </div>
        )}
      </section>
    </div>
  );
}
