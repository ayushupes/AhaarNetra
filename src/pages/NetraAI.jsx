import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Check,
  Copy,
  Dumbbell,
  ExternalLink,
  History,
  ImagePlus,
  MessageSquare,
  Mic,
  Package,
  PlusCircle,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { API_BASE, api } from '../services/api';
import { useApp } from '../context/AppContext';
import { getGuestFoodLogs, summarizeFoodLogs } from '../utils/intakeStorage';
import { speakShort, stopSpeaking } from '../utils/feedback';
import { trackEvent } from '../utils/analytics';

const STARTER_PROMPTS = [
  { label: 'Can I eat Maggi today?', tag: 'Daily Fit' },
  { label: 'How much protein do I have left today?', tag: 'Today Goal' },
  { label: 'What should I eat for dinner?', tag: 'Meal Idea' },
  { label: 'Is this biscuit okay every day?', tag: 'Habit Check' },
  { label: 'What can I eat instead for muscle building?', tag: 'Better Swap' },
  { label: 'INS 621 क्या है और क्या यह रोज़ सुरक्षित है?', tag: 'हिन्दी' },
];

const QUICK_PRODUCTS = [
  { barcode: '8901058851755', name: 'Masala Noodles (Maggi)' },
  { barcode: '8906064651015', name: 'Unsweetened Peanut Butter' },
  { barcode: '3017620422003', name: 'Nutella Hazelnut Spread' },
  { barcode: '5449000000996', name: 'Coca-Cola Original' },
  { barcode: '8901058000283', name: 'Atta Vegetable Noodles' },
];

