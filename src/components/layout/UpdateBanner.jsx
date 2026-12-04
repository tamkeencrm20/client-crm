import { useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshCw } from 'lucide-react';
import { getPendingUpdate, subscribeToUpdate } from '../../lib/swUpdate.js';

/**
 * "A new version is ready" — and a button that takes it.
 *
 * Without this the app had no way of telling anyone a deploy had landed. The
 * new worker installed, waited for every window to close, and on a phone where
 * the CRM is never swiped away that is close to never: the team kept running a
 * build from weeks earlier and the changes looked unpublished. Notifications
 * were the loudest symptom — the server had moved to a new message shape that
 * the old worker on the phone did not understand, so pushes arrived and drew
 * nothing.
 *
 * It sits above the bottom navigation so it does not cover it, and it can be
 * dismissed: nobody should be pinned by a bar they cannot get rid of. The
 * update is offered again on the next check.
 */
export default function UpdateBanner() {
  const { t } = useTranslation();
  const accept = useSyncExternalStore(subscribeToUpdate, getPendingUpdate);
  const [dismissed, setDismissed] = useState(false);
  const [applying, setApplying] = useState(false);

  if (!accept || dismissed) return null;

  // Sits clear of the bottom navigation, which is only there below lg — the
  // same offset the page content reserves for it in AppShell. A bar that
  // covers the nav buttons is worse than no bar.
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-[90] flex justify-center px-4 lg:inset-x-auto lg:bottom-4 lg:end-4 lg:justify-end">
      <div className="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-xl bg-brand-700 px-4 py-3 text-white shadow-pop">
        <RefreshCw className={`h-5 w-5 shrink-0 ${applying ? 'animate-spin' : ''}`} />
        <p className="flex-1 text-sm font-bold leading-relaxed">{t('update.ready')}</p>
        <button
          type="button"
          onClick={() => {
            setApplying(true);
            // Tells the waiting worker to take over; the page reloads itself
            // once it does, which is why nothing happens here afterwards.
            accept();
          }}
          disabled={applying}
          className="shrink-0 rounded-lg bg-white/15 px-3 py-1.5 text-sm font-bold transition hover:bg-white/25 disabled:opacity-60"
        >
          {t('update.now')}
        </button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="shrink-0 text-xs font-medium opacity-70 transition hover:opacity-100"
        >
          {t('update.later')}
        </button>
      </div>
    </div>
  );
}
