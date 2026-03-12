import type { Finding } from '../analysis/types';
import TechnicalDetail from './TechnicalDetail';

interface FindingCardProps {
  finding: Finding;
}

export default function FindingCard({ finding }: FindingCardProps) {
  return (
    <div
      className={`p-5 rounded-xl border shadow-sm ${getSeverityBorder(finding.severity)}`}
      role="article"
      aria-label={`${finding.severity} finding: ${finding.title}`}
    >
      <div className="flex items-start gap-3">
        <SeverityBadge severity={finding.severity} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
              {finding.title}
            </h4>
            {finding.page && (
              <span className="text-xs text-slate-400 font-mono">
                Page {finding.page}
              </span>
            )}
          </div>
          <p className="text-slate-600 dark:text-slate-400 text-sm mt-2 leading-relaxed">
            {finding.userExplanation}
          </p>
          <TechnicalDetail explanation={finding.technicalExplanation} />
        </div>
      </div>
    </div>
  );
}

function SeverityBadge({ severity }: { severity: Finding['severity'] }) {
  const config = getSeverityConfig(severity);
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 ${config.classes}`}
    >
      <span className="material-symbols-outlined text-xs" aria-hidden="true">{config.icon}</span>
      {severity}
    </span>
  );
}

function getSeverityConfig(severity: Finding['severity']) {
  switch (severity) {
    case 'critical':
      return {
        classes: 'bg-red-100 text-red-700',
        icon: 'error',
      };
    case 'high':
      return {
        classes: 'bg-orange-100 text-orange-700',
        icon: 'warning',
      };
    case 'medium':
      return {
        classes: 'bg-amber-100 text-amber-700',
        icon: 'warning',
      };
    case 'low':
      return {
        classes: 'bg-yellow-100 text-yellow-700',
        icon: 'info',
      };
    default:
      return {
        classes: 'bg-blue-100 text-blue-700',
        icon: 'info',
      };
  }
}

function getSeverityBorder(severity: Finding['severity']): string {
  switch (severity) {
    case 'critical':
      return 'border-red-200 dark:border-red-800 bg-white dark:bg-slate-900 hover:border-red-300 dark:hover:border-red-700';
    case 'high':
      return 'border-orange-200 dark:border-orange-800 bg-white dark:bg-slate-900 hover:border-orange-300 dark:hover:border-orange-700';
    case 'medium':
      return 'border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-900 hover:border-amber-300 dark:hover:border-amber-700';
    case 'low':
      return 'border-yellow-200 dark:border-yellow-800 bg-white dark:bg-slate-900 hover:border-yellow-300 dark:hover:border-yellow-700';
    default:
      return 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700';
  }
}
