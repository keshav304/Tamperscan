import type { DeviceCapabilities } from './types';

export interface BrowserSupport {
  supported: boolean;
  warnings: string[];
  missingFeatures: string[];
}

export async function detectCapabilities(): Promise<DeviceCapabilities> {
  const webgl = detectWebGL();
  const wasm = typeof WebAssembly !== 'undefined';
  const hardwareConcurrency = navigator.hardwareConcurrency || 2;
  const deviceMemoryGB = (navigator as { deviceMemory?: number }).deviceMemory ?? null;
  const offscreenCanvas = typeof OffscreenCanvas !== 'undefined';
  const sharedArrayBuffer = typeof SharedArrayBuffer !== 'undefined';
  const indexedDB = 'indexedDB' in window;
  const serviceWorker = 'serviceWorker' in navigator;

  const tier = computeTier(hardwareConcurrency, deviceMemoryGB, webgl);

  return {
    webgl,
    wasm,
    hardwareConcurrency,
    deviceMemoryGB,
    offscreenCanvas,
    sharedArrayBuffer,
    indexedDB,
    serviceWorker,
    tier,
  };
}

/**
 * Browser support detection — §15.3 Decision 5
 * Checks whether the current browser meets minimum requirements for TamperScan.
 * Returns warnings for degraded features and critical missing features.
 */
export function detectBrowserSupport(): BrowserSupport {
  const warnings: string[] = [];
  const missingFeatures: string[] = [];

  // Check Canvas 2D (required)
  try {
    const canvas = document.createElement('canvas');
    if (!canvas.getContext('2d')) {
      missingFeatures.push('Canvas 2D rendering is not available');
    }
  } catch {
    missingFeatures.push('Canvas API is not available');
  }

  // Check File API (required)
  if (typeof File === 'undefined' || typeof FileReader === 'undefined') {
    missingFeatures.push('File API is not available');
  }

  // Check Web Workers (required)
  if (typeof Worker === 'undefined') {
    missingFeatures.push('Web Workers are not available');
  }

  // Check ArrayBuffer (required)
  if (typeof ArrayBuffer === 'undefined') {
    missingFeatures.push('ArrayBuffer is not available');
  }

  // Check WebAssembly (degraded without it)
  if (typeof WebAssembly === 'undefined') {
    warnings.push('WebAssembly is not available — OpenCV and some analysis modules will be skipped');
  }

  // Check WebGL (degraded without it)
  if (!detectWebGL()) {
    warnings.push('WebGL is not available — ML-based detection will be skipped');
  }

  // Check Service Worker (degraded without it)
  if (!('serviceWorker' in navigator)) {
    warnings.push('Service Workers are not available — assets will not be cached for offline use');
  }

  // Check IndexedDB (degraded without it)
  if (!('indexedDB' in window)) {
    warnings.push('IndexedDB is not available — models and results will not be cached');
  }

  // Check OffscreenCanvas (degraded without it)
  if (typeof OffscreenCanvas === 'undefined') {
    warnings.push('OffscreenCanvas is not available — rendering will use main thread');
  }

  return {
    supported: missingFeatures.length === 0,
    warnings,
    missingFeatures,
  };
}

function detectWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    return gl !== null;
  } catch {
    return false;
  }
}

function computeTier(
  cores: number,
  memoryGB: number | null,
  webgl: boolean
): 'low' | 'medium' | 'high' {
  const effectiveMemory = memoryGB ?? 4;

  if (cores >= 8 && effectiveMemory >= 8 && webgl) {
    return 'high';
  }
  if (cores < 4 || effectiveMemory < 4 || !webgl) {
    return 'low';
  }
  return 'medium';
}
