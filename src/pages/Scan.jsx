import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';

export default function Scan() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('camera'); // 'camera' | 'manual'
  const [manualBarcode, setManualBarcode] = useState('');
  const [cameraError, setCameraError] = useState(null);
  const [isScanning, setIsScanning] = useState(false);
  const [statusText, setStatusText] = useState("Position barcode inside the box");
  const scannerRef = useRef(null);

  const stopCamera = async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        scannerRef.current.clear();
      } catch (err) {
        console.warn("Cleanup warning:", err);
      } finally {
        scannerRef.current = null;
        setIsScanning(false);
      }
    }
  };

  const startCamera = async () => {
    setCameraError(null);
    setStatusText("Initializing camera...");
    await stopCamera();

    const element = document.getElementById("qr-reader");
    if (!element) return;

    try {
      const html5QrCode = new Html5Qrcode("qr-reader");
      scannerRef.current = html5QrCode;

      // Specifically target Product Barcodes (EAN-13, EAN-8, UPC, CODE-128)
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
        formatsToSupport: formatsToSupport,
        experimentalFeatures: {
          useBarCodeDetectorIfSupported: true
        }
      };

      await html5QrCode.start(
        { facingMode: "environment" },
        config,
        (decodedText) => {
          setStatusText("Barcode Found! Fetching details...");
          stopCamera();
          navigate(`/product/${decodedText}`);
        },
        () => {
          // Scanning frames in progress
        }
      );
      setIsScanning(true);
      setStatusText("Align barcode inside the green area");
    } catch (err) {
      console.error("Camera Error:", err);
      setIsScanning(false);
      setCameraError("Camera permission blocked or hardware busy. Allow camera in browser settings.");
    }
  };

  useEffect(() => {
    if (activeTab === 'camera') {
      const timer = setTimeout(() => {
        startCamera();
      }, 300);
      return () => {
        clearTimeout(timer);
        stopCamera();
      };
    } else {
      stopCamera();
    }
  }, [activeTab]);

  // Image Upload Scan Handler
  const handleImageUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setStatusText("Analyzing uploaded photo...");
    try {
      const html5QrCode = new Html5Qrcode("file-scanner-temp");
      const decodedText = await html5QrCode.scanFile(file, true);
      html5QrCode.clear();
      navigate(`/product/${decodedText}`);
    } catch (err) {
      alert("Barcode Image me read nahi ho paya. Photo saaf aur clear light me lein ya manual code enter karein.");
      setStatusText("Align barcode inside the green area");
    }
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    if (manualBarcode.trim()) {
      stopCamera();
      navigate(`/product/${manualBarcode.trim()}`);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white p-4 flex flex-col items-center justify-center">
      {/* Hidden container for file scan */}
      <div id="file-scanner-temp" className="hidden"></div>

      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl">
        <h2 className="text-xl font-extrabold text-center mb-1 text-emerald-400">AhaarNetra Scanner</h2>
        <p className="text-slate-400 text-xs text-center mb-6">Scan product barcode to analyze health details</p>

        {/* Tab Selection */}
        <div className="flex bg-slate-950 p-1 rounded-2xl border border-slate-800 mb-6">
          <button
            onClick={() => setActiveTab('camera')}
            className={`flex-1 py-2 text-xs font-bold rounded-xl transition ${
              activeTab === 'camera' ? 'bg-emerald-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            📷 Live Camera
          </button>
          <button
            onClick={() => setActiveTab('manual')}
            className={`flex-1 py-2 text-xs font-bold rounded-xl transition ${
              activeTab === 'manual' ? 'bg-emerald-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            ⌨️ Manual Search
          </button>
        </div>

        {/* TAB 1: CAMERA SCANNER */}
        {activeTab === 'camera' && (
          <div className="space-y-4">
            <div className="relative w-full h-64 bg-slate-950 border-2 border-emerald-500/40 rounded-2xl overflow-hidden flex flex-col items-center justify-center">
              
              <div id="qr-reader" className="w-full h-full"></div>

              {cameraError && (
                <div className="absolute inset-0 bg-slate-950/95 p-4 flex flex-col items-center justify-center text-center">
                  <p className="text-red-400 text-xs mb-4">{cameraError}</p>
                  <button
                    onClick={startCamera}
                    className="bg-emerald-500 text-slate-950 text-xs font-bold px-4 py-2 rounded-xl"
                  >
                    Retry Camera
                  </button>
                </div>
              )}
            </div>

            <p className="text-[11px] text-center text-emerald-400 font-medium">{statusText}</p>

            {/* Photo Upload Fallback Button */}
            <div className="pt-2 text-center border-t border-slate-800">
              <label className="cursor-pointer inline-flex items-center gap-2 text-xs font-bold text-slate-300 hover:text-emerald-400 bg-slate-800 px-4 py-2 rounded-xl border border-slate-700 transition">
                📁 Upload Barcode Image
                <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
              </label>
            </div>
          </div>
        )}

        {/* TAB 2: MANUAL INPUT */}
        {activeTab === 'manual' && (
          <form onSubmit={handleManualSubmit} className="space-y-4 py-2">
            <div>
              <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                Enter Barcode Number
              </label>
              <input
                type="text"
                placeholder="e.g. 8901764012914"
                value={manualBarcode}
                onChange={(e) => setManualBarcode(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
            <button
              type="submit"
              className="w-full bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-extrabold py-3 rounded-xl transition text-sm"
            >
              Search Product
            </button>
          </form>
        )}

      </div>
    </div>
  );
}