/**
 * Worker Coordinator — §9.4, §10.3
 *
 * Manages worker communication protocol and task scheduling.
 * Coordinates PDF rendering, OCR, image analysis, and ML workers.
 * Enforces concurrency limits based on device tier with heat protection.
 * Supports large document throttling (> 30 pages → reduced concurrency).
 */
import type { DeviceCapabilities, ModuleId } from './types';

export interface WorkerTask {
  id: string;
  moduleId: ModuleId;
  priority: 'high' | 'normal' | 'low';
  execute: () => Promise<unknown>;
}

export class WorkerCoordinator {
  private maxConcurrent: number;
  private interTaskDelayMs: number;
  private activeTasks = 0;
  private cancelled = false;
  private readonly deviceTier: 'low' | 'medium' | 'high';
  private waiters: Array<{ resolve: () => void; reject: (err: Error) => void }> = [];

  constructor(capabilities: DeviceCapabilities, pageCount?: number) {
    const cores = capabilities.hardwareConcurrency;
    const tier = capabilities.tier;
    this.deviceTier = tier;

    // Set concurrency based on device tier — §10.3
    switch (tier) {
      case 'high':
        this.maxConcurrent = Math.min(4, cores);
        this.interTaskDelayMs = 0;
        break;
      case 'medium':
        this.maxConcurrent = Math.min(3, cores - 1);
        this.interTaskDelayMs = 50;
        break;
      case 'low':
      default:
        this.maxConcurrent = Math.min(2, Math.floor(cores / 2));
        this.interTaskDelayMs = 100;
        break;
    }

    // Ensure at least 1 worker
    this.maxConcurrent = Math.max(1, this.maxConcurrent);

    // Large document throttling — §10.3
    // For documents > 30 pages, reduce concurrency by 1 to prevent sustained thermal load
    if (pageCount && pageCount > 30 && this.maxConcurrent > 1) {
      this.maxConcurrent -= 1;
    }
  }

  getDeviceTier(): 'low' | 'medium' | 'high' {
    return this.deviceTier;
  }

  cancel(): void {
    this.cancelled = true;
    // Reject all waiters so blocked tasks can exit immediately
    const err = new CancelledError();
    for (const w of this.waiters) {
      w.reject(err);
    }
    this.waiters = [];
  }

  isCancelled(): boolean {
    return this.cancelled;
  }

  getMaxConcurrent(): number {
    return this.maxConcurrent;
  }

  getInterTaskDelay(): number {
    return this.interTaskDelayMs;
  }

  /**
   * Execute tasks with concurrency control.
   * Tasks are run respecting max concurrent limits with inter-task delays.
   */
  async executeTasks<T>(
    tasks: Array<() => Promise<T>>,
    onProgress?: (completed: number, total: number) => void
  ): Promise<T[]> {
    const results: T[] = new Array(tasks.length);
    let completedCount = 0;

    const runTask = async (taskFn: () => Promise<T>, _index: number): Promise<T> => {
      if (this.cancelled) throw new CancelledError();

      while (this.activeTasks >= this.maxConcurrent) {
        await new Promise<void>((resolve, reject) => {
          this.waiters.push({ resolve, reject });
        });
        if (this.cancelled) throw new CancelledError();
      }

      this.activeTasks++;
      try {
        if (this.interTaskDelayMs > 0) {
          await delay(this.interTaskDelayMs);
        }
        const result = await taskFn();
        completedCount++;
        onProgress?.(completedCount, tasks.length);
        return result;
      } finally {
        this.activeTasks--;
        // Wake the next waiter now that a slot is free
        if (this.waiters.length > 0) {
          this.waiters.shift()!.resolve();
        }
      }
    };

    // Run tasks with bounded concurrency
    const executing: Promise<void>[] = [];
    for (let taskIndex = 0; taskIndex < tasks.length; taskIndex++) {
      const task = tasks[taskIndex]!;
      if (this.cancelled) break;
      const idx = taskIndex;
      const p = runTask(task, idx).then((r) => { results[idx] = r; });
      executing.push(p);

      if (executing.length >= this.maxConcurrent) {
        await Promise.race(executing);
        // Clean up resolved promises
        for (let i = executing.length - 1; i >= 0; i--) {
          const settled = await Promise.race([
            executing[i]!.then(() => true),
            new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 0)),
          ]);
          if (settled) executing.splice(i, 1);
        }
      }
    }

    const settled = await Promise.allSettled(executing);
    const errors = settled
      .filter((s): s is PromiseRejectedResult => s.status === 'rejected')
      .filter((s) => !(s.reason instanceof CancelledError))
      .map((s) => s.reason);
    if (errors.length > 0) {
      throw new Error(`${errors.length} task(s) failed during execution: ${errors.map(String).join('; ')}`);
    }
    return results;
  }
}

export class CancelledError extends Error {
  constructor() {
    super('Operation was cancelled');
    this.name = 'CancelledError';
  }
}

/**
 * Check memory pressure (Chrome only) — §10.9
 */
export function checkMemoryPressure(): boolean {
  const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
  if (!mem) return false;
  return mem.usedJSHeapSize > 800 * 1024 * 1024; // 800 MB threshold
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
