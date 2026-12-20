import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';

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

/**
 * Validate GS1 Modulo-10 check digit for EAN-8, UPC-A (12), and EAN-13.
 */
export function isValidGs1Barcode(code) {
  if (!/^\d{8}$|^\d{12}$|^\d{13}$/.test(code)) return false;
  const digits = code.split('').map(Number);
  const checkDigit = digits[digits.length - 1];
  const body = digits.slice(0, -1);

  let sum = 0;
  // Standard GS1 weight from right to left (excluding check digit): alternating 3, 1, 3, 1...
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
    // Match digit-with-single-space groups (typical printed barcode line: "8 909106 030176")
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

function canvasToFile(canvas, name = 'crop.png') {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Canvas export failed'));
        return;
      }
      resolve(new File([blob], name, { type: 'image/png' }));
    }, 'image/png');
  });
}

function buildCropVariants(img) {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const variants = [];

  const regions = [
    { sx: 0, sy: 0, sw: w, sh: h, rotate: 0, contrast: false },
    { sx: 0, sy: Math.floor(h * 0.2), sw: w, sh: Math.floor(h * 0.6), rotate: 0, contrast: true },
    { sx: Math.floor(w * 0.1), sy: Math.floor(h * 0.5), sw: Math.floor(w * 0.8), sh: Math.floor(h * 0.45), rotate: 0, contrast: true },
    { sx: 0, sy: 0, sw: w, sh: h, rotate: 90, contrast: false },
    { sx: 0, sy: 0, sw: w, sh: h, rotate: 270, contrast: false },
  ];

  for (const r of regions) {
    if (r.sw < 20 || r.sh < 20) continue;
    const maxTarget = 1400;
    const scale = Math.min(1.5, maxTarget / Math.max(r.sw, r.sh));
    const dw = Math.max(100, Math.round(r.sw * scale));
    const dh = Math.max(100, Math.round(r.sh * scale));

    const canvas = document.createElement('canvas');
    if (r.rotate === 90 || r.rotate === 270) {
      canvas.width = dh;
      canvas.height = dw;
    } else {
      canvas.width = dw;
      canvas.height = dh;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    if (r.contrast) {
      ctx.filter = 'grayscale(100%) contrast(155%)';
    }
    ctx.save();
    if (r.rotate === 90) {
      ctx.translate(canvas.width, 0);
      ctx.rotate(Math.PI / 2);
    } else if (r.rotate === 270) {
      ctx.translate(0, canvas.height);
      ctx.rotate(-Math.PI / 2);
    }
    ctx.drawImage(img, r.sx, r.sy, r.sw, r.sh, 0, 0, dw, dh);
    ctx.restore();
    variants.push(canvas);
  }
  return variants;
}

async function tryNativeBarcodeDetector(source) {
  if (typeof window === 'undefined' || !('BarcodeDetector' in window)) return null;
  try {
    const detector = new window.BarcodeDetector({
      formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'qr_code'],
    });
    const results = await detector.detect(source);
    if (results && results.length > 0 && results[0].rawValue) {
      return results[0].rawValue;
    }
  } catch {
    // Fallback to ZXing / html5-qrcode
  }
  return null;
}

async function tryHtml5ScanFile(elementId, file) {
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
 * Robust multi-strategy barcode decoder for uploaded photos:
 * 1. Native BarcodeDetector on full image
 * 2. Html5Qrcode.scanFile on full image (non-hidden high-width container)
 * 3. Cropped / rotated / contrast-boosted variants via BarcodeDetector & Html5Qrcode
 * 4. Check-digit-validated OCR fallback (for blurry bars with readable printed digits)
 */
export async function decodeBarcodeFromFile(file, tempElementId = 'file-scanner-temp', onProgress) {
  const img = await loadImageElement(file);

  onProgress?.('Scanning full image...');
  const nativeDirect = await tryNativeBarcodeDetector(img);
  if (nativeDirect) return nativeDirect;

  const direct = await tryHtml5ScanFile(tempElementId, file);
  if (direct) return direct;

  onProgress?.('Enhancing & scanning rotated/cropped regions...');
  const variants = buildCropVariants(img);
  for (let i = 0; i < variants.length; i += 1) {
    const canvas = variants[i];
    const nativeHit = await tryNativeBarcodeDetector(canvas);
    if (nativeHit) return nativeHit;

    try {
      const variantFile = await canvasToFile(canvas, `barcode-pass-${i}.png`);
      const hit = await tryHtml5ScanFile(tempElementId, variantFile);
      if (hit) return hit;
    } catch {
      // Continue to next pass
    }
  }

  // Pass 4: Read printed digits below bars with strict GS1 check-digit verification
  onProgress?.('Checking printed barcode digits...');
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
