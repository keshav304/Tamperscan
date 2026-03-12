/**
 * Service Worker Registration — §11.3
 *
 * Registers the service worker for static asset caching.
 * Only registers if the browser supports service workers.
 */

export function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator)) return;

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .catch(() => {
        // Service worker registration failed — non-critical, continue without caching
      });
  });
}
