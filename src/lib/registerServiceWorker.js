import { registerSW } from 'virtual:pwa-register';

/**
 * Register the service worker, and decide what happens when a new build ships.
 *
 * Updates are not applied silently. An agent may be halfway through logging a
 * call when a deploy lands, and swapping the running code under them would
 * discard what they typed. Instead the new version waits, and the next full
 * reload — or an explicit tap on the prompt — takes it.
 *
 * @param {(accept: () => void) => void} [onUpdateAvailable]
 *   Called when a newer build is waiting. Pass a handler to show a prompt;
 *   leaving it out simply means the update lands on the next cold start.
 */
export function registerServiceWorker(onUpdateAvailable) {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return () => {};

  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      onUpdateAvailable?.(() => updateSW(true));
    },
    onRegisterError(error) {
      // Worth knowing about but never worth blocking on: without a service
      // worker the CRM is still a working website, just not installable and
      // unable to receive push.
      console.error('Service worker registration failed', error);
    },
  });

  return updateSW;
}
