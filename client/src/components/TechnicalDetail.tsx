import { useId, useState } from 'react';

interface TechnicalDetailProps {
  explanation: string;
}

export default function TechnicalDetail({ explanation }: TechnicalDetailProps) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const buttonId = `${id}-toggle`;
  const panelId = `${id}-panel`;

  return (
    <div className="mt-3 border-t border-slate-100 dark:border-slate-800 pt-3">
      <button
        id={buttonId}
        onClick={() => setExpanded(!expanded)}
        aria-expanded={expanded}
        aria-controls={panelId}
        className="text-xs font-semibold text-primary hover:text-primary/80 transition-colors flex items-center gap-1"
      >
        <span className="material-symbols-outlined text-sm">
          {expanded ? 'expand_less' : 'expand_more'}
        </span>
        {expanded ? 'Hide technical details' : 'View technical details'}
      </button>
      {expanded && (
        <div
          id={panelId}
          role="region"
          aria-labelledby={buttonId}
          className="mt-2 p-3 bg-slate-50 dark:bg-slate-800 rounded-lg text-xs text-slate-600 dark:text-slate-400 font-mono leading-relaxed border border-slate-100 dark:border-slate-700"
        >
          {explanation}
        </div>
      )}
    </div>
  );
}
