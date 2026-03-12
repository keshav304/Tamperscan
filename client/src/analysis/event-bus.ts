import type { AnalysisProgressEvent, ProgressEventType } from './types';

type EventHandler = (event: AnalysisProgressEvent) => void;

export class EventBus {
  private listeners = new Map<ProgressEventType, Set<EventHandler>>();
  private allListeners = new Set<EventHandler>();

  on(type: ProgressEventType, handler: EventHandler): () => void {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, new Set());
    }
    this.listeners.get(type)!.add(handler);
    return () => this.off(type, handler);
  }

  onAll(handler: EventHandler): () => void {
    this.allListeners.add(handler);
    return () => this.allListeners.delete(handler);
  }

  off(type: ProgressEventType, handler: EventHandler): void {
    this.listeners.get(type)?.delete(handler);
  }

  emit(type: ProgressEventType, data: AnalysisProgressEvent['data'] = {}): void {
    const event: AnalysisProgressEvent = {
      type,
      timestamp: Date.now(),
      data,
    };

    // Notify type-specific listeners
    const handlers = this.listeners.get(type);
    if (handlers) {
      for (const handler of handlers) {
        handler(event);
      }
    }

    // Notify wildcard listeners
    for (const handler of this.allListeners) {
      handler(event);
    }
  }

  removeAllListeners(): void {
    this.listeners.clear();
    this.allListeners.clear();
  }
}

// Singleton for the application
export const eventBus = new EventBus();
