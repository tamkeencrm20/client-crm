import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ChevronLeft, GraduationCap, Search } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext.jsx';
import { formatMoney, formatNumber } from '../../lib/format.js';
import { Card, CardHeader, EmptyState, Input, LoadingBlock } from '../ui/index.jsx';

/**
 * Who is selling, in order.
 *
 * A list rather than the wide table this replaced. The table carried eight
 * columns and needed 736px, so on a phone it became a sideways scroll where
 * the name and the number it belongs to were never on screen together — and
 * a leaderboard nobody can read in one glance is not a leaderboard.
 *
 * One line per person: rank, name, and the number that decides the order.
 * Everything else lives on their own page, one tap away.
 */
export default function AgentLeaderboard({ agents, isLoading }) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const [query, setQuery] = useState('');

  /*
    Searching keeps each person's real rank rather than renumbering the
    matches 1, 2, 3 — "where does Fatima stand" is the question being asked,
    and a filtered list that always starts at 1 cannot answer it.
  */
  const ranked = useMemo(
    () => (agents ?? []).map((a, i) => ({ ...a, rank: i + 1 })),
    [agents],
  );

  const needle = query.trim().toLowerCase();
  const shown = needle
    ? ranked.filter((a) => (a.name ?? '').toLowerCase().includes(needle))
    : ranked;

  // The box only earns its space once the list is long enough to scan badly.
  const searchable = ranked.length > 4;

  return (
    <Card>
      <CardHeader
        title={t('dashboard.topAgents')}
        action={
          searchable && (
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 ltr:left-3 rtl:right-3" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('dashboard.searchAgent')}
                className="ltr:pl-9 rtl:pr-9"
              />
            </div>
          )
        }
      />

      {isLoading ? (
        <LoadingBlock rows={4} className="p-5" />
      ) : ranked.length === 0 ? (
        <EmptyState title={t('dashboard.noAgents')} className="py-10" />
      ) : shown.length === 0 ? (
        <EmptyState title={t('common.noResults')} className="py-10" />
      ) : (
        <ul className="divide-y divide-slate-100">
          {shown.map((a) => (
            <li key={a.agentId}>
              <Link
                to={`/team/${a.agentId}`}
                className="flex items-center gap-3 px-4 py-3 transition hover:bg-slate-50 active:bg-slate-100"
              >
                {/* Rank. The top three carry the brand colour; after that the
                    position matters less than the number beside it. */}
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-black tabular-nums ${
                    a.rank <= 3 ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {formatNumber(a.rank, locale)}
                </span>

                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold text-slate-900">{a.name}</p>
                  <p className="mt-0.5 truncate text-xs text-slate-500">
                    {formatNumber(a.leads, locale)} {t('dashboard.leadsWord')}
                    {a.revenue > 0 && <> · {formatMoney(a.revenue, locale)}</>}
                  </p>
                </div>

                {/* The number the order is based on, large enough to scan a
                    column of them without reading the labels. */}
                <div className="flex shrink-0 items-center gap-1.5 text-emerald-600">
                  <GraduationCap className="h-4 w-4" />
                  <span className="text-lg font-black tabular-nums">
                    {formatNumber(a.enrolled, locale)}
                  </span>
                </div>

                <ChevronLeft className="h-4 w-4 shrink-0 text-slate-300 rtl:rotate-0 ltr:rotate-180" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
