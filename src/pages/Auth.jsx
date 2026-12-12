import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, Mail, User } from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';

export default function Auth() {
  const { loginSuccess, lang, jurisdiction } = useApp();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [form, setForm] = useState({ full_name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/auth/login' : '/auth/register';
      const payload =
        mode === 'login'
          ? { email: form.email, password: form.password }
          : {
              full_name: form.full_name,
              email: form.email,
              password: form.password,
              preferred_language: lang,
              preferred_jurisdiction: jurisdiction,
            };
      const res = await api.post(endpoint, payload);
      loginSuccess(res.data.access_token, res.data.user);
      navigate(mode === 'register' ? '/onboarding' : '/dashboard');
    } catch (err) {
      setError(err.response?.data?.detail || 'Authentication failed. Check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="card-surface rounded-3xl p-6 sm:p-8 space-y-6 shadow-premium">
        <div className="text-center space-y-1">
          <h1 className="text-2xl font-extrabold">
            {mode === 'login' ? 'Sign In to Aahar_Netra' : 'Create Your Account'}
          </h1>
          <p className="text-xs text-[#3F4E48] dark:text-[#B7C7C0]">
            Guest scanning always works without sign-up. Accounts unlock history, personalization, and intake tracking.
          </p>
        </div>

        <div className="grid grid-cols-2 p-1 rounded-2xl bg-black/5 dark:bg-white/5">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`py-2 text-xs font-bold rounded-xl ${
              mode === 'login' ? 'bg-[#064E3B] text-white dark:bg-[#34D399] dark:text-[#0B1613]' : ''
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            className={`py-2 text-xs font-bold rounded-xl ${
              mode === 'register' ? 'bg-[#064E3B] text-white dark:bg-[#34D399] dark:text-[#0B1613]' : ''
            }`}
          >
            Register
          </button>
        </div>

        {error && (
          <p role="alert" className="text-xs font-semibold text-red-600 dark:text-red-400">
            {error}
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-sm">
          {mode === 'register' && (
            <div>
              <label className="block text-xs font-bold mb-1" htmlFor="auth-name">Full Name</label>
              <div className="relative">
                <User className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 opacity-50" />
                <input
                  id="auth-name"
                  required
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  className="w-full pl-10 pr-3 py-2.5 rounded-xl card-surface"
                  placeholder="Your name"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold mb-1" htmlFor="auth-email">Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 opacity-50" />
              <input
                id="auth-email"
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full pl-10 pr-3 py-2.5 rounded-xl card-surface"
                placeholder="you@example.com"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1" htmlFor="auth-pass">
              Password {mode === 'register' ? '(min 8 characters)' : ''}
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 opacity-50" />
              <input
                id="auth-pass"
                type="password"
                required
                minLength={mode === 'register' ? 8 : 1}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="w-full pl-10 pr-3 py-2.5 rounded-xl card-surface"
                placeholder="••••••••"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-[#064E3B] dark:bg-[#34D399] text-[#F8F5ED] dark:text-[#0B1613] font-extrabold text-sm hover:opacity-95 transition"
          >
            {loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <div className="text-center text-xs text-[#3F4E48] dark:text-[#B7C7C0]">
          <Link to="/scan" className="font-bold text-[#064E3B] dark:text-[#34D399] hover:underline">
            Continue as Guest & Scan Immediately →
          </Link>
        </div>
      </div>
    </div>
  );
}
