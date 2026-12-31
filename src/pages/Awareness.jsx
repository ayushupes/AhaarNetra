import React, { useEffect, useState } from 'react';
import { BookOpen, ExternalLink, ShieldAlert } from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';

export default function Awareness() {
  const { lang, jurisdiction } = useApp();
  const [posts, setPosts] = useState([]);
  const [recalls, setRecalls] = useState([]);

  useEffect(() => {
    api.get('/awareness').then((r) => setPosts(r.data || [])).catch(() => {});
    api.get(`/recalls?jurisdiction=${jurisdiction}`).then((r) => setRecalls(r.data || [])).catch(() => {});
  }, [jurisdiction]);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="space-y-1">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#FF5A64]">
          <BookOpen className="w-4 h-4" /> Consumer Literacy &amp; Safety
        </span>
        <h1 className="font-display font-bold uppercase text-3xl sm:text-4xl text-[#F3F3F5]">
          Awareness Center &amp; Safety Alerts
        </h1>
      </div>

      {/* Recall / Safety Advisories */}
      <section className="space-y-3">
        <h2 className="text-base font-extrabold text-[#F3F3F5] flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-[#F2B33D]" /> Verified Regulatory Advisories &amp; Recalls
        </h2>
        <div className="grid sm:grid-cols-2 gap-4">
          {recalls.map((r) => (
            <div key={r.id} className="card-surface rounded-2xl p-4 space-y-2 border-l-4 border-l-[#F2B33D]">
              <div className="flex justify-between text-[11px] font-bold">
                <span className="text-[#F2B33D]">{r.authority}</span>
                <span className="text-[#CFD0D7]">Severity: {r.severity}</span>
              </div>
              <h3 className="font-bold text-sm text-[#F3F3F5]">{r.title}</h3>
              <p className="text-xs text-[#B4B6C0]">{r.reason}</p>
              <a
                href={r.source_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-bold text-[#FF5A64] hover:underline"
              >
                Official Source <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          ))}
        </div>
      </section>

      {/* Educational Articles */}
      <section className="space-y-4">
        <h2 className="text-base font-extrabold text-[#F3F3F5]">Educational Guides</h2>
        {posts.map((p) => (
          <article key={p.id} className="card-surface rounded-3xl p-6 space-y-3">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#2FBF71]">
              {p.category}
            </span>
            <h3 className="text-xl font-extrabold text-[#F3F3F5]">{lang === 'hi' ? p.title_hi : p.title}</h3>
            <p className="text-sm font-semibold text-[#CFD0D7]">
              {lang === 'hi' ? p.summary_hi : p.summary}
            </p>
            <div className="text-xs sm:text-sm whitespace-pre-wrap leading-relaxed pt-2 border-t border-[#2C2C34] text-[#B4B6C0]">
              {lang === 'hi' ? p.content_md_hi : p.content_md}
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
