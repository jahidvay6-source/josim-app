import { registerSW } from 'virtual:pwa-register';

/**
 * Registers the PWA Service Worker with silent automatic updates (zero popups).
 * Whenever a new version is published, installed phone apps (Chrome PWA or TWA APK)
 * automatically fetch and activate the latest build on open, resume, reconnect,
 * and every 5 minutes in the background.
 */
export function initPwaAutoUpdate(): void {
  if (__STANDALONE_HTML__) return;
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

  try {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloadingForUpdate = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloadingForUpdate) return;
      reloadingForUpdate = true;
      window.location.reload();
    });

    registerSW({
      immediate: true,
      onRegisteredSW(_swUrl, registration) {
        if (!registration) return;

        const checkUpdate = () => {
          if (typeof navigator !== 'undefined' && !navigator.onLine) return;
          registration.update().catch(() => {});
        };

        // Check silently when the user brings the app back to the foreground or reconnects
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            checkUpdate();
          }
        });
        window.addEventListener('online', checkUpdate);

        // Periodic background check every 5 minutes
        window.setInterval(checkUpdate, 5 * 60 * 1000);
      },
      onRegisterError() {
        // Silent in unsupported environments
      },
    });
  } catch {
    // Silent fallback
  }
}
