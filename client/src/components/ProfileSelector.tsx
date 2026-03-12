import type { AnalysisProfile } from '../analysis/types';

interface ProfileOption {
  id: AnalysisProfile;
  icon: string;
  title: string;
  subtitle: string;
  description: string;
  duration: string;
  recommended?: boolean;
}

const profiles: ProfileOption[] = [
  {
    id: 'quick',
    icon: 'bolt',
    title: 'Quick',
    subtitle: '',
    description: 'Structure & metadata only',
    duration: '~2–5 sec',
  },
  {
    id: 'standard',
    icon: 'search',
    title: 'Standard',
    subtitle: '(Recommended)',
    description: '+ Text & image verification',
    duration: '~10–30 sec',
    recommended: true,
  },
  {
    id: 'deep',
    icon: 'biotech',
    title: 'Deep',
    subtitle: '',
    description: '+ AI analysis + full forensics',
    duration: '~30–90 sec',
  },
];

interface ProfileSelectorProps {
  selected: AnalysisProfile;
  onChange: (profile: AnalysisProfile) => void;
}

export default function ProfileSelector({ selected, onChange }: ProfileSelectorProps) {
  return (
    <div className="space-y-3">
      <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">Choose scan depth:</p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {profiles.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => onChange(p.id)}
            className={`relative flex flex-col items-center text-center gap-2 p-4 rounded-xl border-2 transition-all cursor-pointer ${
              selected === p.id
                ? 'border-primary bg-primary/5 shadow-md'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600'
            }`}
          >
            {p.recommended && (
              <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 text-[10px] font-bold bg-primary text-white px-2 py-0.5 rounded-full">
                Recommended
              </span>
            )}
            <span className={`material-symbols-outlined text-2xl ${selected === p.id ? 'text-primary' : 'text-slate-500 dark:text-slate-400'}`}>
              {p.icon}
            </span>
            <div>
              <p className={`font-bold text-sm ${selected === p.id ? 'text-primary' : 'text-slate-900 dark:text-slate-100'}`}>
                {p.title}
              </p>
              {p.subtitle && (
                <p className="text-xs text-slate-500 dark:text-slate-400">{p.subtitle}</p>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">{p.description}</p>
            <p className="text-xs font-medium text-slate-400 dark:text-slate-500">{p.duration}</p>
          </button>
        ))}
      </div>
    </div>
  );
}
