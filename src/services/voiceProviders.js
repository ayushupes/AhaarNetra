/**
 * Voice & Agent Provider Abstractions for AhaarNetra
 *
 * Zero-cost browser-native defaults (Web Speech API SpeechRecognition + SpeechSynthesis)
 * paired with the Ahaar backend endpoint. Swap or register custom adapters (e.g., Whisper,
 * ElevenLabs, Deepgram, Cartesia) via registerVoiceProviders() without changing UI components.
 */

export class SpeechToTextProvider {
  isSupported() {
    return false;
  }

  start(/* { language, onInterim, onFinal, onError, onEnd } */) {
    throw new Error('SpeechToTextProvider.start() not implemented');
  }

  stop() {}
}

export class TextToSpeechProvider {
  isSupported() {
    return false;
  }

  speak(/* text, { language, rate, onStart, onEnd, onError, onAmplitude } */) {
    return Promise.resolve();
  }

  stop() {}
}

export class AgentProvider {
  async sendMessage(/* { message, history, sessionId, barcode, locale, onChunk } */) {
    throw new Error('AgentProvider.sendMessage() not implemented');
  }
}

class BrowserSpeechToTextProvider extends SpeechToTextProvider {
  constructor(apiClient = null) {
    super();
    this.apiClient = apiClient;
    this.recognition = null;
    this.mediaRecorder = null;
    this.mediaStream = null;
    this.audioChunks = [];
  }

  canRecordClip() {
    return (
      Boolean(this.apiClient) &&
      typeof window !== 'undefined' &&
      typeof window.MediaRecorder !== 'undefined' &&
      Boolean(navigator?.mediaDevices?.getUserMedia)
    );
  }

  async startClipRecording({ language = 'en-IN', onReady, onProcessing, onFinal, onError } = {}) {
    if (!this.canRecordClip()) {
      onError?.('unsupported');
      return;
    }
    this.stop();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = window.MediaRecorder.isTypeSupported?.('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : window.MediaRecorder.isTypeSupported?.('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = mimeType ? new window.MediaRecorder(stream, { mimeType }) : new window.MediaRecorder(stream);
      this.mediaStream = stream;
      this.mediaRecorder = recorder;
      this.audioChunks = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) this.audioChunks.push(ev.data);
      };
      recorder.onstop = async () => {
        const blob = new Blob(this.audioChunks, { type: recorder.mimeType || 'audio/webm' });
        this.mediaStream?.getTracks().forEach((t) => t.stop());
        this.mediaStream = null;
        this.mediaRecorder = null;
        this.audioChunks = [];

        if (!blob.size) {
          onError?.('no-speech');
          return;
        }
        onProcessing?.();
        try {
          const fd = new FormData();
          fd.append('file', blob, 'voice.webm');
          fd.append('language', language);
          const res = await this.apiClient.post('/chat/transcribe', fd, {
            headers: { 'Content-Type': 'multipart/form-data' },
            timeout: 30000,
          });
          const transcript = (res.data?.transcript || '').trim();
          if (transcript) {
            onFinal?.(transcript);
          } else {
            onError?.('no-speech');
          }
        } catch (err) {
          if (err?.response?.status === 503) {
            onError?.('server-stt-unconfigured');
          } else {
            onError?.('transcribe-failed');
          }
        }
      };

      recorder.start();
      onReady?.();
    } catch (err) {
      const name = err?.name || '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
        onError?.('permission-denied');
      } else {
        onError?.('audio-capture');
      }
    }
  }

  stopClipRecording() {
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try {
        this.mediaRecorder.stop();
      } catch {
        // Ignore stop errors
      }
    }
  }

  getConstructor() {
    if (typeof window === 'undefined') return null;
    return window.SpeechRecognition || window.webkitSpeechRecognition || null;
  }

  isSupported() {
    return Boolean(this.getConstructor());
  }

  async start({ language = 'en-IN', onInterim, onFinal, onError, onEnd } = {}) {
    const Recognition = this.getConstructor();
    if (!Recognition) {
      onError?.('unsupported');
      return;
    }

    // Request mic permission contextually via getUserMedia when supported so hardware/permission errors surface cleanly
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((track) => track.stop());
      } catch (permErr) {
        const name = permErr?.name || '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
          onError?.('permission-denied');
          return;
        }
        if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'NotReadableError') {
          onError?.('audio-capture');
          return;
        }
      }
    }

    this.stop();
    const startWithLang = (langToUse, allowFallback) => {
      const recognition = new Recognition();
      recognition.lang = langToUse;
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;

      let finalTranscript = '';
      let retriedFallback = false;

      recognition.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const res = event.results[i];
          const text = res[0]?.transcript || '';
          if (res.isFinal) {
            finalTranscript = `${finalTranscript} ${text}`.trim();
          } else {
            interim = `${interim} ${text}`.trim();
          }
        }
        if (interim) onInterim?.(interim);
        if (finalTranscript) onFinal?.(finalTranscript);
      };

      recognition.onerror = (event) => {
        const code = event?.error || 'unknown';
        if (code === 'language-not-supported' && allowFallback && langToUse !== 'en-US') {
          retriedFallback = true;
          this.stop();
          startWithLang('en-US', false);
          return;
        }
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          onError?.('permission-denied');
        } else if (code === 'no-speech' || code === 'aborted' || code === 'audio-capture' || code === 'network' || code === 'language-not-supported') {
          onError?.(code);
        } else {
          onError?.(code);
        }
      };

      recognition.onend = () => {
        if (retriedFallback) return;
        this.recognition = null;
        onEnd?.(finalTranscript);
      };

      this.recognition = recognition;
      try {
        recognition.start();
      } catch {
        this.recognition = null;
        onError?.('audio-capture');
      }
    };

    startWithLang(language, true);
  }

  stop() {
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        // Ignore already-stopped recognition errors
      }
      this.recognition = null;
    }
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try {
        this.mediaRecorder.stop();
      } catch {
        // Ignore stop errors
      }
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((t) => t.stop());
      this.mediaStream = null;
    }
  }
}

