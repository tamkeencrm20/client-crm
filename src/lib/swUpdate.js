/**
 * A one-slot store holding "a new build is waiting, here is how to take it".
 *
 * The service worker is registered before React starts — see main.jsx, which
 * explains why — so the news that an update is ready arrives outside any
 * component. This carries it across to the banner that asks about it, without
 * making the registration depend on something being mounted.
 */

let accept = null;
const listeners = new Set();

/** Called by the registration when a newer build is installed and waiting. */
export function offerUpdate(acceptFn) {
  accept = acceptFn;
  listeners.forEach((notify) => notify());
}

export function subscribeToUpdate(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * The pending accept function, or null. Stable between notifications, which
 * is what useSyncExternalStore requires of a getSnapshot.
 */
export function getPendingUpdate() {
  return accept;
}
