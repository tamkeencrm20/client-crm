import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarDays, ChevronDown } from 'lucide-react';
import dayjs from 'dayjs';

import { useLocale } from '../../context/LocaleContext.jsx';
import { formatDate, formatDay } from '../../lib/format.js';

import { cx } from './index.jsx';
import { daysAgo, lastMonth, startOfThisMonth, today } from '../../lib/day.js';

/**
 * Pick any two dates, or one of the periods people actually ask for.
 *
 * This replaced a plain "last 7 / 30 / 90 days" dropdown. Those three answer
 * one question — how are we doing lately — and nothing else: a manager
 * closing out October, or checking the week a particular campaign ran, had no
 * way to say so. The presets stay because most days they are the right
 * answer and a click beats typing two dates.
 *
 * Native `<input type="date">` on purpose. Every phone and desktop already
 * has a date picker its owner knows how to use, it is localised and
 * keyboard-accessible for free, and a hand-rolled calendar in a right-to-left
 * layout is a surprising amount of code to get wrong.
 *
 * @param {object} props
 * @param {{from: string, to: string}} props.value  YYYY-MM-DD, inclusive
 * @param {(next: {from: string, to: string}) => void} props.onChange
 */
export default function DateRange({ value, onChange, className }) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const [open, setOpen] = useState(false);
  const box = useRef(null);

  // Close on a click anywhere else, and on Escape — the two things anyone
  // tries when a panel is in the way.
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (box.current && !box.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // Every preset is reckoned in the centre's timezone. "Today" from a laptop
  // in another country used to mean that laptop's today: at 22:00 in New York
  // it is already tomorrow in Dubai, so the button asked for the wrong day
  // and the person reading it had no way to tell.
  const end = today();
  const previousMonth = lastMonth();

  const presets = [
    { key: 'today', from: end, to: end },
    { key: 'range7', from: daysAgo(6), to: end },
    { key: 'range30', from: daysAgo(29), to: end },
    { key: 'thisMonth', from: startOfThisMonth(), to: end },
    { key: 'lastMonth', from: previousMonth.from, to: previousMonth.to },
    { key: 'range90', from: daysAgo(89), to: end },
  ];

  const active = presets.find((p) => p.from === value.from && p.to === value.to);

  // dayjs formats in its own default locale, which is English whatever the
  // app is set to — so a hand-picked range read "4 Nov — 3 Dec 2026" in the
  // middle of an Arabic page. Intl, via the app's own helper, follows the
  // locale the user chose.
  const label = active
    ? t(`dashboard.${active.key}`)
    : value.from === value.to
      ? formatDate(value.from, locale)
      : `${formatDay(value.from, locale)} — ${formatDate(value.to, locale)}`;

  /**
   * Keep the two ends in order.
   *
   * Someone narrowing a range usually moves the start first, and a start
   * after the end would ask the server for a period that cannot contain
   * anything. Rather than refuse the input, the other end follows.
   */
  const setEnd = (which, date) => {
    if (!date) return;
    const next = { ...value, [which]: date };
    if (which === 'from' && dayjs(date).isAfter(value.to)) next.to = date;
    if (which === 'to' && dayjs(date).isBefore(value.from)) next.from = date;
    onChange(next);
  };

  return (
    <div ref={box} className={cx('relative', className)}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex h-11 w-full items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 transition hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-brand-500"
      >
        <CalendarDays className="h-4 w-4 shrink-0 text-slate-400" />
        <span className="truncate">{label}</span>
        <ChevronDown className={cx('ms-auto h-4 w-4 shrink-0 text-slate-400 transition', open && 'rotate-180')} />
      </button>

      {open && (
        <div className="absolute z-30 mt-2 w-[20rem] max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 bg-white p-4 shadow-pop end-0">
          <div className="grid grid-cols-2 gap-2">
            {presets.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => {
                  onChange({ from: p.from, to: p.to });
                  setOpen(false);
                }}
                className={cx(
                  'rounded-lg px-3 py-2 text-xs font-bold transition',
                  active?.key === p.key
                    ? 'bg-brand-600 text-white'
                    : 'bg-slate-50 text-slate-600 hover:bg-slate-100',
                )}
              >
                {t(`dashboard.${p.key}`)}
              </button>
            ))}
          </div>

          <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
            <Leg label={t('dashboard.fromDate')} value={value.from} max={value.to} onChange={(d) => setEnd('from', d)} />
            <Leg label={t('dashboard.toDate')} value={value.to} min={value.from} max={today} onChange={(d) => setEnd('to', d)} />
          </div>
        </div>
      )}
    </div>
  );
}

function Leg({ label, value, min, max, onChange }) {
  return (
    <label className="flex items-center gap-3">
      <span className="w-14 shrink-0 text-xs font-bold text-slate-500">{label}</span>
      <input
        type="date"
        value={value}
        min={min}
        max={max}
        onChange={(e) => onChange(e.target.value)}
        // The value is always YYYY-MM-DD, which reads left to right even in
        // an Arabic layout; the browser localises the picker itself.
        dir="ltr"
        className="h-10 flex-1 rounded-lg border border-slate-200 px-3 text-sm text-slate-700 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
      />
    </label>
  );
}
