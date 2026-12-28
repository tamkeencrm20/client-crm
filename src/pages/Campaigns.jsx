import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowLeft, ArrowRight, Megaphone, PhoneOff, TrendingUp, Users2, Wallet } from 'lucide-react';

import api, { errorMessage } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useLocale } from '../context/LocaleContext.jsx';
import { useBranches } from '../hooks/useReferenceData.js';
import { isAdmin, PLATFORM_STYLES } from '../lib/constants.js';
import { bilingual, formatDate, formatMinutes, formatMoney, formatNumber } from '../lib/format.js';
import {
  Avatar,
  Badge,
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  LoadingBlock,
  Select,
  cx,
} from '../components/ui/index.jsx';
import DateRange from '../components/ui/DateRange.jsx';
import { daysAgo, today } from '../lib/day.js';

/** Last thirty days, the period most questions are asked about. */
const defaultRange = () => ({
  from: daysAgo(29),
  to: today(),
});

/**
 * Campaign analytics, for whoever is spending the money.
 *
 * One page in two states: the list of every campaign that delivered in the
 * period, and — when the URL names one — that campaign on its own. They share
 * the period and branch pickers deliberately, so clicking into a campaign and
 * back does not quietly reset the question being asked.
 *
 * The campaign travels in the query string rather than the path: names carry
 * slashes, hashes and Arabic punctuation, and a path segment turns a perfectly
 * ordinary campaign into a 404.
 */
export default function Campaigns() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { locale } = useLocale();
  const [query, setQuery] = useSearchParams();

  const [range, setRange] = useState(defaultRange);
  const [branch, setBranch] = useState('');

  const { data: branches } = useBranches();
  const admin = isAdmin(user);

  const campaign = query.get('campaign');
  const network = query.get('network') ?? undefined;

  const params = {
    // Sent as plain dates. The server snaps both ends in the centre's
    // timezone, so the answer does not depend on where this browser is.
    from: range.from,
    to: range.to,
    ...(admin && branch ? { branch } : {}),
  };

  const open = (name, net) => {
    const next = { campaign: name };
    if (net) next.network = net;
    setQuery(next);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-black text-slate-900 sm:text-3xl">
            {campaign ?? t('campaigns.title')}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {campaign ? t('campaigns.detailSubtitle') : t('campaigns.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {campaign && (
            <Link
              to="/campaigns"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-sm font-bold text-slate-600 ring-1 ring-slate-200 transition hover:bg-slate-50"
            >
              {locale === 'ar' ? <ArrowRight className="h-4 w-4" /> : <ArrowLeft className="h-4 w-4" />}
              {t('campaigns.backToList')}
            </Link>
          )}
          {admin && (
            <Select value={branch} onChange={(e) => setBranch(e.target.value)} className="w-auto min-w-[10rem]">
              <option value="">{t('dashboard.allBranches')}</option>
              {(branches ?? []).map((b) => (
                <option key={b._id} value={b._id}>
                  {bilingual(b.name, locale)}
                </option>
              ))}
            </Select>
          )}
          <DateRange value={range} onChange={setRange} className="w-full min-w-[14rem] sm:w-auto" />
        </div>
      </div>

      {campaign ? (
        <CampaignDetail campaign={campaign} network={network} params={params} />
      ) : (
        <CampaignList params={params} onOpen={open} />
      )}
    </div>
  );
}

