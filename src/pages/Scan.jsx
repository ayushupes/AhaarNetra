import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import {
  AlertCircle,
  Camera,
  FileText,
  Flashlight,
  Keyboard,
  Loader2,
  RefreshCw,
  Search,
  SwitchCamera,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BARCODE_FORMATS, decodeBarcodeFromFile } from '../utils/barcodeDecoder';

export default function Scan() {
  const navigate = useNavigate();
  const { t, reducedMotion } = useApp();
  const [activeTab, setActiveTab] = useState('camera'); // 'camera' | 'manual'
  const [manualBarcode, setManualBarcode] = useState('');
  const [cameraError, setCameraError] = useState(null);
  const [cameraErrorDetail, setCameraErrorDetail] = useState('');
  const [statusText, setStatusText] = useState(t('scanInstruction'));
  const [cameras, setCameras] = useState([]);
  const [cameraIdx, setCameraIdx] = useState(-1); // -1 = automatic rear/default camera
  const [torchOn, setTorchOn] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const [uploading, setUploading] = useState(false);

  const scannerRef = useRef(null);
  const camerasRef = useRef([]);
  const detectedRef = useRef(false);
  const startingRef = useRef(false);

  const stopCamera = useCallback(async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
      } catch {
        // Ignore stop transition noise
      }
      try {
        instance.clear();
      } catch {
        // Ignore clear noise
      }
    }
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  const startCamera = useCallback(
    async (selectedIdx = -1) => {
      if (startingRef.current) return;
      startingRef.current = true;
      setCameraError(null);
      setCameraErrorDetail('');
      setStatusText('Initializing camera...');
      detectedRef.current = false;

      try {
        await stopCamera();

        const element = document.getElementById('qr-reader');
        if (!element) return;

        const html5QrCode = new Html5Qrcode('qr-reader', {
          formatsToSupport: BARCODE_FORMATS,
          useBarCodeDetectorIfSupported: true,
          verbose: false,
        });
        scannerRef.current = html5QrCode;

        const scanConfig = {
          fps: 12,
          qrbox: (vw, vh) => {
            const w = Math.max(140, Math.min(vw - 24, Math.floor(vw * 0.84)));
            const h = Math.max(90, Math.min(vh - 24, Math.floor(vh * 0.52)));
            return { width: w, height: h };
          },
          disableFlip: false,
        };

        const onDecode = async (decodedText) => {
          if (detectedRef.current) return;
          detectedRef.current = true;
          setStatusText('Barcode detected. Loading analysis...');
          if (navigator.vibrate) navigator.vibrate(60);
          await stopCamera();
          navigate(`/product/${encodeURIComponent(decodedText)}?method=camera`);
        };

        // Build ordered fallback targets: explicit selected camera -> rear environment -> any enumerated camera -> front user
        const targets = [];
        if (selectedIdx >= 0 && camerasRef.current[selectedIdx]) {
          targets.push(camerasRef.current[selectedIdx].id);
        } else {
          targets.push({ facingMode: 'environment' });
          const available = await Html5Qrcode.getCameras().catch(() => []);
          if (available.length) {
            camerasRef.current = available;
            setCameras(available);
            const rear = available.find((c) => /back|rear|environment/i.test(c.label || ''));
            if (rear) targets.push(rear.id);
            targets.push(available[0].id);
          }
          targets.push({ facingMode: 'user' });
        }

        let started = false;
        let lastErr = null;
        for (const target of targets) {
          if (!scannerRef.current) break;
          try {
            await html5QrCode.start(target, scanConfig, onDecode, () => {});
            started = true;
            break;
          } catch (err) {
            lastErr = err;
            const errStr = String(err || '');
            // Permission denied won't succeed on fallback targets
            if (errStr.includes('NotAllowed') || errStr.includes('Permission')) {
              break;
            }
          }
        }

        if (!started) {
          throw lastErr || new Error('Camera unavailable');
        }

        // Refresh camera list once permission is granted so Switch Camera appears on multi-cam devices
        Html5Qrcode.getCameras()
          .then((list) => {
            if (list && list.length) {
              camerasRef.current = list;
              setCameras(list);
            }
          })
          .catch(() => {});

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
        await stopCamera();
        const msg = String(err?.message || err || '');
        setCameraErrorDetail(msg);
        if (msg.includes('NotAllowed') || msg.includes('Permission')) {
          setCameraError(
            'Camera permission was denied. Allow camera access in your browser settings, or upload a barcode photo below.'
          );
        } else if (msg.includes('NotFound') || msg.includes('Requested device not found')) {
          setCameraError(
            'No camera detected on this device. Upload a barcode photo below or switch to Manual / Search.'
          );
        } else {
          setCameraError(
            'Could not open live camera in this browser. Tap Retry Camera, or upload a barcode photo below.'
          );
        }
        setStatusText('Ready for photo upload or manual entry');
      } finally {
        startingRef.current = false;
      }
    },
    [navigate, stopCamera, t]
  );

  useEffect(() => {
    if (activeTab === 'camera') {
      const timer = setTimeout(() => {
        startCamera(cameraIdx);
      }, 150);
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
    if (camerasRef.current.length < 2) return;
    setCameraIdx((prev) => (prev < 0 ? 0 : (prev + 1) % camerasRef.current.length));
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadError(null);
    setUploading(true);
    setStatusText('Reading barcode from uploaded photo...');

    await stopCamera();

    try {
      const decodedText = await decodeBarcodeFromFile(file, 'file-scanner-temp', (msg) =>
        setStatusText(msg)
      );
      if (decodedText) {
        setStatusText(`Barcode found (${decodedText}). Opening analysis...`);
        navigate(`/product/${encodeURIComponent(decodedText)}?method=upload`);
        return;
      }
      setUploadError(
        'Could not detect a clear barcode in that photo. Try a sharper, closer shot of the barcode stripes & digits, or enter the digits in Manual / Search.'
      );
      setStatusText('Upload another photo or use Manual / Search');
    } catch {
      setUploadError(
        'Could not read that image file. Try a clear JPEG or PNG photo, or enter the barcode digits manually.'
      );
    } finally {
      setUploading(false);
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
    <div className="px-4 pt-4 pb-28 lg:py-8 flex flex-col items-center">
      {/* Off-screen high-width container so html5-qrcode preserves full barcode sharpness */}
      <div
        id="file-scanner-temp"
        aria-hidden="true"
        className="fixed -left-[9999px] top-0 w-[1400px] h-[1400px] pointer-events-none opacity-0"
      />

      <div className="w-full max-w-lg rounded-3xl bg-[#0B1613] text-[#F8F5ED] border border-[#34D399]/25 p-4 sm:p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#D4AF77]">
              Aahar_Netra Scanner
            </p>
            <h1 className="text-lg sm:text-xl font-extrabold">Scan Barcode or Search</h1>
          </div>
          <Link
            to="/scan-label"
            className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-full bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30 hover:bg-[#34D399]/25 transition"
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
            className={`min-h-[42px] inline-flex items-center justify-center gap-2 py-2 text-xs font-bold rounded-xl transition ${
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
            className={`min-h-[42px] inline-flex items-center justify-center gap-2 py-2 text-xs font-bold rounded-xl transition ${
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
          <div className="space-y-3.5">
            <div className="relative w-full h-56 sm:h-68 bg-black rounded-2xl border-2 border-[#34D399]/40 overflow-hidden flex items-center justify-center">
              <div id="qr-reader" className="w-full h-full" />

              {!cameraError && !reducedMotion && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-8 top-1/2 -translate-y-1/2 h-28 border-2 border-[#34D399]/70 rounded-xl"
                >
                  <div className="h-0.5 bg-[#E88B2E] shadow-[0_0_12px_#E88B2E] animate-pulse mt-12" />
                </div>
              )}

              {cameraError && (
                <div
                  role="alert"
                  className="absolute inset-0 bg-[#0B1613]/95 p-4 flex flex-col items-center justify-center text-center gap-2.5"
                >
                  <AlertCircle className="w-7 h-7 text-amber-400" />
                  <p className="text-xs text-[#F8F5ED] max-w-xs leading-relaxed">{cameraError}</p>
                  {cameraErrorDetail && (
                    <p className="text-[10px] text-slate-400 max-w-xs truncate">
                      {cameraErrorDetail}
                    </p>
                  )}
                  <button
                    onClick={() => startCamera(cameraIdx)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 bg-[#34D399] text-[#0B1613] text-xs font-bold px-4 py-2 rounded-xl"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Retry Camera
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <span role="status" className="text-[#34D399] font-medium flex items-center gap-1.5">
                {uploading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{statusText}</span>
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
              <div role="alert" className="text-xs text-amber-300 bg-amber-950/50 border border-amber-500/30 rounded-xl p-3 space-y-2">
                <p>{uploadError}</p>
              </div>
            )}

            {/* Always visible Upload & Label OCR buttons */}
            <div className="pt-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2.5">
              <label className="min-h-[44px] cursor-pointer inline-flex items-center gap-2 text-xs font-bold text-[#0B1613] bg-[#34D399] hover:bg-emerald-400 px-4 py-2.5 rounded-xl transition">
                {uploading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4" />
                )}
                <span>{uploading ? 'Decoding Photo...' : 'Upload Barcode Photo'}</span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploading}
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>

              <Link
                to="/scan-label"
                className="text-xs font-bold text-[#D4AF77] hover:underline py-2"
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
                className="w-full min-h-[46px] bg-white/5 border border-white/15 rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#34D399]"
              />
            </div>
            <button
              type="submit"
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 bg-[#34D399] hover:bg-emerald-400 text-[#0B1613] font-extrabold py-3 rounded-xl transition text-sm"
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
                    className="min-h-[36px] text-xs bg-white/10 hover:bg-white/15 px-3 py-1.5 rounded-full"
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
