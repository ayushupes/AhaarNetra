import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Copy,
  ExternalLink,
  ImagePlus,
  Mic,
  PlusCircle,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  Volume2,
} from 'lucide-react';
import { API_BASE, api } from '../services/api';
import { useApp } from '../context/AppContext';

const SUGGESTED_QUESTIONS = [
  'What is INS 621?',
  'What is the difference between palm oil and sunflower oil?',
  'Is this product suitable for daily consumption?',
  'Suggest a better alternative with less sugar.',
  'INS 211 क्या है और क्या यह सुरक्षित है?',
];

export default function NetraAI() {
  const [searchParams] = useSearchParams();
  const { user, jurisdiction } = useApp();

  const barcodeParam = searchParams.get('barcode') || '';
  const productIdParam = searchParams.get('product_id') || '';

  const [aiLang, setAiLang] = useState('en');
  const [includeHistory, setIncludeHistory] = useState(false);
  const [sessionId, setSessionId] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [imageTextContext, setImageTextContext] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [lastUserMsg, setLastUserMsg] = useState('');
  const abortRef = useRef(null);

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
  }, [guestSessionId]);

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
        }))
      );
    } catch {
      // Ignore
    }
  };

  const handleNewChat = () => {
    setSessionId(null);
    setMessages([]);
    setImageTextContext('');
  };

  const handleLabelImageAttach = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { createWorker } = await import('tesseract.js');
      const worker = await createWorker('eng');
      const { data } = await worker.recognize(file);
      await worker.terminate();
      if (data?.text) {
        setImageTextContext(data.text.slice(0, 2500));
        setInput((prev) => prev || 'Explain this ingredient label.');
      }
    } catch {
      setImageTextContext('');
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
      { id: tempAssistantId, role: 'assistant', content: '', citations: [], agents_used: [] },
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
          barcode: barcodeParam || null,
          product_id: productIdParam ? Number(productIdParam) : null,
          language: aiLang,
          jurisdiction,
          include_scan_history: Boolean(user && includeHistory),
          image_context_text: imageTextContext || null,
        }),
        signal: controller.signal,
      });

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
              ? { ...m, content: 'Unable to reach Netra AI right now. Please try again.' }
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

  const sendFeedback = async (msgId, rating) => {
    try {
      await api.post('/chat/feedback', { message_id: typeof msgId === 'number' ? msgId : null, rating });
    } catch {
      // Ignore
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 grid lg:grid-cols-12 gap-5">
      {/* Sidebar: Sessions & Context */}
      <aside className="lg:col-span-3 space-y-4">
        <div className="card-surface rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h1 className="font-extrabold text-base flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#E88B2E]" /> Netra AI
            </h1>
            <button
              onClick={handleNewChat}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#064E3B] dark:text-[#34D399]"
            >
              <PlusCircle className="w-3.5 h-3.5" /> New
            </button>
          </div>

          <div className="space-y-2 text-xs">
            <label className="block font-bold" htmlFor="ai-lang-select">Response Language</label>
            <select
              id="ai-lang-select"
              value={aiLang}
              onChange={(e) => setAiLang(e.target.value)}
              className="w-full px-3 py-2 rounded-xl card-surface"
            >
              <option value="en" className="text-black bg-white">English</option>
              <option value="hi" className="text-black bg-white">Hindi (हिन्दी)</option>
              <option value="hinglish" className="text-black bg-white">Hinglish</option>
            </select>

            {user && (
              <label className="flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={includeHistory}
                  onChange={(e) => setIncludeHistory(e.target.checked)}
                />
                <span>Include recent scan history context</span>
              </label>
            )}
          </div>

          {barcodeParam && (
            <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs">
              <p className="font-bold">Attached Product Context</p>
              <p className="font-mono">{barcodeParam}</p>
            </div>
          )}
        </div>

        <div className="card-surface rounded-2xl p-4 space-y-2 hidden lg:block">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#3F4E48] dark:text-[#B7C7C0]">
            Recent Conversations
          </p>
          {sessions.length === 0 ? (
            <p className="text-xs text-[#3F4E48] dark:text-[#B7C7C0]">No previous chats</p>
          ) : (
            <ul className="space-y-1 text-xs">
              {sessions.map((s) => (
                <li key={s.id}>
                  <button
                    onClick={() => loadSession(s.id)}
                    className={`w-full text-left px-2.5 py-2 rounded-xl truncate ${
                      sessionId === s.id
                        ? 'bg-[#064E3B] text-white dark:bg-[#34D399] dark:text-[#0B1613] font-bold'
                        : 'hover:bg-black/5 dark:hover:bg-white/5'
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

      {/* Main Chat Panel */}
      <section className="lg:col-span-9 card-surface rounded-3xl p-4 sm:p-6 flex flex-col min-h-[68vh]">
        <div className="flex-1 space-y-4 overflow-y-auto pb-4">
          {messages.length === 0 && (
            <div className="py-8 text-center space-y-5 max-w-xl mx-auto">
              <div className="w-12 h-12 rounded-2xl bg-[#064E3B]/10 dark:bg-[#34D399]/15 text-[#064E3B] dark:text-[#34D399] flex items-center justify-center mx-auto">
                <Sparkles className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h2 className="text-xl font-extrabold">Ask Netra AI Anything About Labels & Safety</h2>
                <p className="text-xs sm:text-sm text-[#3F4E48] dark:text-[#B7C7C0]">
                  Grounded in FSSAI, WHO/JECFA, EFSA, FDA, and PubChem references. Supports English,
                  Hindi, and Hinglish.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                {SUGGESTED_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    onClick={() => sendMessage(q)}
                    className="text-xs px-3.5 py-2 rounded-full card-surface hover:border-[#064E3B] dark:hover:border-[#34D399] transition"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-2xl rounded-2xl p-4 text-sm space-y-2.5 ${
                  m.role === 'user'
                    ? 'bg-[#064E3B] text-[#F8F5ED] dark:bg-[#34D399] dark:text-[#0B1613] font-medium'
                    : 'bg-black/[0.04] dark:bg-white/[0.06] border border-black/5 dark:border-white/10'
                }`}
              >
                <div className="whitespace-pre-wrap leading-relaxed">{m.content || '...'}</div>

                {m.role === 'assistant' && m.scientific_detail && (
                  <details className="text-xs pt-1 border-t border-black/10 dark:border-white/10">
                    <summary className="cursor-pointer font-bold text-[#064E3B] dark:text-[#34D399]">
                      Expand Scientific Details & Orchestrator Trace
                    </summary>
                    <p className="mt-2 whitespace-pre-wrap text-[#3F4E48] dark:text-[#B7C7C0]">
                      {m.scientific_detail}
                    </p>
                    {m.uncertainty_note && (
                      <p className="mt-1 italic text-[#B88B4A] dark:text-[#D4AF77]">
                        Uncertainty Note: {m.uncertainty_note}
                      </p>
                    )}
                    {m.agents_used?.length > 0 && (
                      <p className="mt-1 text-[11px] opacity-80">
                        Agents: {m.agents_used.join(' → ')} ({m.provider_used})
                      </p>
                    )}
                  </details>
                )}

                {m.role === 'assistant' && m.citations?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {m.citations.map((c, idx) => (
                      <a
                        key={idx}
                        href={c.url || '#'}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-full card-surface hover:underline"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>{c.authority}: {c.title.slice(0, 32)}</span>
                      </a>
                    ))}
                  </div>
                )}

                {m.role === 'assistant' && m.content && (
                  <div className="flex items-center gap-2 pt-1 text-[#3F4E48] dark:text-[#B7C7C0]">
                    <button
                      onClick={() => navigator.clipboard?.writeText(m.content)}
                      aria-label="Copy response"
                      className="p-1 hover:text-[#064E3B] dark:hover:text-[#34D399]"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => speakText(m.content)}
                      aria-label="Read aloud"
                      className="p-1 hover:text-[#064E3B] dark:hover:text-[#34D399]"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => sendFeedback(m.id, 'up')}
                      aria-label="Helpful response"
                      className="p-1 hover:text-emerald-500"
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => sendFeedback(m.id, 'down')}
                      aria-label="Needs improvement"
                      className="p-1 hover:text-red-500"
                    >
                      <ThumbsDown className="w-3.5 h-3.5" />
                    </button>
                    {lastUserMsg && !streaming && (
                      <button
                        onClick={() => sendMessage(lastUserMsg)}
                        aria-label="Retry question"
                        className="p-1 hover:text-[#064E3B] dark:hover:text-[#34D399]"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {imageTextContext && (
          <div className="mb-2 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-xs flex justify-between items-center">
            <span className="truncate">Attached OCR label text ({imageTextContext.length} chars)</span>
            <button onClick={() => setImageTextContext('')} className="font-bold underline ml-2">
              Clear
            </button>
          </div>
        )}

        {/* Chat Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="flex items-center gap-2 pt-3 border-t border-black/10 dark:border-white/10"
        >
          <label
            title="Attach label photo"
            className="p-2.5 rounded-xl card-surface cursor-pointer hover:opacity-80"
          >
            <ImagePlus className="w-4 h-4" />
            <input type="file" accept="image/*" onChange={handleLabelImageAttach} className="hidden" />
          </label>

          <button
            type="button"
            onClick={handleVoiceInput}
            aria-label="Voice input"
            className="p-2.5 rounded-xl card-surface hover:opacity-80"
          >
            <Mic className="w-4 h-4" />
          </button>

          <input
            type="text"
            aria-label="Ask Netra AI"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask in English, Hindi, or Hinglish..."
            className="flex-1 px-4 py-2.5 rounded-xl card-surface text-sm"
          />

          {streaming ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              aria-label="Stop generation"
              className="p-2.5 rounded-xl bg-red-600 text-white"
            >
              <Square className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="submit"
              aria-label="Send message"
              className="px-4 py-2.5 rounded-xl bg-[#064E3B] dark:bg-[#34D399] text-[#F8F5ED] dark:text-[#0B1613] font-bold text-sm inline-flex items-center gap-1.5"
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
