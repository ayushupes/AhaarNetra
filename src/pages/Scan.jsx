import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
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
import { decodeBarcodeFromFile, decodeVideoFrame } from '../utils/barcodeDecoder';

export default function Scan() {
  const navigate = useNavigate();
  const { t, reducedMotion } = useApp();
  const [activeTab, setActiveTab] = useState('camera'); // 'camera' | 'manual'
  const [manualBarcode, setManualBarcode] = useState('');
  const [cameraError, setCameraError] = useState(null);
  const [cameraErrorDetail, setCameraErrorDetail] = useState('');
  const [cameraReady, setCameraReady] = useState(false);
  const [statusText, setStatusText] = useState(t('scanInstruction'));
  const [cameras, setCameras] = useState([]);
  const [cameraIdx, setCameraIdx] = useState(-1); // -1 = automatic rear camera
  const [torchOn, setTorchOn] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const [uploading, setUploading] = useState(false);

  const videoRef = useRef(null);
  const workCanvasRef = useRef(null);
  const streamRef = useRef(null);
  const scanTimerRef = useRef(null);
  const camerasRef = useRef([]);
  const detectedRef = useRef(false);
  const requestIdRef = useRef(0);

  const stopCamera = useCallback(() => {
    requestIdRef.current += 1;
    if (scanTimerRef.current) {
      clearTimeout(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    const stream = streamRef.current;
    streamRef.current = null;
    if (stream) {
      try {
        stream.getTracks().forEach((track) => track.stop());
      } catch {
        // Ignore stop errors
      }
    }
    if (videoRef.current) {
      try {
        videoRef.current.pause();
        videoRef.current.srcObject = null;
      } catch {
        // Ignore cleanup noise
      }
    }
    setCameraReady(false);
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  const startCamera = useCallback(
    async (selectedIdx = -1) => {
      stopCamera();
      const myReqId = requestIdRef.current;

      setCameraError(null);
      setCameraErrorDetail('');
      setCameraReady(false);
      setStatusText('Opening camera...');
      detectedRef.current = false;

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        const msg =
          typeof window !== 'undefined' && !window.isSecureContext
            ? 'Live camera requires HTTPS. Use Take Barcode Photo below.'
            : 'Live camera is not supported inside this browser. Use Take Barcode Photo or Upload Photo below.';
        setCameraError(msg);
        setCameraErrorDetail(window?.isSecureContext === false ? 'Insecure context (HTTP)' : 'mediaDevices unavailable');
        setStatusText('Use photo buttons or Manual / Search');
        return;
      }

      // Build safe constraints without pre-acquiring a conflicting stream via getCameras()
      const constraintList = [];
      if (selectedIdx >= 0 && camerasRef.current[selectedIdx]?.deviceId) {
        constraintList.push({
          audio: false,
          video: {
            deviceId: { exact: camerasRef.current[selectedIdx].deviceId },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        });
      }
      constraintList.push(
        {
          audio: false,
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        },
        { audio: false, video: { facingMode: 'environment' } },
        { audio: false, video: true }
      );

      let stream = null;
      let lastErr = null;
      for (const constraints of constraintList) {
        if (requestIdRef.current !== myReqId) return;
        try {
          stream = await navigator.mediaDevices.getUserMedia(constraints);
          break;
        } catch (err) {
          lastErr = err;
          const errStr = String(err?.name || err?.message || err || '');
          if (errStr.includes('NotAllowed') || errStr.includes('Permission')) {
            break;
          }
        }
      }

      if (requestIdRef.current !== myReqId) {
        stream?.getTracks().forEach((tr) => tr.stop());
        return;
      }

      if (!stream) {
        const rawMsg = String(lastErr?.name ? `${lastErr.name}: ${lastErr.message || ''}` : lastErr || 'Camera unavailable');
        setCameraErrorDetail(rawMsg.trim());
        if (/NotAllowed|Permission/i.test(rawMsg)) {
          setCameraError(
            'Camera permission was denied. Allow camera access in your browser site settings, or tap Take Barcode Photo below.'
          );
        } else if (/NotFound|Requested device not found/i.test(rawMsg)) {
          setCameraError(
            'No live camera found here. Tap Take Barcode Photo / Upload Photo below, or use Manual / Search.'
          );
        } else {
          setCameraError(
            'Could not open live camera in this browser. Tap Retry Camera, or use Take Barcode Photo below.'
          );
        }
        setStatusText('Use photo buttons or Manual / Search');
        return;
      }

      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) {
        stream.getTracks().forEach((tr) => tr.stop());
        return;
      }

      video.muted = true;
      video.playsInline = true;
      video.setAttribute('playsinline', 'true');
      video.setAttribute('webkit-playsinline', 'true');
      video.srcObject = stream;

      try {
        await video.play();
      } catch {
        // Autoplay fallback handled by user retry if blocked
      }

      if (requestIdRef.current !== myReqId) {
        stream.getTracks().forEach((tr) => tr.stop());
        return;
      }

      setCameraReady(true);
      setStatusText(t('scanInstruction'));

      // Inspect track capabilities (continuous focus + flashlight) & populate camera list without opening extra streams
      const [track] = stream.getVideoTracks();
      if (track) {
        try {
          const caps = track.getCapabilities?.() || {};
          if (caps.torch) {
            setTorchSupported(true);
          }
          if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
            track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
          }
        } catch {
          // Ignore unsupported capability queries
        }
      }

      navigator.mediaDevices
        .enumerateDevices?.()
        .then((devices) => {
          if (requestIdRef.current !== myReqId) return;
          const vids = devices.filter((d) => d.kind === 'videoinput');
          camerasRef.current = vids;
          setCameras(vids);
        })
        .catch(() => {});

      if (!workCanvasRef.current) {
        workCanvasRef.current = document.createElement('canvas');
      }

      let tick = 0;
      const scanLoop = async () => {
        if (requestIdRef.current !== myReqId || detectedRef.current) return;
        try {
          const code = await decodeVideoFrame(video, workCanvasRef.current, tick);
          tick += 1;
          if (code && !detectedRef.current && requestIdRef.current === myReqId) {
            detectedRef.current = true;
            setStatusText(`Barcode detected (${code}). Loading analysis...`);
            if (navigator.vibrate) navigator.vibrate(60);
            stopCamera();
            navigate(`/product/${encodeURIComponent(code)}?method=camera`);
            return;
          }
        } catch {
          // Ignore transient frame decode miss
        }
        if (requestIdRef.current === myReqId && !detectedRef.current) {
          scanTimerRef.current = setTimeout(scanLoop, 110);
        }
      };

      scanTimerRef.current = setTimeout(scanLoop, 180);
    },
    [navigate, stopCamera, t]
  );

  useEffect(() => {
    if (activeTab === 'camera') {
      const timer = setTimeout(() => {
        startCamera(cameraIdx);
      }, 80);
      return () => {
        clearTimeout(timer);
        stopCamera();
      };
    }
    stopCamera();
    return undefined;
  }, [activeTab, cameraIdx, startCamera, stopCamera]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks?.()[0];
    if (!track) return;
    try {
      const next = !torchOn;
      await track.applyConstraints({ advanced: [{ torch: next }] });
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
    setStatusText('Reading barcode from photo...');
    stopCamera();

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
        'Could not detect a barcode in that photo. Take a closer, sharp photo of the bars & numbers, or enter the digits in Manual / Search.'
      );
      setStatusText('Try another photo or use Manual / Search');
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
      {/* Off-screen fallback container */}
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
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />

              {!cameraReady && !cameraError && (
                <div className="absolute inset-0 bg-[#0B1613]/80 flex flex-col items-center justify-center gap-2 text-xs text-[#B7C7C0]">
                  <Loader2 className="w-6 h-6 animate-spin text-[#34D399]" />
                  <span>Starting camera...</span>
                </div>
              )}

              {cameraReady && !cameraError && !reducedMotion && (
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

            {/* Native Phone Camera capture + Gallery Photo Upload */}
            <div className="pt-2.5 border-t border-white/10 flex flex-wrap items-center gap-2.5">
              <label className="flex-1 min-w-[140px] min-h-[44px] cursor-pointer inline-flex items-center justify-center gap-2 text-xs font-bold text-[#0B1613] bg-[#34D399] hover:bg-emerald-400 px-3.5 py-2.5 rounded-xl transition">
                {uploading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Camera className="w-4 h-4" />
                )}
                <span>{uploading ? 'Decoding...' : 'Take Photo'}</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  disabled={uploading}
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>

              <label className="flex-1 min-w-[140px] min-h-[44px] cursor-pointer inline-flex items-center justify-center gap-2 text-xs font-bold text-white bg-white/10 hover:bg-white/15 border border-white/15 px-3.5 py-2.5 rounded-xl transition">
                <Upload className="w-4 h-4" />
                <span>Upload Photo</span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploading}
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>
            </div>

            <div className="flex items-center justify-between text-xs pt-1">
              <span className="text-[11px] text-[#B7C7C0]">Hold barcode 15–20 cm away in bright light</span>
              <Link to="/scan-label" className="font-bold text-[#D4AF77] hover:underline shrink-0">
                Scan Label →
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
