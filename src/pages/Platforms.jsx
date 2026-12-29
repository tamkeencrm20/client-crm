import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { BarChart, Bar, CartesianGrid, Cell, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, Check, Copy, FlaskConical, Keyboard, Link2, Radio, Send, Webhook, X } from 'lucide-react';
import api, { API_ORIGIN, errorMessage } from '../lib/api.js';
import { useLocale } from '../context/LocaleContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { AD_PLATFORMS, PLATFORM_STYLES } from '../lib/constants.js';
import DateRange from '../components/ui/DateRange.jsx';
import { daysAgo, today } from '../lib/day.js';
import { formatDateTime, formatMoney, formatNumber } from '../lib/format.js';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Field,
  Input,
  LoadingBlock,
  Tabs,
  cx,
} from '../components/ui/index.jsx';
import { Link } from 'react-router-dom';

/**
 * Where an advert's leads came in through: the platform's own delivery, or a
 * person typing them in.
 *
 * Both halves are the same advert and carry the same source, so the usual
 * per-network total cannot separate them. The split is the honest answer to
 * "is the integration working" — a network showing nothing but hand-entered
 * rows is a network that is not delivering, however healthy its lead count
 * looks, and somebody in the office is doing by hand what the webhook is
 * supposed to do.
 */
/**
 * Whether Meta is being told what became of its leads.
 *
 * This is the half of the integration nobody can see from the outside. Leads
 * arriving is obvious — they appear in the list. Stages going back is silent
 * both ways: when it works there is nothing to look at, and when the token
 * expires there is still nothing to look at, while Ads Manager quietly goes
 * back to judging every campaign by volume. So the queue is put on the page
 * the media buyer already opens.
 */
