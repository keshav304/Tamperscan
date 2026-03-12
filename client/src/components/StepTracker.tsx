import type { ModuleId } from '../analysis/types';
import { getModuleLabel } from '../lib/module-labels';

export interface PipelineStep {
  moduleId?: ModuleId;
  name: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped';
  detail?: string;
}

interface StepTrackerProps {
  steps: PipelineStep[];
}

export default function StepTracker({ steps }: StepTrackerProps) {
  return (
    <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
      <h3 className="text-slate-900 dark:text-slate-100 text-lg font-bold mb-6">Pipeline Status</h3>
      <div className="space-y-0">
        {steps.map((step, index) => {
          const isLast = index === steps.length - 1;
          const label = step.moduleId
            ? getModuleLabel(step.moduleId).displayName
            : step.name;

          return (
            <div key={step.name + index} className="grid grid-cols-[40px_1fr]">
              <div className="flex flex-col items-center">
                <StepIcon status={step.status} aria-label={`Step status: ${step.status}`} />
                {!isLast && (
                  <div
                    aria-hidden="true"
                    className={`w-0.5 h-10 ${
                      step.status === 'completed'
                        ? 'bg-green-500/30'
                        : step.status === 'running'
                          ? 'bg-primary/30'
                          : 'bg-slate-200'
                    }`}
                  />
                )}
              </div>
              <div className={`${isLast ? '' : 'pb-6'} px-4`}>
                <p
                  className={`font-semibold ${
                    step.status === 'running'
                      ? 'text-primary font-bold'
                      : step.status === 'completed'
                        ? 'text-slate-900 dark:text-slate-100'
                        : step.status === 'failed'
                          ? 'text-red-600 dark:text-red-400'
                          : step.status === 'skipped'
                            ? 'text-slate-400 dark:text-slate-500'
                            : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {label}
                </p>
                {step.detail && (
                  <p
                    className={`text-sm ${
                      step.status === 'running'
                        ? 'text-slate-500 dark:text-slate-400'
                        : step.status === 'completed'
                          ? 'text-slate-500 dark:text-slate-400 italic font-mono'
                          : step.status === 'failed'
                            ? 'text-red-400'
                            : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {step.detail}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function StepIcon({ status, ...props }: { status: PipelineStep['status'] } & React.HTMLAttributes<HTMLDivElement>) {
  switch (status) {
    case 'completed':
      return (
        <div {...props} className="size-8 rounded-full bg-green-100 dark:bg-green-900/40 text-green-600 dark:text-green-400 flex items-center justify-center z-10">
          <span className="material-symbols-outlined text-[20px]">check_circle</span>
        </div>
      );
    case 'running':
      return (
        <div {...props} className="size-8 rounded-full bg-primary/20 text-primary flex items-center justify-center z-10 border border-primary/50 animate-pulse">
          <span className="material-symbols-outlined text-[20px]">sync</span>
        </div>
      );
    case 'failed':
      return (
        <div {...props} className="size-8 rounded-full bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-400 flex items-center justify-center z-10">
          <span className="material-symbols-outlined text-[20px]">error</span>
        </div>
      );
    case 'skipped':
      return (
        <div {...props} className="size-8 rounded-full bg-yellow-100 dark:bg-yellow-900/40 text-yellow-600 dark:text-yellow-400 flex items-center justify-center z-10">
          <span className="material-symbols-outlined text-[20px]">warning</span>
        </div>
      );
    default:
      return (
        <div {...props} className="size-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 flex items-center justify-center z-10">
          <span className="material-symbols-outlined text-[20px]">pending</span>
        </div>
      );
  }
}
