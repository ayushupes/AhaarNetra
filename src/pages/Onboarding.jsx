import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, Dumbbell, Flame, Heart, Sparkles } from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';

export default function Onboarding() {
  const { lang, setLang, goal, setGoal, user, refreshMe } = useApp();
  const navigate = useNavigate();
  const [dietVeg, setDietVeg] = useState(false);

  const handleStart = async () => {
    if (user) {
      try {
        await api.put('/auth/profile', {
          preferred_language: lang,
          onboarding_completed: true,
          preferences: {
            ...(user.preferences || {}),
            weight_goal: goal,
            fitness_goals: [goal],
            is_vegetarian: dietVeg,
          },
        });
        await refreshMe();
      } catch {
        // Non-blocking
      }
    }
    navigate('/scan');
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-10">
      <div className="rounded-3xl bg-[#17171C] border border-[#2C2C34] p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between text-xs font-bold text-[#B4B6C0]">
          <span>QUICK SETUP (10 SECONDS)</span>
          <button type="button" onClick={() => navigate('/scan')} className="text-[#FF5A64] hover:underline">
            Skip →
          </button>
        </div>

        <div className="space-y-1.5">
          <h1 className="font-display font-bold uppercase text-3xl text-[#F3F3F5] leading-none">
            WHAT BRINGS YOU HERE?
          </h1>
          <p className="text-sm text-[#B4B6C0]">
            Pick a simple goal so Aahar highlights what matters for you.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {[
            ['lose_fat', 'Lose weight', Flame],
            ['build_muscle', 'Gain muscle', Dumbbell],
            ['stay_healthy', 'Eat better', Sparkles],
            ['stay_healthy', 'Stay fit', Heart],
          ].map(([id, label, Icon]) => {
            const active = goal === id && label !== 'Stay fit';
            return (
              <button
                key={label}
                type="button"
                onClick={() => setGoal(id)}
                className={`min-h-[64px] p-3.5 rounded-2xl border flex items-center gap-2.5 text-left font-bold text-sm transition ${
                  active
                    ? 'bg-[#2A1216] border-[#E11D2E] text-[#F3F3F5]'
                    : 'bg-[#1F1F26] border-[#2C2C34] text-[#CFD0D7]'
                }`}
              >
                <Icon className="w-4 h-4 text-[#FF5A64] shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-2">
          {[
            ['en', 'English'],
            ['hi', 'हिन्दी'],
          ].map(([code, lbl]) => (
            <button
              key={code}
              type="button"
              onClick={() => setLang(code)}
              className={`min-h-[44px] rounded-xl border text-xs font-bold ${
                lang === code
                  ? 'bg-[#2A1216] border-[#E11D2E] text-[#F3F3F5]'
                  : 'bg-[#1F1F26] border-[#2C2C34] text-[#CFD0D7]'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-2.5 p-3.5 rounded-2xl bg-[#1F1F26] border border-[#2C2C34] text-sm font-semibold text-[#CFD0D7] cursor-pointer">
          <input type="checkbox" checked={dietVeg} onChange={(e) => setDietVeg(e.target.checked)} />
          <span>Prefer Vegetarian food picks</span>
        </label>

        <button
          type="button"
          onClick={handleStart}
          className="w-full min-h-[54px] rounded-2xl bg-[#E11D2E] hover:bg-[#c81828] text-white font-bold text-base inline-flex items-center justify-center gap-2 transition"
        >
          <Camera className="w-5 h-5" />
          Start Scanning Food
        </button>
      </div>
    </div>
  );
}
