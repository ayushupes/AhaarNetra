import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import {
  AlertCircle,
  Camera,
  FileText,
  Flashlight,
  Keyboard,
  RefreshCw,
  Search,
  SwitchCamera,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function Scan() {
  const navigate = useNavigate();
  const { t, reducedMotion } = useApp();
  const [activeTab, setActiveTab] = useState('camera'); // 'camera' | 'manual'
  const [manualBarcode, setManualBarcode] = useState('');
  const [cameraError, setCameraError] = useState(null);
  const [statusText, setStatusText] = useState(t('scanInstruction'));
  const [cameras, setCameras] = useState([]);
  const [cameraIdx, setCameraIdx] = useState(0);
  const [torchOn, setTorchOn] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const scannerRef = useRef(null);

  const stopCamera = useCallback(async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        scannerRef.current.clear();
      } catch {
        // Ignore cleanup noise
      } finally {
        scannerRef.current = null;
        setTorchOn(false);
        setTorchSupported(false);
      }
    }
  }, []);

  const startCamera = useCallback(
    async (selectedIdx = cameraIdx) => {
      setCameraError(null);
      setStatusText('Initializing camera...');
      await stopCamera();

      const element = document.getElementById('qr-reader');
      if (!element) return;

      try {
        const available = await Html5Qrcode.getCameras().catch(() => []);
        if (available.length) {
          setCameras(available);
        }

        const html5QrCode = new Html5Qrcode('qr-reader');
        scannerRef.current = html5QrCode;

        const formatsToSupport = [
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.QR_CODE,
        ];

        const config = {
          fps: 15,
          qrbox: { width: 280, height: 140 },
          formatsToSupport,
          experimentalFeatures: { useBarCodeDetectorIfSupported: true },
        };

        const cameraConstraint =
          available.length > 0 && available[selectedIdx]
            ? { deviceId: { exact: available[selectedIdx].id } }
            : { facingMode: 'environment' };

        await html5QrCode.start(
          cameraConstraint,
          config,
          (decodedText) => {
            setStatusText('Barcode detected. Loading analysis...');
            if (navigator.vibrate) navigator.vibrate(60);
            stopCamera();
            navigate(`/product/${encodeURIComponent(decodedText)}?method=camera`);
          },
          () => {}
        );

        try {
          const caps = html5QrCode.getRunningTrackCameraCapabilities?.();
          if (caps?.torchFeature?.()?.isSupported?.()) {
            setTorchSupported(true);
          }
        } catch {
          setTorchSupported(false);
        }
        setStatusText(t('scanInstruction'));
      } catch (err) {
        const msg = String(err || '');
        if (msg.includes('NotAllowed') || msg.includes('Permission')) {
          setCameraError(
            'Camera permission was denied. Enable camera access in your browser address bar, or use image upload / manual entry below.'
          );
        } else if (msg.includes('NotFound')) {
          setCameraError('No camera hardware detected on this device. Upload a photo or enter the barcode manually.');
        } else {
          setCameraError('Unable to access camera right now. Try retrying or upload a barcode photo.');
        }
      }
    },
    [cameraIdx, navigate, stopCamera, t]
  );

  useEffect(() => {
    if (activeTab === 'camera') {
      const timer = setTimeout(() => {
        startCamera(cameraIdx);
      }, 250);
      return () => {
        clearTimeout(timer);
        stopCamera();
      };
    }
    stopCamera();
    return undefined;
  }, [activeTab, cameraIdx, startCamera, stopCamera]);

  const toggleTorch = async () => {
    try {
      const next = !torchOn;
      await scannerRef.current?.applyVideoConstraints?.({
        advanced: [{ torch: next }],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const handleSwitchCamera = () => {
    if (cameras.length < 2) return;
    setCameraIdx((prev) => (prev + 1) % cameras.length);
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setStatusText('Reading barcode from uploaded image...');
    try {
      const html5QrCode = new Html5Qrcode('file-scanner-temp');
      const decodedText = await html5QrCode.scanFile(file, true);
      html5QrCode.clear();
      navigate(`/product/${encodeURIComponent(decodedText)}?method=upload`);
    } catch {
      setUploadError(
        'Could not detect a crisp barcode in that image. Try brighter lighting, enter digits manually, or use the AI Label Scanner.'
      );
      setStatusText(t('scanInstruction'));
    }
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    const cleaned = manualBarcode.trim();
    if (!cleaned) return;
    stopCamera();
    if (/^[A-Za-z0-9-]{4,32}$/.test(cleaned) && /\d/.test(cleaned)) {
      navigate(`/product/${encodeURIComponent(cleaned)}?method=manual`);
    } else {
      navigate(`/dashboard?q=${encodeURIComponent(cleaned)}`);
    }
  };

  return (
    <div className="min-h-[calc(100vh-8rem)] flex flex-col items-center justify-center px-4 py-6">
      <div id="file-scanner-temp" className="hidden" />

      <div className="w-full max-w-lg rounded-3xl bg-[#0B1613] text-[#F8F5ED] border border-[#34D399]/25 p-5 sm:p-7 shadow-2xl space-y-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#D4AF77]">
              Aahar_Netra Live Scanner
            </p>
            <h1 className="text-xl font-extrabold">Scan Barcode or Search</h1>
          </div>
          <Link
            to="/scan-label"
            className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30 hover:bg-[#34D399]/25 transition"
          >
            <FileText className="w-3.5 h-3.5" />
            Label OCR
          </Link>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 bg-white/5 p-1 rounded-2xl border border-white/10" role="tablist">
          <button
            role="tab"
            aria-selected={activeTab === 'camera'}
            onClick={() => setActiveTab('camera')}
            className={`inline-flex items-center justify-center gap-2 py-2.5 text-xs font-bold rounded-xl transition ${
              activeTab === 'camera'
                ? 'bg-[#34D399] text-[#0B1613]'
                : 'text-[#B7C7C0] hover:text-white'
            }`}
          >
            <Camera className="w-4 h-4" />
            Live Camera
          </button>
          <button
            role="tab"
            aria-selected={activeTab === 'manual'}
            onClick={() => setActiveTab('manual')}
            className={`inline-flex items-center justify-center gap-2 py-2.5 text-xs font-bold rounded-xl transition ${
              activeTab === 'manual'
                ? 'bg-[#34D399] text-[#0B1613]'
                : 'text-[#B7C7C0] hover:text-white'
            }`}
          >
            <Keyboard className="w-4 h-4" />
            Manual / Search
          </button>
        </div>

        {activeTab === 'camera' && (
          <div className="space-y-4">
            <div className="relative w-full h-72 bg-black rounded-2xl border-2 border-[#34D399]/40 overflow-hidden flex items-center justify-center">
              <div id="qr-reader" className="w-full h-full" />

              {!cameraError && !reducedMotion && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-8 top-1/2 -translate-y-1/2 h-32 border-2 border-[#34D399]/70 rounded-xl"
                >
                  <div className="h-0.5 bg-[#E88B2E] shadow-[0_0_12px_#E88B2E] animate-pulse mt-14" />
                </div>
              )}

              {cameraError && (
                <div
                  role="alert"
                  className="absolute inset-0 bg-[#0B1613]/95 p-5 flex flex-col items-center justify-center text-center gap-3"
                >
                  <AlertCircle className="w-8 h-8 text-amber-400" />
                  <p className="text-xs text-[#F8F5ED] max-w-xs leading-relaxed">{cameraError}</p>
                  <button
                    onClick={() => startCamera(cameraIdx)}
                    className="inline-flex items-center gap-1.5 bg-[#34D399] text-[#0B1613] text-xs font-bold px-4 py-2 rounded-xl"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Retry Camera
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <span role="status" className="text-[#34D399] font-medium">
                {statusText}
              </span>
              <div className="flex items-center gap-2">
                {torchSupported && (
                  <button
                    onClick={toggleTorch}
                    aria-label="Toggle flashlight"
                    className={`p-2 rounded-xl border ${
                      torchOn
                        ? 'bg-amber-400 text-black border-amber-300'
                        : 'bg-white/10 text-white border-white/15'
                    }`}
                  >
                    <Flashlight className="w-4 h-4" />
                  </button>
                )}
                {cameras.length > 1 && (
                  <button
                    onClick={handleSwitchCamera}
                    aria-label="Switch camera"
                    className="p-2 rounded-xl bg-white/10 text-white border border-white/15"
                  >
                    <SwitchCamera className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {uploadError && (
              <p role="alert" className="text-xs text-amber-300 bg-amber-950/50 border border-amber-500/30 rounded-xl p-3">
                {uploadError}
              </p>
            )}

            <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
              <label className="cursor-pointer inline-flex items-center gap-2 text-xs font-bold text-[#F8F5ED] bg-white/10 hover:bg-white/15 px-4 py-2.5 rounded-xl border border-white/15 transition">
                <Upload className="w-4 h-4 text-[#34D399]" />
                <span>Upload Barcode Photo</span>
                <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
              </label>

              <Link
                to="/scan-label"
                className="text-xs font-semibold text-[#D4AF77] hover:underline"
              >
                No barcode? Scan Label →
              </Link>
            </div>
          </div>
        )}

        {activeTab === 'manual' && (
          <form onSubmit={handleManualSubmit} className="space-y-4 py-2">
            <div>
              <label htmlFor="manual-barcode-input" className="block text-xs font-bold text-[#B7C7C0] mb-2">
                Barcode Number or Product / Brand Name
              </label>
              <input
                id="manual-barcode-input"
                type="text"
                placeholder="e.g. 8901058851755 or Nutella"
                value={manualBarcode}
                onChange={(e) => setManualBarcode(e.target.value)}
                className="w-full bg-white/5 border border-white/15 rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#34D399]"
              />
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 bg-[#34D399] hover:bg-emerald-400 text-[#0B1613] font-extrabold py-3 rounded-xl transition text-sm"
            >
              <Search className="w-4 h-4" />
              Analyze Product
            </button>

            <div className="pt-2">
              <p className="text-[11px] text-[#B7C7C0] mb-2">Quick Verified Samples:</p>
              <div className="flex flex-wrap gap-2">
                {[
                  ['8901058851755', 'Masala Noodles'],
                  ['5449000000996', 'Coca-Cola'],
                  ['8906064651015', 'Peanut Butter'],
                  ['8901030812345', 'Mineral Sunscreen'],
                ].map(([code, label]) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => navigate(`/product/${code}?method=manual`)}
                    className="text-xs bg-white/10 hover:bg-white/15 px-3 py-1.5 rounded-full"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
