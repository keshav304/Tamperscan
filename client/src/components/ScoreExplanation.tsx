import type { ScoreExplanation } from '../analysis/types';
import { ANALYSIS_DISCLAIMER } from '../analysis/scoring/explainer';

interface ScoreExplanationPanelProps {
  explanation: ScoreExplanation;
}

export default function ScoreExplanationPanel({
  explanation,
}: ScoreExplanationPanelProps) {
  const { userSummary, primarySignals, modulesRan, modulesSkipped, modulesFailed } =
    explanation;

  return (
    <div className="space-y-4">
      {/* Why this score? */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-3 flex items-center gap-2">
          <span className="material-symbols-outlined text-primary text-lg">help</span>
          Why this score?
        </h3>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-4">
          {userSummary}
        </p>
        {primarySignals.length > 0 && (
          <ul className="space-y-2 mb-4" aria-label="Primary signals">
            {primarySignals.map((signal, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300">
                <span className="text-primary mt-0.5">•</span>
                {signal}
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {modulesRan} of {modulesRan + modulesSkipped + modulesFailed} checks ran successfully.
          {modulesSkipped > 0 && ` ${modulesSkipped} skipped.`}
          {modulesFailed > 0 && ` ${modulesFailed} failed.`}
        </p>
      </div>

      {/* Disclaimer */}
      <div
        className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-xl p-4 flex items-start gap-3"
        role="note"
        aria-label="Analysis disclaimer"
      >
        <span className="material-symbols-outlined text-blue-500 dark:text-blue-400 mt-0.5 shrink-0">
          info
        </span>
        <p className="text-xs text-blue-700 dark:text-blue-300 leading-relaxed">
          <strong>Disclaimer:</strong> {ANALYSIS_DISCLAIMER}
        </p>
      </div>
    </div>
  );
}
