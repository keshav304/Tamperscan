/**
 * Performance Monitor — §10.9, §11.1
 *
 * Provides memory watchdog, per-module timeout enforcement,
 * analysis-level timeout, and OffscreenCanvas support detection/fallback.
 */

/** Memory watchdog threshold — 800 MB JS heap (Chrome only) — §10.9 */
const MEMORY_THRESHOLD_BYTES = 800 * 1024 * 1024;

/** Per-module timeout — 60 seconds — §11.1 */
export const MODULE_TIMEOUT_MS = 60_000;

/** Total analysis timeout — 5 minutes — §11.1 */
export const ANALYSIS_TIMEOUT_MS = 5 * 60 * 1000;

/** Max page canvas dimension — §11.1 */
export const MAX_CANVAS_DIMENSION = 4096;

/**
 * Check memory pressure (Chrome only) — §10.9
 * Returns true if JS heap exceeds 800 MB threshold.
 * On non-Chrome browsers where the API is unavailable, returns false (no-op).
 */
export function checkMemoryPressure(): boolean {
  const perf = performance as unknown as {
    memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number };
  };
  if (!perf.memory) return false;
  return perf.memory.usedJSHeapSize > MEMORY_THRESHOLD_BYTES;
}

/**
 * Get current memory usage info (Chrome only).
 * Returns null on non-Chrome browsers.
 */
export function getMemoryUsage(): { usedMB: number; limitMB: number; pct: number } | null {
  const perf = performance as unknown as {
    memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number };
  };
  if (!perf.memory) return null;
  const usedMB = Math.round(perf.memory.usedJSHeapSize / (1024 * 1024));
  const limitMB = Math.round(perf.memory.jsHeapSizeLimit / (1024 * 1024));
  return { usedMB, limitMB, pct: Math.round((usedMB / limitMB) * 100) };
}

/**
 * Wrap a module's analyze() call with a per-module timeout (60s) — §11.1
 * If the module doesn't complete within the timeout, the promise rejects.
 */
export function withModuleTimeout<T>(
  promise: Promise<T>,
  moduleDisplayName: string,
  timeoutMs: number = MODULE_TIMEOUT_MS
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new ModuleTimeoutError(moduleDisplayName, timeoutMs));
    }, timeoutMs);

    promise
      .then((result) => {
        clearTimeout(timer);
        resolve(result);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

export class ModuleTimeoutError extends Error {
  constructor(moduleName: string, timeoutMs: number) {
    super(
      `Module "${moduleName}" timed out after ${Math.round(timeoutMs / 1000)}s`
    );
    this.name = 'ModuleTimeoutError';
  }
}

/**
 * Check if the analysis has exceeded the 5-minute total timeout — §11.1
 */
export function isAnalysisTimedOut(startTime: number): boolean {
  return Date.now() - startTime > ANALYSIS_TIMEOUT_MS;
}

/**
 * Check OffscreenCanvas support — §11.2
 * Returns true if OffscreenCanvas is available for worker-based rendering.
 */
export function supportsOffscreenCanvas(): boolean {
  return typeof OffscreenCanvas !== 'undefined';
}

/**
 * Clamp canvas dimensions to the max allowed size — §11.1
 * Prevents browser crashes from overly large canvases.
 */
export function clampCanvasDimensions(
  width: number,
  height: number
): { width: number; height: number; scale: number } {
  if (width <= MAX_CANVAS_DIMENSION && height <= MAX_CANVAS_DIMENSION) {
    return { width, height, scale: 1 };
  }

  const scale = Math.min(
    MAX_CANVAS_DIMENSION / width,
    MAX_CANVAS_DIMENSION / height
  );

  return {
    width: Math.floor(width * scale),
    height: Math.floor(height * scale),
    scale,
  };
}

/**
 * Release a canvas to free GPU/memory resources.
 * Sets dimensions to 0 to ensure the browser releases the backing store.
 */
export function releaseCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}
