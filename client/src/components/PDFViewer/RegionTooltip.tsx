import { useEffect, useRef, useState } from 'react';
import type { Finding } from '../../analysis/types';

interface RegionTooltipProps {
  finding: Finding;
  position: { x: number; y: number };
  onDismiss: () => void;
}

export default function RegionTooltip({
  finding,
  position,
  onDismiss,
}: RegionTooltipProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [showTechnical, setShowTechnical] = useState(false);

  // Dismiss on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onDismiss();
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [onDismiss]);

  // Dismiss on escape
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onDismiss();
    }
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onDismiss]);

  return (
    <div
      ref={ref}
      className="absolute z-50 w-72 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xl"
      style={{
        left: Math.min(position.x, 300),
        top: position.y + 10,
      }}
      role="dialog"
      aria-label={`Finding details: ${finding.title}`}
    >
      <div className="p-4 space-y-3">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2">
            <SeverityDot severity={finding.severity} />
            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {finding.title}
            </h4>
          </div>
          <button
            onClick={onDismiss}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
            aria-label="Close tooltip"
          >
            <span className="material-symbols-outlined text-base">close</span>
          </button>
        </div>

        {/* User explanation */}
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          {finding.userExplanation}
        </p>

        {/* Region info */}
        {finding.region && (
          <div className="text-[10px] text-slate-400 font-mono">
            Region: ({finding.region.x}, {finding.region.y}) —{' '}
            {finding.region.width}×{finding.region.height}px
          </div>
        )}

        {/* Technical toggle */}
        <button
          onClick={() => setShowTechnical(!showTechnical)}
          className="text-xs font-semibold text-primary hover:text-primary/80 transition-colors flex items-center gap-1"
        >
          <span className="material-symbols-outlined text-sm">
            {showTechnical ? 'expand_less' : 'expand_more'}
          </span>
          {showTechnical ? 'Hide technical details' : 'View technical details'}
        </button>

        {showTechnical && (
          <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-lg text-[11px] text-slate-600 dark:text-slate-400 font-mono leading-relaxed border border-slate-100 dark:border-slate-700">
            {finding.technicalExplanation}
          </div>
        )}
      </div>
    </div>
  );
}

function SeverityDot({ severity }: { severity: Finding['severity'] }) {
  const colorClass = {
    critical: 'bg-red-500',
    high: 'bg-orange-500',
    medium: 'bg-amber-500',
    low: 'bg-yellow-500',
    info: 'bg-blue-500',
  }[severity];

  return <div className={`w-2 h-2 rounded-full shrink-0 ${colorClass}`} />;
}
