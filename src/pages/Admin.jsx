import React, { useEffect, useState } from 'react';
import { Check, ShieldAlert, X } from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';

export default function Admin() {
  const { user } = useApp();
  const [overview, setOverview] = useState(null);
  const [reports, setReports] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [rules, setRules] = useState([]);
  const [feedback, setFeedback] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [tab, setTab] = useState('overview');
  const [error, setError] = useState('');

  const loadAdmin = () => {
    api
      .get('/admin/overview')
      .then((r) => setOverview(r.data))
      .catch((err) => setError(err.response?.data?.detail || 'Admin access required.'));
    api.get('/admin/reports').then((r) => setReports(r.data || [])).catch(() => {});
    api.get('/admin/reviews').then((r) => setReviews(r.data || [])).catch(() => {});
    api.get('/admin/scoring-rules').then((r) => setRules(r.data || [])).catch(() => {});
    api.get('/admin/ai-feedback').then((r) => setFeedback(r.data || [])).catch(() => {});
    if (user?.role === 'admin') {
      api.get('/admin/audit-logs').then((r) => setAuditLogs(r.data || [])).catch(() => {});
    }
  };

  useEffect(() => {
    if (user && (user.role === 'admin' || user.role === 'moderator')) {
      loadAdmin();
    }
  }, [user]);

  if (!user || (user.role !== 'admin' && user.role !== 'moderator')) {
    return (
      <div className="max-w-lg mx-auto px-4 py-14 text-center">
        <div className="card-surface rounded-3xl p-8 space-y-3">
          <ShieldAlert className="w-10 h-10 text-red-500 mx-auto" />
          <h1 className="text-xl font-extrabold">Admin Authorization Required</h1>
          <p className="text-xs text-[#3F4E48] dark:text-[#B7C7C0]">
            {error || 'You must sign in with an administrator or moderator account to access this console.'}
          </p>
        </div>
      </div>
    );
  }

  const moderateReport = async (id, status) => {
    await api.patch(`/admin/reports/${id}`, { status });
    loadAdmin();
  };

  const moderateReview = async (id, status) => {
    await api.patch(`/admin/reviews/${id}`, { status });
    loadAdmin();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <span className="text-xs font-bold uppercase tracking-widest text-[#B88B4A] dark:text-[#D4AF77]">
          Role-Protected Console ({user.role})
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold">Admin Governance & Telemetry</h1>
      </div>

      {overview && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 text-xs">
          {Object.entries(overview.counts).map(([k, v]) => (
            <div key={k} className="card-surface rounded-2xl p-4">
              <p className="text-[#3F4E48] dark:text-[#B7C7C0] capitalize">{k.replace(/_/g, ' ')}</p>
              <p className="text-2xl font-extrabold mt-1">{v}</p>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-black/10 dark:border-white/10 pb-2">
        {[
          ['overview', 'AI Telemetry & Rules'],
          ['reports', `Corrections (${reports.length})`],
          ['reviews', `Reviews (${reviews.length})`],
          ['feedback', `AI Feedback (${feedback.length})`],
          ['audit', `Audit Logs (${auditLogs.length})`],
        ].map(([k, lbl]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`px-4 py-1.5 rounded-full text-xs font-bold ${
              tab === k ? 'bg-[#064E3B] text-white dark:bg-[#34D399] dark:text-[#0B1613]' : 'card-surface'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid md:grid-cols-2 gap-5 text-xs">
          <div className="card-surface rounded-2xl p-5 space-y-2">
            <h2 className="font-extrabold text-sm">AI Telemetry</h2>
            <p>Total Tokens Logged: <strong>{overview?.ai_telemetry?.total_tokens ?? 0}</strong></p>
            <p>Avg Response Latency: <strong>{overview?.ai_telemetry?.avg_latency_ms ?? 0} ms</strong></p>
          </div>
          <div className="card-surface rounded-2xl p-5 space-y-2">
            <h2 className="font-extrabold text-sm">Active Scoring Rules</h2>
            {rules.map((r) => (
              <div key={r.id} className="p-2.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.04]">
                <p className="font-bold">{r.version} ({r.is_active ? 'Active' : 'Archived'})</p>
                <p className="text-[#3F4E48] dark:text-[#B7C7C0]">{r.description}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'reports' && (
        <div className="space-y-2.5 text-xs">
          {reports.map((rep) => (
            <div key={rep.id} className="card-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-bold">
                  #{rep.id} • {rep.report_type} • Barcode: {rep.barcode || 'N/A'} ({rep.status})
                </p>
                <p className="text-[#3F4E48] dark:text-[#B7C7C0]">{JSON.stringify(rep.payload)}</p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => moderateReport(rep.id, 'approved')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold"
                >
                  <Check className="w-3.5 h-3.5" /> Approve
                </button>
                <button
                  onClick={() => moderateReport(rep.id, 'rejected')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600 text-white font-bold"
                >
                  <X className="w-3.5 h-3.5" /> Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'reviews' && (
        <div className="space-y-2.5 text-xs">
          {reviews.map((rev) => (
            <div key={rev.id} className="card-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-bold">Product #{rev.product_id} • {rev.rating}/5 ({rev.moderation_status})</p>
                <p>{rev.comment}</p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => moderateReview(rev.id, 'approved')}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold"
                >
                  Approve
                </button>
                <button
                  onClick={() => moderateReview(rev.id, 'rejected')}
                  className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-bold"
                >
                  Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'feedback' && (
        <div className="space-y-2 text-xs">
          {feedback.map((f) => (
            <div key={f.id} className="card-surface rounded-2xl p-3">
              <strong>{f.rating.toUpperCase()}</strong> • {f.category} — {f.comment || 'No comment'}
            </div>
          ))}
        </div>
      )}

      {tab === 'audit' && (
        <div className="space-y-2 text-xs">
          {auditLogs.map((a) => (
            <div key={a.id} className="card-surface rounded-2xl p-3 flex justify-between gap-2">
              <span><strong>{a.action}</strong> ({a.resource_type} #{a.resource_id})</span>
              <span className="text-[#3F4E48] dark:text-[#B7C7C0]">{a.created_at}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
