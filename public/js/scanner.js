// Camera barcode scanning in the Android app, through Google's barcode scanner (@capacitor-mlkit/barcode-scanning).
// Used for the IMEI of each item on a bill, and for an item's own barcode in the item pop-up.
// A phone box has several barcodes (IMEI 1, IMEI 2, serial number, product code). An IMEI is 15 digits whose last
// digit is a check digit, so anything else that gets scanned is rejected with a message.
const plugin = () => window.Capacitor?.Plugins?.BarcodeScanner;
export const canScan = () => Boolean(window.Capacitor?.isNativePlatform?.() && plugin());

// IMEI barcodes are Code 128 (some brands use Code 39/93). Leaving out EAN/UPC keeps the box's product code from being picked.
export const IMEI_FORMATS = ['CODE_128', 'CODE_39', 'CODE_93'];
export const ITEM_FORMATS = ['CODE_128', 'CODE_39', 'CODE_93', 'EAN_13', 'EAN_8', 'UPC_A', 'UPC_E', 'ITF', 'QR_CODE'];

// Luhn check digit, as used by IMEI numbers.
export function luhnOk(digits) {
  const s = String(digits || '');
  if (!/^\d+$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < s.length; i++) {
    let d = Number(s[s.length - 1 - i]);
    if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  }
  return sum % 10 === 0;
}
export const isImei = value => /^\d{15}$/.test(String(value || '')) && luhnOk(value);
// The IMEI in a scanned barcode: the barcode itself, or a 15-digit number inside it (e.g. "IMEI1:356938035643809").
export function imeiFrom(text) {
  const runs = String(text || '').match(/(?<!\d)\d{15}(?!\d)/g) || [];
  return runs.find(isImei) || null;
}

const GOOGLE_MODULE_COMPLETED = 4, GOOGLE_MODULE_CANCELED = 3, GOOGLE_MODULE_FAILED = 5;
// Google's scanner is a small add-on from Google Play services. It's normally installed with the app; if not, fetch it once.
async function ensureScannerModule(onStatus) {
  const scanner = plugin();
  if (!scanner.isGoogleBarcodeScannerModuleAvailable) return;
  const { available } = await scanner.isGoogleBarcodeScannerModuleAvailable();
  if (available) return;
  onStatus?.('Getting the camera scanner ready (a one-time download from Google)…');
  let listener = null, timer = null;
  try {
    await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('The scanner download is taking too long. Check the internet connection and try again.')), 120000);
      scanner.addListener('googleBarcodeScannerModuleInstallProgress', event => {
        if (event?.state === GOOGLE_MODULE_COMPLETED) resolve();
        if (event?.state === GOOGLE_MODULE_CANCELED || event?.state === GOOGLE_MODULE_FAILED) reject(new Error('Could not download the camera scanner. Check the internet connection and try again.'));
      }).then(handle => { listener = handle; });
      scanner.installGoogleBarcodeScannerModule().catch(reject);
    });
  } finally {
    clearTimeout(timer);
    try { await listener?.remove(); } catch { /* ignore */ }
  }
}

// Opens the camera scanner. Resolves with the scanned text, or null when the scanner was closed without scanning.
export async function scanBarcode({ formats = ITEM_FORMATS, onStatus } = {}) {
  if (!canScan()) throw new Error('Camera scanning works in the Android app.');
  await ensureScannerModule(onStatus);
  try {
    const { barcodes } = await plugin().scan({ formats, autoZoom: true });
    const code = barcodes?.[0];
    return code ? String(code.rawValue ?? code.displayValue ?? '') : null;
  } catch (error) {
    if (/cancel/i.test(String(error?.message || error))) return null;
    throw error;
  }
}
