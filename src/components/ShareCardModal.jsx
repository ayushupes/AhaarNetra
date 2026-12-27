import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, MessageCircle, Share2, X } from 'lucide-react';
import { AaharNetraLogo } from './AaharNetraLogo';
import { trackEvent } from '../utils/analytics';

export function ShareCardModal({
  open,
  onClose,
  product,
  healthScore,
  servingSummary = '',
  fitLabel = '',
  insights = [],
}) {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/product/${product?.barcode || product?.id}`
      : '';

  const simpleResult =
    fitLabel ||
    (healthScore?.overall_score >= 70
      ? 'Good fit'
      : healthScore?.overall_score >= 45
        ? 'Okay occasionally'
        : 'Consider an alternative');

  const keyInsights =
    insights.length > 0
      ? insights.slice(0, 3)
      : [
          `Category: ${product?.category_name || 'Food'}`,
          `Source: ${product?.source_name || 'Verified Label'}`,
        ];

  useEffect(() => {
    if (!open || !shareUrl) return;
    QRCode.toDataURL(shareUrl, {
      width: 140,
      margin: 1,
      color: { dark: '#0D0D10', light: '#F3F3F5' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [open, shareUrl]);

  if (!open || !product) return null;

  const shareMessage = `${product.name}${servingSummary ? ` (${servingSummary})` : ''} — ${simpleResult} on AaharNetra. See ingredients & nutrition: ${shareUrl}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      trackEvent('result_shared', { channel: 'copy_link' });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${product.name} — AaharNetra`,
          text: shareMessage,
          url: shareUrl,
        });
        trackEvent('result_shared', { channel: 'native_share' });
        return;
      } catch {
        // User dismissed or unsupported
      }
    }
    handleCopy();
  };

  const handleWhatsAppShare = () => {
    trackEvent('result_shared', { channel: 'whatsapp' });
    const waUrl = `https://wa.me/?text=${encodeURIComponent(shareMessage)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  const handleDownloadPng = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#0D0D10';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#E11D2E';
    ctx.lineWidth = 6;
    ctx.strokeRect(48, 48, 984, 1254);

    ctx.fillStyle = '#C9CCD3';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('AAHAR NETRA · POWERED BY TRINETRA_TANDAV', 90, 128);

    ctx.fillStyle = '#F3F3F5';
    ctx.font = 'bold 52px sans-serif';
    ctx.fillText(String(product.name || '').slice(0, 30), 90, 235);

    ctx.fillStyle = '#FF5A64';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(
      `${product.brand_name || 'Verified'} • ${servingSummary || product.category_name}`,
      90,
      295
    );

    ctx.fillStyle = '#17171C';
    ctx.fillRect(90, 355, 900, 130);
    ctx.strokeStyle = '#2C2C34';
    ctx.strokeRect(90, 355, 900, 130);
    ctx.fillStyle = '#F3F3F5';
    ctx.font = 'bold 44px sans-serif';
    ctx.fillText(`Result: ${simpleResult}`, 120, 435);

    ctx.fillStyle = '#CFD0D7';
    ctx.font = '28px sans-serif';
    keyInsights.forEach((line, idx) => {
      ctx.fillText(`• ${String(line).slice(0, 56)}`, 90, 570 + idx * 52);
    });

    ctx.fillStyle = '#8E909B';
    ctx.font = '24px sans-serif';
    ctx.fillText('No personal health details are included in this card.', 90, 820);

    ctx.fillStyle = '#FF5A64';
    ctx.font = 'bold 32px sans-serif';
    ctx.fillText('Try AaharNetra · Follow @trinetra_tandav', 90, 1205);
    ctx.fillStyle = '#8E909B';
    ctx.font = '22px sans-serif';
    ctx.fillText('Informational food companion — not medical advice.', 90, 1250);

    const link = document.createElement('a');
    link.download = `aahar-netra-${product.barcode || product.id}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    trackEvent('result_shared', { channel: 'download_png' });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-card-title"
    >
      <div className="bg-[#17171C] text-[#F3F3F5] border border-[#2C2C34] rounded-3xl max-w-md w-full p-5 sm:p-6 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Share2 className="w-5 h-5 text-[#FF5A64]" aria-hidden="true" />
            <h2 id="share-card-title" className="font-bold text-lg">
              Share Food Check
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close share dialog"
            className="min-w-[44px] min-h-[44px] rounded-full hover:bg-[#1F1F26] flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Clean Public Card (Zero PHI) */}
        <div className="rounded-2xl bg-[#0D0D10] border border-[#2C2C34] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <AaharNetraLogo className="w-9 h-9" />
              <div>
                <p className="text-xs font-extrabold tracking-wider text-[#F3F3F5]">AAHAR NETRA</p>
                <p className="text-[11px] text-[#B4B6C0]">× Trinetra_Tandav</p>
              </div>
            </div>
            {qrDataUrl && (
              <img
                src={qrDataUrl}
                alt="QR code linking to product analysis"
                className="w-14 h-14 rounded-lg bg-[#F3F3F5] p-1"
              />
            )}
          </div>

          <div className="space-y-1">
            <h3 className="text-lg font-extrabold leading-snug">{product.name}</h3>
            <p className="text-xs text-[#B4B6C0]">
              {servingSummary || product.serving_size_label || product.category_name}
            </p>
          </div>

          <div className="p-3 rounded-xl bg-[#17171C] border border-[#2C2C34] space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#FF5A64]">
              {simpleResult}
            </p>
            <ul className="space-y-1 text-xs text-[#CFD0D7]">
              {keyInsights.map((ins, i) => (
                <li key={i}>• {ins}</li>
              ))}
            </ul>
          </div>

          <p className="text-[11px] text-[#8E909B]">
            Try AaharNetra before buying · No personal data shared
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleWhatsAppShare}
            className="min-h-[48px] inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-[#2FBF71] text-[#0D0D10] text-xs font-extrabold"
          >
            <MessageCircle className="w-4 h-4" />
            WhatsApp
          </button>
          <button
            type="button"
            onClick={handleNativeShare}
            className="min-h-[48px] inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-[#E11D2E] text-white text-xs font-extrabold"
          >
            <Share2 className="w-4 h-4" />
            Share
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[48px] inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#1F1F26] border border-[#2C2C34] text-xs font-bold"
          >
            {copied ? <Check className="w-4 h-4 text-[#2FBF71]" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Link Copied' : 'Copy link'}
          </button>
          <button
            type="button"
            onClick={handleDownloadPng}
            className="min-h-[48px] inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#1F1F26] border border-[#2C2C34] text-xs font-bold"
          >
            <Download className="w-4 h-4" />
            Save Image
          </button>
        </div>
      </div>
    </div>
  );
}
