import { Link } from 'react-router-dom';
import { useTheme } from '../../hooks/useTheme';

export default function Header() {
  const { theme, toggleTheme } = useTheme();

  return (
    <header className="flex items-center justify-between whitespace-nowrap border-b border-solid border-slate-200 dark:border-slate-800 px-6 md:px-20 py-4 bg-white dark:bg-slate-900 sticky top-0 z-50">
      <Link to="/" className="flex items-center gap-3">
        <div className="text-primary flex items-center justify-center">
          <span className="material-symbols-outlined text-3xl">biotech</span>
        </div>
        <h2 className="text-slate-900 dark:text-slate-100 text-xl font-bold leading-tight tracking-tight">
          PDF Forensic
        </h2>
      </Link>
      <div className="hidden md:flex flex-1 justify-end gap-10 items-center">
        <nav className="flex items-center gap-8">
          <a className="text-slate-600 dark:text-slate-400 text-sm font-medium hover:text-primary transition-colors" href="#features">
            Features
          </a>
          <a className="text-slate-600 dark:text-slate-400 text-sm font-medium hover:text-primary transition-colors" href="#methodology">
            Methodology
          </a>
          <a className="text-slate-600 dark:text-slate-400 text-sm font-medium hover:text-primary transition-colors" href="#faq">
            FAQ
          </a>
        </nav>
        <button
          onClick={toggleTheme}
          className="flex items-center justify-center rounded-lg h-10 w-10 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
          aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
        >
          <span className="material-symbols-outlined text-lg">
            {theme === 'light' ? 'dark_mode' : 'light_mode'}
          </span>
        </button>
        <Link
          to="/scan"
          className="flex min-w-[120px] cursor-pointer items-center justify-center rounded-lg h-10 px-5 bg-primary text-white text-sm font-bold tracking-tight hover:brightness-110 transition-all"
        >
          Analyze a PDF
        </Link>
      </div>
      <div className="md:hidden flex items-center gap-2">
        <button
          onClick={toggleTheme}
          className="flex items-center justify-center rounded-lg h-9 w-9 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
          aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
        >
          <span className="material-symbols-outlined text-lg">
            {theme === 'light' ? 'dark_mode' : 'light_mode'}
          </span>
        </button>
        <span className="material-symbols-outlined text-slate-900 dark:text-slate-100">menu</span>
      </div>
    </header>
  );
}
