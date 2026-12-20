import * as ZXingModule from 'html5-qrcode/third_party/zxing-js.umd.js';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';

function getZXing() {
  return ZXingModule?.MultiFormatReader ? ZXingModule : ZXingModule?.default || ZXingModule;
}

export const BARCODE_FORMATS = [
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.QR_CODE,
];

let cachedHardReader = null;
let cachedBarcodeDetector = null;
let detectorChecked = false;

export function getZxingReader() {
  if (!cachedHardReader) {
    const ZXing = getZXing();
    const hints = new Map();
    hints.set(ZXing.DecodeHintType.POSSIBLE_FORMATS, [
      ZXing.BarcodeFormat.EAN_13,
      ZXing.BarcodeFormat.EAN_8,
      ZXing.BarcodeFormat.UPC_A,
      ZXing.BarcodeFormat.UPC_E,
      ZXing.BarcodeFormat.UPC_EAN_EXTENSION,
      ZXing.BarcodeFormat.CODE_128,
      ZXing.BarcodeFormat.CODE_39,
      ZXing.BarcodeFormat.ITF,
      ZXing.BarcodeFormat.QR_CODE,
    ]);
    hints.set(ZXing.DecodeHintType.TRY_HARDER, true);
    const reader = new ZXing.MultiFormatReader();
    reader.setHints(hints);
    cachedHardReader = reader;
  }
  return cachedHardReader;
}

function getNativeDetector() {
  if (detectorChecked) return cachedBarcodeDetector;
  detectorChecked = true;
  if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
    try {
      cachedBarcodeDetector = new window.BarcodeDetector({
        formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'qr_code'],
      });
    } catch {
      cachedBarcodeDetector = null;
    }
  }
  return cachedBarcodeDetector;
}

/**
 * Validate GS1 Modulo-10 check digit for EAN-8, UPC-A (12), and EAN-13.
 */
export function isValidGs1Barcode(code) {
  if (!/^\d{8}$|^\d{12}$|^\d{13}$/.test(code)) return false;
  const digits = code.split('').map(Number);
  const checkDigit = digits[digits.length - 1];
  const body = digits.slice(0, -1);

  let sum = 0;
  for (let i = body.length - 1, pos = 0; i >= 0; i -= 1, pos += 1) {
    sum += body[i] * (pos % 2 === 0 ? 3 : 1);
  }
  const expected = (10 - (sum % 10)) % 10;
  return expected === checkDigit;
}

/**
 * Extract a valid EAN-13, UPC-A, or EAN-8 barcode from OCR text (e.g. "8 909106 030176")
 * without matching substrings of longer numbers such as 14-digit FSSAI license numbers.
 */
export function extractValidBarcodeFromText(text) {
  if (!text) return null;
  const lines = String(text).split(/\r?\n/);
  for (const line of lines) {
    const groups = line.match(/\d(?:[\s-]?\d){7,15}/g) || [];
    for (const grp of groups) {
      const digits = grp.replace(/[^0-9]/g, '');
      if (digits.length === 13 || digits.length === 12 || digits.length === 8) {
        if (isValidGs1Barcode(digits)) {
          return digits;
        }
      }
    }
  }
  return null;
}

function decodeCanvasWithZXing(canvas, { tryHistogram = true, tryInverted = false } = {}) {
  const ZXing = getZXing();
  const reader = getZxingReader();
  const source = new ZXing.HTMLCanvasElementLuminanceSource(canvas);

  const attempt = (binarizer) => {
    try {
      const bitmap = new ZXing.BinaryBitmap(binarizer);
      const res = reader.decodeWithState(bitmap);
      const text = res?.getText ? res.getText() : res?.text;
      return text || null;
    } catch {
      return null;
    } finally {
      try {
        reader.reset();
      } catch {
        // Ignore reader reset noise
      }
    }
  };

  const hybrid = attempt(new ZXing.HybridBinarizer(source));
  if (hybrid) return hybrid;

  if (tryHistogram) {
    const hist = attempt(new ZXing.GlobalHistogramBinarizer(source));
    if (hist) return hist;
  }

  if (tryInverted) {
    const invSource = new ZXing.InvertedLuminanceSource(source);
    const inv = attempt(new ZXing.HybridBinarizer(invSource));
    if (inv) return inv;
  }

  return null;
}