class BrowserTextToSpeechProvider extends TextToSpeechProvider {
  constructor() {
    super();
    this.pulseTimer = null;
    this.activeUtterance = null;
  }

  isSupported() {
    return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance !== 'undefined';
  }

  _clearPulse() {
    if (this.pulseTimer) {
      clearInterval(this.pulseTimer);
      this.pulseTimer = null;
    }
  }

  speak(text, { language = 'en-IN', rate = 1.0, onStart, onEnd, onError, onAmplitude } = {}) {
    if (!this.isSupported() || !text?.trim()) {
      onEnd?.();
      return Promise.resolve();
    }

    this.stop();
    const cleaned = text
      .replace(/[*_`#>]/g, ' ')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();

    return new Promise((resolve) => {
      const utterance = new window.SpeechSynthesisUtterance(cleaned);
      utterance.lang = language;
      utterance.rate = rate;
      utterance.pitch = 1.02;

      const voices = window.speechSynthesis.getVoices?.() || [];
      const langPrefix = language.split('-')[0].toLowerCase();
      const matchedVoice =
        voices.find((v) => v.lang?.toLowerCase() === language.toLowerCase()) ||
        voices.find((v) => v.lang?.toLowerCase().startsWith(`${langPrefix}-in`)) ||
        voices.find((v) => v.lang?.toLowerCase().startsWith(langPrefix));
      if (matchedVoice) {
        utterance.voice = matchedVoice;
      }

      let step = 0;
      utterance.onstart = () => {
        onStart?.();
        this._clearPulse();
        this.pulseTimer = setInterval(() => {
          step += 1;
          const level = 0.35 + Math.abs(Math.sin(step * 0.7)) * 0.65;
          onAmplitude?.(level);
        }, 120);
      };

      utterance.onboundary = () => {
        onAmplitude?.(0.95);
      };

      const finish = (errored = false) => {
        this._clearPulse();
        this.activeUtterance = null;
        onAmplitude?.(0);
        if (!errored) onEnd?.();
        resolve();
      };

      utterance.onend = () => finish(false);
      utterance.onerror = (ev) => {
        if (ev?.error !== 'interrupted' && ev?.error !== 'canceled') {
          onError?.(ev?.error || 'tts-error');
        }
        finish(true);
      };

      this.activeUtterance = utterance;
      window.speechSynthesis.speak(utterance);
    });
  }

  stop() {
    this._clearPulse();
    this.activeUtterance = null;
    if (this.isSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancellation errors
      }
    }
  }
}

class AhaarBackendAgentProvider extends AgentProvider {
  constructor(apiClient, apiUrl) {
    super();
    this.apiClient = apiClient;
    this.apiUrl = apiUrl;
  }

  async sendMessage({
    message,
    sessionId = null,
    guestSessionId = null,
    barcode = null,
    productId = null,
    language = 'en',
    jurisdiction = 'FSSAI',
    userGoal = null,
    includeScanHistory = false,
    imageContextText = null,
    signal,
    onChunk,
  }) {
    if (typeof fetch === 'function' && onChunk) {
      const headers = { 'Content-Type': 'application/json' };
      const token = typeof localStorage !== 'undefined' ? localStorage.getItem('aahar_token') : null;
      const authHeader = this.apiClient?.defaults?.headers?.common?.Authorization || (token ? `Bearer ${token}` : null);
      if (authHeader) headers.Authorization = authHeader;

      const resp = await fetch(`${this.apiUrl}/chat/stream`, {
        method: 'POST',
        headers,
        signal,
        body: JSON.stringify({
          message,
          session_id: sessionId,
          guest_session_id: guestSessionId,
          barcode: barcode || null,
          product_id: productId ? Number(productId) : null,
          language,
          jurisdiction,
          user_goal: userGoal || null,
          include_scan_history: Boolean(includeScanHistory),
          image_context_text: imageContextText || null,
        }),
      });

      if (!resp.ok || !resp.body) {
        throw new Error(`HTTP ${resp.status}`);
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let donePayload = null;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';
        for (const ev of events) {
          if (!ev.startsWith('data: ')) continue;
          try {
            const parsed = JSON.parse(ev.slice(6));
            if (parsed.type === 'delta' && parsed.content) {
              onChunk(parsed.content);
            } else if (parsed.type === 'done') {
              donePayload = parsed.payload;
            }
          } catch {
            // Ignore partial frame
          }
        }
      }
      if (donePayload) return donePayload;
    }

    const res = await this.apiClient.post(
      '/chat',
      {
        message,
        session_id: sessionId,
        guest_session_id: guestSessionId,
        barcode: barcode || null,
        product_id: productId ? Number(productId) : null,
        language,
        jurisdiction,
        user_goal: userGoal || null,
        include_scan_history: Boolean(includeScanHistory),
        image_context_text: imageContextText || null,
      },
      { signal }
    );
    return res.data;
  }
}

let customProviders = null;

export function registerVoiceProviders(overrides) {
  customProviders = { ...(customProviders || {}), ...overrides };
}

export function createVoiceProviders({ apiClient, apiUrl }) {
  return {
    stt: customProviders?.stt || new BrowserSpeechToTextProvider(apiClient),
    tts: customProviders?.tts || new BrowserTextToSpeechProvider(),
    agent: customProviders?.agent || new AhaarBackendAgentProvider(apiClient, apiUrl),
  };
}
