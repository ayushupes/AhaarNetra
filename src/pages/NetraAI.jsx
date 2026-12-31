import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Copy,
  Dumbbell,
  ExternalLink,
  History,
  ImagePlus,
  MessageSquare,
  Mic,
  MicOff,
  Package,
  Plus,
  PlusCircle,
  RefreshCw,
  Scale,
  Send,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  TrendingUp,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { API_BASE, api } from '../services/api';
import { createVoiceProviders } from '../services/voiceProviders';
import { useApp } from '../context/AppContext';
import AhaarAvatar from '../components/AhaarAvatar';
import { addGuestFoodLog, getGuestFoodLogs, summarizeFoodLogs } from '../utils/intakeStorage';
import { isSoundEnabled, playFeedbackSound, setSoundEnabledPref } from '../utils/feedback';
import { trackEvent } from '../utils/analytics';

const STARTER_PROMPTS = [
  { label: 'What should I eat for dinner?', tag: 'Meal Idea' },
  { label: 'How much protein is left today?', tag: 'Today Goal' },
  { label: 'Can I eat Maggi every day?', tag: 'Daily Fit' },
  { label: 'Give me a better alternative.', tag: 'Better Swap' },
  { label: 'Is this biscuit okay every day?', tag: 'Habit Check' },
  { label: 'INS 621 क्या है और क्या यह सुरक्षित है?', tag: 'हिन्दी' },
];

const QUICK_PRODUCTS = [
  { barcode: '8901058851755', name: 'Masala Noodles (Maggi)' },
  { barcode: '8906064651015', name: 'Unsweetened Peanut Butter' },
  { barcode: '3017620422003', name: 'Nutella Hazelnut Spread' },
  { barcode: '5449000000996', name: 'Coca-Cola Original' },
  { barcode: '8901058000283', name: 'Atta Vegetable Noodles' },
];

function FormattedMessage({ content }) {
  if (!content) return <span className="text-[#8E909B]">Thinking...</span>;
  const lines = String(content).split(/\r?\n/);

  const renderInline = (text) => {
    const tokens = text.split(/(\*\*[^*]+\*\*|https?:\/\/[^\s)]+)/g);
    return tokens.map((tok, i) => {
      if (tok.startsWith('**') && tok.endsWith('**')) {
        return (
          <strong key={i} className="font-bold text-[#F3F3F5]">
            {tok.slice(2, -2)}
          </strong>
        );
      }
      if (/^https?:\/\//.test(tok)) {
        return (
          <a
            key={i}
            href={tok}
            target="_blank"
            rel="noreferrer"
            className="text-[#FF5A64] underline break-all"
          >
            {tok}
          </a>
        );
      }
      return <React.Fragment key={i}>{tok}</React.Fragment>;
    });
  };

  return (
    <div className="space-y-1.5 text-[16px] sm:text-[17px] leading-relaxed text-[#CFD0D7]">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-1" />;
        if (trimmed.startsWith('•') || trimmed.startsWith('- ')) {
          const body = trimmed.replace(/^[•-]\s*/, '');
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="text-[#FF5A64] font-bold mt-0.5" aria-hidden="true">
                •
              </span>
              <span>{renderInline(body)}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInline(line)}</p>;
      })}
    </div>
  );
}

