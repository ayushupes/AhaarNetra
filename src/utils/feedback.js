const SOUND_KEY = 'aahar_sound_enabled';

export function isSoundEnabled() {
  try {
    return localStorage.getItem(SOUND_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function setSoundEnabledPref(enabled) {
  try {
    localStorage.setItem(SOUND_KEY, String(Boolean(enabled)));
  } catch {
    // Ignore storage errors
  }
}

let audioCtx = null;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq, durationMs, delaySec = 0, gainVal = 0.045, type = 'sine') {
  const ctx = getAudioContext();
  if (!ctx) return;
  const start = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(gainVal, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + durationMs / 1000);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + durationMs / 1000 + 0.02);
}

/**
 * Subtle non-alarming interaction sound identity.
 * No warning/alarm sounds are ever played for unhealthy foods.
 */
export function playFeedbackSound(kind) {
  if (!isSoundEnabled()) return;
  try {
    if (kind === 'scan_start') {
      playTone(540, 55, 0, 0.03, 'triangle');
    } else if (kind === 'identified') {
      playTone(523.25, 95, 0, 0.04, 'sine');
      playTone(659.25, 130, 0.08, 0.045, 'sine');
    } else if (kind === 'logged') {
      playTone(587.33, 90, 0, 0.04, 'sine');
      playTone(783.99, 140, 0.075, 0.045, 'sine');
    } else if (kind === 'milestone') {
      playTone(523.25, 100, 0, 0.04, 'sine');
      playTone(659.25, 100, 0.09, 0.04, 'sine');
      playTone(783.99, 180, 0.18, 0.05, 'sine');
    }
  } catch {
    // Audio playback is strictly optional
  }
}

export function triggerHaptic(pattern = 35) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore unsupported devices
  }
}

export function stopSpeaking() {
  try {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // Ignore
  }
}

export function speakShort(text, lang = 'en', onEnd) {
  if (typeof window === 'undefined' || !window.speechSynthesis || !text) return false;
  try {
    window.speechSynthesis.cancel();
    const cleaned = String(text)
      .replace(/\*\*/g, '')
      .replace(/https?:\/\/\S+/g, '')
      .slice(0, 700);
    const utter = new SpeechSynthesisUtterance(cleaned);
    utter.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
    utter.rate = 0.96;
    if (onEnd) {
      utter.onend = onEnd;
      utter.onerror = onEnd;
    }
    window.speechSynthesis.speak(utter);
    return true;
  } catch {
    return false;
  }
}
