import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  AlertTriangle, ArrowRight, CalendarClock, Download, GraduationCap, Phone,
  Timer, TrendingUp, Users2, Wallet,
} from 'lucide-react';
import dayjs from 'dayjs';
import api, { errorMessage } from '../lib/api.js';
import { useLocale } from '../context/LocaleContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { bilingual, formatDate, formatDay, formatMoney, formatNumber, formatPhone, fromNow } from '../lib/format.js';
import { downloadAgentWorkbook } from '../lib/agentWorkbook.js';
import DateRange from '../components/ui/DateRange.jsx';
import { Badge, Button, Card, CardHeader, EmptyState, LoadingBlock } from '../components/ui/index.jsx';
import { daysAgo, today } from '../lib/day.js';

/**
 * One salesperson's own page.
 *
 * Reached by tapping a name on the leaderboard. Everything here is about
 * this person: how they did over a range they choose, and — separately, and
 * always as of now — what is still sitting on their desk. The manager who
 * opens this page is usually asking one of those two questions.
 */
export default function AgentDetail() {
  const { id } = useParams();
  const { t } = useTranslation();
  const { locale } = useLocale();
  const toast = useToast();

  // DateRange speaks plain YYYY-MM-DD; the API wants instants. Keeping the
  // picker's own shape in state is what lets it recognise "last 30 days" as
  // one of its presets rather than showing a hand-typed range back at you.
  const [range, setRange] = useState(() => ({
    from: daysAgo(29),
    to: today(),
  }));
  const [exporting, setExporting] = useState(false);

  /**
   * The lead list behind one of this agent's figures.
   *
   * A number on its own ends the conversation: a manager reads "19 contacted"
   * and has no way to ask which nineteen, so the next question is asked out
   * loud across the office instead. Every tile carries the same range and the
   * same agent as the figure it came from, so the list that opens is the one
   * that was counted and not a near-enough approximation of it.
   */
  const drill = (extra = {}) => {
    const params = new URLSearchParams({ from: range.from, to: range.to, assignedTo: id });
    Object.entries(extra).forEach(([k, v]) => v && params.set(k, v));
    return `/leads?${params.toString()}`;
  };

  // Inclusive of both end days, the way the person picking them means it.
  const params = {
    // Sent as plain dates. The server snaps both ends in the centre's
    // timezone, so the answer does not depend on where this browser is.
    from: range.from,
    to: range.to,
  };

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['dashboard', 'agent', id, params],
    queryFn: async () =>
      (await api.get(`/dashboard/agents/${id}`, { params })).data.data,
  });

  /**
   * The report: everything on this page, as a workbook.
   *
   * Built from `data` — the very object the page is drawing — rather than a
   * second request. That is what makes the file match the screen: change the
   * filter to a particular week and the download is that week, because there
   * is only one set of numbers and both read from it.
   */
  const runReport = () => {
    setExporting(true);
    try {
      downloadAgentWorkbook({ data, range, locale, t });
      // data.agent, not the `agent` destructured further down: that binding
      // is only initialised once past the loading guards.
      toast.success(t('agent.reportDone', { name: data.agent.name }));
    } catch (err) {
      toast.error(errorMessage(err, t('export.failed')));
    } finally {
      setExporting(false);
    }
  };

  if (isLoading) return <LoadingBlock rows={8} className="p-6" />;
  if (isError) {
    return (
      <EmptyState
        title={errorMessage(error)}
        className="py-16"
        action={
          <Link to="/">
            <Button variant="secondary">{t('errors.goHome')}</Button>
          </Link>
        }
      />
    );
  }

  const { agent, totals, series, bySource, waiting } = data;

  return (
    <div className="space-y-5">
      {/* ---- who, and the controls ---- */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Link to="/" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <ArrowRight className="h-5 w-5 rtl:rotate-0 ltr:rotate-180" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-black text-slate-900 sm:text-2xl">{agent.name}</h1>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-500">
              <span>{t(`roles.${agent.role}`)}</span>
              {agent.branch && <>· <span>{bilingual(agent.branch.name, locale)}</span></>}
              {!agent.isAvailable && (
                <Badge className="bg-slate-100 text-slate-600 ring-slate-200">
                  {t('team.notAvailable')}
                </Badge>
              )}
            </p>
          </div>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <DateRange value={range} onChange={setRange} />
          <Button variant="secondary" onClick={runReport} loading={exporting}>
            <Download className="h-4 w-4" />
            <span className="hidden sm:inline">{t('agent.downloadReport')}</span>
          </Button>
        </div>
      </div>

      {/* ---- the numbers ---- */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat
          Icon={Users2}
          label={t('dashboard.totalLeads')}
          value={formatNumber(totals.leads, locale)}
          to={drill()}
        />
        <Stat
          Icon={GraduationCap}
          label={t('dashboard.enrolled')}
          value={formatNumber(totals.enrolled, locale)}
          tone="emerald"
          to={drill({ status: 'enrolled' })}
        />
        {/* A rate is not a pile of leads. Opening the whole pile under it is
            the nearest honest answer, so it links there rather than nowhere. */}
        <Stat
          Icon={TrendingUp}
          label={t('agent.conversion')}
          value={`${formatNumber(totals.conversion, locale)}%`}
          tone="brand"
          to={drill()}
        />
        <Stat
          Icon={Phone}
          label={t('status.contacted')}
          value={formatNumber(totals.contacted, locale)}
          to={drill({ status: 'contacted' })}
        />
        {/* Minutes, not leads. Nothing to open. */}
        <Stat
          Icon={Timer}
          label={t('dashboard.avgResponse')}
          value={`${formatNumber(totals.avgResponseMinutes, locale)} ${t('common.min')}`}
        />
        <Stat
          Icon={Wallet}
          label={t('dashboard.revenue')}
          value={formatMoney(totals.revenue, locale)}
          tone="gold"
          to={drill({ status: 'enrolled' })}
        />
      </div>

      {/* ---- over time ---- */}
      <Card>
        <CardHeader title={t('agent.overTime')} />
        <div className="h-56 p-3 sm:h-64">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={series} margin={{ top: 6, right: 6, left: -22, bottom: 0 }}>
              <defs>
                <linearGradient id="agentLeads" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#006473" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="#006473" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="agentEnrolled" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f76a0c" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="#f76a0c" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#eef2f3" />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 11 }}
                // Every label would collide on a phone; one in five stays
                // readable and still shows where the range begins and ends.
                interval={Math.max(0, Math.floor(series.length / 5) - 1)}
                tickFormatter={(d) => formatDay(d, locale)}
              />
              <YAxis tick={{ fontSize: 11 }} allowDecimals={false} width={34} />
              <Tooltip
                labelFormatter={(d) => formatDate(d, locale)}
                contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 13 }}
              />
              <Area
                type="monotone" dataKey="leads" name={t('dashboard.leadsWord')}
                stroke="#006473" strokeWidth={2} fill="url(#agentLeads)"
              />
              <Area
                type="monotone" dataKey="enrolled" name={t('dashboard.enrolledLabel')}
                stroke="#f76a0c" strokeWidth={2} fill="url(#agentEnrolled)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/*
        ---- what is still on their desk ----

        Deliberately not filtered by the range above, and the card says so.
        A manager asking "is anyone behind" means right now, and the oldest
        neglected lead is usually the one that falls outside the window.
      */}
      <div className="grid gap-4 lg:grid-cols-2">
        <WaitingCard
          Icon={AlertTriangle}
          tone="rose"
          title={t('agent.lateLeads')}
          hint={t('agent.lateLeadsHint', { minutes: waiting.counts.responseMinutes })}
          total={waiting.counts.late}
          rows={waiting.late}
          empty={t('agent.nothingLate')}
          stamp={(l) => l.assignedAt}
          locale={locale}
          t={t}
        />

        <WaitingCard
          Icon={CalendarClock}
          tone="amber"
          title={t('agent.overdueFollowUps')}
          hint={t('agent.overdueFollowUpsHint')}
          total={waiting.counts.followUps}
          rows={waiting.followUps}
          empty={t('agent.nothingOverdue')}
          stamp={(l) => l.nextFollowUpAt}
          locale={locale}
          t={t}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title={t('agent.bySource')} />
          {bySource.length === 0 ? (
            <EmptyState title={t('dashboard.noDataYet')} className="py-8" />
          ) : (
            <ul className="divide-y divide-slate-100">
              {bySource.map((s) => (
                <li key={s.source} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <span className="text-sm">{t(`source.${s.source}`)}</span>
                  <span className="shrink-0 text-xs text-slate-500">
                    {formatNumber(s.leads, locale)} ·{' '}
                    <b className="text-emerald-600">{formatNumber(s.enrolled, locale)}</b>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

const WAITING_TONES = {
  rose: { chip: 'bg-rose-50 text-rose-600', count: 'text-rose-600', stamp: 'text-rose-600' },
  amber: { chip: 'bg-amber-50 text-amber-600', count: 'text-amber-600', stamp: 'text-amber-600' },
};

/**
 * A list of leads this person is behind on.
 *
 * Every row is a link into the lead itself, because the point of showing a
 * manager the backlog is that somebody can then act on it — a count alone
 * ends the conversation at "that is too many".
 *
 * The elapsed time ("3 days ago") carries more than the date does: it is the
 * number the person is actually being measured on.
 */
function WaitingCard({ Icon, tone, title, hint, total, rows, empty, stamp, locale, t }) {
  const c = WAITING_TONES[tone];

  return (
    <Card>
      <CardHeader
        title={title}
        subtitle={hint}
        action={
          <span className="flex shrink-0 items-center gap-2">
            <span className={`rounded-lg p-1.5 ${c.chip}`}>
              <Icon className="h-4 w-4" />
            </span>
            <span className={`text-2xl font-black tabular-nums ${total > 0 ? c.count : 'text-slate-300'}`}>
              {formatNumber(total, locale)}
            </span>
          </span>
        }
      />

      {total === 0 ? (
        <EmptyState title={empty} className="py-8" />
      ) : (
        <>
          <ul className="divide-y divide-slate-100">
            {rows.map((l) => (
              <li key={l._id}>
                <Link
                  to={`/leads/${l._id}`}
                  className="flex items-center gap-3 px-4 py-2.5 transition hover:bg-slate-50 active:bg-slate-100"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-slate-900">{l.fullName || '—'}</p>
                    <p className="mt-0.5 truncate text-xs text-slate-500" dir="ltr">
                      {formatPhone(l.phone)}
                    </p>
                  </div>
                  <span className={`shrink-0 text-xs font-semibold ${c.stamp}`}>
                    {fromNow(stamp(l), locale)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          {/* A capped list that does not say it is capped reads as the lot. */}
          {total > rows.length && (
            <p className="border-t border-slate-100 px-4 py-2.5 text-xs text-slate-500">
              {t('agent.showingOf', { shown: rows.length, total })}
            </p>
          )}
        </>
      )}
    </Card>
  );
}

const TONES = {
  slate: 'bg-slate-100 text-slate-600',
  emerald: 'bg-emerald-50 text-emerald-600',
  brand: 'bg-brand-50 text-brand-700',
  gold: 'bg-amber-50 text-amber-600',
};

/**
 * One figure. A link when there is a list behind it, a plain card when the
 * figure is a rate or a duration and there is nothing to open.
 */
function Stat({ Icon, label, value, tone = 'slate', to }) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 text-xs font-medium text-slate-500">{label}</p>
        <span className={`shrink-0 rounded-lg p-1.5 ${TONES[tone]}`}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <p className="mt-2 text-xl font-black tabular-nums text-slate-900 sm:text-2xl">{value}</p>
    </>
  );

  if (!to) return <Card className="p-3.5">{body}</Card>;

  return (
    <Link to={to} className="rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400">
      <Card className="h-full p-3.5 transition hover:border-brand-200 hover:shadow-md">{body}</Card>
    </Link>
  );
}