async function tryNativeBarcodeDetector(source) {
  const detector = getNativeDetector();
  if (!detector) return null;
  try {
    const results = await detector.detect(source);
    if (results && results.length > 0 && results[0].rawValue) {
      return results[0].rawValue;
    }
  } catch {
    // Fallback to ZXing
  }
  return null;
}

/**
 * Decode a barcode from an active HTMLVideoElement using full native resolution
 * (avoids CSS object-fit aspect-ratio distortion) with native BarcodeDetector + ZXing TRY_HARDER.
 */
export async function decodeVideoFrame(video, workCanvas, tick = 0) {
  if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
    return null;
  }

  // 1. Hardware-accelerated native BarcodeDetector directly on live video
  const nativeHit = await tryNativeBarcodeDetector(video);
  if (nativeHit) return nativeHit;

  if (!workCanvas) return null;
  const ctx = workCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  const vw = video.videoWidth;
  const vh = video.videoHeight;

  // Alternate crop strategy each tick so both normal, full-frame, and vertical barcodes decode fast
  const mode = tick % 4;
  let sx = 0;
  let sy = 0;
  let sw = vw;
  let sh = vh;
  let rotate90 = false;

  if (mode === 0 || mode === 2) {
    // Crisp horizontal center scan band (preserves barcode detail without shrinking)
    sx = Math.floor(vw * 0.05);
    sy = Math.floor(vh * 0.22);
    sw = Math.floor(vw * 0.9);
    sh = Math.floor(vh * 0.56);
  } else if (mode === 3) {
    // Sideways barcode support
    sx = Math.floor(vw * 0.22);
    sy = Math.floor(vh * 0.05);
    sw = Math.floor(vw * 0.56);
    sh = Math.floor(vh * 0.9);
    rotate90 = true;
  }

  const maxDim = 960;
  const scale = Math.min(1, maxDim / Math.max(sw, sh));
  const dw = Math.max(120, Math.round(sw * scale));
  const dh = Math.max(120, Math.round(sh * scale));

  if (rotate90) {
    workCanvas.width = dh;
    workCanvas.height = dw;
    ctx.save();
    ctx.translate(dh, 0);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, dw, dh);
    ctx.restore();
  } else {
    workCanvas.width = dw;
    workCanvas.height = dh;
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, dw, dh);
  }

  return decodeCanvasWithZXing(workCanvas, {
    tryHistogram: true,
    tryInverted: mode === 2,
  });
}

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

function applyContrastStretch(ctx, width, height) {
  try {
    const imgData = ctx.getImageData(0, 0, width, height);
    const d = imgData.data;
    const contrast = 1.65;
    for (let i = 0; i < d.length; i += 4) {
      const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const boosted = Math.max(0, Math.min(255, (gray - 128) * contrast + 128));
      d[i] = boosted;
      d[i + 1] = boosted;
      d[i + 2] = boosted;
    }
    ctx.putImageData(imgData, 0, 0);
  } catch {
    // Skip if canvas readback fails
  }
}

function renderRegionCanvas(img, { sx, sy, sw, sh, rotate = 0, boost = false, maxTarget = 1600 }) {
  const scale = Math.min(1.6, maxTarget / Math.max(sw, sh));
  const dw = Math.max(120, Math.round(sw * scale));
  const dh = Math.max(120, Math.round(sh * scale));

  const canvas = document.createElement('canvas');
  if (rotate === 90 || rotate === 270) {
    canvas.width = dh;
    canvas.height = dw;
  } else {
    canvas.width = dw;
    canvas.height = dh;
  }
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.save();
  if (rotate === 90) {
    ctx.translate(canvas.width, 0);
    ctx.rotate(Math.PI / 2);
  } else if (rotate === 270) {
    ctx.translate(0, canvas.height);
    ctx.rotate(-Math.PI / 2);
  }
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);
  ctx.restore();

  if (boost) {
    applyContrastStretch(ctx, canvas.width, canvas.height);
  }
  return canvas;
}

