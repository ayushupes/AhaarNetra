import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, KeyRound, Loader2, Mail, RefreshCw } from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import {
  isSupabaseClientConfigured,
  supabaseSendEmailOtp,
  supabaseVerifyEmailOtp,
} from '../services/supabaseClient';
import { trackEvent } from '../utils/analytics';

export default function Auth() {
  const { loginSuccess, lang, jurisdiction } = useApp();
  const navigate = useNavigate();

  // step: 'email' | 'otp' | 'verified'
  const [step, setStep] = useState('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [errorInfo, setErrorInfo] = useState(null); // { kind, message }
  const [infoBanner, setInfoBanner] = useState('');
  const [devTestOtp, setDevTestOtp] = useState('');

  useEffect(() => {
    // Pre-wake backend if sleeping on free hosting while user types their email
    api.get('/health', { timeout: 60000 }).catch(() => {});
  }, []);

  useEffect(() => {
    if (countdown <= 0) return undefined;
    const timer = setTimeout(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  const handleSendOtp = async (e) => {
    e?.preventDefault();
    const cleaned = email.trim().toLowerCase();
    if (!cleaned || !cleaned.includes('@')) {
      setErrorInfo({ kind: 'invalid_email', message: 'Please enter a valid email address.' });
      return;
    }

    setSending(true);
    setErrorInfo(null);
    setInfoBanner('');
    setDevTestOtp('');

    try {
      if (isSupabaseClientConfigured()) {
        await supabaseSendEmailOtp(cleaned);
        setInfoBanner('We sent a 6-digit verification code to your email.');
      } else {
        const res = await api.post('/auth/otp/send', { email: cleaned }, { timeout: 60000 });
        setInfoBanner(res.data?.message || 'Verification code sent to your email.');
        if (res.data?.dev_test_otp) {
          setDevTestOtp(res.data.dev_test_otp);
        }
      }
      setStep('otp');
      setCountdown(60);
    } catch (err) {
      const raw = err.response?.data?.detail || err.message || '';
      const rawStr = typeof raw === 'string' ? raw : raw.message || '';
      const msg =
        err.code === 'ECONNABORTED' || /timeout/i.test(rawStr)
          ? 'The server is waking up right now (can take 25-40 seconds on free hosting). Please tap "Send verification code" again.'
          : rawStr || 'Could not send the verification code right now. Check your network and try again.';
      setErrorInfo({ kind: 'network', message: msg });
    } finally {
      setSending(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    const cleanOtp = otp.replace(/\D/g, '').slice(0, 6);
    if (cleanOtp.length !== 6) {
      setErrorInfo({ kind: 'incorrect', message: 'Enter all 6 digits from your email.' });
      return;
    }

    setVerifying(true);
    setErrorInfo(null);

    try {
      let authRes;
      if (isSupabaseClientConfigured()) {
        const sbSession = await supabaseVerifyEmailOtp(email.trim().toLowerCase(), cleanOtp);
        localStorage.setItem('aahar_supabase_token', sbSession.access_token);
        const exchange = await api.post('/auth/supabase/exchange', {
          supabase_access_token: sbSession.access_token,
          preferred_language: lang,
          preferred_jurisdiction: jurisdiction,
        });
        authRes = exchange.data;
      } else {
        const res = await api.post('/auth/otp/verify', {
          email: email.trim().toLowerCase(),
          otp: cleanOtp,
          preferred_language: lang,
          preferred_jurisdiction: jurisdiction,
        });
        authRes = res.data;
      }

      setStep('verified');
      loginSuccess(authRes.access_token, authRes.user);
      trackEvent('signup_completed', { method: 'email_otp' });

      setTimeout(() => {
        navigate(authRes.requires_onboarding ? '/onboarding' : '/');
      }, 650);
    } catch (err) {
      const detail = err.response?.data?.detail;
      const code = detail?.code || '';
      const rawMsg = detail?.message || (typeof detail === 'string' ? detail : err.message);
      if (code === 'OTP_EXPIRED' || /expired/i.test(rawMsg || '')) {
        setErrorInfo({ kind: 'expired', message: 'This code has expired. Tap Resend code below.' });
      } else if (code === 'OTP_INCORRECT' || /invalid|incorrect/i.test(rawMsg || '')) {
        setErrorInfo({ kind: 'incorrect', message: 'Incorrect code. Double-check the 6 digits in your email.' });
      } else {
        setErrorInfo({ kind: 'network', message: rawMsg || 'Verification failed. Please try again.' });
      }
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-10 sm:py-14">
      <div className="rounded-3xl bg-[#17171C] border border-[#2C2C34] p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-[#2A1216] border border-[#E11D2E]/50 text-[#FF5A64] flex items-center justify-center mx-auto">
            {step === 'verified' ? (
              <CheckCircle2 className="w-6 h-6 text-[#2FBF71]" />
            ) : step === 'otp' ? (
              <KeyRound className="w-6 h-6" />
            ) : (
              <Mail className="w-6 h-6" />
            )}
          </div>
          <h1 className="font-display font-bold uppercase text-3xl text-[#F3F3F5] leading-none">
            {step === 'verified'
              ? 'WELCOME TO AAHAR'
              : step === 'otp'
                ? 'ENTER 6-DIGIT CODE'
                : 'SIGN IN WITHOUT PASSWORDS'}
          </h1>
          <p className="text-sm text-[#B4B6C0]">
            {step === 'otp'
              ? `We sent a code to ${email}. Enter it below to save your progress and personal goals.`
              : 'Enter your email to get a 6-digit verification code. Safe, passwordless, and instant.'}
          </p>
        </div>

        {errorInfo && (
          <div
            role="alert"
            className="p-3.5 rounded-2xl bg-[#2A1216] border border-[#F0444F] text-xs sm:text-sm font-semibold text-[#FF5A64]"
          >
            {errorInfo.message}
          </div>
        )}

        {infoBanner && step === 'otp' && (
          <div
            role="status"
            className="p-3 rounded-2xl bg-emerald-950/40 border border-[#2FBF71]/50 text-xs text-[#2FBF71] font-semibold"
          >
            {infoBanner}
          </div>
        )}

        {devTestOtp && step === 'otp' && (
          <div className="p-3 rounded-xl bg-[#1F1F26] border border-[#2C2C34] text-xs text-[#CFD0D7]">
            Local development test code: <strong className="font-mono text-[#F3F3F5]">{devTestOtp}</strong>
          </div>
        )}

        {step === 'email' && (
          <form onSubmit={handleSendOtp} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-[#CFD0D7] mb-1.5" htmlFor="auth-email">
                Email address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#8E909B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full min-h-[50px] pl-10 pr-4 py-2.5 rounded-2xl bg-[#0D0D10] border border-[#3A3A44] focus:border-[#E11D2E] focus:outline-none text-base text-[#F3F3F5]"
                  placeholder="you@example.com"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={sending}
              className="w-full min-h-[52px] rounded-2xl bg-[#E11D2E] hover:bg-[#c81828] disabled:opacity-60 text-white font-bold text-base inline-flex items-center justify-center gap-2 transition"
            >
              {sending && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{sending ? 'Sending code...' : 'Send verification code'}</span>
            </button>
          </form>
        )}

        {step === 'otp' && (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-[#CFD0D7] mb-1.5" htmlFor="auth-otp">
                6-digit verification code
              </label>
              <input
                id="auth-otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                required
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                className="w-full min-h-[56px] px-4 py-2.5 rounded-2xl bg-[#0D0D10] border border-[#3A3A44] focus:border-[#E11D2E] focus:outline-none text-center font-mono tracking-[0.45em] text-2xl font-bold text-[#F3F3F5]"
              />
            </div>

            <button
              type="submit"
              disabled={verifying || otp.length !== 6}
              className="w-full min-h-[52px] rounded-2xl bg-[#E11D2E] hover:bg-[#c81828] disabled:opacity-60 text-white font-bold text-base inline-flex items-center justify-center gap-2 transition"
            >
              {verifying && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{verifying ? 'Verifying...' : 'Verify & Continue'}</span>
            </button>

            <div className="flex items-center justify-between text-xs pt-1">
              <button
                type="button"
                onClick={() => {
                  setStep('email');
                  setOtp('');
                  setErrorInfo(null);
                }}
                className="inline-flex items-center gap-1 text-[#B4B6C0] hover:text-[#F3F3F5]"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Change email
              </button>

              {countdown > 0 ? (
                <span className="text-[#8E909B]">Resend in {countdown}s</span>
              ) : (
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => handleSendOtp()}
                  className="inline-flex items-center gap-1 font-bold text-[#FF5A64] hover:underline"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Resend code
                </button>
              )}
            </div>
          </form>
        )}

        {step === 'verified' && (
          <div className="py-4 text-center text-sm font-bold text-[#2FBF71]">
            Verified! Opening your personal AaharNetra space...
          </div>
        )}

        <div className="pt-2 border-t border-[#2C2C34] text-center text-xs">
          <Link to="/scan" className="font-bold text-[#FF5A64] hover:underline">
            Continue as guest &amp; scan food right away →
          </Link>
        </div>
      </div>
    </div>
  );
}