function MetaFeedback() {
  const { t } = useTranslation();
  const { locale } = useLocale();

  const { data, isLoading } = useQuery({
    queryKey: ['dashboard', 'meta-feedback'],
    queryFn: async () => (await api.get('/dashboard/meta-feedback')).data.data,
    refetchInterval: 60_000,
  });

  if (isLoading) {
    return (
      <Card>
        <CardHeader title={t('platform.feedbackTitle')} subtitle={t('platform.feedbackHint')} />
        <LoadingBlock rows={2} className="p-4" />
      </Card>
    );
  }

  const counts = data?.counts ?? { pending: 0, sent: 0, failed: 0, skipped: 0 };
  const healthy = data?.configured && !data?.lastError;

  return (
    <Card>
      <CardHeader
        title={t('platform.feedbackTitle')}
        subtitle={t('platform.feedbackHint')}
        action={
          <Badge
            className={
              !data?.configured
                ? 'bg-slate-100 text-slate-600 ring-slate-200'
                : healthy
                  ? 'bg-emerald-100 text-emerald-700 ring-emerald-200'
                  : 'bg-rose-100 text-rose-700 ring-rose-200'
            }
            dot={!data?.configured ? 'bg-slate-400' : healthy ? 'bg-emerald-500' : 'bg-rose-500'}
          >
            {!data?.configured
              ? t('platform.feedbackOff')
              : healthy
                ? t('platform.feedbackOn')
                : t('platform.feedbackBroken')}
          </Badge>
        }
      />

      <div className="space-y-4 p-4">
        {!data?.configured ? (
          <EmptyState icon={Send} title={t('platform.feedbackOffTitle')} hint={t('platform.feedbackOffHint')} className="py-8" />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { key: 'sent', value: counts.sent, tone: 'text-emerald-700' },
                { key: 'pending', value: counts.pending, tone: 'text-slate-700' },
                { key: 'failed', value: counts.failed, tone: 'text-rose-700' },
                { key: 'skipped', value: counts.skipped, tone: 'text-slate-500' },
              ].map((c) => (
                <div key={c.key} className="rounded-2xl border border-slate-200 bg-white p-3">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    {t(`platform.feedback_${c.key}`)}
                  </p>
                  <p className={`mt-1 text-2xl font-black tabular-nums ${c.tone}`}>
                    {formatNumber(c.value, locale)}
                  </p>
                </div>
              ))}
            </div>

            {data.testMode && (
              <p className="flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800 ring-1 ring-amber-200">
                <FlaskConical className="h-3.5 w-3.5 shrink-0" />
                {t('platform.feedbackTestMode')}
              </p>
            )}

            {/* Per branch, once there is more than one account to confuse.
                One branch's token expiring is invisible in a single total:
                the other branch's traffic keeps the headline healthy while
                half the spend goes unoptimised. */}
            {(data.routes?.length ?? 0) > 1 && (
              <div className="overflow-hidden rounded-2xl ring-1 ring-slate-200">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-500">
                    <tr>
                      <th className="px-3 py-2 text-start font-bold">{t('platform.feedbackRoute')}</th>
                      <th className="px-3 py-2 text-end font-bold">{t('platform.feedback_sent')}</th>
                      <th className="px-3 py-2 text-end font-bold">{t('platform.feedback_pending')}</th>
                      <th className="px-3 py-2 text-end font-bold">{t('platform.feedback_failed')}</th>
                      <th className="px-3 py-2 text-end font-bold">{t('platform.feedback_skipped')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.routes.map((r) => (
                      <tr key={r.pageId ?? 'none'} className={r.datasetId ? '' : 'bg-amber-50/60'}>
                        <td className="px-3 py-2">
                          <span className="font-semibold text-slate-800">
                            {r.branch ? t(`branch.${r.branch}`, r.branch) : t('platform.feedbackUnmapped')}
                          </span>
                          {!r.datasetId && (
                            <span className="ms-2 text-xs text-amber-700">
                              {t('platform.feedbackNoDataset')}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-end tabular-nums text-emerald-700">{formatNumber(r.sent, locale)}</td>
                        <td className="px-3 py-2 text-end tabular-nums">{formatNumber(r.pending, locale)}</td>
                        <td className="px-3 py-2 text-end tabular-nums text-rose-700">{formatNumber(r.failed, locale)}</td>
                        <td className="px-3 py-2 text-end tabular-nums text-slate-500">{formatNumber(r.skipped, locale)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {data.lastSentAt && (
              <p className="text-xs text-slate-500">
                {t('platform.feedbackLastSent', {
                  when: formatDateTime(data.lastSentAt, locale),
                  stage: data.lastStageSent,
                })}
              </p>
            )}

            {/* The error verbatim. "Invalid OAuth access token" tells the
                media buyer exactly which of the two things to go and fix. */}
            {data.lastError && (
              <p className="flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-800 ring-1 ring-rose-200">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  {t('platform.feedbackLastError', { when: formatDateTime(data.lastError.at, locale) })}
                  <span className="mt-0.5 block font-mono text-[11px]">{data.lastError.message}</span>
                </span>
              </p>
            )}
          </>
        )}
      </div>
    </Card>
  );
}

function IntakeSplit({ rows, loading, range }) {
  const { t } = useTranslation();
  const { locale } = useLocale();

  const totals = rows.reduce(
    (acc, r) => ({ direct: acc.direct + r.direct, manual: acc.manual + r.manual }),
    { direct: 0, manual: 0 },
  );

  return (
    <Card>
      <CardHeader title={t('platform.intakeTitle')} subtitle={t('platform.intakeHint')} />
      {loading ? (
        <LoadingBlock rows={2} className="p-4" />
      ) : rows.length === 0 ? (
        <EmptyState icon={Radio} title={t('dashboard.noDataYet')} className="py-12" />
      ) : (
        <div className="space-y-4 p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Link
              to={`/leads?from=${range.from}&to=${range.to}`}
              className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 transition hover:border-emerald-300 hover:shadow-sm"
            >
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-emerald-100 p-1.5 text-emerald-700">
                  <Webhook className="h-4 w-4" />
                </span>
                <p className="text-xs font-bold uppercase tracking-wide text-emerald-700">
                  {t('platform.intakeDirect')}
                </p>
              </div>
              <p className="mt-2 text-2xl font-black tabular-nums text-slate-900">
                {formatNumber(totals.direct, locale)}
              </p>
              <p className="mt-1 text-xs text-slate-500">{t('platform.intakeDirectHint')}</p>
            </Link>

            <Link
              to={`/leads?from=${range.from}&to=${range.to}&source=import`}
              className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 transition hover:border-amber-300 hover:shadow-sm"
            >
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-amber-100 p-1.5 text-amber-700">
                  <Keyboard className="h-4 w-4" />
                </span>
                <p className="text-xs font-bold uppercase tracking-wide text-amber-700">
                  {t('platform.intakeManual')}
                </p>
              </div>
              <p className="mt-2 text-2xl font-black tabular-nums text-slate-900">
                {formatNumber(totals.manual, locale)}
              </p>
              <p className="mt-1 text-xs text-slate-500">{t('platform.intakeManualHint')}</p>
            </Link>
          </div>

          {/* Per network, because the gap is never spread evenly: one platform's
              webhook falls over while the others keep delivering. */}
          <div className="overflow-x-auto scroll-thin">
            <table className="w-full min-w-[32rem] text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-bold uppercase tracking-wide text-slate-400">
                  <th className="px-3 py-2 text-start">{t('platform.network')}</th>
                  <th className="px-3 py-2 text-start">{t('platform.intakeDirect')}</th>
                  <th className="px-3 py-2 text-start">{t('platform.intakeManual')}</th>
                  <th className="px-3 py-2 text-start">{t('campaigns.leads')}</th>
                  <th className="px-3 py-2 text-start">{t('dashboard.enrolled')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.source} className="border-b border-slate-50 last:border-0">
                    <td className="px-3 py-2">
                      <Badge className={PLATFORM_STYLES[r.source]?.chip}>
                        {t(`source.${r.source}`, r.source)}
                      </Badge>
                    </td>
                    <td className="px-3 py-2 font-semibold tabular-nums text-emerald-700">
                      {formatNumber(r.direct, locale)}
                    </td>
                    <td
                      className={cx(
                        'px-3 py-2 tabular-nums',
                        r.manual > 0 ? 'font-semibold text-amber-700' : 'text-slate-300',
                      )}
                    >
                      {formatNumber(r.manual, locale)}
                    </td>
                    <td className="px-3 py-2 font-bold tabular-nums text-slate-900">
                      {formatNumber(r.leads, locale)}
                    </td>
                    <td className="px-3 py-2 tabular-nums text-slate-600">
                      {formatNumber(r.enrolled, locale)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Card>
  );
}

/**
 * The media buyer's home: is each network actually wired up, how much is it
 * delivering, and how well does that traffic convert once the sales team has
 * it. The credentials themselves live in server environment variables — this
 * page reports what the server can see, and never asks anyone to paste a secret
 * into a browser form.
 */
export default function Platforms() {
  const { t } = useTranslation();
  const { locale, isRtl } = useLocale();
  const [active, setActive] = useState(AD_PLATFORMS[0]);

  /*
    A period, because "how is Facebook doing" has no answer without one.

    The page used to show every lead the centre had ever received, so a network
    switched off in October and a network running today looked equally healthy,
    and a media buyer could not tell this week's delivery from the all-time
    pile. The endpoint already took a range; nothing was sending it one.
  */
  const [range, setRange] = useState(() => ({ from: daysAgo(29), to: today() }));
  const rangeParams = { from: range.from, to: range.to };

  const statuses = useQueries({
    queries: AD_PLATFORMS.map((p) => ({
      queryKey: ['platform', p, 'status'],
      queryFn: async () => (await api.get(`/${p}/status`)).data.data,
      staleTime: 60_000,
    })),
  });

  const sources = useQuery({
    queryKey: ['dashboard', 'sources', 'platforms', rangeParams],
    queryFn: async () => (await api.get('/dashboard/sources', { params: rangeParams })).data.data,
  });

  const byPlatform = sources.data?.byPlatform ?? [];
  const byCampaign = sources.data?.byCampaign ?? [];
  const byIntake = sources.data?.byIntake ?? [];
  const loading = statuses.some((s) => s.isLoading);

  const isConnected = (s) =>
    Boolean(s?.appSecretConfigured && s?.verifyTokenConfigured && (s?.accessTokenConfigured ?? s?.pageAccessTokenConfigured));

  const connectedCount = statuses.filter((s) => isConnected(s.data)).length;

  const tabs = AD_PLATFORMS.map((p, i) => ({
    value: p,
    label: t(`platform.${p}`),
    count: statuses[i]?.data?.totalLeads,
  }));

  const activeIndex = AD_PLATFORMS.indexOf(active);
  const activeStatus = statuses[activeIndex]?.data;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900 sm:text-3xl">{t('platform.title')}</h1>
          <p className="mt-1 text-sm text-slate-500">{t('platform.subtitle')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DateRange value={range} onChange={setRange} />
          <Badge
            className={connectedCount > 0 ? 'bg-emerald-100 text-emerald-700 ring-emerald-200' : 'bg-amber-100 text-amber-800 ring-amber-200'}
            dot={connectedCount > 0 ? 'bg-emerald-500' : 'bg-amber-500'}
          >
            {connectedCount} / {AD_PLATFORMS.length} {t('platform.connected')}
          </Badge>
        </div>
      </div>

      <IntakeSplit rows={byIntake} loading={sources.isLoading} range={range} />

      <MetaFeedback />

      {/* Per-network performance — the question the media buyer actually has. */}
      <Card>
        <CardHeader title={t('platform.performance')} />
        {sources.isLoading ? (
          <LoadingBlock rows={3} className="p-4" />
        ) : byPlatform.length === 0 ? (
          <EmptyState icon={Radio} title={t('dashboard.noDataYet')} className="py-12" />
        ) : (
          <>
            <div className="grid gap-3 p-4 sm:grid-cols-3">
              {byPlatform.map((p) => (
                <div key={p._id} className="rounded-2xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <Badge className={PLATFORM_STYLES[p._id]?.chip} dot={PLATFORM_STYLES[p._id]?.dot}>
                      {t(`platform.${p._id}`, p._id)}
                    </Badge>
                    <span className="text-sm font-bold tabular-nums text-slate-900">{p.conversionRate}%</span>
                  </div>
                  <p className="mt-3 text-2xl font-black tabular-nums text-slate-900">{formatNumber(p.leads, locale)}</p>
                  <p className="text-xs font-semibold text-slate-500">{t('platform.totalLeads')}</p>
                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2 text-xs">
                    <span className="text-slate-500">
                      {t('dashboard.enrolled')} <b className="tabular-nums text-emerald-600">{formatNumber(p.enrolled, locale)}</b>
                    </span>
                    <span className="font-semibold tabular-nums text-slate-700">{formatMoney(p.revenue, locale)}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="p-3 sm:p-4">
              <ResponsiveContainer width="100%" height={230}>
                <BarChart
                  data={byPlatform.map((p) => ({ ...p, label: t(`platform.${p._id}`, p._id) }))}
                  margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} reversed={isRtl} />
                  <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} allowDecimals={false} orientation={isRtl ? 'right' : 'left'} />
                  <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="leads" name={t('dashboard.leadsLabel')} radius={[6, 6, 0, 0]} maxBarSize={52}>
                    {byPlatform.map((p) => (
                      <Cell key={p._id} fill={PLATFORM_STYLES[p._id]?.bar ?? '#006473'} />
                    ))}
                  </Bar>
                  <Bar dataKey="enrolled" name={t('dashboard.enrolledLabel')} fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={52} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </Card>

      {/* Campaign table, now labelled with the network it ran on. */}
      <Card>
        <CardHeader title={t('dashboard.byCampaign')} />
        {byCampaign.length === 0 ? (
          <EmptyState title={t('dashboard.noDataYet')} className="py-12" />
        ) : (
          <div className="scroll-thin overflow-x-auto">
            <table className="w-full min-w-[34rem] text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-bold uppercase tracking-wide text-slate-400">
                  <th className="px-5 py-3 text-start">{t('dashboard.campaign')}</th>
                  <th className="px-3 py-3 text-start">{t('leads.platform')}</th>
                  <th className="px-3 py-3 text-start">{t('dashboard.leadsLabel')}</th>
                  <th className="px-3 py-3 text-start">{t('dashboard.enrolled')}</th>
                  <th className="px-5 py-3 text-start">{t('dashboard.revenue')}</th>
                </tr>
              </thead>
              <tbody>
                {byCampaign.map((c) => (
                  <tr key={`${c.network}-${c._id}`} className="border-b border-slate-50 last:border-0 hover:bg-slate-50">
                    <td className="max-w-[16rem] truncate px-5 py-3 font-semibold text-slate-800">{c._id}</td>
                    <td className="px-3 py-3">
                      {c.network ? (
                        <Badge className={PLATFORM_STYLES[c.network]?.chip}>{t(`platform.${c.network}`, c.network)}</Badge>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-3 py-3 tabular-nums">{formatNumber(c.leads, locale)}</td>
                    <td className="px-3 py-3 font-bold tabular-nums text-emerald-600">{formatNumber(c.enrolled, locale)}</td>
                    <td className="px-5 py-3 tabular-nums">{formatMoney(c.revenue ?? 0, locale)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Connection detail, one network at a time. */}
      <Card>
        <div className="border-b border-slate-100 px-5 py-4">
          <Tabs tabs={tabs} active={active} onChange={setActive} />
        </div>
        {loading ? <LoadingBlock rows={4} className="p-5" /> : <PlatformPanel platform={active} status={activeStatus} />}
      </Card>
    </div>
  );
}

function PlatformPanel({ platform, status }) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const toast = useToast();
  const [copied, setCopied] = useState(false);

  if (!status) return <EmptyState title={t('errors.loadFailed')} className="py-12" />;

  // Meta reports its token under a different name than the other two.
  const tokenConfigured = status.accessTokenConfigured ?? status.pageAccessTokenConfigured;
  const connected = status.appSecretConfigured && status.verifyTokenConfigured && tokenConfigured;
  // The webhook belongs to the API, not to this site. Building it from
  // window.location produced a link to the web app itself, which Vercel
  // answers with index.html for every path — so the URL shown here looked
  // right, returned 200 to anything, and would have had Meta posting leads
  // into an HTML page. API_ORIGIN is where the server actually is.
  const webhookUrl = `${API_ORIGIN || window.location.origin}${status.webhookPath}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t('common.somethingWrong'));
    }
  };

  return (
    <div className="space-y-5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Badge className={PLATFORM_STYLES[platform]?.chip} dot={PLATFORM_STYLES[platform]?.dot}>
          {t(`platform.${platform}`)}
        </Badge>
        <Badge
          className={connected ? 'bg-emerald-100 text-emerald-700 ring-emerald-200' : 'bg-amber-100 text-amber-800 ring-amber-200'}
          dot={connected ? 'bg-emerald-500' : 'bg-amber-500'}
        >
          {connected ? t('platform.connected') : t('platform.notConnected')}
        </Badge>
      </div>

      <IntakeAlerts platform={platform} status={status} />

      <div className="grid gap-2 sm:grid-cols-3">
        <Flag ok={status.appSecretConfigured} label={t('platform.appSecret')} />
        <Flag ok={status.verifyTokenConfigured} label={t('platform.verifyToken')} />
        <Flag ok={tokenConfigured} label={t('platform.accessToken')} />
        {status.appIdConfigured !== undefined && (
          <Flag ok={status.appIdConfigured} label={t('platform.appId')} />
        )}
        {status.advertiserConfigured !== undefined && (
          <Flag ok={status.advertiserConfigured} label={t('platform.advertiserId')} />
        )}
      </div>

      <Field label={t('platform.webhookUrl')}>
        <div className="flex gap-2">
          <Input dir="ltr" readOnly value={webhookUrl} className="text-start font-mono text-xs" />
          <Button variant="secondary" size="icon" onClick={copy} title={t('common.copy')}>
            {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
          </Button>
        </div>
      </Field>

      <Subscription platform={platform} status={status} />

      {/*
        Rendered even when empty. Hiding it was indistinguishable from a
        server that had not been redeployed, and that ambiguity cost a round
        of guessing; an empty state that names the missing setting answers
        the question on the screen itself.
      */}
      {platform === 'meta' && (
        <Field label={t('platform.pageRouting')}>
          {status.pages?.length > 0 ? (
          <div className="overflow-hidden rounded-lg ring-1 ring-slate-200">
            {status.pages.map((page) => (
              <div
                key={page.pageId}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-white px-3 py-2 text-sm last:border-b-0"
              >
                <span dir="ltr" className="font-mono text-xs text-slate-600">{page.pageId}</span>
                <div className="flex items-center gap-2">
                  {page.branchCode ? (
                    <Badge className="bg-slate-100 text-slate-700 ring-slate-200">{page.branchCode}</Badge>
                  ) : (
                    <Badge className="bg-amber-100 text-amber-800 ring-amber-200">{t('platform.noBranch')}</Badge>
                  )}
                  <Flag ok={page.tokenConfigured} label={t('platform.accessToken')} />
                </div>
              </div>
            ))}
          </div>
          ) : (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200">
              {t('platform.noPagesMapped')}
            </p>
          )}
        </Field>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <Metric label={t('platform.apiVersion')} value={status.apiVersion ?? status.graphVersion ?? '—'} />
        <Metric label={t('platform.totalLeads')} value={formatNumber(status.totalLeads ?? status.totalLeadsFromMeta ?? 0, locale)} />
        <Metric label={t('platform.lastLeadAt')} value={status.lastLeadAt ? formatDateTime(status.lastLeadAt, locale) : '—'} />
      </div>

      <SyncLead platform={platform} />
    </div>
  );
}

/**
 * What arrived but never became a lead.
 *
 * Every green tick above can be green while no lead has been stored for days:
 * the keys are configured, the webhook answers, and the fetch behind it fails
 * because the token expired. That failure is invisible from everywhere else in
 * the system, so it is reported here, where the person who can fix it looks.
 */
function IntakeAlerts({ platform, status }) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const toast = useToast();
  const queryClient = useQueryClient();

  const retry = useMutation({
    mutationFn: async () => (await api.post(`/${platform}/events/retry-failed`)).data.data,
    onSuccess: (data) => {
      toast.success(t('platform.retryDone', { recovered: data.recovered, total: data.total }));
      queryClient.invalidateQueries({ queryKey: ['platform', platform, 'status'] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const { tokenExpired, tokenError, failedEvents = 0, leadsMissingPhone = 0 } = status;
  if (!tokenExpired && failedEvents === 0 && leadsMissingPhone === 0) return null;

  return (
    <div className="space-y-2">
      {tokenExpired && (
        <div className="flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-900 ring-1 ring-rose-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <div className="min-w-0">
            <p className="font-semibold">{t('platform.tokenExpired')}</p>
            <p className="mt-0.5 text-rose-800">{t('platform.tokenExpiredHelp')}</p>
            {tokenError?.at && (
              <p className="mt-1 text-xs text-rose-700">
                {t('platform.lastFailureAt', { at: formatDateTime(tokenError.at, locale) })}
              </p>
            )}
          </div>
        </div>
      )}

      {failedEvents > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
          <span>{t('platform.failedEvents', { count: failedEvents })}</span>
          <Button size="sm" variant="secondary" onClick={() => retry.mutate()} disabled={retry.isPending}>
            {retry.isPending ? t('common.loading') : t('platform.retryFailed')}
          </Button>
        </div>
      )}

      {leadsMissingPhone > 0 && (
        <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
          {t('platform.leadsMissingPhone', { count: leadsMissingPhone })}
        </div>
      )}
    </div>
  );
}

function Flag({ ok, label }) {
  const { t } = useTranslation();
  return (
    <div className={cx('flex items-center gap-2 rounded-xl px-3 py-2.5', ok ? 'bg-emerald-50' : 'bg-amber-50')}>
      <span className={cx('flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white', ok ? 'bg-emerald-500' : 'bg-amber-500')}>
        {ok ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
      </span>
      <div className="min-w-0">
        <p className="truncate text-xs font-bold text-slate-700">{label}</p>
        <p className={cx('text-[11px]', ok ? 'text-emerald-700' : 'text-amber-700')}>
          {ok ? t('platform.configured') : t('platform.missing')}
        </p>
      </div>
    </div>
  );
}

function Metric({ label, value }) {
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2.5">
      <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-0.5 truncate text-sm font-bold text-slate-800">{value}</p>
    </div>
  );
}

/**
 * Registering the webhook with the network, for a network that has no page of
 * its own to do it on.
 *
 * TikTok's only way to set a callback URL is an API call carrying the app id,
 * the app secret, the access token and the advertiser id. Those four already
 * live in the server's settings, so the server makes the call — an operator
 * copying them into a terminal is how they end up in a screenshot.
 *
 * Rendered only where the server offers the route, which it reports by giving
 * the status an `appIdConfigured` flag. Other networks render nothing.
 */
function Subscription({ platform, status }) {
  const { t } = useTranslation();
  const toast = useToast();
  const qc = useQueryClient();

  const [authCode, setAuthCode] = useState('');
  const [reauthorizing, setReauthorizing] = useState(false);
  const [formId, setFormId] = useState('');
  const supported = status.appIdConfigured !== undefined;

  const subscription = useQuery({
    queryKey: ['platform', platform, 'subscription'],
    queryFn: async () => (await api.get(`/${platform}/subscription`)).data.data,
    enabled: supported,
    retry: false,
  });

  // Only worth loading once something is subscribed: a test lead sent before
  // then goes nowhere, and would be read as a broken form rather than a
  // missing subscription.
  const forms = useQuery({
    queryKey: ['platform', platform, 'forms'],
    queryFn: async () => (await api.get(`/${platform}/forms`)).data.data.forms ?? [],
    enabled: supported && Boolean(status.authorized),
    retry: false,
  });

  const testLead = useMutation({
    mutationFn: async () =>
      (await api.post(`/${platform}/test-lead`, { pageId: formId })).data.data,
    onSuccess: (data) => {
      toast.success(t('platform.testLeadSent', { id: data.leadId || '—' }));
      qc.invalidateQueries({ queryKey: ['platform', platform] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const subscribe = useMutation({
    mutationFn: async () => (await api.post(`/${platform}/subscribe`)).data.data,
    onSuccess: (data) => {
      // A subscription covers one ad account. Saying "done" when three of four
      // registered would leave a branch's campaign silently undelivered.
      if (data.failures?.length) {
        toast.error(
          t('platform.subscribedPartly', {
            done: data.subscribedCount,
            total: data.totalCount,
            failures: data.failures.join(' · '),
          }),
        );
      } else {
        toast.success(
          data.totalCount > 1
            ? t('platform.subscribedAll', { total: data.totalCount })
            : t('platform.subscribed'),
        );
      }
      qc.invalidateQueries({ queryKey: ['platform', platform, 'subscription'] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const authorize = useMutation({
    mutationFn: async () =>
      (await api.post(`/${platform}/authorize`, { authCode: authCode.trim() })).data.data,
    onSuccess: (data) => {
      // A successful exchange with no lead permission is the trap: it looks
      // like it worked, and fails two buttons later. Say so now.
      if (data.canReadLeads === false) toast.error(t('platform.authorizedNoLeads'));
      else
        toast.success(
          data.advertiserIds?.length
            ? t('platform.authorizedWith', { ids: data.advertiserIds.join(', ') })
            : t('platform.authorized'),
        );
      setAuthCode('');
      setReauthorizing(false);
      qc.invalidateQueries({ queryKey: ['platform', platform] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  if (!supported) return null;

  // Three states worth telling apart, because they need different actions:
  // pointed here and working, pointed somewhere else (a stale deployment URL,
  // which looks healthy on TikTok's side and delivers nothing), or absent.
  const live = subscription.data?.pointingHere;
  const elsewhere = !live && (subscription.data?.subscriptions?.length ?? 0) > 0;

  return (
    <div className="space-y-4">
      {/*
        Shown until the app holds its own authorization. The value pasted here
        is the `auth_code` from the redirect URL — not the access token, which
        is the mistake this field exists to make impossible: the redirect
        carries something that looks like a credential, and putting it in the
        token setting fails later with "access token is incorrect", which does
        not hint that the wrong kind of value was given.
      */}
      {/*
        The missing permission, said once and plainly. TikTok's own answer is
        "No permission", which names neither what is missing nor that a new
        authorization is needed to pick it up — and a token keeps whatever
        permissions it was issued with, so adding the scope alone changes
        nothing.
      */}
      {status.authorized && status.leadPermission === false && (
        <div className="flex gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-900 ring-1 ring-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{t('platform.noLeadPermission')}</p>
        </div>
      )}

      {/*
        What the token was actually issued with, as TikTok reported it. The
        portal shows what the app asks for, which is not the same thing: a
        token keeps whatever was granted the day it was made. When a call is
        refused for permissions, this is the only honest place to look.
      */}
      {status.authorized && status.scopes?.length > 0 && (
        <Field label={t('platform.tokenScopes')} hint={t('platform.tokenScopesHint')}>
          <p dir="ltr" className="text-start font-mono text-[11px] leading-5 text-slate-500">
            {status.scopes.join(', ')}
          </p>
        </Field>
      )}

      {(!status.authorized || reauthorizing) && (
        <Field label={t('platform.authorize')} hint={t('platform.authorizeHint')}>
          <div className="flex gap-2">
            <Input
              dir="ltr"
              value={authCode}
              onChange={(e) => setAuthCode(e.target.value)}
              className="text-start font-mono text-xs"
              placeholder="auth_code=…"
            />
            <Button
              onClick={() => authorize.mutate()}
              loading={authorize.isPending}
              disabled={!authCode.trim()}
            >
              {t('platform.authorizeAction')}
            </Button>
          </div>
        </Field>
      )}

      {/*
        Re-authorizing is not an edge case here: it is the fix for a missing
        permission, and the only way to replace a revoked or expired token.
        Hiding the field once authorized made the one repair anyone needs
        unreachable from the page.
      */}
      {status.authorized && !reauthorizing && (
        <button
          type="button"
          onClick={() => setReauthorizing(true)}
          className="text-xs font-bold text-brand-600 underline underline-offset-4 hover:text-brand-700"
        >
          {t('platform.reauthorize')}
        </button>
      )}

      <Field label={t('platform.subscription')} hint={t('platform.subscriptionHint')}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge
          className={
            live
              ? 'bg-emerald-100 text-emerald-700 ring-emerald-200'
              : 'bg-amber-100 text-amber-800 ring-amber-200'
          }
          dot={live ? 'bg-emerald-500' : 'bg-amber-500'}
        >
          {subscription.isLoading
            ? t('common.loading')
            : live
              ? t('platform.subscriptionLive')
              : elsewhere
                ? t('platform.subscriptionElsewhere')
                : t('platform.subscriptionMissing')}
        </Badge>

        <Button variant="secondary" onClick={() => subscribe.mutate()} loading={subscribe.isPending}>
          <Radio className="h-4 w-4" />
          {live ? t('platform.resubscribe') : t('platform.subscribe')}
        </Button>
      </div>
      </Field>

      {/*
        The only self-serve way to prove the whole chain works. Previewing a
        form in Ads Manager generates no lead and fires no webhook, so the
        obvious test looks like a failure; this one travels the real path.
      */}
      {status.authorized && (
        <Field label={t('platform.testLead')} hint={t('platform.testLeadHint')}>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={formId}
              onChange={(event) => setFormId(event.target.value)}
              disabled={forms.isLoading || !forms.data?.length}
              className="min-w-[14rem] flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 disabled:bg-slate-50 disabled:text-slate-400"
            >
              <option value="">
                {forms.isLoading
                  ? t('common.loading')
                  : forms.data?.length
                    ? t('platform.testLeadPick')
                    : t('platform.testLeadNoForms')}
              </option>
              {(forms.data ?? []).map((form) => (
                <option key={form.pageId} value={form.pageId}>
                  {form.published ? form.title : `${form.title} — ${t('platform.testLeadDraft')}`}
                </option>
              ))}
            </select>

            <Button
              variant="secondary"
              onClick={() => testLead.mutate()}
              loading={testLead.isPending}
              disabled={!formId || !live}
            >
              <FlaskConical className="h-4 w-4" />
              {t('platform.testLeadAction')}
            </Button>
          </div>

          {!live && <p className="mt-2 text-xs text-amber-700">{t('platform.testLeadNeedsSub')}</p>}
          {forms.isError && (
            <p className="mt-2 text-xs text-rose-600">{errorMessage(forms.error)}</p>
          )}
        </Field>
      )}
    </div>
  );
}

function SyncLead({ platform }) {
  const { t } = useTranslation();
  const toast = useToast();
  const qc = useQueryClient();
  const [leadId, setLeadId] = useState('');

  const mutate = useMutation({
    mutationFn: () => api.post(`/${platform}/leads/${encodeURIComponent(leadId.trim())}/sync`),
    onSuccess: () => {
      toast.success(t('platform.synced'));
      setLeadId('');
      qc.invalidateQueries({ queryKey: ['leads'] });
      qc.invalidateQueries({ queryKey: ['platform'] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  return (
    <Field label={t('platform.syncLead')} hint={t('platform.leadId')}>
      <div className="flex gap-2">
        <Input dir="ltr" value={leadId} onChange={(e) => setLeadId(e.target.value)} className="text-start font-mono" placeholder="1234567890" />
        <Button variant="secondary" onClick={() => mutate.mutate()} loading={mutate.isPending} disabled={!leadId.trim()}>
          <Link2 className="h-4 w-4" />
          {t('platform.sync')}
        </Button>
      </div>
    </Field>
  );
}