async function tryHtml5Fallback(elementId, file) {
  if (typeof document === 'undefined' || !document.getElementById(elementId)) return null;
  const scanner = new Html5Qrcode(elementId, {
    formatsToSupport: BARCODE_FORMATS,
    useBarCodeDetectorIfSupported: true,
    verbose: false,
  });
  try {
    const text = await scanner.scanFile(file, false);
    return text || null;
  } catch {
    return null;
  } finally {
    try {
      scanner.clear();
    } catch {
      // Ignore cleanup error
    }
  }
}

/**
 * Multi-strategy barcode decoder for uploaded or phone-captured photos:
 * 1. Native BarcodeDetector + ZXing TRY_HARDER on full image
 * 2. Multi-zone crops (center band, zoomed center, bottom, top, 90/270 deg) + cross-browser contrast boost
 * 3. Html5Qrcode scanFile fallback
 * 4. GS1 check-digit-validated OCR fallback for readable printed digits
 */
export async function decodeBarcodeFromFile(file, tempElementId = 'file-scanner-temp', onProgress) {
  const img = await loadImageElement(file);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;

  onProgress?.('Scanning barcode photo...');
  const nativeDirect = await tryNativeBarcodeDetector(img);
  if (nativeDirect) return nativeDirect;

  const regions = [
    { sx: 0, sy: 0, sw: w, sh: h, rotate: 0, boost: false },
    { sx: 0, sy: 0, sw: w, sh: h, rotate: 0, boost: true },
    { sx: Math.floor(w * 0.05), sy: Math.floor(h * 0.2), sw: Math.floor(w * 0.9), sh: Math.floor(h * 0.6), rotate: 0, boost: true },
    { sx: Math.floor(w * 0.15), sy: Math.floor(h * 0.25), sw: Math.floor(w * 0.7), sh: Math.floor(h * 0.5), rotate: 0, boost: true },
    { sx: Math.floor(w * 0.05), sy: Math.floor(h * 0.45), sw: Math.floor(w * 0.9), sh: Math.floor(h * 0.52), rotate: 0, boost: true },
    { sx: Math.floor(w * 0.05), sy: Math.floor(h * 0.02), sw: Math.floor(w * 0.9), sh: Math.floor(h * 0.52), rotate: 0, boost: true },
    { sx: 0, sy: 0, sw: w, sh: h, rotate: 90, boost: false },
    { sx: 0, sy: 0, sw: w, sh: h, rotate: 90, boost: true },
    { sx: 0, sy: 0, sw: w, sh: h, rotate: 270, boost: true },
  ];

  onProgress?.('Analyzing crops & angles...');
  for (const r of regions) {
    if (r.sw < 20 || r.sh < 20) continue;
    const canvas = renderRegionCanvas(img, r);
    if (!canvas) continue;

    const nativeHit = await tryNativeBarcodeDetector(canvas);
    if (nativeHit) return nativeHit;

    const zxHit = decodeCanvasWithZXing(canvas, { tryHistogram: true, tryInverted: true });
    if (zxHit) return zxHit;
  }

  const html5Hit = await tryHtml5Fallback(tempElementId, file);
  if (html5Hit) return html5Hit;

  onProgress?.('Reading printed barcode digits...');
  try {
    const { createWorker } = await import('tesseract.js');
    const worker = await createWorker('eng');
    const { data } = await worker.recognize(file);
    await worker.terminate();
    const ocrCode = extractValidBarcodeFromText(data?.text || '');
    if (ocrCode) return ocrCode;
  } catch {
    // Ignore OCR failure
  }

  return null;
}
