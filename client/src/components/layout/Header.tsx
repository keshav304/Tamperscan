import { useState } from 'react';
import { Link } from 'react-router-dom';

export default function Header() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  function toggleMobileMenu() {
    setIsMobileMenuOpen((prev) => !prev);
  }

  return (
    <header className="flex flex-col border-b border-solid border-slate-200 bg-white sticky top-0 z-50">
      <div className="flex items-center justify-between whitespace-nowrap px-6 md:px-20 py-4">
      <Link to="/" className="flex items-center gap-3">
        <div className="text-primary flex items-center justify-center">
          <span className="material-symbols-outlined text-3xl">biotech</span>
        </div>
        <h2 className="text-slate-900 text-xl font-bold leading-tight tracking-tight">
          PDF Forensic
        </h2>
      </Link>
      <div className="hidden md:flex flex-1 justify-end gap-10 items-center">
        <nav className="flex items-center gap-8">
          <a className="text-slate-600 text-sm font-medium hover:text-primary transition-colors" href="#features">
            Features
          </a>
          <a className="text-slate-600 text-sm font-medium hover:text-primary transition-colors" href="#methodology">
            Methodology
          </a>
          <a className="text-slate-600 text-sm font-medium hover:text-primary transition-colors" href="#faq">
            FAQ
          </a>
        </nav>
        <Link
          to="/scan"
          className="flex min-w-[120px] cursor-pointer items-center justify-center rounded-lg h-10 px-5 bg-primary text-white text-sm font-bold tracking-tight hover:brightness-110 transition-all"
        >
          Analyze a PDF
        </Link>
      </div>
      <div className="md:hidden">
        <button
          type="button"
          onClick={toggleMobileMenu}
          aria-label="Open main menu"
          aria-expanded={isMobileMenuOpen}
          className="focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
        >
          <span className="material-symbols-outlined text-slate-900">menu</span>
        </button>
      </div>
      </div>
      {isMobileMenuOpen && (
        <nav className="md:hidden px-6 pb-4 flex flex-col gap-3">
          <a className="text-slate-600 text-sm font-medium hover:text-primary transition-colors" href="#features">Features</a>
          <a className="text-slate-600 text-sm font-medium hover:text-primary transition-colors" href="#methodology">Methodology</a>
          <a className="text-slate-600 text-sm font-medium hover:text-primary transition-colors" href="#faq">FAQ</a>
          <Link to="/scan" className="flex items-center justify-center rounded-lg h-10 px-5 bg-primary text-white text-sm font-bold tracking-tight hover:brightness-110 transition-all">
            Analyze a PDF
          </Link>
        </nav>
      )}
    </header>
  );
}
