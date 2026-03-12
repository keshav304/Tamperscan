import type { ReactNode } from 'react';

type BadgeVariant = 'green' | 'yellow' | 'orange' | 'red' | 'blue' | 'slate';

interface BadgeProps {
  variant?: BadgeVariant;
  icon?: string;
  children: ReactNode;
  className?: string;
}

const variantClasses: Record<BadgeVariant, string> = {
  green: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
  yellow:
    'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400',
  orange:
    'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400',
  red: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
  blue: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
  slate:
    'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
};

export default function Badge({
  variant = 'slate',
  icon,
  children,
  className = '',
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider ${variantClasses[variant]} ${className}`}
    >
      {icon && (
        <span className="material-symbols-outlined text-xs" aria-hidden="true">{icon}</span>
      )}
      {children}
    </span>
  );
}