/** Every campaign that delivered a lead in the period, worst untouched first. */
function CampaignList({ params, onOpen }) {
  const { t } = useTranslation();
  const { locale } = useLocale();

  const list = useQuery({
    queryKey: ['campaigns', 'list', params],
    queryFn: async () => (await api.get('/dashboard/campaigns', { params })).data.data,
  });

  if (list.isLoading) return <LoadingBlock rows={6} />;
  if (list.isError) return <ErrorState message={errorMessage(list.error)} onRetry={list.refetch} />;

  const rows = list.data?.campaigns ?? [];
  const average = list.data?.average;

  if (rows.length === 0) {
    return (
      <Card>
        <EmptyState
          title={t('campaigns.none')}
          hint={t('campaigns.noneHint')}
          Icon={Megaphone}
          className="py-16"
        />
      </Card>
    );
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Headline Icon={Megaphone} label={t('campaigns.count')} value={formatNumber(average?.campaigns, locale)} tone="brand" />
        <Headline Icon={Users2} label={t('campaigns.leads')} value={formatNumber(average?.leads, locale)} tone="violet" />
        <Headline
          Icon={TrendingUp}
          label={t('campaigns.conversionRate')}
          value={`${average?.conversionRate ?? 0}%`}
          sub={t('campaigns.periodAverage')}
          tone="emerald"
        />
        <Headline
          Icon={PhoneOff}
          label={t('campaigns.untouchedRate')}
          value={`${average?.untouchedRate ?? 0}%`}
          sub={t('campaigns.untouchedHint')}
          tone={average?.untouchedRate > 20 ? 'rose' : 'slate'}
        />
      </div>

      <Card>
        <CardHeader title={t('campaigns.allCampaigns')} subtitle={t('campaigns.clickHint')} />
        <div className="overflow-x-auto scroll-thin">
          <table className="w-full min-w-[52rem] text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-xs font-bold uppercase tracking-wide text-slate-400">
                <th className="px-5 py-3 text-start">{t('campaigns.campaign')}</th>
                <th className="px-3 py-3 text-start">{t('campaigns.leads')}</th>
                <th className="px-3 py-3 text-start">{t('campaigns.interested')}</th>
                <th className="px-3 py-3 text-start">{t('campaigns.notInterested')}</th>
                <th className="px-3 py-3 text-start">{t('campaigns.untouched')}</th>
                <th className="px-3 py-3 text-start">{t('dashboard.enrolled')}</th>
                <th className="px-3 py-3 text-start">{t('campaigns.conversionRate')}</th>
                <th className="px-5 py-3 text-start">{t('dashboard.revenue')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr
                  key={c.key ?? c.campaign}
                  onClick={() => onOpen(c.campaign)}
                  className="cursor-pointer border-b border-slate-50 last:border-0 hover:bg-slate-50"
                >
                  <td className="px-5 py-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="truncate font-bold text-slate-900">{c.campaign}</span>
                      {/*
                        Every platform the campaign ran on, each carrying its
                        own share of the leads. One badge per network with no
                        number would say the campaign exists on both and leave
                        the useful half out — which platform is carrying it.
                      */}
                      {(c.networks ?? []).map((n) => (
                        <Badge
                          key={n.network ?? 'none'}
                          className={cx('shrink-0 tabular-nums', PLATFORM_STYLES[n.network]?.chip)}
                        >
                          {t(`platform.${n.network}`, n.network ?? '—')} · {formatNumber(n.leads, locale)}
                        </Badge>
                      ))}
                    </div>
                  </td>
                  <td className="px-3 py-3 font-semibold tabular-nums">{formatNumber(c.leads, locale)}</td>
                  <td className="px-3 py-3 tabular-nums text-slate-600">{formatNumber(c.interested, locale)}</td>
                  <td className="px-3 py-3 tabular-nums text-slate-600">{formatNumber(c.notInterested, locale)}</td>
                  <td className={cx('px-3 py-3 tabular-nums', c.untouched > 0 ? 'font-bold text-rose-600' : 'text-slate-300')}>
                    {formatNumber(c.untouched, locale)}
                  </td>
                  <td className="px-3 py-3 font-bold tabular-nums text-emerald-600">{formatNumber(c.enrolled, locale)}</td>
                  <td className="px-3 py-3 tabular-nums">{c.conversionRate}%</td>
                  <td className="px-5 py-3 tabular-nums text-slate-600">{formatMoney(c.revenue, locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

/** One campaign: its totals, its sales team, its shape over time. */
function CampaignDetail({ campaign, network, params }) {
  const { t } = useTranslation();
  const { locale, isRtl } = useLocale();

  const detail = useQuery({
    queryKey: ['campaigns', 'detail', campaign, network, params],
    queryFn: async () =>
      (await api.get('/dashboard/campaign', { params: { ...params, campaign, ...(network ? { network } : {}) } })).data.data,
  });

  if (detail.isLoading) return <LoadingBlock rows={6} />;
  if (detail.isError) return <ErrorState message={errorMessage(detail.error)} onRetry={detail.refetch} />;

  const d = detail.data;
  const o = d?.totals ?? {};
  const cmp = d?.comparison;

  /*
    The leads themselves, not another figure about them.

    Everything on this page is an aggregate, and an aggregate is where the
    analysis starts, not where it ends: "48 leads, 19 untouched" is read and
    the next thing wanted is the names of the 19. Carries the same period as
    the figures, so the list is the one that was counted.
  */
  const leadsLink = (extra = {}) => {
    const p = new URLSearchParams({ campaign, from: params.from, to: params.to });
    if (params.branch) p.set('branch', params.branch);
    Object.entries(extra).forEach(([k, v]) => v && p.set(k, v));
    return `/leads?${p.toString()}`;
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Headline
          Icon={Users2}
          label={t('campaigns.leads')}
          value={formatNumber(o.leads, locale)}
          tone="brand"
          to={leadsLink()}
        />
        <Headline
          Icon={TrendingUp}
          label={t('campaigns.interested')}
          value={formatNumber(o.interested, locale)}
          sub={`${o.interestRate ?? 0}%`}
          tone="violet"
        />
        <Headline
          Icon={PhoneOff}
          label={t('campaigns.untouched')}
          value={formatNumber(o.untouched, locale)}
          sub={`${o.untouchedRate ?? 0}%`}
          tone={o.untouched > 0 ? 'rose' : 'slate'}
          to={leadsLink({ open: 'true', status: 'new' })}
        />
        <Headline
          Icon={Wallet}
          label={t('dashboard.revenue')}
          value={formatMoney(o.revenue, locale)}
          sub={`${t('dashboard.enrolled')}: ${formatNumber(o.enrolled, locale)}`}
          tone="gold"
          to={leadsLink({ status: 'enrolled' })}
        />
      </div>

      {/* Plain-language reading of the figures above. A media buyer should not
          have to work out for themselves whether a bad conversion rate is the
          traffic's fault or the branch's. */}
      <Card>
        <CardHeader title={t('campaigns.summary')} />
        <div className="space-y-2 p-5 text-sm leading-relaxed text-slate-700">
          <p>
            {t('campaigns.summaryVolume', {
              leads: formatNumber(o.leads, locale),
              from: formatDate(o.firstLeadAt, locale),
              to: formatDate(o.lastLeadAt, locale),
            })}
          </p>
          <p>
            {t('campaigns.summaryQuality', {
              interested: formatNumber(o.interested, locale),
              rate: o.interestRate ?? 0,
              enrolled: formatNumber(o.enrolled, locale),
            })}
          </p>
          {o.untouched > 0 ? (
            <p className="font-semibold text-rose-700">
              {t('campaigns.summaryUntouched', { untouched: formatNumber(o.untouched, locale), rate: o.untouchedRate ?? 0 })}
            </p>
          ) : (
            <p className="font-semibold text-emerald-700">{t('campaigns.summaryAllAnswered')}</p>
          )}
          <p>
            {t('campaigns.summaryResponse', {
              minutes: o.avgResponseMinutes != null ? formatMinutes(o.avgResponseMinutes, t) : '—',
            })}
          </p>
          {cmp?.rankByLeads && (
            <p>
              {t('campaigns.summaryRank', {
                rank: formatNumber(cmp.rankByLeads, locale),
                total: formatNumber(cmp.campaigns, locale),
                conversionRank: formatNumber(cmp.rankByConversion, locale),
              })}
            </p>
          )}
        </div>
      </Card>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title={t('campaigns.daily')} />
          <div className="p-3 sm:p-4">
            {(d?.daily ?? []).length === 0 ? (
              <EmptyState title={t('dashboard.noDataYet')} className="py-10" />
            ) : (
              <ResponsiveContainer width="100%" height={240}>
                <AreaChart data={d.daily} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="gCampaign" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#006473" stopOpacity={0.28} />
                      <stop offset="100%" stopColor="#006473" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(x) => dayjs(x).format('D/M')}
                    tick={{ fontSize: 11, fill: '#94a3b8' }}
                    axisLine={false}
                    tickLine={false}
                    reversed={isRtl}
                    minTickGap={20}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#94a3b8' }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                    orientation={isRtl ? 'right' : 'left'}
                  />
                  <Tooltip
                    contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12 }}
                    labelFormatter={(x) => formatDate(x, locale)}
                  />
                  <Area
                    type="monotone"
                    dataKey="leads"
                    name={t('campaigns.leads')}
                    stroke="#006473"
                    strokeWidth={2}
                    fill="url(#gCampaign)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title={t('campaigns.vsAverage')} subtitle={t('campaigns.vsAverageHint')} />
          <div className="divide-y divide-slate-50">
            <Delta label={t('campaigns.conversionRate')} value={cmp?.vsAverage?.conversionRate} suffix="%" />
            <Delta label={t('campaigns.interestRate')} value={cmp?.vsAverage?.interestRate} suffix="%" />
            <Delta label={t('campaigns.contactRate')} value={cmp?.vsAverage?.contactRate} suffix="%" />
            {/* More untouched than average is bad, so the colour is inverted. */}
            <Delta label={t('campaigns.untouchedRate')} value={cmp?.vsAverage?.untouchedRate} suffix="%" invert />
            <Delta label={t('campaigns.leads')} value={cmp?.vsAverage?.leads} locale={locale} />
          </div>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title={t('campaigns.byAgent')} subtitle={t('campaigns.byAgentHint')} />
          {(d?.byAgent ?? []).length === 0 ? (
            <EmptyState title={t('campaigns.noneAssigned')} className="py-10" />
          ) : (
            <div className="overflow-x-auto scroll-thin">
              <table className="w-full min-w-[30rem] text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-bold uppercase tracking-wide text-slate-400">
                    <th className="px-5 py-3 text-start">{t('team.name')}</th>
                    <th className="px-3 py-3 text-start">{t('campaigns.leads')}</th>
                    <th className="px-3 py-3 text-start">{t('campaigns.untouched')}</th>
                    <th className="px-3 py-3 text-start">{t('dashboard.enrolled')}</th>
                    <th className="px-5 py-3 text-start">{t('campaigns.conversionRate')}</th>
                  </tr>
                </thead>
                <tbody>
                  {d.byAgent.map((a) => (
                    <tr key={a.agentId} className="border-b border-slate-50 last:border-0 hover:bg-slate-50">
                      <td className="px-5 py-3">
                        <Link to={`/leads?assignedTo=${a.agentId}`} className="flex items-center gap-2.5">
                          <Avatar name={a.name} size="sm" />
                          <span className="truncate font-bold text-slate-900">{a.name}</span>
                        </Link>
                      </td>
                      <td className="px-3 py-3 font-semibold tabular-nums">{formatNumber(a.leads, locale)}</td>
                      <td className={cx('px-3 py-3 tabular-nums', a.untouched > 0 ? 'font-bold text-rose-600' : 'text-slate-300')}>
                        {formatNumber(a.untouched, locale)}
                      </td>
                      <td className="px-3 py-3 font-bold tabular-nums text-emerald-600">{formatNumber(a.enrolled, locale)}</td>
                      <td className="px-5 py-3 tabular-nums">{a.conversionRate}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card>
          <CardHeader title={t('campaigns.adSets')} />
          {(d?.adSets ?? []).length === 0 ? (
            <EmptyState title={t('dashboard.noDataYet')} className="py-10" />
          ) : (
            <div className="divide-y divide-slate-50">
              {d.adSets.map((a) => (
                <div key={a.adSet} className="flex items-center justify-between gap-3 px-5 py-3">
                  <span className="truncate text-sm font-semibold text-slate-700">{a.adSet}</span>
                  <span className="shrink-0 text-sm tabular-nums text-slate-500">
                    {formatNumber(a.leads, locale)}
                    <span className="mx-1 text-slate-300">·</span>
                    <span className="font-bold text-emerald-600">{formatNumber(a.enrolled, locale)}</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

const TONES = {
  brand: 'bg-brand-50 text-brand-700',
  emerald: 'bg-emerald-50 text-emerald-600',
  violet: 'bg-violet-50 text-violet-600',
  rose: 'bg-rose-50 text-rose-600',
  gold: 'bg-gold-50 text-gold-700',
  slate: 'bg-slate-100 text-slate-500',
};

/**
 * One headline figure, a link to the leads behind it where there are leads
 * behind it. A rate or an average has no list, and stays a plain card rather
 * than pretending to open one.
 */
function Headline({ Icon, label, value, sub, tone = 'brand', to }) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-wide text-slate-400 sm:text-[11px]">{label}</p>
        <span className={cx('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', TONES[tone])}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <p className="mt-2 text-2xl font-black tabular-nums text-slate-900 sm:text-3xl">{value}</p>
      {sub && <p className="mt-1 truncate text-xs text-slate-500">{sub}</p>}
    </>
  );

  if (!to) return <Card className="p-4 sm:p-5">{body}</Card>;

  return (
    <Link to={to} className="rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400">
      <Card className="h-full p-4 transition hover:border-brand-200 hover:shadow-md sm:p-5">{body}</Card>
    </Link>
  );
}

/** One "better or worse than the other campaigns" line. */
function Delta({ label, value, suffix = '', invert = false, locale }) {
  const n = value ?? 0;
  const good = invert ? n < 0 : n > 0;
  const flat = Math.abs(n) < 0.05;

  return (
    <div className="flex items-center justify-between gap-3 px-5 py-3">
      <span className="truncate text-sm font-semibold text-slate-700">{label}</span>
      <span
        className={cx(
          'shrink-0 text-sm font-bold tabular-nums',
          flat ? 'text-slate-400' : good ? 'text-emerald-600' : 'text-rose-600',
        )}
      >
        {flat ? '—' : `${n > 0 ? '+' : ''}${locale ? formatNumber(n, locale) : n}${suffix}`}
      </span>
    </div>
  );
}
