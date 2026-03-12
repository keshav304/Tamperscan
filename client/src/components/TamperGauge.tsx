import { useEffect, useState, useRef } from 'react';
import type { ScoreInterpretation } from '../analysis/types';

interface TamperGaugeProps {
  score: number;
  interpretation: ScoreInterpretation;
  animated?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CONFIG = {
  sm: { dim: 120, radius: 50, stroke: 8, fontSize: 'text-2xl', subSize: 'text-[9px]' },
  md: { dim: 160, radius: 65, stroke: 10, fontSize: 'text-4xl', subSize: 'text-xs' },
  lg: { dim: 200, radius: 82, stroke: 12, fontSize: 'text-5xl', subSize: 'text-sm' },
};

function getScoreColorClass(interpretation: ScoreInterpretation): string {
  switch (interpretation) {
    case 'likely_original':
      return 'text-green-500';
    case 'minor_edits':
      return 'text-yellow-500';
    case 'suspicious':
      return 'text-orange-500';
    case 'likely_tampered':
      return 'text-red-500';
  }
}

function getScoreStrokeColor(interpretation: ScoreInterpretation): string {
  switch (interpretation) {
    case 'likely_original':
      return '#22c55e';
    case 'minor_edits':
      return '#eab308';
    case 'suspicious':
      return '#f97316';
    case 'likely_tampered':
      return '#ef4444';
  }
}

export default function TamperGauge({
  score,
  interpretation,
  animated = true,
  size = 'md',
}: TamperGaugeProps) {
  const [displayScore, setDisplayScore] = useState(animated ? 0 : score);
  const fromRef = useRef(displayScore);
  const config = SIZE_CONFIG[size];
  const circumference = 2 * Math.PI * config.radius;
  const progress = displayScore / 100;
  const dashOffset = circumference * (1 - progress);
  const center = config.dim / 2;

  useEffect(() => {
    if (!animated) {
      setDisplayScore(score);
      return;
    }
    let frame: number;
    const duration = 1200;
    const start = performance.now();
    fromRef.current = displayScore;
    const from = fromRef.current;

    function animate(now: number) {
      const elapsed = now - start;
      const t = Math.min(elapsed / duration, 1);
      // ease-out cubic
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayScore(Math.round(from + (score - from) * eased));
      if (t < 1) {
        frame = requestAnimationFrame(animate);
      }
    }

    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [score, animated]);

  return (
    <div
      className="relative flex items-center justify-center shrink-0"
      style={{ width: config.dim, height: config.dim }}
      role="img"
      aria-label={`Tamper score: ${score} out of 100`}
    >
      <svg
        width={config.dim}
        height={config.dim}
        className="transform -rotate-90"
      >
        {/* Background track */}
        <circle
          cx={center}
          cy={center}
          r={config.radius}
          fill="transparent"
          stroke="currentColor"
          strokeWidth={config.stroke}
          className="text-slate-100 dark:text-slate-800"
        />
        {/* Score arc */}
        <circle
          cx={center}
          cy={center}
          r={config.radius}
          fill="transparent"
          stroke={getScoreStrokeColor(interpretation)}
          strokeWidth={config.stroke}
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          className="transition-all duration-1000"
        />
      </svg>
      <div className="absolute flex flex-col items-center">
        <span
          className={`${config.fontSize} font-black ${getScoreColorClass(interpretation)}`}
        >
          {displayScore}
        </span>
        <span
          className={`${config.subSize} font-bold text-slate-400 dark:text-slate-500 uppercase tracking-tighter`}
        >
          / 100
        </span>
      </div>
    </div>
  );
}
