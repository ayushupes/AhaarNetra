import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, Share2, X } from 'lucide-react';
import { AaharNetraLogo } from './AaharNetraLogo';
import { BandBadge } from './RiskBadge';

export function ShareCardModal({ open, onClose, product, healthScore }) {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/product/${product?.barcode || product?.id}`
      : '';

  useEffect(() => {
    if (!open || !shareUrl) return;
    QRCode.toDataURL(shareUrl, {
      width: 140,
      margin: 1,
      color: { dark: '#0B1613', light: '#F8F5ED' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [open, shareUrl]);

  if (!open || !product) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDownloadPng = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background
    ctx.fillStyle = '#0B1613';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#34D399';
    ctx.lineWidth = 6;
    ctx.strokeRect(48, 48, 984, 1254);

    ctx.fillStyle = '#D4AF77';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('AAHAR_NETRA • POWERED BY TRINETRA TANDAV', 90, 128);

    ctx.fillStyle = '#F8F5ED';
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText(String(product.name || '').slice(0, 28), 90, 240);

    ctx.fillStyle = '#34D399';
    ctx.font = 'bold 32px sans-serif';
    ctx.fillText(`${product.brand_name || 'Verified Product'} • ${product.category_name}`, 90, 300);

    const scoreText =
      healthScore?.overall_score !== null && healthScore?.overall_score !== undefined
        ? `${Math.round(healthScore.overall_score)} / 100 — ${healthScore.band}`
        : 'Insufficient Data';

    ctx.fillStyle = '#064E3B';
    ctx.fillRect(90, 360, 900, 140);
    ctx.fillStyle = '#F8F5ED';
    ctx.font = 'bold 46px sans-serif';
    ctx.fillText(`Aahar Score: ${scoreText}`, 120, 445);

    ctx.fillStyle = '#B7C7C0';
    ctx.font = '26px sans-serif';
    ctx.fillText(`Source: ${product.source_name || 'Verified Label'}`, 90, 580);
    ctx.fillText(`Data Confidence: ${healthScore?.data_confidence_label || 'medium'}`, 90, 625);
    ctx.fillText('Personal health details are never included in shared cards.', 90, 700);

    ctx.fillStyle = '#D4AF77';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText('Follow @trinetra_tandav on Instagram', 90, 1210);
    ctx.fillStyle = '#94A3B8';
    ctx.font = '22px sans-serif';
    ctx.fillText('Informational indicator only — not medical advice.', 90, 1255);

    const link = document.createElement('a');
    link.download = `aahar-netra-${product.barcode || product.id}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-card-title"
    >
      <div className="bg-[#0B1613] text-[#F8F5ED] border border-[#34D399]/30 rounded-3xl max-w-md w-full p-6 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Share2 className="w-5 h-5 text-[#34D399]" />
            <h2 id="share-card-title" className="font-bold text-lg">
              Share Analysis Card
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close share dialog"
            className="p-2 rounded-full hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Branded Preview Card (zero PHI) */}
        <div className="rounded-2xl bg-gradient-to-br from-[#064E3B]/60 via-[#0B1613] to-[#0B1613] border border-[#D4AF77]/30 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <AaharNetraLogo className="w-8 h-8" />
              <div>
                <p className="text-xs font-extrabold tracking-wider text-[#F8F5ED]">Aahar_Netra</p>
                <p className="text-[10px] text-[#D4AF77]">@trinetra_tandav</p>
              </div>
            </div>
            {qrDataUrl && (
              <img
                src={qrDataUrl}
                alt="QR code linking to product analysis"
                className="w-16 h-16 rounded-lg border border-white/20 bg-[#F8F5ED] p-1"
              />
            )}
          </div>

          <div>
            <p className="text-xs text-[#34D399] font-semibold">{product.category_name}</p>
            <h3 className="text-lg font-extrabold leading-snug">{product.name}</h3>
            <p className="text-xs text-[#B7C7C0]">{product.brand_name}</p>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-white/10">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-[#B7C7C0]">Aahar Score</p>
              <p className="text-2xl font-extrabold text-[#34D399]">
                {healthScore?.overall_score !== null && healthScore?.overall_score !== undefined
                  ? `${Math.round(healthScore.overall_score)}/100`
                  : 'N/A'}
              </p>
            </div>
            <BandBadge band={healthScore?.band || 'Insufficient data'} score={healthScore?.overall_score} />
          </div>

          <p className="text-[10px] text-[#B7C7C0]">
            The Third Eye for What You Consume • Informational only • No personal health data shared.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleDownloadPng}
            className="flex-1 inline-flex items-center justify-center gap-2 bg-[#34D399] hover:bg-emerald-400 text-[#0B1613] font-bold text-sm py-2.5 px-4 rounded-xl transition"
          >
            <Download className="w-4 h-4" />
            Save Story Card
          </button>
          <button
            onClick={handleCopy}
            className="inline-flex items-center justify-center gap-2 bg-white/10 hover:bg-white/15 text-[#F8F5ED] font-semibold text-sm py-2.5 px-4 rounded-xl transition"
          >
            {copied ? <Check className="w-4 h-4 text-[#34D399]" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Copied' : 'Copy Link'}
          </button>
        </div>
      </div>
    </div>
  );
}
