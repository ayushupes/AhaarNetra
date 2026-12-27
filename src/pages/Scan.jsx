import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Camera,
  FileText,
  Flashlight,
  Keyboard,
  Loader2,
  Mic,
  RefreshCw,
  Search,
  SwitchCamera,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { decodeBarcodeFromFile, decodeVideoFrame } from '../utils/barcodeDecoder';
import { playFeedbackSound, triggerHaptic } from '../utils/feedback';
import { trackEvent } from '../utils/analytics';

const SCAN_STATE_META = {
  ready: { label: 'Ready to scan', tone: 'bg-[#1F1F26] border-[#2C2C34] text-[#CFD0D7]' },
  scanning: { label: 'Scanning', tone: 'bg-[#2A1216] border-[#E11D2E]/60 text-[#FF5A64]' },
  recognizing: { label: 'Recognizing food...', tone: 'bg-amber-950/50 border-[#F2B33D]/60 text-[#F2B33D]' },
  detected: { label: 'Food detected', tone: 'bg-emerald-950/50 border-[#2FBF71]/60 text-[#2FBF71]' },
  low_confidence: { label: 'Low-confidence detection', tone: 'bg-amber-950/50 border-[#F2B33D]/60 text-[#F2B33D]' },
  unable: { label: 'Unable to identify', tone: 'bg-[#2A1216] border-[#F0444F] text-[#FF5A64]' },
};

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
  const [scanStage, setScanStage] = useState('ready'); // ready | scanning | recognizing | detected | low_confidence | unable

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
      setScanStage('ready');
      setStatusText('Opening camera...');
      detectedRef.current = false;
      trackEvent('scan_started', { method: 'camera' });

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
        setScanStage('unable');
        trackEvent('scan_failed', { reason: 'camera_unavailable' });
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
      setScanStage('scanning');
      setStatusText(t('scanInstruction'));
      playFeedbackSound('scan_start');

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
            setScanStage('detected');
            setStatusText(`Food detected (${code}). Loading details...`);
            playFeedbackSound('identified');
            triggerHaptic(60);
            trackEvent('scan_completed', { method: 'camera' });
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
    setScanStage('recognizing');
    setStatusText('Reading your food barcode...');
    stopCamera();

    try {
      const decodedText = await decodeBarcodeFromFile(file, 'file-scanner-temp', (msg) =>
        setStatusText(msg)
      );
      if (decodedText) {
        setScanStage('detected');
        setStatusText(`Food detected (${decodedText}). Loading details...`);
        playFeedbackSound('identified');
        triggerHaptic(50);
        trackEvent('scan_completed', { method: 'photo' });
        navigate(`/product/${encodeURIComponent(decodedText)}?method=upload`);
        return;
      }
      setScanStage('low_confidence');
      trackEvent('scan_failed', { reason: 'no_barcode_in_photo' });
      setUploadError(
        'Could not detect a clear barcode in that photo. Try moving closer in brighter light, or type the digits in Manual / Search.'
      );
      setStatusText('Unable to read photo — try closer shot or manual search');
    } catch {
      setScanStage('unable');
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

      <div className="w-full max-w-lg rounded-3xl bg-[#17171C] text-[#F3F3F5] border border-[#2C2C34] p-4 sm:p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <span
              className={`inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full border mb-1 ${
                (SCAN_STATE_META[scanStage] || SCAN_STATE_META.ready).tone
              }`}
            >
              {(SCAN_STATE_META[scanStage] || SCAN_STATE_META.ready).label}
            </span>
            <h1 className="text-lg sm:text-xl font-extrabold">Scan Food Pack or Barcode</h1>
          </div>
          <Link
            to="/scan-label"
            className="min-h-[40px] inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-2 rounded-full bg-[#1F1F26] text-[#CFD0D7] border border-[#2C2C34] hover:border-[#E11D2E] transition"
          >
            <FileText className="w-3.5 h-3.5 text-[#FF5A64]" />
            Label Photo
          </Link>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 bg-[#0D0D10] p-1 rounded-2xl border border-[#2C2C34]" role="tablist">
          <button
            role="tab"
            aria-selected={activeTab === 'camera'}
            onClick={() => setActiveTab('camera')}
            className={`min-h-[44px] inline-flex items-center justify-center gap-2 py-2 text-xs font-bold rounded-xl transition ${
              activeTab === 'camera'
                ? 'bg-[#E11D2E] text-white'
                : 'text-[#B4B6C0] hover:text-white'
            }`}
          >
            <Camera className="w-4 h-4" />
            Live Camera
          </button>
          <button
            role="tab"
            aria-selected={activeTab === 'manual'}
            onClick={() => setActiveTab('manual')}
            className={`min-h-[44px] inline-flex items-center justify-center gap-2 py-2 text-xs font-bold rounded-xl transition ${
              activeTab === 'manual'
                ? 'bg-[#E11D2E] text-white'
                : 'text-[#B4B6C0] hover:text-white'
            }`}
          >
            <Keyboard className="w-4 h-4" />
            Type / Voice
          </button>
        </div>

        {activeTab === 'camera' && (
          <div className="space-y-3.5">
            <div className="relative w-full h-56 sm:h-68 bg-black rounded-2xl border-2 border-[#2C2C34] overflow-hidden flex items-center justify-center">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />

              {!cameraReady && !cameraError && (
                <div className="absolute inset-0 bg-[#0D0D10]/85 flex flex-col items-center justify-center gap-2 text-xs text-[#B4B6C0]">
                  <Loader2 className="w-6 h-6 animate-spin text-[#E11D2E]" />
                  <span>Starting camera...</span>
                </div>
              )}

              {cameraReady && !cameraError && !reducedMotion && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-8 top-1/2 -translate-y-1/2 h-28 border-2 border-[#F3F3F5]/75 rounded-xl"
                >
                  <div className="h-0.5 bg-[#E11D2E] animate-pulse mt-12" />
                </div>
              )}

              {cameraError && (
                <div
                  role="alert"
                  className="absolute inset-0 bg-[#0D0D10]/95 p-4 flex flex-col items-center justify-center text-center gap-2.5"
                >
                  <AlertCircle className="w-7 h-7 text-[#F2B33D]" />
                  <p className="text-xs text-[#F3F3F5] max-w-xs leading-relaxed">{cameraError}</p>
                  {cameraErrorDetail && (
                    <p className="text-[10px] text-[#8E909B] max-w-xs truncate">
                      {cameraErrorDetail}
                    </p>
                  )}
                  <button
                    onClick={() => startCamera(cameraIdx)}
                    className="min-h-[44px] inline-flex items-center gap-1.5 bg-[#E11D2E] text-white text-xs font-bold px-4 py-2 rounded-xl"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Retry Camera
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <span role="status" className="text-[#CFD0D7] font-medium flex items-center gap-1.5">
                {uploading && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF5A64]" />}
                <span>{statusText}</span>
              </span>
              <div className="flex items-center gap-2">
                {torchSupported && (
                  <button
                    onClick={toggleTorch}
                    aria-label="Toggle flashlight"
                    className={`p-2 rounded-xl border ${
                      torchOn
                        ? 'bg-[#F2B33D] text-[#0D0D10] border-[#F2B33D]'
                        : 'bg-[#1F1F26] text-[#F3F3F5] border-[#2C2C34]'
                    }`}
                  >
                    <Flashlight className="w-4 h-4" />
                  </button>
                )}
                {cameras.length > 1 && (
                  <button
                    onClick={handleSwitchCamera}
                    aria-label="Switch camera"
                    className="p-2 rounded-xl bg-[#1F1F26] text-[#F3F3F5] border border-[#2C2C34]"
                  >
                    <SwitchCamera className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {uploadError && (
              <div role="alert" className="text-xs text-[#FF5A64] bg-[#2A1216] border border-[#F0444F] rounded-xl p-3 space-y-2">
                <p>{uploadError}</p>
              </div>
            )}

            {/* Native Phone Camera capture + Gallery Photo Upload */}
            <div className="pt-2.5 border-t border-[#2C2C34] flex flex-wrap items-center gap-2.5">
              <label className="flex-1 min-w-[140px] min-h-[48px] cursor-pointer inline-flex items-center justify-center gap-2 text-xs font-bold text-white bg-[#E11D2E] hover:bg-[#c81828] px-3.5 py-2.5 rounded-xl transition">
                {uploading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Camera className="w-4 h-4" />
                )}
                <span>{uploading ? 'Reading...' : 'Take Photo'}</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  disabled={uploading}
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>

              <label className="flex-1 min-w-[140px] min-h-[48px] cursor-pointer inline-flex items-center justify-center gap-2 text-xs font-bold text-[#F3F3F5] bg-[#1F1F26] hover:bg-[#272730] border border-[#2C2C34] px-3.5 py-2.5 rounded-xl transition">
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
              <span className="text-[11px] text-[#B4B6C0]">Hold barcode 15–20 cm away in good light</span>
              <Link to="/scan-label" className="font-bold text-[#FF5A64] hover:underline shrink-0">
                Scan Label →
              </Link>
            </div>
          </div>
        )}

        {activeTab === 'manual' && (
          <form onSubmit={handleManualSubmit} className="space-y-4 py-2">
            <div>
              <label htmlFor="manual-barcode-input" className="block text-xs font-bold text-[#B4B6C0] mb-2">
                Barcode Number or Food Name
              </label>
              <div className="flex gap-2">
                <input
                  id="manual-barcode-input"
                  type="text"
                  placeholder="e.g. 8901058851755 or Maggi"
                  value={manualBarcode}
                  onChange={(e) => setManualBarcode(e.target.value)}
                  className="flex-1 min-h-[48px] bg-[#0D0D10] border border-[#3A3A44] rounded-xl px-4 py-3 text-sm text-[#F3F3F5] placeholder:text-[#8E909B] focus:outline-none focus:border-[#E11D2E]"
                />
                <button
                  type="button"
                  aria-label="Speak food name"
                  onClick={() => {
                    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
                    if (!SR) return;
                    const rec = new SR();
                    rec.lang = 'en-IN';
                    rec.onresult = (ev) => {
                      const spoken = ev.results?.[0]?.[0]?.transcript;
                      if (spoken) setManualBarcode(spoken);
                    };
                    rec.start();
                  }}
                  className="min-w-[48px] min-h-[48px] rounded-xl bg-[#1F1F26] border border-[#2C2C34] hover:border-[#E11D2E] flex items-center justify-center text-[#FF5A64]"
                >
                  <Mic className="w-4 h-4" />
                </button>
              </div>
            </div>
            <button
              type="submit"
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 bg-[#E11D2E] hover:bg-[#c81828] text-white font-extrabold py-3 rounded-xl transition text-sm"
            >
              <Search className="w-4 h-4" />
              Check Food
            </button>

            <div className="pt-2">
              <p className="text-[11px] text-[#B4B6C0] mb-2">Quick Verified Samples:</p>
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
                    className="min-h-[38px] text-xs bg-[#1F1F26] border border-[#2C2C34] hover:border-[#E11D2E] px-3 py-1.5 rounded-full text-[#CFD0D7]"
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