function FormattedMessage({ content }) {
  if (!content) return <span className="text-[#8E909B]">Preparing a simple explanation...</span>;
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
              <span className="text-[#FF5A64] font-bold mt-0.5" aria-hidden="true">•</span>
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
  const [searchParams] = useSearchParams();
  const { user, jurisdiction, goal } = useApp();

  const barcodeParam = searchParams.get('barcode') || '';
  const productIdParam = searchParams.get('product_id') || '';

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
  const [listeningVoice, setListeningVoice] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState(null);
  const [lastUserMsg, setLastUserMsg] = useState('');
  const [copiedId, setCopiedId] = useState(null);
  const abortRef = useRef(null);
  const endOfChatRef = useRef(null);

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
    return () => stopSpeaking();
  }, []);

  useEffect(() => {
    api
      .get(`/chat/sessions?guest_session_id=${guestSessionId}`)
      .then((r) => setSessions(r.data || []))
      .catch(() => {});
  }, [guestSessionId, sessionId]);

  useEffect(() => {
    endOfChatRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, streaming]);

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
          follow_ups: [],
        }))
      );
      setShowMobileHistory(false);
    } catch {
      // Ignore
    }
  };

  const handleNewChat = () => {
    abortRef.current?.abort();
    stopSpeaking();
    setSpeakingMsgId(null);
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
    if (!/protein.*left|left.*protein|calories.*left|how much protein/i.test(text)) {
      return null;
    }
    const todayTotals = summarizeFoodLogs(getGuestFoodLogs()).today_totals;
    const proteinTarget = goal === 'build_muscle' ? 110 : goal === 'lose_fat' ? 85 : 60;
    const calTarget = goal === 'build_muscle' ? 2400 : goal === 'lose_fat' ? 1700 : 2000;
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
    };
  };

  const sendMessage = async (textToSend) => {
    const text = (textToSend ?? input).trim();
    if (!text || streaming) return;

    setLastUserMsg(text);
    setInput('');
    trackEvent('coach_message_sent', { lang: aiLang });

    // Deterministic live progress check for "how much protein/calories do I have left?"
    const localProgressReply = answerLocalRemainingStats(text);
    if (localProgressReply) {
      setMessages((prev) => [
        ...prev,
        { id: `u-${Date.now()}`, role: 'user', content: text },
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: localProgressReply.summary,
          follow_ups: localProgressReply.follow_ups,
          citations: [],
        },
      ]);
      return;
    }

    const tempAssistantId = `stream-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', content: text },
      { id: tempAssistantId, role: 'assistant', content: '', citations: [], follow_ups: [] },
    ]);
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const token = localStorage.getItem('aahar_token');
      const response = await fetch(`${API_BASE}/chat/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          message: text,
          session_id: sessionId,
          guest_session_id: guestSessionId,
          barcode: selectedBarcode || null,
          product_id: productIdParam ? Number(productIdParam) : null,
          language: aiLang,
          jurisdiction,
          user_goal: goal || null,
          include_scan_history: Boolean(user && includeHistory),
          image_context_text: imageTextContext || null,
        }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        throw new Error(`HTTP ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';
        for (const ev of events) {
          if (!ev.startsWith('data: ')) continue;
          const parsed = JSON.parse(ev.slice(6));
          if (parsed.type === 'delta') {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId ? { ...m, content: m.content + parsed.content } : m
              )
            );
          } else if (parsed.type === 'done') {
            const p = parsed.payload;
            setSessionId(p.session_id);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId
                  ? {
                      id: p.message_id,
                      role: 'assistant',
                      content: p.answer,
                      scientific_detail: p.scientific_detail,
                      uncertainty_note: p.uncertainty_note,
                      citations: p.citations || [],
                      follow_ups: p.follow_ups || [],
                    }
                  : m
              )
            );
          }
        }
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempAssistantId
              ? {
                  ...m,
                  content: 'Ahaar could not connect right now. Check your internet or tap retry in a moment.',
                  follow_ups: ['Try asking again', 'What should I eat for dinner?'],
                }
              : m
          )
        );
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  const handleVoiceInput = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) return;
    setListeningVoice(true);
    const rec = new SpeechRec();
    rec.lang = aiLang === 'hi' ? 'hi-IN' : 'en-IN';
    rec.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript;
      if (transcript) {
        setInput(transcript);
        sendMessage(transcript);
      }
    };
    rec.onend = () => setListeningVoice(false);
    rec.onerror = () => setListeningVoice(false);
    rec.start();
  };

  const toggleSpeak = (msgId, text) => {
    if (speakingMsgId === msgId) {
      stopSpeaking();
      setSpeakingMsgId(null);
      return;
    }
    setSpeakingMsgId(msgId);
    trackEvent('voice_explanation_played', { target: 'ahaar_coach' });
    speakShort(text, aiLang, () => setSpeakingMsgId(null));
  };

  const copyResponse = (id, text) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const sendFeedback = async (msgId, rating) => {
    try {
      await api.post('/chat/feedback', { message_id: typeof msgId === 'number' ? msgId : null, rating });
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
            <div>
              <h1 className="font-display font-bold uppercase text-[32px] leading-none text-[#F3F3F5] flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#E11D2E]" aria-hidden="true" />
                <span>ASK <span className="text-[#E11D2E]">AHAAR</span></span>
              </h1>
              <p className="text-[13px] text-[#B4B6C0] mt-0.5">
                Your personal food &amp; nutrition companion
              </p>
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

      {/* Main Conversational Coach Panel */}
      <section className="lg:col-span-8 rounded-3xl bg-[#17171C] border border-[#2C2C34] p-4 sm:p-6 flex flex-col min-h-[70vh]">
        <div className="flex-1 space-y-4 overflow-y-auto pb-4 pr-1">
          {messages.length === 0 && (
            <div className="py-5 sm:py-8 text-center space-y-5 max-w-xl mx-auto">
              <button
                type="button"
                onClick={handleVoiceInput}
                className={`min-h-[56px] px-6 py-3 rounded-2xl inline-flex items-center justify-center gap-2.5 font-bold text-sm border transition ${
                  listeningVoice
                    ? 'bg-[#E11D2E] border-[#FF5A64] text-white animate-pulse'
                    : 'bg-[#2A1216] border-[#E11D2E] text-[#F3F3F5] hover:bg-[#E11D2E] hover:text-white'
                }`}
              >
                <Mic className="w-5 h-5" />
                <span>{listeningVoice ? 'Listening...' : 'बोलकर पूछें / Ask by voice'}</span>
              </button>

              <div className="space-y-1.5">
                <h2 className="font-display font-bold uppercase text-3xl sm:text-4xl text-[#F3F3F5] leading-none">
                  TALK TO <span className="text-[#E11D2E]">AHAAR</span>
                </h2>
                <p className="text-[15px] sm:text-[16px] text-[#CFD0D7] leading-relaxed">
                  Ask in plain English, Hindi, or Hinglish—whether a snack fits your day, what to eat for dinner, or what a label ingredient means.
                </p>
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
                        onClick={() => toggleSpeak(m.id, m.content)}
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
            onClick={handleVoiceInput}
            aria-label="Ask by voice"
            className={`min-w-[48px] min-h-[48px] rounded-xl border flex items-center justify-center transition ${
              listeningVoice
                ? 'bg-[#E11D2E] border-[#FF5A64] text-white'
                : 'bg-[#1F1F26] border-[#2C2C34] hover:border-[#E11D2E] text-[#FF5A64]'
            }`}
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
    </div>
  );
}
