import { useEffect, useRef } from 'react';
import type { LogEntry } from '../analysis/types';

interface ActivityLogProps {
  entries: LogEntry[];
}

export default function ActivityLog({ entries }: ActivityLogProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [entries.length]);

  return (
    <div className="bg-slate-950 rounded-xl overflow-hidden border border-slate-800 shadow-2xl">
      <div className="flex items-center justify-between px-4 py-2 bg-slate-900 border-b border-slate-800">
        <div className="flex gap-1.5">
          <div className="size-3 rounded-full bg-red-500/50" />
          <div className="size-3 rounded-full bg-yellow-500/50" />
          <div className="size-3 rounded-full bg-green-500/50" />
        </div>
        <span className="text-[10px] uppercase font-bold tracking-widest text-slate-500 font-mono">
          Activity Log
        </span>
        <span className="material-symbols-outlined text-slate-500 text-sm">
          terminal
        </span>
      </div>
      <div
        ref={containerRef}
        className="p-4 font-mono text-[13px] leading-relaxed text-slate-300 min-h-40 max-h-60 overflow-y-auto"
      >
        {entries.length === 0 ? (
          <div className="flex gap-2">
            <span className="text-slate-600">[{formatTime(Date.now())}]</span>
            <span className="text-blue-400">[INFO]</span>
            <span>Waiting for analysis to begin...</span>
          </div>
        ) : (
          entries.map((entry, i) => (
            <div key={i} className="flex gap-2">
              <span className="text-slate-600 shrink-0">
                [{formatTime(entry.timestamp)}]
              </span>
              <span className={getLevelColor(entry.level)} >
                [{getLevelLabel(entry.level)}]
              </span>
              <span>{entry.message}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function formatTime(timestamp: number): string {
  const d = new Date(timestamp);
  return d.toLocaleTimeString('en-US', { hour12: false });
}

function getLevelColor(level: LogEntry['level']): string {
  switch (level) {
    case 'warn':
      return 'text-yellow-400';
    case 'detail':
      return 'text-primary font-bold';
    default:
      return 'text-blue-400';
  }
}

function getLevelLabel(level: LogEntry['level']): string {
  switch (level) {
    case 'warn':
      return 'WARN';
    case 'detail':
      return 'DETAIL';
    default:
      return 'INFO';
  }
}
