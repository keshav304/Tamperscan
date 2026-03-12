import { useState } from 'react';
import {
  isAnalyticsOptedIn,
  setAnalyticsOptIn,
  getCollectedFields,
  getNeverCollectedFields,
} from '../lib/analytics';

interface AnalyticsOptInProps {
  onClose?: () => void;
}

export default function AnalyticsOptIn({ onClose }: AnalyticsOptInProps) {
  const [optedIn, setOptedIn] = useState(isAnalyticsOptedIn);
  const [showDetails, setShowDetails] = useState(false);

  function handleToggle() {
    const newValue = !optedIn;
    setOptedIn(newValue);
    setAnalyticsOptIn(newValue);
  }

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-sm max-w-lg w-full">
      <div className="flex items-start gap-3 mb-4">
        <div className="bg-primary/10 dark:bg-primary/20 rounded-lg p-2 shrink-0">
          <span className="material-symbols-outlined text-primary text-xl">
            analytics
          </span>
        </div>
        <div>
          <h3 className="font-bold text-slate-900 dark:text-slate-100 text-lg">
            Help Improve TamperScan
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Share anonymous usage data to help us improve scan accuracy and performance.
            <strong className="text-slate-700 dark:text-slate-300">
              {' '}
              No document content is ever collected.
            </strong>
          </p>
        </div>
      </div>

      {/* Toggle */}
      <div className="flex items-center justify-between py-3 px-4 bg-slate-50 dark:bg-slate-800/50 rounded-lg mb-4">
        <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">
          Anonymous Analytics
        </span>
        <button
          onClick={handleToggle}
          role="switch"
          aria-checked={optedIn}
          aria-label="Anonymous Analytics"
          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
            optedIn ? 'bg-primary' : 'bg-slate-300 dark:bg-slate-600'
          }`}
        >
          <span
            className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
              optedIn ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      {/* Details Toggle */}
      <button
        onClick={() => setShowDetails(!showDetails)}
        className="flex items-center gap-1 text-xs font-semibold text-primary hover:underline mb-3"
      >
        <span className="material-symbols-outlined text-sm">
          {showDetails ? 'expand_less' : 'expand_more'}
        </span>
        {showDetails ? 'Hide details' : 'What do we collect?'}
      </button>

      {showDetails && (
        <div className="space-y-4 text-xs">
          {/* Collected */}
          <div>
            <h4 className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2 flex items-center gap-1">
              <span className="material-symbols-outlined text-green-500 text-sm">
                check_circle
              </span>
              Collected (when opted in)
            </h4>
            <ul className="space-y-1 text-slate-500 dark:text-slate-400">
              {getCollectedFields().map((field) => (
                <li key={field} className="flex items-center gap-2">
                  <span className="w-1 h-1 rounded-full bg-slate-300 dark:bg-slate-600" />
                  {field}
                </li>
              ))}
            </ul>
          </div>

          {/* Never Collected */}
          <div>
            <h4 className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2 flex items-center gap-1">
              <span className="material-symbols-outlined text-red-500 text-sm">
                block
              </span>
              Never Collected
            </h4>
            <ul className="space-y-1 text-slate-500 dark:text-slate-400">
              {getNeverCollectedFields().map((field) => (
                <li key={field} className="flex items-center gap-2">
                  <span className="w-1 h-1 rounded-full bg-red-300 dark:bg-red-700" />
                  {field}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Close button */}
      {onClose && (
        <div className="mt-4 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-bold text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
          >
            Done
          </button>
        </div>
      )}
    </div>
  );
}
