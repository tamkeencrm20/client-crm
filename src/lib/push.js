import { initializeApp, getApps } from 'firebase/app';
import { getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging';

import api from './api.js';
import { firebaseConfig, vapidKey } from './firebase-config.js';

/**
 * Turning the website into something that can reach a phone.
 *
 * Three things have to line up, and all three fail quietly:
 *   1. a service worker is registered (a bookmark has none, so no push)
 *   2. the person granted notification permission
 *   3. the resulting token is stored against their account on the server
 *
 * Everything here reports which of the three is missing, because "it does
 * not work" is the one answer nobody can act on.
 */



export const pushConfigured = Boolean(firebaseConfig.projectId && vapidKey);

/** What is standing between this person and a notification. */
export const PushState = {
  UNSUPPORTED: 'unsupported',
  NEEDS_INSTALL: 'needs_install',
  DENIED: 'denied',
  PROMPTABLE: 'promptable',
  /**
   * Permission granted, but this browser's token never reached the server.
   *
   * Its own state because it is the one failure that used to masquerade as
   * success: the person taps Allow, the browser says granted, and the token
   * step fails quietly afterwards. Calling that "enabled" is how someone
   * ends up believing they are covered while nothing can reach them.
   */
  NOT_REGISTERED: 'not_registered',
  ENABLED: 'enabled',
  NOT_CONFIGURED: 'not_configured',
};

export const isIos = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  // iPadOS 13+ reports itself as a Mac; the touch points give it away.
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** Running from the home screen rather than inside a browser tab. */
export const isInstalled = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  // Safari's own flag, which predates the standard media query.
  window.navigator.standalone === true;

/**
 * Where this browser stands right now.
 *
 * The iOS branch is the one that matters. Safari only delivers web push to a
 * site the person has added to their home screen — until then the permission
 * prompt does not even exist, so asking for permission would silently do
 * nothing and leave them believing notifications are on.
 */
export async function pushState() {
  if (!pushConfigured) return PushState.NOT_CONFIGURED;
  if (!('serviceWorker' in navigator) || !('Notification' in window)) {
    return isIos() && !isInstalled() ? PushState.NEEDS_INSTALL : PushState.UNSUPPORTED;
  }
  if (!(await isSupported().catch(() => false))) {
    return isIos() && !isInstalled() ? PushState.NEEDS_INSTALL : PushState.UNSUPPORTED;
  }
  if (isIos() && !isInstalled()) return PushState.NEEDS_INSTALL;

  switch (Notification.permission) {
    case 'granted':
      return PushState.ENABLED;
    case 'denied':
      return PushState.DENIED;
    default:
      return PushState.PROMPTABLE;
  }
}

/**
 * Why getToken refused, in words the person can act on.
 *
 * Firebase's own messages name internals — "applicationServerKey is not
 * valid", "no active Service Worker" — which tell the reader nothing about
 * what to do. These say what is wrong with *their* setup; anything
 * unrecognised is passed through rather than swallowed, because a message we
 * did not anticipate is still better than silence.
 */
export function explainPushFailure(message = '') {
  const m = String(message);
  if (/applicationServerKey|vapid/i.test(m)) return 'vapid';
  if (/service.?worker/i.test(m)) return 'worker';
  if (/permission/i.test(m)) return 'permission';
  if (/network|fetch|failed to fetch/i.test(m)) return 'network';
  if (/unsupported|not supported/i.test(m)) return 'unsupported';
  return null;
}

/**
 * The app's one service worker, already registered at startup.
 *
 * push.js used to register its own. It must not: a second registration at
 * the same scope replaces the first, so asking for notifications would have
 * torn out the caching worker — and the app would have quietly stopped
 * working offline the moment someone enabled notifications.
 */
async function pushServiceWorker() {
  return navigator.serviceWorker.ready;
}

function app() {
  return getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
}

/**
 * Ask for permission, get a token, and register it against the account.
 *
 * Call it from a button the person pressed. Browsers ignore — and Safari
 * permanently blocks — a permission request that did not come from a real
 * gesture, and a blocked site cannot ask again without the person digging
 * through settings.
 *
 * @returns {Promise<{state: string, token?: string, reason?: string}>}
 */
export async function enablePush() {
  const state = await pushState();
  if (state !== PushState.PROMPTABLE && state !== PushState.ENABLED) {
    return { state };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return { state: PushState.DENIED };

  try {
    const reg = await pushServiceWorker();
    const token = await getToken(getMessaging(app()), {
      vapidKey,
      serviceWorkerRegistration: reg,
    });

    if (!token) return { state: PushState.NOT_REGISTERED, reason: 'no-token' };

    await api.post('/devices', { token, platform: 'web' });
    return { state: PushState.ENABLED, token };
  } catch (err) {
    // NOT_REGISTERED, not UNSUPPORTED: permission was granted, so the
    // browser plainly supports this and trying again is worth offering.
    // Calling it unsupported hid a retryable failure behind a dead end.
    const reason = err?.response?.data?.error?.message ?? err?.message ?? 'unknown';
    return { state: PushState.NOT_REGISTERED, reason, hint: explainPushFailure(reason) };
  }
}

/**
 * Re-register the existing token on sign-in.
 *
 * Firebase rotates tokens on its own schedule, and a stale one is not
 * rejected — it is simply never delivered to. Refreshing it whenever someone
 * signs in costs one request and prevents a phone that goes quiet for weeks
 * with nobody able to say why.
 */
export async function refreshPushRegistration() {
  if ((await pushState()) !== PushState.ENABLED) return;

  try {
    const reg = await pushServiceWorker();
    const token = await getToken(getMessaging(app()), {
      vapidKey,
      serviceWorkerRegistration: reg,
    });
    if (token) await api.post('/devices', { token, platform: 'web' });
  } catch {
    // Silent on purpose: this runs in the background on every sign-in, and a
    // failure here is already visible on the notifications settings screen.
  }
}

/**
 * Notifications that arrive while the app is open and in front of the person.
 *
 * Firebase does not draw these — the assumption is that an app in the
 * foreground knows better than the operating system how to interrupt. Here
 * that means a toast, which the caller supplies.
 */
export function onForegroundPush(handler) {
  if (!pushConfigured || !('serviceWorker' in navigator)) return () => {};
  try {
    return onMessage(getMessaging(app()), (payload) => {
      // Sent data-only, so the text is in `data`. The notification block is
      // still read as a fallback, in case a message is ever sent the other
      // way — from the Firebase console, for instance.
      const message = {
        title: payload?.data?.title ?? payload?.notification?.title ?? '',
        body: payload?.data?.body ?? payload?.notification?.body ?? '',
        link: payload?.data?.link ?? '/',
        leadId: payload?.data?.leadId ?? '',
        sentAt: payload?.data?.sentAt ?? '',
      };

      // Firebase calls this instead of drawing anything whenever the page
      // counts as foreground — which includes a tab left open behind another
      // window, or the app minimised on a phone. In those cases the person is
      // not looking at our toast either, so draw the real thing.
      if (document.visibilityState !== 'visible') {
        showLocalNotification(message);
        return;
      }

      handler(message);
    });
  } catch {
    return () => {};
  }
}

/**
 * Draw a notification ourselves, from the page.
 *
 * Used when a message arrives for a tab that is open but not on screen.
 * Goes through the service worker registration rather than `new
 * Notification()`, which Chrome refuses on mobile and which cannot carry a
 * click target.
 */
async function showLocalNotification({ title, body, link, leadId, sentAt }) {
  try {
    if (Notification.permission !== 'granted') return;
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification(title || 'تمكين CRM', {
      body: body || '',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      dir: 'rtl',
      lang: 'ar',
      tag: leadId ? `lead:${leadId}` : `msg:${sentAt || Date.now()}`,
      renotify: true,
      data: { link: link || '/', leadId: leadId || '' },
    });
  } catch {
    // A notification we could not draw is not worth breaking the page over.
  }
}
