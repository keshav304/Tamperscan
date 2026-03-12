import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="bg-white border-t border-slate-200">
      <div className="max-w-[1200px] mx-auto px-6 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-12 mb-12">
          <div className="col-span-1 space-y-4">
            <Link to="/" className="flex items-center gap-3">
              <div className="text-primary flex items-center justify-center">
                <span className="material-symbols-outlined text-2xl">biotech</span>
              </div>
              <h2 className="text-slate-900 text-lg font-bold leading-tight tracking-tight">
                PDF Forensic
              </h2>
            </Link>
            <p className="text-slate-500 text-sm leading-relaxed">
              Advanced browser-side document forensics. Secure, private, and powerful.
            </p>
          </div>
          <div className="space-y-4">
            <h4 className="text-slate-900 font-bold text-sm uppercase tracking-widest">Platform</h4>
            <ul className="space-y-2 text-sm text-slate-500">
              <li><a className="hover:text-primary" href="#how-it-works">How it Works</a></li>
              <li><a className="hover:text-primary" href="#security">Security</a></li>
              <li><a className="hover:text-primary" href="#api">API Access</a></li>
            </ul>
          </div>
          <div className="space-y-4">
            <h4 className="text-slate-900 font-bold text-sm uppercase tracking-widest">Company</h4>
            <ul className="space-y-2 text-sm text-slate-500">
              <li><a className="hover:text-primary" href="#about">About Us</a></li>
              <li><a className="hover:text-primary" href="#privacy">Privacy Policy</a></li>
              <li><a className="hover:text-primary" href="#terms">Terms of Service</a></li>
            </ul>
          </div>
          <div className="space-y-4">
            <h4 className="text-slate-900 font-bold text-sm uppercase tracking-widest">Support</h4>
            <ul className="space-y-2 text-sm text-slate-500">
              <li><a className="hover:text-primary" href="#docs">Documentation</a></li>
              <li><a className="hover:text-primary" href="#faq">FAQ</a></li>
              <li><a className="hover:text-primary" href="#contact">Contact</a></li>
            </ul>
          </div>
        </div>
        <div className="pt-8 border-t border-slate-100 flex flex-col md:flex-row justify-between items-center gap-4">
          <p className="text-xs text-slate-400">© {new Date().getFullYear()} PDF Forensic Scanner. All rights reserved.</p>
          <div className="flex items-center gap-6">
            <button type="button" aria-label="Share" className="material-symbols-outlined text-xl text-slate-400 hover:text-primary cursor-pointer">share</button>
            <button type="button" aria-label="Open public profile" className="material-symbols-outlined text-xl text-slate-400 hover:text-primary cursor-pointer">public</button>
          </div>
        </div>
      </div>
    </footer>
  );
}
