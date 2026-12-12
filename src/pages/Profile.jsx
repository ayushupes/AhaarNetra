import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Download, Heart, History, LogOut, Settings as SettingsIcon, Trash2, User } from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';

export default function Profile() {
  const { user, refreshMe, logout } = useApp();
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

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-14 text-center">
        <div className="card-surface rounded-3xl p-8 space-y-4">
          <User className="w-10 h-10 text-[#064E3B] dark:text-[#34D399] mx-auto" />
          <h1 className="text-xl font-extrabold">Your Aahar_Netra Profile</h1>
          <p className="text-xs text-[#3F4E48] dark:text-[#B7C7C0]">
            Sign in to customize allergy alerts, dietary preferences, and manage your data.
          </p>
          <div className="flex justify-center gap-3">
            <Link
              to="/auth"
              className="px-5 py-2.5 rounded-xl bg-[#064E3B] dark:bg-[#34D399] text-[#F8F5ED] dark:text-[#0B1613] text-xs font-bold"
            >
              Sign In / Register
            </Link>
            <Link to="/settings" className="px-5 py-2.5 rounded-xl card-surface text-xs font-bold">
              App Settings
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const handleSave = async (e) => {
    e.preventDefault();
    setStatusMsg('');
    try {
      await api.put('/auth/profile', {
        full_name: form.full_name,
        preferences: {
          age_group: form.age_group,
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
    if (!window.confirm('Permanently delete your account and all stored personal preferences?')) return;
    await api.delete('/auth/account');
    logout();
    navigate('/');
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold">{user.full_name}</h1>
          <p className="text-xs text-[#3F4E48] dark:text-[#B7C7C0]">
            {user.email} • Role: <strong className="uppercase">{user.role}</strong>
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <Link to="/history" className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl card-surface font-bold">
            <History className="w-3.5 h-3.5" /> History
          </Link>
          <Link to="/favorites" className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl card-surface font-bold">
            <Heart className="w-3.5 h-3.5" /> Favorites
          </Link>
          <Link to="/settings" className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl card-surface font-bold">
            <SettingsIcon className="w-3.5 h-3.5" /> Settings
          </Link>
          <button
            onClick={() => {
              logout();
              navigate('/');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl card-surface font-bold text-red-600 dark:text-red-400"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </div>

      <form onSubmit={handleSave} className="card-surface rounded-3xl p-6 space-y-5">
        <h2 className="text-base font-extrabold">Personalized Dietary & Health Considerations</h2>
        {statusMsg && <p className="text-xs font-bold text-[#059669]">{statusMsg}</p>}

        <div className="grid sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-bold mb-1" htmlFor="prof-name">Full Name</label>
            <input
              id="prof-name"
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl card-surface text-sm"
            />
          </div>
          <div>
            <label className="block font-bold mb-1" htmlFor="prof-age">Age Group</label>
            <select
              id="prof-age"
              value={form.age_group}
              onChange={(e) => setForm({ ...form, age_group: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl card-surface text-sm"
            >
              {['Under 18', '18-35', '36-55', '56+'].map((g) => (
                <option key={g} value={g} className="text-black bg-white">{g}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-2.5 text-xs font-semibold">
          {[
            ['is_vegetarian', 'Vegetarian'],
            ['is_vegan', 'Vegan'],
            ['lactose_intolerant', 'Lactose Intolerant'],
            ['gluten_restricted', 'Gluten Restricted'],
            ['sugar_reduction', 'Sugar Reduction'],
            ['sodium_reduction', 'Sodium Reduction'],
          ].map(([k, lbl]) => (
            <label key={k} className="flex items-center gap-2 p-3 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] cursor-pointer">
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
            <label className="block font-bold mb-1" htmlFor="prof-allergies">Allergies (comma-separated)</label>
            <input
              id="prof-allergies"
              value={form.allergies}
              onChange={(e) => setForm({ ...form, allergies: e.target.value })}
              placeholder="e.g. Peanuts, Soy"
              className="w-full px-3 py-2.5 rounded-xl card-surface text-sm"
            />
          </div>
          <div>
            <label className="block font-bold mb-1" htmlFor="prof-health">Declared Health Considerations</label>
            <input
              id="prof-health"
              value={form.health_considerations}
              onChange={(e) => setForm({ ...form, health_considerations: e.target.value })}
              placeholder="e.g. Blood pressure awareness"
              className="w-full px-3 py-2.5 rounded-xl card-surface text-sm"
            />
          </div>
        </div>

        <label className="flex items-start gap-2 text-xs p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 cursor-pointer">
          <input
            type="checkbox"
            checked={form.health_consent_given}
            onChange={(e) => setForm({ ...form, health_consent_given: e.target.checked })}
            className="mt-0.5"
          />
          <span>
            Explicit Consent: I allow Aahar_Netra to store my sensitive allergy/health preferences
            to display personalized warnings alongside general product analysis.
          </span>
        </label>

        <button
          type="submit"
          className="px-6 py-2.5 rounded-xl bg-[#064E3B] dark:bg-[#34D399] text-[#F8F5ED] dark:text-[#0B1613] font-bold text-sm"
        >
          Save Preferences
        </button>
      </form>

      {/* Privacy & Data Rights */}
      <div className="card-surface rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="text-xs space-y-0.5">
          <p className="font-extrabold">Your Data Rights (DPDP / GDPR Ready)</p>
          <p className="text-[#3F4E48] dark:text-[#B7C7C0]">
            Export a full JSON copy of your records or permanently delete your account.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl card-surface text-xs font-bold"
          >
            <Download className="w-3.5 h-3.5" /> Export JSON
          </button>
          <button
            onClick={handleDeleteAccount}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold"
          >
            <Trash2 className="w-3.5 h-3.5" /> Delete Account
          </button>
        </div>
      </div>
    </div>
  );
}
