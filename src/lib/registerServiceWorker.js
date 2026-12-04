import { registerSW } from 'virtual:pwa-register';

/**
 * How often to ask whether a newer build has shipped.
 *
 * The browser checks the worker file on navigation, and an installed app
 * navigates once — when it is first opened. A phone that is never swiped away
 * therefore sits on the build it installed weeks ago, which is how a deploy
 * can be live on the server and invisible on the sales team's phones. Worse,
 * the two halves of a change can end up split across versions: the API
 * sending one notification shape while the old worker still expects another
 * means the phone simply goes quiet.
 */
const UPDATE_CHECK_MINUTES = 30;

/**
 * Register the service worker, and decide what happens when a new build ships.
 *
 * Updates are not applied silently. An agent may be halfway through logging a
 * call when a deploy lands, and swapping the running code under them would
 * discard what they typed. Instead the new version waits and we ask: taking it
 * reloads the page, which is why it is a question and not a surprise.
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
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;

      const check = () => {
        if (navigator.onLine) registration.update().catch(() => {});
      };

      setInterval(check, UPDATE_CHECK_MINUTES * 60_000);

      // And the moment the app is looked at again. Someone opening the CRM
      // after lunch is the likeliest point at which a morning deploy should
      // be noticed, and it costs one conditional request.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check();
      });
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