export default function NetraAI() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, jurisdiction, goal, refreshIntake } = useApp();

  const barcodeParam = searchParams.get('barcode') || '';
  const productIdParam = searchParams.get('product_id') || '';

  const providers = useMemo(() => createVoiceProviders({ apiClient: api, apiUrl: API_BASE }), []);
  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const [selectedBarcode, setSelectedBarcode] = useState(barcodeParam);
  const [aiLang, setAiLang] = useState('en');
  const [includeHistory, setIncludeHistory] = useState(false);
  const [sessionId, setSessionId] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [showMobileHistory, setShowMobileHistory] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [imageTextContext, setImageTextContext] = useState('');
  const [ocrLoading, setOcrLoading] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState(null);
  const [lastUserMsg, setLastUserMsg] = useState('');
  const [copiedId, setCopiedId] = useState(null);
  const [loggedActionKeys, setLoggedActionKeys] = useState({});

  // Voice mode state machine: idle | listening | processing | speaking | interrupted | error
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [voiceState, setVoiceState] = useState('idle');
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [voiceReplyText, setVoiceReplyText] = useState('');
  const [voiceError, setVoiceError] = useState('');
  const [audioLevel, setAudioLevel] = useState(0);
  const [voiceMuted, setVoiceMuted] = useState(() => !isSoundEnabled());
  const [micPermissionNeeded, setMicPermissionNeeded] = useState(false);
  const [voiceQuickText, setVoiceQuickText] = useState('');
  const [recordingClip, setRecordingClip] = useState(false);
  const [voiceSttReady, setVoiceSttReady] = useState(false);
  const [autoListenNext, setAutoListenNext] = useState(true);

  const abortRef = useRef(null);
  const endOfChatRef = useRef(null);
  const voiceTranscriptRef = useRef('');
  const voiceModalOpenRef = useRef(false);
  const autoListenRef = useRef(true);

  useEffect(() => {
    voiceModalOpenRef.current = voiceModalOpen;
  }, [voiceModalOpen]);

  useEffect(() => {
    autoListenRef.current = autoListenNext;
  }, [autoListenNext]);

  const [guestSessionId] = useState(() => {
    const k = 'aahar_guest_chat_id';
    let id = localStorage.getItem(k);
    if (!id) {
      id = `guest-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(k, id);
    }
    return id;
  });

  useEffect(() => {
    trackEvent('coach_opened');
    return () => {
      providers.stt.stop();
      providers.tts.stop();
    };
  }, [providers]);

  useEffect(() => {
    api
      .get(`/chat/sessions?guest_session_id=${guestSessionId}`)
      .then((r) => setSessions(r.data || []))
      .catch(() => {});
  }, [guestSessionId, sessionId]);

  useEffect(() => {
    endOfChatRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' });
  }, [messages.length, streaming]);

  const avatarVisualState = useMemo(() => {
    if (voiceState === 'listening') return 'listening';
    if (voiceState === 'processing' || streaming) return 'thinking';
    if (voiceState === 'speaking' || speakingMsgId) return 'speaking';
    if (voiceState === 'error') return 'error';
    if (Object.keys(loggedActionKeys).length > 0 && messages.length > 0) return 'success';
    return 'idle';
  }, [voiceState, streaming, speakingMsgId, loggedActionKeys, messages.length]);

  const loadSession = async (sid) => {
    try {
      const res = await api.get(`/chat/sessions/${sid}?guest_session_id=${guestSessionId}`);
      setSessionId(sid);
      setMessages(
        (res.data.messages || []).map((m) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          citations: m.citations || [],
          suggested_actions: m.suggested_actions || [],
          follow_ups: [],
        }))
      );
      setShowMobileHistory(false);
    } catch {
      // Ignore load error
    }
  };

  const handleNewChat = () => {
    abortRef.current?.abort();
    providers.stt.stop();
    providers.tts.stop();
    setSpeakingMsgId(null);
    setVoiceState('idle');
    setSessionId(null);
    setMessages([]);
    setImageTextContext('');
    setShowMobileHistory(false);
  };

  const handleLabelImageAttach = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setOcrLoading(true);
    try {
      const { createWorker } = await import('tesseract.js');
      const worker = await createWorker('eng');
      const { data } = await worker.recognize(file);
      await worker.terminate();
      if (data?.text) {
        setImageTextContext(data.text.slice(0, 2500));
        setInput((prev) => prev || 'Explain this food label in simple words.');
      }
    } catch {
      setImageTextContext('');
    } finally {
      setOcrLoading(false);
    }
  };

  const answerLocalRemainingStats = (text) => {
    if (user) return null; // Authenticated users query live server database tools
    if (!/protein.*left|left.*protein|calories.*left|how much protein/i.test(text)) {
      return null;
    }
    const todayTotals = summarizeFoodLogs(getGuestFoodLogs()).today_totals;
    const proteinTarget = goal === 'build_muscle' ? 110 : goal === 'lose_fat' ? 70 : 60;
    const calTarget = goal === 'build_muscle' ? 2400 : goal === 'lose_fat' ? 1750 : 2000;
    const protDone = todayTotals.protein_g || 0;
    const calDone = todayTotals.calories || 0;
    const protLeft = Math.max(0, Math.round((proteinTarget - protDone) * 10) / 10);
    const calLeft = Math.max(0, Math.round(calTarget - calDone));

    return {
      summary:
        `Based on your **Today** log:\n\n` +
        `• **Protein:** ${protDone}g logged so far — about **${protLeft}g left** toward your ${proteinTarget}g goal.\n` +
        `• **Calories:** ${calDone} kcal logged — about **${calLeft} kcal left** toward ${calTarget} kcal.\n\n` +
        `**Ahaar suggests:** Add roasted chana, hung curd dip, paneer, dal, or unsweetened peanut butter to close your protein gap naturally.`,
      follow_ups: ['What should I eat for dinner?', 'Best high-protein snacks', 'Check Crunchy Peanut Butter'],
      suggested_actions: [{ type: 'see_progress', label: 'See progress', route: '/tracker' }],
    };
  };

  const speakResponseText = (msgId, text, fromVoiceMode = false) => {
    if (voiceMuted) {
      if (fromVoiceMode) setVoiceState('idle');
      return;
    }
    const langTag = aiLang === 'hi' ? 'hi-IN' : 'en-IN';
    setSpeakingMsgId(msgId);
    if (fromVoiceMode) setVoiceState('speaking');
    trackEvent('voice_explanation_played', { target: 'ahaar_coach' });
    providers.tts.speak(text, {
      language: langTag,
      onStart: () => {
        if (fromVoiceMode) setVoiceState('speaking');
      },
      onAmplitude: (lvl) => setAudioLevel(lvl),
      onEnd: () => {
        setSpeakingMsgId(null);
        setAudioLevel(0);
        if (fromVoiceMode) {
          if (voiceModalOpenRef.current && autoListenRef.current) {
            setVoiceState('idle');
            setTimeout(() => {
              if (voiceModalOpenRef.current) {
                startVoiceListening();
              }
            }, 420);
          } else {
            setVoiceState('idle');
          }
        }
      },
      onError: () => {
        setSpeakingMsgId(null);
        setAudioLevel(0);
        if (fromVoiceMode) setVoiceState('idle');
      },
    });
  };

  const sendMessage = async (textToSend, { speakReply = false } = {}) => {
    const text = (textToSend ?? input).trim();
    if (!text || streaming) return;

    setLastUserMsg(text);
    setInput('');
    trackEvent('coach_message_sent', { lang: aiLang, voice: speakReply });

    const localProgressReply = answerLocalRemainingStats(text);
    if (localProgressReply) {
      const aId = `a-${Date.now()}`;
      setMessages((prev) => [
        ...prev,
        { id: `u-${Date.now()}`, role: 'user', content: text },
        {
          id: aId,
          role: 'assistant',
          content: localProgressReply.summary,
          follow_ups: localProgressReply.follow_ups,
          suggested_actions: localProgressReply.suggested_actions,
          citations: [],
        },
      ]);
      if (speakReply) {
        setVoiceReplyText(localProgressReply.summary);
        speakResponseText(aId, localProgressReply.summary, true);
      }
      return;
    }

    const tempAssistantId = `stream-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', content: text },
      {
        id: tempAssistantId,
        role: 'assistant',
        content: '',
        citations: [],
        follow_ups: [],
        suggested_actions: [],
      },
    ]);
    setStreaming(true);
    if (speakReply) setVoiceState('processing');

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const payload = await providers.agent.sendMessage({
        message: text,
        sessionId,
        guestSessionId,
        barcode: selectedBarcode || null,
        productId: productIdParam ? Number(productIdParam) : null,
        language: aiLang,
        jurisdiction,
        userGoal: goal || null,
        includeScanHistory: Boolean(user && includeHistory),
        imageContextText: imageTextContext || null,
        skipStream: speakReply,
        signal: controller.signal,
        onChunk: (chunk) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === tempAssistantId ? { ...m, content: m.content + chunk } : m
            )
          );
        },
      });

      if (payload) {
        setSessionId(payload.session_id);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempAssistantId
              ? {
                  id: payload.message_id,
                  role: 'assistant',
                  content: payload.answer,
                  scientific_detail: payload.scientific_detail,
                  uncertainty_note: payload.uncertainty_note,
                  citations: payload.citations || [],
                  follow_ups: payload.follow_ups || [],
                  suggested_actions: payload.suggested_actions || [],
                }
              : m
          )
        );
        if (speakReply) {
          setVoiceReplyText(payload.answer);
          speakResponseText(payload.message_id, payload.answer, true);
        }
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        const errMsg = 'Ahaar could not connect right now. Check your internet or tap retry in a moment.';
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempAssistantId
              ? {
                  ...m,
                  content: errMsg,
                  follow_ups: ['What should I eat for dinner?', 'How much protein is left today?'],
                }
              : m
          )
        );
        if (speakReply) {
          setVoiceError(errMsg);
          setVoiceState('error');
        }
      } else if (speakReply) {
        setVoiceState('interrupted');
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  const openVoiceMode = () => {
    setVoiceModalOpen(true);
    setVoiceError('');
    setMicPermissionNeeded(true);
    api
      .get('/health', { timeout: 10000 })
      .then((r) => setVoiceSttReady(Boolean(r.data?.voice_stt_ready)))
      .catch(() => {});
  };

  const beginServerClipCapture = () => {
    setVoiceError('');
    setVoiceTranscript('');
    providers.stt.startClipRecording?.({
      language: aiLang === 'hi' ? 'hi' : 'en',
      onReady: () => {
        setRecordingClip(true);
        setVoiceState('listening');
      },
      onAudioLevel: (lvl) => setAudioLevel(lvl),
      onProcessing: () => {
        setRecordingClip(false);
        setAudioLevel(0);
        setVoiceState('processing');
      },
      onFinal: (spoken) => {
        setRecordingClip(false);
        setVoiceTranscript(spoken);
        setInput(spoken);
        sendMessage(spoken, { speakReply: true });
      },
      onError: (clipErr) => {
        setRecordingClip(false);
        setVoiceState('error');
        if (clipErr === 'permission-denied') {
          setVoiceError('Microphone access was blocked. Allow mic permission in browser settings, or type below.');
        } else if (clipErr === 'server-stt-unconfigured') {
          setVoiceError(
            'This browser preview blocks Google Web Speech. Open in Google Chrome / Safari for instant mic, OR type below and Ahaar will speak back! (Optional: add free GROQ_API_KEY on Render to enable mic inside any browser.)'
          );
        } else {
          setVoiceError('Could not process audio clip. Speak closer or type below.');
        }
      },
    });
  };

  const startVoiceListening = () => {
    providers.tts.stop();
    setSpeakingMsgId(null);
    setMicPermissionNeeded(false);
    setVoiceError('');
    setVoiceTranscript('');
    voiceTranscriptRef.current = '';

    // Prefer seamless server-audio + real-time VAD waveform whenever backend transcription key is active
    if (voiceSttReady && providers.stt.canRecordClip?.()) {
      beginServerClipCapture();
      return;
    }

    if (!providers.stt.isSupported()) {
      setVoiceState('error');
      setVoiceError('Speech recognition is not supported on this browser. Type below and Ahaar will reply aloud.');
      return;
    }

    setVoiceState('listening');
    providers.stt.start({
      language: aiLang === 'hi' ? 'hi-IN' : 'en-IN',
      onInterim: (txt) => {
        setVoiceTranscript(txt);
        voiceTranscriptRef.current = txt;
      },
      onFinal: (txt) => {
        setVoiceTranscript(txt);
        voiceTranscriptRef.current = txt;
      },
      onError: (code) => {
        if (code === 'permission-denied') {
          setVoiceState('error');
          setVoiceError('Microphone permission was blocked. Allow microphone access in your browser address bar, or type below and Ahaar will speak back.');
        } else if (code === 'audio-capture') {
          setVoiceState('error');
          setVoiceError('No working microphone was detected on this device. You can type below and Ahaar will still reply out loud.');
        } else if (code === 'network') {
          if (voiceSttReady && providers.stt.canRecordClip?.()) {
            beginServerClipCapture();
            return;
          }
          setVoiceState('error');
          setVoiceError(
            'This browser preview blocks Google Web Speech. Open in Google Chrome / Safari for mic, or type below and Ahaar will speak back!'
          );
        } else if (code === 'no-speech') {
          setVoiceState('error');
          setVoiceError('No speech heard. Speak right after tapping the mic, or type below.');
        } else if (code === 'aborted') {
          setVoiceState('interrupted');
        } else if (code === 'unsupported') {
          setVoiceState('error');
          setVoiceError('Voice input is not supported in this browser. Type below and Ahaar will still speak back.');
        } else {
          setVoiceState('error');
          setVoiceError(`Could not capture voice (${code}). Try Chrome/Safari or type below.`);
        }
      },
      onEnd: (finalTxt) => {
        const spoken = (finalTxt || voiceTranscriptRef.current || '').trim();
        if (spoken) {
          setInput(spoken);
          sendMessage(spoken, { speakReply: true });
        } else {
          setVoiceState((prev) => (prev === 'listening' ? 'idle' : prev));
        }
      },
    });
  };

  const stopAllVoiceActivity = () => {
    if (recordingClip) {
      providers.stt.stopClipRecording?.();
      setRecordingClip(false);
      return;
    }
    providers.stt.stop();
    providers.tts.stop();
    abortRef.current?.abort();
    setSpeakingMsgId(null);
    setAudioLevel(0);
    setVoiceState('interrupted');
  };

  const closeVoiceMode = () => {
    stopAllVoiceActivity();
    setVoiceState('idle');
    setVoiceModalOpen(false);
  };

  const toggleMuteVoice = () => {
    const nextMuted = !voiceMuted;
    setVoiceMuted(nextMuted);
    setSoundEnabledPref(!nextMuted);
    if (nextMuted) {
      providers.tts.stop();
      setSpeakingMsgId(null);
      if (voiceState === 'speaking') setVoiceState('idle');
    }
  };

  const toggleSpeakMessage = (msgId, text) => {
    if (speakingMsgId === msgId) {
      providers.tts.stop();
      setSpeakingMsgId(null);
      return;
    }
    speakResponseText(msgId, text, false);
  };

  const handleActionClick = async (msgId, action) => {
    const key = `${msgId}-${action.type}`;
    if (action.type === 'see_progress') {
      navigate(action.route || '/tracker');
      return;
    }
    if (action.type === 'change_quantity' || action.type === 'show_alternatives') {
      if (action.route) navigate(action.route);
      else if (action.barcode) navigate(`/product/${action.barcode}`);
      return;
    }
    if (action.type === 'log_food' && action.product_id) {
      try {
        if (user) {
          await api.post('/intake', {
            product_id: action.product_id,
            quantity_g_or_ml: 1,
            unit: 'serving',
            meal_type: action.meal_type || 'snacks',
          });
        } else {
          addGuestFoodLog({
            product_id: action.product_id,
            product_name: 'Logged item',
            quantity_g_or_ml: 30,
            unit: 'serving',
            meal_type: action.meal_type || 'snacks',
            calories: 150,
            protein_g: 4,
            sugar_g: 2,
            sodium_mg: 120,
          });
        }
        refreshIntake?.();
        playFeedbackSound('logged');
        trackEvent('food_logged', { source: 'ahaar_coach' });
        setLoggedActionKeys((prev) => ({ ...prev, [key]: true }));
      } catch {
        // Ignore duplicate click error
      }
    }
  };

  const copyResponse = (id, text) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const sendFeedback = async (msgId, rating) => {
    try {
      await api.post('/chat/feedback', {
        message_id: typeof msgId === 'number' ? msgId : null,
        rating,
      });
    } catch {
      // Ignore
    }
  };

  const goalDisplay =
    goal === 'lose_fat' ? 'Lose fat' : goal === 'stay_healthy' ? 'Stay healthy' : 'Build muscle';

  return (
    <div className="max-w-[1240px] mx-auto px-4 sm:px-6 py-5 sm:py-7 grid lg:grid-cols-12 gap-5">
      {/* Sidebar: Talk to Ahaar Context */}
      <aside className="lg:col-span-4 space-y-4">
        <div className="rounded-3xl bg-[#17171C] border border-[#2C2C34] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <AhaarAvatar
                state={avatarVisualState}
                audioLevel={audioLevel}
                size={48}
                reducedMotion={reducedMotion}
              />
              <div>
                <h1 className="font-display font-bold uppercase text-[30px] leading-none text-[#F3F3F5] flex items-center gap-1.5">
                  <span>ASK <span className="text-[#E11D2E]">AHAAR</span></span>
                </h1>
                <p className="text-[12px] text-[#B4B6C0]">
                  Personal food &amp; nutrition companion
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowMobileHistory((v) => !v)}
                aria-label="Toggle recent chats"
                className="lg:hidden min-h-[44px] min-w-[44px] rounded-xl bg-[#1F1F26] border border-[#2C2C34] flex items-center justify-center text-[#CFD0D7]"
              >
                <History className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleNewChat}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-[#E11D2E] hover:bg-[#c81828] text-white text-xs font-bold transition"
              >
                <PlusCircle className="w-4 h-4" /> New
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={openVoiceMode}
            className="w-full min-h-[48px] px-4 rounded-2xl bg-[#2A1216] border border-[#E11D2E] text-[#F3F3F5] hover:bg-[#E11D2E] hover:text-white font-bold text-[14px] flex items-center justify-center gap-2 transition"
          >
            <Mic className="w-4 h-4" />
            <span>Talk to Ahaar (Voice Mode)</span>
          </button>

          {/* Language Pills */}
          <div className="grid grid-cols-3 gap-1.5 bg-[#0D0D10] p-1 rounded-xl border border-[#2C2C34]">
            {[
              ['en', 'English'],
              ['hi', 'हिन्दी'],
              ['hinglish', 'Hinglish'],
            ].map(([code, lbl]) => (
              <button
                key={code}
                type="button"
                onClick={() => setAiLang(code)}
                className={`min-h-[40px] rounded-lg text-xs font-bold transition ${
                  aiLang === code
                    ? 'bg-[#2A1216] border border-[#E11D2E] text-[#F3F3F5]'
                    : 'text-[#B4B6C0] hover:text-[#F3F3F5]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {/* Quick Product Context */}
          <div className="space-y-1.5">
            <label
              htmlFor="netra-product-ctx"
              className="flex items-center justify-between text-[12px] font-bold uppercase tracking-wider text-[#B4B6C0]"
            >
              <span>Food being discussed</span>
              {selectedBarcode && (
                <button
                  type="button"
                  onClick={() => setSelectedBarcode('')}
                  className="text-[#FF5A64] lowercase font-semibold hover:underline"
                >
                  clear
                </button>
              )}
            </label>
            <div className="relative flex items-center">
              <Package className="w-4 h-4 text-[#8E909B] absolute left-3 pointer-events-none" aria-hidden="true" />
              <select
                id="netra-product-ctx"
                value={selectedBarcode}
                onChange={(e) => setSelectedBarcode(e.target.value)}
                className="w-full min-h-[46px] pl-9 pr-3 py-2 rounded-xl bg-[#0D0D10] border border-[#3A3A44] text-[14px] text-[#F3F3F5] focus:border-[#E11D2E] focus:outline-none"
              >
                <option value="">Any food or daily diet</option>
                {QUICK_PRODUCTS.map((p) => (
                  <option key={p.barcode} value={p.barcode}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#CFD0D7]">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1F1F26] border border-[#2C2C34]">
              <Dumbbell className="w-3.5 h-3.5 text-[#FF5A64]" aria-hidden="true" />
              Goal: <strong className="text-[#F3F3F5]">{goalDisplay}</strong>
            </span>
            {user && (
              <label className="flex items-center gap-2 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={includeHistory}
                  onChange={(e) => setIncludeHistory(e.target.checked)}
                />
                <span>Use scan history</span>
              </label>
            )}
          </div>
        </div>

        {/* Sessions List */}
        <div
          className={`rounded-3xl bg-[#17171C] border border-[#2C2C34] p-4 space-y-2 ${
            showMobileHistory ? 'block' : 'hidden lg:block'
          }`}
        >
          <p className="text-[12px] font-bold uppercase tracking-wider text-[#8E909B] flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
            Recent Chats
          </p>
          {sessions.length === 0 ? (
            <p className="text-[14px] text-[#8E909B] py-1">No previous chats yet.</p>
          ) : (
            <ul className="space-y-1.5 max-h-60 overflow-y-auto">
              {sessions.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => loadSession(s.id)}
                    className={`w-full min-h-[44px] text-left px-3 py-2 rounded-xl text-[14px] truncate transition ${
                      sessionId === s.id
                        ? 'bg-[#2A1216] border border-[#E11D2E] text-[#F3F3F5] font-bold'
                        : 'bg-[#1F1F26] text-[#CFD0D7] hover:bg-[#272730]'
                    }`}
                  >
                    {s.title}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>

      {/* Main Conversational Companion Panel */}
      <section className="lg:col-span-8 rounded-3xl bg-[#17171C] border border-[#2C2C34] p-4 sm:p-6 flex flex-col min-h-[70vh]">
        <div className="flex-1 space-y-4 overflow-y-auto pb-4 pr-1">
          {messages.length === 0 && (
            <div className="py-5 sm:py-7 text-center space-y-5 max-w-xl mx-auto">
              <div className="flex flex-col items-center gap-3">
                <AhaarAvatar
                  state={avatarVisualState}
                  audioLevel={audioLevel}
                  size={76}
                  reducedMotion={reducedMotion}
                />
                <div className="space-y-1">
                  <h2 className="font-display font-bold uppercase text-3xl sm:text-4xl text-[#F3F3F5] leading-none">
                    WHAT&apos;S ON YOUR <span className="text-[#E11D2E]">MIND?</span>
                  </h2>
                  <p className="text-[15px] sm:text-[16px] text-[#CFD0D7] leading-relaxed">
                    Ask in plain English, Hindi, or Hinglish—check today&apos;s protein, plan dinner, or inspect a food label.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={openVoiceMode}
                  className="min-h-[54px] px-6 py-3 rounded-2xl inline-flex items-center justify-center gap-2.5 font-bold text-sm border bg-[#2A1216] border-[#E11D2E] text-[#F3F3F5] hover:bg-[#E11D2E] hover:text-white transition"
                >
                  <Mic className="w-5 h-5" />
                  <span>बोलकर पूछें / Talk to Ahaar</span>
                </button>
              </div>

              <div className="grid sm:grid-cols-2 gap-2.5 text-left">
                {STARTER_PROMPTS.map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() => sendMessage(q.label)}
                    className="min-h-[54px] p-3.5 rounded-2xl bg-[#1F1F26] border border-[#2C2C34] hover:border-[#E11D2E] transition text-left space-y-1"
                  >
                    <span className="block text-[11px] font-bold uppercase tracking-wider text-[#FF5A64]">
                      {q.tag}
                    </span>
                    <span className="block text-[15px] font-semibold text-[#F3F3F5] leading-snug">
                      {q.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m, idx) => {
            const isLast = idx === messages.length - 1;
            return (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-2xl rounded-2xl p-4 sm:p-5 space-y-3 ${
                    m.role === 'user'
                      ? 'bg-[#E11D2E] text-white font-semibold text-[16px] sm:text-[17px]'
                      : 'bg-[#1F1F26] border border-[#2C2C34]'
                  }`}
                >
                  {m.role === 'user' ? (
                    <div className="whitespace-pre-wrap leading-relaxed">{m.content}</div>
                  ) : (
                    <FormattedMessage content={m.content} />
                  )}

                  {/* In-message Action Buttons */}
                  {m.role === 'assistant' && m.suggested_actions?.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {m.suggested_actions.map((action, aIdx) => {
                        const actionKey = `${m.id}-${action.type}`;
                        const done = Boolean(loggedActionKeys[actionKey]);
                        const IconComp =
                          action.type === 'log_food'
                            ? done
                              ? Check
                              : Plus
                            : action.type === 'change_quantity'
                            ? Scale
                            : action.type === 'see_progress'
                            ? TrendingUp
                            : ArrowRight;
                        return (
                          <button
                            key={aIdx}
                            type="button"
                            disabled={done}
                            onClick={() => handleActionClick(m.id, action)}
                            className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-[13px] font-bold inline-flex items-center gap-1.5 border transition ${
                              done
                                ? 'bg-[#173624] border-[#2FBF71] text-[#2FBF71]'
                                : action.type === 'log_food'
                                ? 'bg-[#E11D2E] border-[#E11D2E] text-white hover:bg-[#c81828]'
                                : 'bg-[#17171C] border-[#3A3A44] text-[#F3F3F5] hover:border-[#E11D2E]'
                            }`}
                          >
                            <IconComp className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{done ? 'Added to today' : action.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {m.role === 'assistant' && m.scientific_detail && (
                    <details className="text-[14px] pt-2 border-t border-[#2C2C34]">
                      <summary className="cursor-pointer font-bold text-[#FF5A64]">
                        Learn more (science &amp; regulatory context)
                      </summary>
                      <p className="mt-2 whitespace-pre-wrap text-[#CFD0D7]">
                        {m.scientific_detail}
                      </p>
                      {m.uncertainty_note && (
                        <p className="mt-1.5 italic text-[#F2B33D]">
                          Note: {m.uncertainty_note}
                        </p>
                      )}
                    </details>
                  )}

                  {m.role === 'assistant' && m.citations?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {m.citations.map((c, cIdx) => (
                        <a
                          key={cIdx}
                          href={c.url || '#'}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-[12px] px-3 py-1 rounded-full bg-[#17171C] border border-[#2C2C34] text-[#CFD0D7] hover:border-[#E11D2E]"
                        >
                          <ExternalLink className="w-3 h-3 text-[#FF5A64]" />
                          <span>{c.authority}: {c.title.slice(0, 32)}</span>
                        </a>
                      ))}
                    </div>
                  )}

                  {m.role === 'assistant' && m.content && (
                    <div className="flex items-center gap-2 pt-1 text-[#B4B6C0]">
                      <button
                        type="button"
                        onClick={() => toggleSpeakMessage(m.id, m.content)}
                        aria-label="Listen"
                        className="min-h-[36px] px-2.5 rounded-lg bg-[#17171C] border border-[#2C2C34] text-xs font-bold text-[#F3F3F5] inline-flex items-center gap-1.5"
                      >
                        {speakingMsgId === m.id ? (
                          <><VolumeX className="w-3.5 h-3.5 text-[#FF5A64]" /> Stop</>
                        ) : (
                          <><Volume2 className="w-3.5 h-3.5 text-[#FF5A64]" /> Listen</>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => copyResponse(m.id, m.content)}
                        aria-label="Copy response"
                        className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-[#17171C] flex items-center justify-center hover:text-[#F3F3F5]"
                      >
                        {copiedId === m.id ? <Check className="w-4 h-4 text-[#2FBF71]" /> : <Copy className="w-4 h-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => sendFeedback(m.id, 'up')}
                        aria-label="Helpful response"
                        className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-[#17171C] flex items-center justify-center hover:text-[#2FBF71]"
                      >
                        <ThumbsUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => sendFeedback(m.id, 'down')}
                        aria-label="Needs improvement"
                        className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-[#17171C] flex items-center justify-center hover:text-[#F0444F]"
                      >
                        <ThumbsDown className="w-4 h-4" />
                      </button>
                      {lastUserMsg && !streaming && (
                        <button
                          type="button"
                          onClick={() => sendMessage(lastUserMsg)}
                          aria-label="Retry question"
                          className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-[#17171C] flex items-center justify-center hover:text-[#F3F3F5]"
                        >
                          <RefreshCw className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {m.role === 'assistant' && isLast && !streaming && m.follow_ups?.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-2.5 max-w-2xl">
                    {m.follow_ups.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => sendMessage(q)}
                        className="min-h-[40px] px-3.5 py-1.5 rounded-full bg-[#17171C] border border-[#2C2C34] hover:border-[#E11D2E] text-[14px] font-semibold text-[#CFD0D7] hover:text-[#F3F3F5] transition"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          <div ref={endOfChatRef} />
        </div>

        {imageTextContext && (
          <div className="mb-3 px-4 py-2.5 rounded-xl bg-[#2A1216] border border-[#E11D2E]/50 text-[14px] flex justify-between items-center text-[#F3F3F5]">
            <span className="truncate">Attached food label text ({imageTextContext.length} chars)</span>
            <button
              type="button"
              onClick={() => setImageTextContext('')}
              aria-label="Clear label image text"
              className="p-1 hover:text-[#FF5A64]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Chat Composer Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="flex items-center gap-2 pt-3 border-t border-[#2C2C34]"
        >
          <label
            title="Attach label photo"
            aria-label="Attach label photo"
            className="min-w-[48px] min-h-[48px] rounded-xl bg-[#1F1F26] border border-[#2C2C34] hover:border-[#E11D2E] cursor-pointer flex items-center justify-center text-[#CFD0D7]"
          >
            <ImagePlus className={`w-5 h-5 ${ocrLoading ? 'animate-pulse text-[#FF5A64]' : ''}`} />
            <input type="file" accept="image/*" onChange={handleLabelImageAttach} className="hidden" />
          </label>

          <button
            type="button"
            onClick={openVoiceMode}
            aria-label="Open Ahaar voice mode"
            className="min-w-[48px] min-h-[48px] rounded-xl border bg-[#1F1F26] border-[#2C2C34] hover:border-[#E11D2E] text-[#FF5A64] flex items-center justify-center transition"
          >
            <Mic className="w-5 h-5" />
          </button>

          <input
            type="text"
            aria-label="Ask Ahaar"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Ahaar in English, Hindi, or Hinglish..."
            className="flex-1 min-h-[48px] px-4 py-2.5 rounded-xl bg-[#0D0D10] border border-[#3A3A44] focus:border-[#E11D2E] focus:outline-none text-[16px] text-[#F3F3F5] placeholder:text-[#8E909B]"
          />

          {streaming ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              aria-label="Stop generation"
              className="min-w-[48px] min-h-[48px] px-4 rounded-xl bg-[#F0444F] text-white flex items-center justify-center font-bold"
            >
              <Square className="w-5 h-5" />
            </button>
          ) : (
            <button
              type="submit"
              aria-label="Send message"
              className="min-h-[48px] px-4 sm:px-5 rounded-xl bg-[#E11D2E] hover:bg-[#c81828] text-white font-bold text-[16px] inline-flex items-center gap-2 transition"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Ask</span>
            </button>
          )}
        </form>
      </section>

      {/* Dedicated Voice Mode Modal */}
      {voiceModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="voice-mode-title"
          className="fixed inset-0 z-50 bg-[#0B0B0F]/95 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-3xl bg-[#17171C] border border-[#2C2C34] p-6 space-y-6 text-center shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-bold uppercase tracking-wider text-[#FF5A64] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                Voice Companion
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleMuteVoice}
                  aria-label={voiceMuted ? 'Unmute Ahaar voice' : 'Mute Ahaar voice'}
                  className="min-w-[42px] min-h-[42px] rounded-xl bg-[#1F1F26] border border-[#2C2C34] flex items-center justify-center text-[#CFD0D7]"
                >
                  {voiceMuted ? <VolumeX className="w-4 h-4 text-[#F0444F]" /> : <Volume2 className="w-4 h-4 text-[#2FBF71]" />}
                </button>
                <button
                  type="button"
                  onClick={closeVoiceMode}
                  aria-label="Close voice mode"
                  className="min-w-[42px] min-h-[42px] rounded-xl bg-[#1F1F26] border border-[#2C2C34] flex items-center justify-center text-[#CFD0D7]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex flex-col items-center gap-4">
              <AhaarAvatar
                state={voiceState === 'interrupted' ? 'idle' : voiceState}
                audioLevel={audioLevel}
                size={140}
                reducedMotion={reducedMotion}
                ariaLabel={
                  voiceState === 'speaking'
                    ? 'Tap orb to interrupt and speak'
                    : voiceState === 'listening'
                      ? 'Tap orb to finish speaking'
                      : 'Tap orb to speak with Ahaar'
                }
                onClick={() => {
                  if (voiceState === 'speaking') {
                    providers.tts.stop();
                    setSpeakingMsgId(null);
                    setAudioLevel(0);
                    startVoiceListening();
                  } else if (voiceState === 'listening') {
                    stopAllVoiceActivity();
                  } else if (voiceState !== 'processing') {
                    startVoiceListening();
                  }
                }}
              />

              <label className="inline-flex items-center gap-2 text-xs text-[#B4B6C0] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoListenNext}
                  onChange={(e) => setAutoListenNext(e.target.checked)}
                />
                <span>Hands-free conversation loop (auto-listen after Ahaar speaks)</span>
              </label>

              <div>
                <h2 id="voice-mode-title" className="font-display font-bold uppercase text-3xl text-[#F3F3F5]">
                  {voiceState === 'listening'
                    ? 'Listening...'
                    : voiceState === 'processing'
                    ? 'Ahaar is thinking...'
                    : voiceState === 'speaking'
                    ? 'Ahaar is speaking'
                    : voiceState === 'interrupted'
                    ? 'Paused'
                    : voiceState === 'error'
                    ? 'Voice issue'
                    : 'Talk to Ahaar'}
                </h2>

                {micPermissionNeeded && voiceState === 'idle' && (
                  <p className="text-[14px] text-[#B4B6C0] mt-2 leading-relaxed">
                    Microphone access is used only when you tap <strong>Speak</strong> so Ahaar can hear your food question. Audio stays private.
                  </p>
                )}

                {voiceTranscript && (
                  <p className="mt-3 text-[15px] text-[#F3F3F5] bg-[#1F1F26] border border-[#2C2C34] rounded-2xl px-4 py-2.5">
                    &ldquo;{voiceTranscript}&rdquo;
                  </p>
                )}

                {voiceReplyText && voiceState !== 'listening' && (
                  <div className="mt-3 max-h-40 overflow-y-auto text-left bg-[#0D0D10] border border-[#2C2C34] rounded-2xl p-3.5 text-[14px] text-[#CFD0D7]">
                    <FormattedMessage content={voiceReplyText} />
                  </div>
                )}

                {voiceError && (
                  <p className="mt-3 text-[14px] text-[#F0444F] bg-[#2A1216] border border-[#F0444F]/40 rounded-xl px-3.5 py-2">
                    {voiceError}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              {voiceState === 'listening' || voiceState === 'speaking' || voiceState === 'processing' ? (
                <button
                  type="button"
                  onClick={stopAllVoiceActivity}
                  className="min-h-[54px] px-6 rounded-2xl bg-[#F0444F] hover:bg-[#d93640] text-white font-bold inline-flex items-center gap-2 transition"
                >
                  <Square className="w-5 h-5" />
                  <span>{recordingClip ? 'Done Speaking' : 'Stop'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startVoiceListening}
                  className="min-h-[54px] px-7 rounded-2xl bg-[#E11D2E] hover:bg-[#c81828] text-white font-bold inline-flex items-center gap-2 transition"
                >
                  <Mic className="w-5 h-5" />
                  <span>{voiceError ? 'Try Again' : 'Tap to Speak'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={closeVoiceMode}
                className="min-h-[54px] px-5 rounded-2xl bg-[#1F1F26] border border-[#2C2C34] hover:border-[#E11D2E] text-[#CFD0D7] font-bold inline-flex items-center gap-2 transition"
              >
                <MicOff className="w-4 h-4" />
                <span>Close</span>
              </button>
            </div>

            {/* Voice Modal Text Fallback (Ahaar still speaks back!) */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const q = voiceQuickText.trim();
                if (!q || streaming) return;
                setVoiceQuickText('');
                setVoiceTranscript(q);
                setVoiceError('');
                sendMessage(q, { speakReply: true });
              }}
              className="flex items-center gap-2 pt-2 border-t border-[#2C2C34]"
            >
              <input
                type="text"
                aria-label="Ask Ahaar by typing"
                value={voiceQuickText}
                onChange={(e) => setVoiceQuickText(e.target.value)}
                placeholder="Or type here — Ahaar will reply aloud..."
                className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0D0D10] border border-[#3A3A44] focus:border-[#E11D2E] focus:outline-none text-[14px] text-[#F3F3F5] placeholder:text-[#8E909B]"
              />
              <button
                type="submit"
                aria-label="Send and listen"
                className="min-h-[44px] px-4 rounded-xl bg-[#E11D2E] hover:bg-[#c81828] text-white text-sm font-bold"
              >
                Ask
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
