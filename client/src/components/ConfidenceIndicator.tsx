import type { ScoreConfidence, EvidenceStrength } from '../analysis/types';

interface ConfidenceIndicatorProps {
  confidence: ScoreConfidence;
  evidenceStrength: EvidenceStrength;
  layout?: 'inline' | 'stacked';
}

function getConfidenceConfig(confidence: ScoreConfidence) {
  switch (confidence) {
    case 'high':
      return { label: 'High', color: 'text-green-600 dark:text-green-400', bg: 'bg-green-100 dark:bg-green-900/30', dots: 3 };
    case 'medium':
      return { label: 'Medium', color: 'text-yellow-600 dark:text-yellow-400', bg: 'bg-yellow-100 dark:bg-yellow-900/30', dots: 2 };
    case 'low':
      return { label: 'Low', color: 'text-red-600 dark:text-red-400', bg: 'bg-red-100 dark:bg-red-900/30', dots: 1 };
  }
}

function getStrengthConfig(strength: EvidenceStrength) {
  switch (strength) {
    case 'strong':
      return { label: 'Strong', color: 'text-green-600 dark:text-green-400', bars: 3 };
    case 'moderate':
      return { label: 'Moderate', color: 'text-yellow-600 dark:text-yellow-400', bars: 2 };
    case 'weak':
      return { label: 'Weak', color: 'text-red-600 dark:text-red-400', bars: 1 };
  }
}

export default function ConfidenceIndicator({
  confidence,
  evidenceStrength,
  layout = 'inline',
}: ConfidenceIndicatorProps) {
  const confConfig = getConfidenceConfig(confidence);
  const strConfig = getStrengthConfig(evidenceStrength);

  const containerClass = layout === 'inline'
    ? 'flex flex-wrap items-center gap-4'
    : 'flex flex-col gap-3';

  return (
    <div className={containerClass} role="group" aria-label="Score confidence indicators">
      {/* Confidence */}
      <div className="flex items-center gap-2">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Confidence:</span>
        <div className="flex items-center gap-1.5">
          <div className="flex gap-0.5" aria-label={`Confidence level: ${confConfig.label}`}>
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className={`w-2 h-2 rounded-full ${
                  i <= confConfig.dots
                    ? confConfig.color.replace(/text-/g, 'bg-')
                    : 'bg-slate-200 dark:bg-slate-700'
                }`}
              />
            ))}
          </div>
          <span className={`text-xs font-bold ${confConfig.color}`}>
            {confConfig.label}
          </span>
        </div>
      </div>

      {/* Evidence Strength */}
      <div className="flex items-center gap-2">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Evidence:</span>
        <div className="flex items-center gap-1.5">
          <div className="flex gap-0.5 items-end" aria-label={`Evidence strength: ${strConfig.label}`}>
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className={`w-1.5 rounded-sm ${
                  i <= strConfig.bars
                    ? strConfig.color.replace(/text-/g, 'bg-')
                    : 'bg-slate-200 dark:bg-slate-700'
                }`}
                style={{ height: `${8 + i * 3}px` }}
              />
            ))}
          </div>
          <span className={`text-xs font-bold ${strConfig.color}`}>
            {strConfig.label}
          </span>
        </div>
      </div>
    </div>
  );
}
