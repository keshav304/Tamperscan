import { useState } from 'react';

interface TechnicalDetailProps {
  explanation: string;
}

export default function TechnicalDetail({ explanation }: TechnicalDetailProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="mt-3 border-t border-slate-100 dark:border-slate-800 pt-3">
      <button
        onClick={() => setExpanded(!expanded)}
        className="text-xs font-semibold text-primary hover:text-primary/80 transition-colors flex items-center gap-1"
      >
        <span className="material-symbols-outlined text-sm">
          {expanded ? 'expand_less' : 'expand_more'}
        </span>
        {expanded ? 'Hide technical details' : 'View technical details'}
      </button>
      {expanded && (
        <div className="mt-2 p-3 bg-slate-50 dark:bg-slate-800 rounded-lg text-xs text-slate-600 dark:text-slate-400 font-mono leading-relaxed border border-slate-100 dark:border-slate-700">
          {explanation}
        </div>
      )}
    </div>
  );
}
