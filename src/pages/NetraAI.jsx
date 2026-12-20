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
  X,
} from 'lucide-react';
import { API_BASE, api } from '../services/api';
import { useApp } from '../context/AppContext';

const STARTER_PROMPTS = [
  { label: 'Best high-protein picks for muscle gain', tag: 'Gym & Protein' },
  { label: 'What should I check on a "protein" food label?', tag: 'Label Check' },
  { label: 'Compare palm oil vs sunflower oil calmly', tag: 'Nutrition' },
  { label: 'What is INS 621 (MSG) and is it safe?', tag: 'Ingredient' },
  { label: 'Is this food okay if my goal is fat loss?', tag: 'Fat Loss' },
  { label: 'INS 211 क्या है और क्या यह सुरक्षित है?', tag: 'हिन्दी' },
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
          agents_used: m.agents_used || [],
          provider_used: m.provider_used,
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
        setInput((prev) => prev || 'Explain this ingredient label in simple words.');
      }
    } catch {
      setImageTextContext('');
    } finally {
      setOcrLoading(false);
    }
  };

  const sendMessage = async (textToSend) => {
    const text = (textToSend ?? input).trim();
    if (!text || streaming) return;

    setLastUserMsg(text);
    setInput('');
    const tempAssistantId = `stream-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', content: text },
      { id: tempAssistantId, role: 'assistant', content: '', citations: [], agents_used: [], follow_ups: [] },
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
                      agents_used: p.agents_used || [],
                      provider_used: p.provider_used,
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
                  content: 'Netra AI could not connect right now. If this is the first message after a break, the free server may be waking up (~30s)—tap retry or send again.',
                  follow_ups: ['Try asking again', 'What is INS 621?'],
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
    const rec = new SpeechRec();
    rec.lang = aiLang === 'hi' ? 'hi-IN' : 'en-IN';
    rec.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript;
      if (transcript) setInput(transcript);
    };
    rec.start();
  };

  const speakText = (text) => {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text.replace(/\*\*/g, ''));
    utter.lang = aiLang === 'hi' ? 'hi-IN' : 'en-IN';
    window.speechSynthesis.speak(utter);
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
      {/* Sidebar: Context, Goal, Product Switcher, Sessions */}
      <aside className="lg:col-span-4 space-y-4">
        <div className="rounded-3xl bg-[#17171C] border border-[#2C2C34] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h1 className="font-display font-bold uppercase text-[30px] leading-none text-[#F3F3F5] flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#E11D2E]" aria-hidden="true" />
                <span>
                  NETRA <span className="text-[#E11D2E]">AI</span>
                </span>
              </h1>
              <p className="text-[13px] text-[#B4B6C0] mt-0.5">
                Food, Ingredient & Fitness Assistant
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
                <PlusCircle className="w-4 h-4" /> New Chat
              </button>
            </div>
          </div>

          {/* Language Pills */}
          <div className="space-y-1.5">
            <span className="block text-[13px] font-bold uppercase tracking-wider text-[#B4B6C0]">
              Chat Language
            </span>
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
          </div>

          {/* Quick Product Attachment */}
          <div className="space-y-1.5">
            <label
              htmlFor="netra-product-ctx"
              className="flex items-center justify-between text-[13px] font-bold uppercase tracking-wider text-[#B4B6C0]"
            >
              <span>Attach Food Context</span>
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
                <option value="">General food & fitness chat</option>
                {QUICK_PRODUCTS.map((p) => (
                  <option key={p.barcode} value={p.barcode}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[13px] text-[#CFD0D7]">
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
            Recent Conversations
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

      {/* Main Conversational Chat Panel */}
      <section className="lg:col-span-8 rounded-3xl bg-[#17171C] border border-[#2C2C34] p-4 sm:p-6 flex flex-col min-h-[70vh]">
        <div className="flex-1 space-y-4 overflow-y-auto pb-4 pr-1">
          {messages.length === 0 && (
            <div className="py-6 sm:py-10 text-center space-y-5 max-w-xl mx-auto">
              <div className="w-14 h-14 rounded-2xl bg-[#2A1216] border border-[#E11D2E]/50 text-[#FF5A64] flex items-center justify-center mx-auto">
                <Sparkles className="w-7 h-7" aria-hidden="true" />
              </div>
              <div className="space-y-2">
                <h2 className="font-display font-bold uppercase text-3xl sm:text-4xl text-[#F3F3F5] leading-none">
                  TALK TO <span className="text-[#E11D2E]">NETRA AI</span>
                </h2>
                <p className="text-[16px] text-[#CFD0D7] leading-relaxed">
                  Chat naturally in English, Hindi, or Hinglish—just like talking to a nutrition and
                  fitness coach backed by FSSAI, WHO/JECFA, EFSA & ICMR-NIN facts.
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
                        Scientific Notes & Agents Used
                      </summary>
                      <p className="mt-2 whitespace-pre-wrap text-[#CFD0D7]">
                        {m.scientific_detail}
                      </p>
                      {m.uncertainty_note && (
                        <p className="mt-1.5 italic text-[#F2B33D]">
                          Note: {m.uncertainty_note}
                        </p>
                      )}
                      {m.agents_used?.length > 0 && (
                        <p className="mt-1.5 text-[12px] text-[#8E909B]">
                          Agents: {m.agents_used.join(' → ')} ({m.provider_used})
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
                    <div className="flex items-center gap-1.5 pt-1 text-[#B4B6C0]">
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
                        onClick={() => speakText(m.content)}
                        aria-label="Read aloud"
                        className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-[#17171C] flex items-center justify-center hover:text-[#F3F3F5]"
                      >
                        <Volume2 className="w-4 h-4" />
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

                {/* Clickable Follow-Up Suggestions */}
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
            <span className="truncate">Attached label OCR text ({imageTextContext.length} chars)</span>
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
            title="Attach label photo for OCR"
            aria-label="Attach label photo"
            className="min-w-[48px] min-h-[48px] rounded-xl bg-[#1F1F26] border border-[#2C2C34] hover:border-[#E11D2E] cursor-pointer flex items-center justify-center text-[#CFD0D7]"
          >
            <ImagePlus className={`w-5 h-5 ${ocrLoading ? 'animate-pulse text-[#FF5A64]' : ''}`} />
            <input type="file" accept="image/*" onChange={handleLabelImageAttach} className="hidden" />
          </label>

          <button
            type="button"
            onClick={handleVoiceInput}
            aria-label="Voice input"
            className="min-w-[48px] min-h-[48px] rounded-xl bg-[#1F1F26] border border-[#2C2C34] hover:border-[#E11D2E] flex items-center justify-center text-[#CFD0D7]"
          >
            <Mic className="w-5 h-5" />
          </button>

          <input
            type="text"
            aria-label="Ask Netra AI"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask anything about food, labels, fitness..."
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
              <span className="hidden sm:inline">Send</span>
            </button>
          )}
        </form>
      </section>
    </div>
  );
}
