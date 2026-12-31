import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  BookOpen,
  ChevronRight,
  Download,
  GitCompare,
  Heart,
  History,
  LogOut,
  Settings as SettingsIcon,
  Stethoscope,
  Trash2,
  User,
} from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';

export default function Profile() {
  const { user, goal, setGoal, refreshMe, logout } = useApp();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    full_name: '',
    age_group: '18-35',
    is_vegetarian: false,
    is_vegan: false,
    lactose_intolerant: false,
    gluten_restricted: false,
    sugar_reduction: false,
    sodium_reduction: false,
    allergies: '',
    health_considerations: '',
    health_consent_given: false,
  });
  const [statusMsg, setStatusMsg] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!user) return;
    const p = user.preferences || {};
    setForm({
      full_name: user.full_name || '',
      age_group: p.age_group || '18-35',
      is_vegetarian: Boolean(p.is_vegetarian),
      is_vegan: Boolean(p.is_vegan),
      lactose_intolerant: Boolean(p.lactose_intolerant),
      gluten_restricted: Boolean(p.gluten_restricted),
      sugar_reduction: Boolean(p.sugar_reduction),
      sodium_reduction: Boolean(p.sodium_reduction),
      allergies: (p.allergies || []).join(', '),
      health_considerations: (p.health_considerations || []).join(', '),
      health_consent_given: Boolean(p.health_consent_given),
    });
  }, [user]);

  const handleSave = async (e) => {
    e.preventDefault();
    setStatusMsg('');
    try {
      await api.put('/auth/profile', {
        full_name: form.full_name,
        preferences: {
          age_group: form.age_group,
          weight_goal: goal,
          fitness_goals: [goal],
          is_vegetarian: form.is_vegetarian,
          is_vegan: form.is_vegan,
          lactose_intolerant: form.lactose_intolerant,
          gluten_restricted: form.gluten_restricted,
          sugar_reduction: form.sugar_reduction,
          sodium_reduction: form.sodium_reduction,
          allergies: form.allergies.split(',').map((s) => s.trim()).filter(Boolean),
          health_considerations: form.health_considerations.split(',').map((s) => s.trim()).filter(Boolean),
          health_consent_given: form.health_consent_given,
        },
      });
      await refreshMe();
      setStatusMsg('Profile & preferences saved.');
    } catch (err) {
      setStatusMsg(err.response?.data?.detail || 'Could not update profile.');
    }
  };

  const handleExport = async () => {
    const res = await api.get('/auth/export');
    const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aahar-netra-export-${user.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteAccount = async () => {
    try {
      await api.delete('/auth/account');
      logout();
      navigate('/');
    } catch {
      setStatusMsg('Could not delete account right now. Please try again.');
      setConfirmDelete(false);
    }
  };

  const quickHubLinks = [
    { to: '/tracker', label: 'Daily Progress & Log', icon: Activity },
    { to: '/health-help', label: 'Health Help (Doctor & Care Guide)', icon: Stethoscope },
    { to: '/favorites', label: 'Saved Foods', icon: Heart },
    { to: '/history', label: 'Scan History', icon: History },
    { to: '/compare', label: 'Compare Foods', icon: GitCompare },
    { to: '/knowledge', label: 'Ingredient Guide', icon: BookOpen },
    { to: '/settings', label: 'Settings (Sound, Language, Size)', icon: SettingsIcon },
  ];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="rounded-3xl bg-[#17171C] border border-[#2C2C34] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[#2A1216] border border-[#E11D2E] flex items-center justify-center text-[#FF5A64]">
            <User className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#F3F3F5]">
              {user ? user.full_name : 'You · Personal Hub'}
            </h1>
            <p className="text-xs text-[#B4B6C0]">
              {user ? user.email : 'Guest mode — your goal & daily log stay on this device.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {user ? (
            <button
              onClick={() => {
                logout();
                navigate('/');
              }}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-[#1F1F26] border border-[#2C2C34] hover:border-[#E11D2E] text-xs font-bold text-[#FF5A64]"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign Out
            </button>
          ) : (
            <Link
              to="/auth"
              className="min-h-[44px] inline-flex items-center px-5 rounded-xl bg-[#E11D2E] text-white text-xs font-bold"
            >
              Sign In / Sync Account
            </Link>
          )}
        </div>
      </div>

      {/* Quick Goal Picker */}
      <section className="rounded-3xl bg-[#17171C] border border-[#2C2C34] p-5 space-y-3">
        <h2 className="text-sm font-extrabold text-[#F3F3F5]">Your current goal</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            ['lose_fat', 'Lose fat'],
            ['build_muscle', 'Build muscle'],
            ['eat_better', 'Eat better'],
            ['stay_healthy', 'Stay healthy'],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setGoal(id)}
              className={`min-h-[48px] rounded-xl px-3 text-xs sm:text-sm font-bold border transition ${
                goal === id
                  ? 'bg-[#2A1216] border-[#E11D2E] text-[#F3F3F5]'
                  : 'bg-[#1F1F26] border-[#2C2C34] text-[#CFD0D7]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      {/* Hub Navigation List */}
      <section className="rounded-3xl bg-[#17171C] border border-[#2C2C34] divide-y divide-[#2C2C34] overflow-hidden">
        {quickHubLinks.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className="min-h-[56px] px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[#1F1F26] transition"
          >
            <span className="flex items-center gap-3 text-sm font-bold text-[#F3F3F5]">
              <Icon className="w-4 h-4 text-[#FF5A64] shrink-0" />
              <span>{label}</span>
            </span>
            <ChevronRight className="w-4 h-4 text-[#8E909B]" />
          </Link>
        ))}
      </section>

      {/* Signed-in Personalized Dietary & Data Controls */}
      {user && (
        <>
          <form onSubmit={handleSave} className="rounded-3xl bg-[#17171C] border border-[#2C2C34] p-6 space-y-5">
            <h2 className="text-base font-extrabold text-[#F3F3F5]">Dietary &amp; Allergy Preferences</h2>
            {statusMsg && <p className="text-xs font-bold text-[#2FBF71]">{statusMsg}</p>}

            <div className="grid sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-bold mb-1 text-[#CFD0D7]" htmlFor="prof-name">Full Name</label>
                <input
                  id="prof-name"
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0D0D10] border border-[#3A3A44] text-sm text-[#F3F3F5]"
                />
              </div>
              <div>
                <label className="block font-bold mb-1 text-[#CFD0D7]" htmlFor="prof-age">Age Group</label>
                <select
                  id="prof-age"
                  value={form.age_group}
                  onChange={(e) => setForm({ ...form, age_group: e.target.value })}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0D0D10] border border-[#3A3A44] text-sm text-[#F3F3F5]"
                >
                  {['Under 18', '18-35', '36-55', '56+'].map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-2.5 text-xs font-semibold text-[#CFD0D7]">
              {[
                ['is_vegetarian', 'Vegetarian'],
                ['is_vegan', 'Vegan'],
                ['lactose_intolerant', 'Lactose Intolerant'],
                ['gluten_restricted', 'Gluten Restricted'],
                ['sugar_reduction', 'Watch Sugar'],
                ['sodium_reduction', 'Watch Sodium'],
              ].map(([k, lbl]) => (
                <label key={k} className="flex items-center gap-2 p-3 rounded-xl bg-[#1F1F26] border border-[#2C2C34] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form[k]}
                    onChange={(e) => setForm({ ...form, [k]: e.target.checked })}
                  />
                  <span>{lbl}</span>
                </label>
              ))}
            </div>

            <div className="grid sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-bold mb-1 text-[#CFD0D7]" htmlFor="prof-allergies">Allergies</label>
                <input
                  id="prof-allergies"
                  value={form.allergies}
                  onChange={(e) => setForm({ ...form, allergies: e.target.value })}
                  placeholder="e.g. Peanuts, Soy"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0D0D10] border border-[#3A3A44] text-sm text-[#F3F3F5]"
                />
              </div>
              <div>
                <label className="block font-bold mb-1 text-[#CFD0D7]" htmlFor="prof-health">Health Notes</label>
                <input
                  id="prof-health"
                  value={form.health_considerations}
                  onChange={(e) => setForm({ ...form, health_considerations: e.target.value })}
                  placeholder="e.g. Blood pressure"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0D0D10] border border-[#3A3A44] text-sm text-[#F3F3F5]"
                />
              </div>
            </div>

            <label className="flex items-start gap-2 text-xs p-3 rounded-xl bg-[#1F1F26] border border-[#2C2C34] cursor-pointer text-[#CFD0D7]">
              <input
                type="checkbox"
                checked={form.health_consent_given}
                onChange={(e) => setForm({ ...form, health_consent_given: e.target.checked })}
                className="mt-0.5"
              />
              <span>
                Allow AaharNetra to store my dietary/allergy preferences for personalized food checks.
              </span>
            </label>

            <button
              type="submit"
              className="min-h-[48px] px-6 py-2.5 rounded-xl bg-[#E11D2E] hover:bg-[#c81828] text-white font-bold text-sm"
            >
              Save Preferences
            </button>
          </form>

          <div className="rounded-2xl bg-[#17171C] border border-[#2C2C34] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="text-xs space-y-0.5">
                <p className="font-extrabold text-[#F3F3F5]">Your Data Controls</p>
                <p className="text-[#B4B6C0]">Export your JSON data or permanently delete your account.</p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={handleExport}
                  className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1F1F26] border border-[#2C2C34] hover:border-[#E11D2E] text-xs font-bold"
                >
                  <Download className="w-3.5 h-3.5" /> Export JSON
                </button>
                <button
                  onClick={() => setConfirmDelete(true)}
                  className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2A1216] border border-[#F0444F] text-[#FF5A64] text-xs font-bold"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete Account
                </button>
              </div>
            </div>

            {confirmDelete && (
              <div className="rounded-xl bg-[#2A1216] border border-[#F0444F] p-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[#F3F3F5] font-semibold">
                  Permanently delete your account, preferences, and daily logs? This cannot be undone.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[38px] px-3.5 rounded-lg bg-[#1F1F26] border border-[#2C2C34] text-xs font-bold text-[#CFD0D7]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteAccount}
                    className="min-h-[38px] px-4 rounded-lg bg-[#E11D2E] text-white text-xs font-bold"
                  >
                    Confirm Delete
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
