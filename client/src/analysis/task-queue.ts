/**
 * Task Queue Scheduler — §10.2
 *
 * Priority task queue that manages all analysis work.
 * Supports pause, resume, cancel, reorder, and priority-based scheduling.
 * Enforces concurrency limits and inter-task delays based on device tier (§10.3).
 */
import type { DeviceCapabilities, ModuleId } from './types';

export type TaskPriority = 'high' | 'normal' | 'low';
export type TaskStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
export type WorkerType = 'pdf' | 'ocr' | 'image' | 'ml' | 'main';

export interface AnalysisTask {
  id: string;
  moduleId: ModuleId | 'pipeline';
  priority: TaskPriority;
  workerType: WorkerType;
  execute: () => Promise<unknown>;
  onProgress?: (pct: number) => void;
  onComplete?: (result: unknown) => void;
  onError?: (err: Error) => void;
  status: TaskStatus;
  startedAt?: number;
  completedAt?: number;
  error?: string;
}

export interface QueueStatus {
  queued: number;
  running: number;
  completed: number;
  failed: number;
  cancelled: number;
  isPaused: boolean;
  totalEnqueued: number;
}

const PRIORITY_ORDER: Record<TaskPriority, number> = {
  high: 0,
  normal: 1,
  low: 2,
};

export class TaskQueueScheduler {
  private queue: AnalysisTask[] = [];
  private running: Map<string, AnalysisTask> = new Map();
  private completed: AnalysisTask[] = [];
  private maxConcurrent: number;
  private interTaskDelayMs: number;
  private paused = false;
  private cancelled = false;
  private processing = false;
  private idleResolvers: Array<() => void> = [];

  constructor(capabilities: DeviceCapabilities, pageCount?: number) {
    const cores = capabilities.hardwareConcurrency;
    const tier = capabilities.tier;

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

    // Ensure at least 1 concurrent task
    this.maxConcurrent = Math.max(1, this.maxConcurrent);

    // Large document throttling — §10.3
    // For documents > 30 pages, reduce concurrency by 1
    if (pageCount && pageCount > 30 && this.maxConcurrent > 1) {
      this.maxConcurrent -= 1;
    }
  }

  /** Add a task to the queue, sorted by priority */
  enqueue(task: AnalysisTask): void {
    if (this.cancelled) return;
    task.status = 'queued';
    this.queue.push(task);
    this.queue.sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);
    this.processNext();
  }

  /** Enqueue multiple tasks at once */
  enqueueAll(tasks: AnalysisTask[]): void {
    for (const task of tasks) {
      if (this.cancelled) break;
      task.status = 'queued';
      this.queue.push(task);
    }
    this.queue.sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);
    this.processNext();
  }

  /** Cancel a specific task */
  cancel(taskId: string): void {
    const idx = this.queue.findIndex((t) => t.id === taskId);
    if (idx !== -1) {
      const task = this.queue.splice(idx, 1)[0]!;
      task.status = 'cancelled';
      this.completed.push(task);
    }
  }

  /** Cancel all queued and running tasks */
  cancelAll(): void {
    this.cancelled = true;

    // Cancel all queued tasks
    for (const task of this.queue) {
      task.status = 'cancelled';
      this.completed.push(task);
    }
    this.queue = [];

    // Running tasks will check cancelled flag
    for (const task of this.running.values()) {
      task.status = 'cancelled';
    }

    this.checkIdle();
  }

  /** Pause the queue — running tasks continue, but no new tasks start */
  pause(): void {
    this.paused = true;
  }

  /** Resume processing after a pause */
  resume(): void {
    this.paused = false;
    this.processNext();
  }

  /** Remove queued tasks for a specific module (e.g., when a dependency fails) */
  removeByModule(moduleId: ModuleId): number {
    const toRemove = this.queue.filter((t) => t.moduleId === moduleId);
    for (const task of toRemove) {
      task.status = 'cancelled';
      this.completed.push(task);
    }
    this.queue = this.queue.filter((t) => t.moduleId !== moduleId);
    return toRemove.length;
  }

  /** Get current queue status */
  getQueueStatus(): QueueStatus {
    return {
      queued: this.queue.length,
      running: this.running.size,
      completed: this.completed.filter((t) => t.status === 'completed').length,
      failed: this.completed.filter((t) => t.status === 'failed').length,
      cancelled: this.completed.filter((t) => t.status === 'cancelled').length,
      isPaused: this.paused,
      totalEnqueued:
        this.queue.length +
        this.running.size +
        this.completed.length,
    };
  }

  /** Returns the configured max concurrency */
  getMaxConcurrent(): number {
    return this.maxConcurrent;
  }

  /** Returns the configured inter-task delay */
  getInterTaskDelay(): number {
    return this.interTaskDelayMs;
  }

  /** Returns true if the queue is cancelled */
  isCancelled(): boolean {
    return this.cancelled;
  }

  /** Wait until all tasks have completed or the queue is cancelled */
  async waitForIdle(): Promise<void> {
    if (this.queue.length === 0 && this.running.size === 0) return;
    return new Promise<void>((resolve) => {
      this.idleResolvers.push(resolve);
    });
  }

  private checkIdle(): void {
    if (this.queue.length === 0 && this.running.size === 0 && this.idleResolvers.length > 0) {
      for (const resolve of this.idleResolvers) {
        resolve();
      }
      this.idleResolvers = [];
    }
  }

  private processNext(): void {
    if (this.paused || this.cancelled || this.processing) return;

    this.processing = true;
    try {
      while (
        this.queue.length > 0 &&
        this.running.size < this.maxConcurrent &&
        !this.paused &&
        !this.cancelled
      ) {
        const task = this.queue.shift();
        if (!task) break;
        this.runTask(task);
      }
    } finally {
      this.processing = false;
    }
  }

  private async runTask(task: AnalysisTask): Promise<void> {
    if (this.cancelled) {
      task.status = 'cancelled';
      this.completed.push(task);
      this.checkIdle();
      return;
    }

    task.status = 'running';
    task.startedAt = Date.now();
    this.running.set(task.id, task);

    // Apply inter-task delay for heat protection on lower-tier devices (§10.3)
    if (this.interTaskDelayMs > 0) {
      await delay(this.interTaskDelayMs);
    }

    try {
      const result = await task.execute();
      if (this.cancelled) {
        task.status = 'cancelled';
      } else {
        task.status = 'completed';
        task.completedAt = Date.now();
        task.onComplete?.(result);
      }
    } catch (err) {
      task.status = 'failed';
      task.completedAt = Date.now();
      task.error = String(err);
      task.onError?.(err instanceof Error ? err : new Error(String(err)));
    } finally {
      this.running.delete(task.id);
      this.completed.push(task);
      this.checkIdle();
      this.processNext();
    }
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
