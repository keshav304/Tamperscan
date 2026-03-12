import type { TimelineEntry } from '../analysis/types';

interface ScanTimelineProps {
  entries: TimelineEntry[];
}

export default function ScanTimeline({ entries }: ScanTimelineProps) {
  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
      <h3 className="font-bold text-slate-900 dark:text-slate-100 mb-6">Scan Timeline</h3>
      {entries.length === 0 ? (
        <p className="text-slate-400 text-sm">No timeline entries yet.</p>
      ) : (
        <div className="relative pl-6 border-l-2 border-slate-100 dark:border-slate-800 space-y-4">
          {entries.map((entry, i) => (
            <div key={i} className="relative">
              <div
                className={`absolute -left-[25px] top-0.5 h-3 w-3 rounded-full border-[3px] border-white dark:border-slate-900 ${getStatusDotColor(entry.status)}`}
              />
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-3">
                  <span className="text-xs text-slate-400 font-mono w-12">
                    {entry.elapsed}
                  </span>
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    {entry.label}
                  </p>
                </div>
                <StatusBadge status={entry.status} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function getStatusDotColor(status: TimelineEntry['status']): string {
  switch (status) {
    case 'completed':
      return 'bg-green-500';
    case 'started':
      return 'bg-primary';
    case 'failed':
      return 'bg-red-500';
    case 'skipped':
      return 'bg-amber-500';
    default:
      return 'bg-slate-300';
  }
}

function StatusBadge({ status }: { status: TimelineEntry['status'] }) {
  switch (status) {
    case 'completed':
      return (
        <span className="text-green-600 material-symbols-outlined text-base">
          check_circle
        </span>
      );
    case 'started':
      return (
        <span className="text-primary material-symbols-outlined text-base animate-spin">
          sync
        </span>
      );
    case 'failed':
      return (
        <span className="text-red-500 text-[10px] font-bold">Failed</span>
      );
    case 'skipped':
      return (
        <span className="text-amber-500 text-[10px] font-bold">Skipped</span>
      );
    default:
      return null;
  }
}
