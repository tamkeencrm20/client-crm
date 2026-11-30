import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { MoreHorizontal } from 'lucide-react';

import { cx } from '../ui/index.jsx';

/**
 * The bar along the bottom of a phone screen.
 *
 * A sales agent uses this standing in a corridor with one thumb, and the
 * hamburger menu put every destination two taps and a reach to the top of
 * the screen away. Four destinations sit where the thumb already is; the
 * rest stay in the drawer behind "more", because a bar with eight icons on
 * a 375px screen is a row of unlabelled guesses.
 *
 * Which four depends on the role — the list arrives already filtered — so a
 * sales agent gets their queue where a media buyer gets their campaigns.
 *
 * @param {object} props
 * @param {Array<{to: string, key: string, Icon: Function, end?: boolean}>} props.items
 * @param {() => void} props.onMore opens the full drawer
 */
export default function BottomNav({ items, onMore }) {
  const { t } = useTranslation();

  const primary = items.slice(0, 4);
  const hasMore = items.length > primary.length;

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur lg:hidden"
      // The home-indicator strip on a modern iPhone sits over anything drawn
      // at the very bottom, so the bar ends above it rather than under it.
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="mx-auto flex max-w-lg items-stretch">
        {primary.map(({ to, key, Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cx(
                'relative flex flex-1 flex-col items-center gap-1 px-1 py-2 text-[11px] font-bold transition',
                isActive ? 'text-brand-700' : 'text-slate-400',
              )
            }
          >
            {({ isActive }) => (
              <>
                {/* The active marker is on top, not underneath: at the very
                    bottom of a screen an underline is half-hidden by the
                    phone's own home indicator. */}
                <span
                  className={cx(
                    'absolute inset-x-5 top-0 h-0.5 rounded-full transition',
                    isActive ? 'bg-brand-600' : 'bg-transparent',
                  )}
                />
                <Icon className={cx('h-[22px] w-[22px]', isActive && 'stroke-[2.4]')} />
                <span className="max-w-full truncate">{t(`nav.${key}`)}</span>
              </>
            )}
          </NavLink>
        ))}

        {hasMore && (
          <button
            type="button"
            onClick={onMore}
            className="flex flex-1 flex-col items-center gap-1 px-1 py-2 text-[11px] font-bold text-slate-400 transition active:text-brand-700"
          >
            <MoreHorizontal className="h-[22px] w-[22px]" />
            <span>{t('common.more')}</span>
          </button>
        )}
      </div>
    </nav>
  );
}
