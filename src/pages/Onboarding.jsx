import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, Dumbbell, Flame, Heart, Sparkles, User } from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';

export default function Onboarding() {
  const { lang, setLang, goal, setGoal, user, refreshMe } = useApp();
  const navigate = useNavigate();
  const [name, setName] = useState(user?.full_name || '');
  const [dietType, setDietType] = useState(
    user?.preferences?.is_vegan
      ? 'vegan'
      : user?.preferences?.is_vegetarian
        ? 'vegetarian'
        : 'standard'
  );
  const [saving, setSaving] = useState(false);

  const handleStart = async (e) => {
    e.preventDefault();
    setSaving(true);
    if (user) {
      try {
        await api.put('/auth/profile', {
          full_name: name.trim() || user.full_name,
          preferred_language: lang,
          onboarding_completed: true,
          preferences: {
            ...(user.preferences || {}),
            weight_goal: goal,
            fitness_goals: [goal],
            dietary_preference: dietType,
            is_vegetarian: dietType === 'vegetarian' || dietType === 'vegan',
            is_vegan: dietType === 'vegan',
          },
          nutrition_goal: {
            goal_type: goal,
            diet_type: dietType,
          },
        });
        await refreshMe();
      } catch {
        // Non-blocking fallback
      }
    }
    setSaving(false);
    navigate('/');
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-10">
      <form
        onSubmit={handleStart}
        className="rounded-3xl bg-[#17171C] border border-[#2C2C34] p-6 sm:p-8 space-y-6"
      >
        <div className="flex items-center justify-between text-xs font-bold text-[#B4B6C0]">
          <span>PERSONAL SETUP (10 SECONDS)</span>
          <button type="button" onClick={() => navigate('/')} className="text-[#FF5A64] hover:underline">
            Skip →
          </button>
        </div>

        <div className="space-y-1.5">
          <h1 className="font-display font-bold uppercase text-3xl text-[#F3F3F5] leading-none">
            TELL AHAAR ABOUT YOU
          </h1>
          <p className="text-sm text-[#B4B6C0]">
            Only the essentials — you can edit these anytime under You.
          </p>
        </div>

        {/* Name */}
        <div>
          <label htmlFor="onb-name" className="block text-xs font-bold text-[#CFD0D7] mb-1.5">
            Your first name
          </label>
          <div className="relative">
            <User className="w-4 h-4 text-[#8E909B] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="onb-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="How should Ahaar greet you?"
              className="w-full min-h-[48px] pl-10 pr-4 py-2 rounded-2xl bg-[#0D0D10] border border-[#3A3A44] focus:border-[#E11D2E] focus:outline-none text-base text-[#F3F3F5]"
            />
          </div>
        </div>

        {/* Primary Goal */}
        <div className="space-y-2">
          <p className="text-xs font-bold text-[#CFD0D7]">Primary goal</p>
          <div className="grid grid-cols-2 gap-2.5">
            {[
              ['lose_fat', 'Lose weight', Flame],
              ['build_muscle', 'Gain muscle', Dumbbell],
              ['eat_better', 'Eat better', Sparkles],
              ['stay_healthy', 'Stay fit', Heart],
            ].map(([id, label, Icon]) => {
              const active = goal === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setGoal(id)}
                  className={`min-h-[60px] p-3.5 rounded-2xl border flex items-center gap-2.5 text-left font-bold text-sm transition ${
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
        </div>

        {/* Diet Preference */}
        <div className="space-y-2">
          <p className="text-xs font-bold text-[#CFD0D7]">Diet preference</p>
          <div className="grid grid-cols-3 gap-2">
            {[
              ['standard', 'Everything'],
              ['vegetarian', 'Vegetarian'],
              ['vegan', 'Vegan'],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setDietType(id)}
                className={`min-h-[44px] rounded-xl border text-xs font-bold ${
                  dietType === id
                    ? 'bg-[#2A1216] border-[#E11D2E] text-[#F3F3F5]'
                    : 'bg-[#1F1F26] border-[#2C2C34] text-[#CFD0D7]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Language */}
        <div className="space-y-2">
          <p className="text-xs font-bold text-[#CFD0D7]">Preferred language</p>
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
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full min-h-[54px] rounded-2xl bg-[#E11D2E] hover:bg-[#c81828] text-white font-bold text-base inline-flex items-center justify-center gap-2 transition"
        >
          <Camera className="w-5 h-5" />
          <span>{saving ? 'Saving...' : 'Save & Start Scanning'}</span>
        </button>
      </form>
    </div>
  );
}
