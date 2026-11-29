import { useEffect, useState } from 'react';

/**
 * Whether the app is already running installed.
 *
 * Two checks because the platforms disagree: Android and desktop report the
 * standalone display mode, while iOS sets a non-standard flag on navigator
 * and reports nothing through matchMedia.
 */
function isInstalled() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

/** iOS has no install prompt — the user must do it from the share sheet. */
function isIos() {
  if (typeof navigator === 'undefined') return false;
  return (
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    // iPadOS reports itself as a Mac; the touch points give it away.
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

/**
 * Everything the UI needs to offer installation.
 *
 * Installing matters more here than it does for most sites: notifications
 * only reach an iPhone once the app is on the home screen, so a salesperson
 * who skips this step silently gets nothing. The banner that uses this hook
 * is therefore worth showing, and worth explaining on iOS where the browser
 * offers no button of its own.
 */
export function useInstallPrompt() {
  const [deferred, setDeferred] = useState(null);
  const [installed, setInstalled] = useState(isInstalled);

  useEffect(() => {
    // Chrome fires this instead of showing its own bar, handing us the
    // prompt to raise at a moment that makes sense.
    const onPrompt = (event) => {
      event.preventDefault();
      setDeferred(event);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
    };

    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferred) return false;
    deferred.prompt();
    const { outcome } = await deferred.userChoice;
    // The event is single-use; a declined prompt cannot be raised again from
    // the same one, and Chrome will fire a fresh one on a later visit.
    setDeferred(null);
    return outcome === 'accepted';
  };

  return {
    installed,
    /** Chrome and Edge on Android and desktop. */
    canPrompt: Boolean(deferred),
    /** Safari: show instructions rather than a button that cannot work. */
    needsManualSteps: isIos() && !installed,
    install,
  };
}
