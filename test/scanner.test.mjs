// IMEI checks for the camera scanner. Run with: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { luhnOk, isImei, imeiFrom, canScan, scanBarcode } from '../public/js/scanner.js';

test('IMEI check digit', () => {
  assert.ok(luhnOk('356938035643809'));   // a published sample IMEI
  assert.ok(luhnOk('490154203237518'));
  assert.ok(!luhnOk('356938035643808'));  // one digit off
  assert.ok(isImei('356938035643809'));
  assert.ok(!isImei('35693803564380'), '14 digits');
  assert.ok(!isImei('3569380356438090'), '16 digits');
  assert.ok(!isImei('ABC938035643809'));
});
test('IMEI from scanned barcode text', () => {
  assert.equal(imeiFrom('356938035643809'), '356938035643809');
  assert.equal(imeiFrom('IMEI1:356938035643809'), '356938035643809');
  assert.equal(imeiFrom('IMEI 1: 356938035643808 / IMEI 2: 490154203237518'), '490154203237518', 'first valid one');
  assert.equal(imeiFrom('8901234567890'), null, 'EAN product code');
  assert.equal(imeiFrom('R58N91ABCDE'), null, 'serial number');
  assert.equal(imeiFrom('35693803564380912'), null, 'part of a longer number');
});
test('scanning only offered in the Android app', async () => {
  globalThis.window = {};
  assert.equal(canScan(), false);
  await assert.rejects(scanBarcode(), /Android app/);
  window.Capacitor = { isNativePlatform: () => true, Plugins: { BarcodeScanner: {
    isGoogleBarcodeScannerModuleAvailable: async () => ({ available: true }),
    scan: async ({ formats }) => ({ barcodes: [{ rawValue: formats.includes('EAN_13') ? 'item' : '356938035643809' }] })
  } } };
  assert.equal(canScan(), true);
  assert.equal(await scanBarcode({ formats: ['CODE_128'] }), '356938035643809');
  window.Capacitor.Plugins.BarcodeScanner.scan = async () => { throw new Error('scan canceled.'); };
  assert.equal(await scanBarcode(), null, 'closing the scanner is not an error');
  delete globalThis.window;
});
