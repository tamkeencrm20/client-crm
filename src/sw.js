/// <reference lib="webworker" />
/* eslint-env serviceworker */

import { initializeApp } from 'firebase/app';
import { getMessaging, onBackgroundMessage } from 'firebase/messaging/sw';
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst, NetworkOnly } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';

import { firebaseConfig } from './lib/firebase-config.js';

/**
 * The one service worker.
 *
 * There can only be one at a scope: registering a second replaces the first,
 * so a separate firebase-messaging-sw.js alongside a Workbox-generated sw.js
 * means whichever registered last silently disables the other — the app
 * stops caching, or stops receiving notifications, with nothing to show for
 * it. Both jobs live here instead.
 *
 * Built by vite-plugin-pwa in injectManifest mode, which means Vite bundles
 * it: it can import the Firebase config like any other module, rather than
 * having it smuggled in on the worker's URL.
 */

const sw = /** @type {ServiceWorkerGlobalScope} */ (self);

// ---------------------------------------------------------------- caching --

// Written as `self.__WB_MANIFEST`, not through the `sw` alias above: the
// build replaces this by searching the source for that exact text, and an
// alias makes it invisible to the search.
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

// Never answer for the API. A cached lead list shows a pipeline that moved an
// hour ago, and a cached 401 locks someone out until they clear storage.
registerRoute(({ url }) => url.pathname.startsWith('/api'), new NetworkOnly());
registerRoute(({ url }) => url.pathname.startsWith('/socket.io'), new NetworkOnly());

registerRoute(
  ({ url }) => url.origin.includes('fonts.g'),
  new CacheFirst({
    cacheName: 'fonts',
    plugins: [
      new ExpirationPlugin({ maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  }),
);

// Client-side routing: any navigation that is not an API call serves the app
// shell, so /leads/123 opened from a notification works offline-first.
registerRoute(
  new NavigationRoute(
    async ({ event }) => {
      const cached = await caches.match('/index.html');
      return cached ?? fetch(event.request);
    },
    { denylist: [/^\/api/, /^\/socket\.io/] },
  ),
);

// ----------------------------------------------------------- notifications --

if (firebaseConfig.projectId && firebaseConfig.messagingSenderId) {
  const messaging = getMessaging(initializeApp(firebaseConfig));

  onBackgroundMessage(messaging, (payload) => {
    const data = payload.data ?? {};
    // The text travels in `data`, not in a `notification` block: that is what
    // keeps the Firebase worker from drawing its own copy alongside this one.
    // The fallback title matters on iOS, where a push that shows nothing can
    // cost the site its subscription.
    const notification = payload.notification ?? {};

    sw.registration.showNotification(data.title || notification.title || 'تمكين CRM', {
      body: data.body || notification.body || '',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      dir: 'rtl',
      lang: 'ar',
      // One notification per lead, replaced rather than stacked. Five
      // reminders about the same customer on a lock screen teach people to
      // swipe the whole app away.
      //
      // Everything that is not about a lead gets a tag of its own. They used
      // to share the single tag 'tamkeen' with renotify off, which meant the
      // second one quietly replaced the first and made no sound — so a second
      // test notification looked exactly like one that never arrived.
      tag: data.leadId ? `lead:${data.leadId}` : `msg:${data.sentAt || Date.now()}`,
      renotify: true,
      data: { link: data.link || '/', leadId: data.leadId || '' },
    });
  });
}

/**
 * Open what the notification was about.
 *
 * Reuses a window already on the CRM rather than opening another: an agent
 * who taps six notifications should not end up with six tabs, each holding
 * its own socket.
 */
sw.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const link = event.notification.data?.link || '/';
  const target = new URL(link, sw.location.origin).href;

  event.waitUntil(
    sw.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      for (const client of windows) {
        if (client.url.startsWith(sw.location.origin)) {
          return client.focus().then(() => client.navigate(target));
        }
      }
      return sw.clients.openWindow(target);
    }),
  );
});

// ------------------------------------------------------------- lifecycle --

// The page decides when to apply an update — see registerServiceWorker.js,
// which prompts rather than swapping code under someone mid-sentence.
sw.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') sw.skipWaiting();
});

sw.addEventListener('activate', (event) => event.waitUntil(sw.clients.claim()));
