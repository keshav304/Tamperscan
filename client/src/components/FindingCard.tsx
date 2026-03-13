import type { Finding, EvidenceItem } from '../analysis/types';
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
          {finding.whyItMatters && (
            <div className="mt-2 flex items-start gap-1.5 text-sm">
              <span className="material-symbols-outlined text-amber-500 text-base mt-0.5 shrink-0" aria-hidden="true">lightbulb</span>
              <p className="text-slate-700 dark:text-slate-300 italic">
                {finding.whyItMatters}
              </p>
            </div>
          )}
          {finding.evidenceItems && finding.evidenceItems.length > 0 && (
            <EvidencePanel items={finding.evidenceItems} />
          )}
          <TechnicalDetail explanation={finding.technicalExplanation} />
        </div>
      </div>
    </div>
  );
}

function EvidencePanel({ items }: { items: EvidenceItem[] }) {
  return (
    <div className="mt-3 rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden text-xs">
      <div className="bg-slate-50 dark:bg-slate-800 px-3 py-1.5 font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[10px] flex items-center gap-1">
        <span className="material-symbols-outlined text-sm">data_object</span>
        Evidence Details
      </div>
      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {items.map((item, i) => (
          <div key={i} className="flex gap-2 px-3 py-2 items-start">
            <EvidenceIcon type={item.type} />
            <span className="text-slate-500 dark:text-slate-400 font-medium shrink-0 min-w-[90px]">
              {item.label}:
            </span>
            <span className={`font-mono break-all ${getEvidenceValueColor(item.type)}`}>
              {item.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function EvidenceIcon({ type }: { type?: EvidenceItem['type'] }) {
  const iconMap: Record<string, { icon: string; color: string }> = {
    expected: { icon: 'check_circle', color: 'text-green-500' },
    found: { icon: 'error', color: 'text-red-500' },
    comparison: { icon: 'compare_arrows', color: 'text-blue-500' },
    warning: { icon: 'warning', color: 'text-amber-500' },
    detail: { icon: 'info', color: 'text-slate-400' },
  };
  const config = iconMap[type ?? 'detail'] ?? iconMap.detail!;
  return (
    <span className={`material-symbols-outlined text-sm mt-0.5 shrink-0 ${config.color}`} aria-hidden="true">
      {config.icon}
    </span>
  );
}

function getEvidenceValueColor(type?: EvidenceItem['type']): string {
  switch (type) {
    case 'expected':
      return 'text-green-700 dark:text-green-400';
    case 'found':
      return 'text-red-700 dark:text-red-400';
    case 'warning':
      return 'text-amber-700 dark:text-amber-400';
    case 'comparison':
      return 'text-blue-700 dark:text-blue-400';
    default:
      return 'text-slate-700 dark:text-slate-300';
  }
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
