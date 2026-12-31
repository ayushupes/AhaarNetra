import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, History as HistoryIcon } from 'lucide-react';
import { api, getGuestScanHistory } from '../services/api';
import { useApp } from '../context/AppContext';
import { formatDateLocale } from '../translations/translations';

export default function History() {
  const { user, lang } = useApp();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) {
      api
        .get('/history')
        .then((r) => setItems(r.data || []))
        .catch(() => setItems(getGuestScanHistory()))
        .finally(() => setLoading(false));
    } else {
      setItems(getGuestScanHistory());
      setLoading(false);
    }
  }, [user]);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#FF5A64]">
          <HistoryIcon className="w-4 h-4" /> Scan Log
        </span>
        <h1 className="font-display font-bold uppercase text-3xl sm:text-4xl text-[#F3F3F5] mt-1">
          Scan History
        </h1>
        <p className="text-xs text-[#B4B6C0]">
          {user
            ? 'Synced securely to your account.'
            : 'Saved on this device. Sign in to sync across devices.'}
        </p>
      </div>

      {loading ? (
        <p className="text-sm text-[#B4B6C0]">Loading history...</p>
      ) : items.length === 0 ? (
        <div className="card-surface rounded-2xl p-6 text-center space-y-3">
          <p className="text-sm text-[#B4B6C0]">No scans recorded yet.</p>
          <Link
            to="/scan"
            className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#E11D2E] hover:bg-[#c81828] text-white text-xs font-bold"
          >
            Scan Your First Product
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item, idx) => {
            const p = item.product || item;
            return (
              <Link
                key={idx}
                to={p.barcode ? `/product/${p.barcode}` : `/product/id/${p.id}`}
                className="card-surface rounded-2xl p-4 flex items-center justify-between gap-4 hover:border-[#E11D2E] transition"
              >
                <div>
                  <p className="font-bold text-sm text-[#F3F3F5]">{p.name}</p>
                  <p className="text-xs text-[#B4B6C0]">
                    {p.brand_name && p.brand_name !== 'Unknown Brand' ? p.brand_name : 'Verified Product'}
                    {p.category_name ? ` • ${p.category_name}` : ''} •{' '}
                    {formatDateLocale(item.scanned_at, lang)}
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 shrink-0 text-[#FF5A64]" />
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
