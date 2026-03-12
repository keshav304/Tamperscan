import { Outlet } from 'react-router-dom';
import Header from './Header';
import Footer from './Footer';

export default function Layout() {
  return (
    <div className="relative flex h-auto min-h-screen w-full flex-col overflow-x-hidden bg-background-light dark:bg-background-dark font-display text-slate-900 dark:text-slate-100">
      <div className="flex h-full grow flex-col">
        <Header />
        <main className="flex flex-col flex-1">
          <Outlet />
        </main>
        <Footer />
      </div>
    </div>
  );
}
