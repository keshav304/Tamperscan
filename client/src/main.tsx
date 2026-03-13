import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { Analytics } from '@vercel/analytics/react';
import App from './App';
import './styles/index.css';
import { registerServiceWorker } from './lib/sw-register';

// Register service worker for static asset caching — §11.3
registerServiceWorker();

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Root element #root not found in the DOM. Ensure index.html contains <div id="root"></div>.');
}

createRoot(rootEl).render(
  <StrictMode>
    <BrowserRouter>
      <App />
      <Analytics />
    </BrowserRouter>
  </StrictMode>
);
