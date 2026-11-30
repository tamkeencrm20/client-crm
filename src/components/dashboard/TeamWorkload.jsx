import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AlertTriangle, CalendarClock, PhoneOff, Timer } from 'lucide-react';

import api from '../../lib/api.js';
import { useLocale } from '../../context/LocaleContext.jsx';
import { formatMinutes, formatNumber } from '../../lib/format.js';
import { Avatar, Badge, Card, CardHeader, EmptyState, LoadingBlock, Select, cx } from '../ui/index.jsx';

/**
 * Who on the sales team is behind, right now.
 *
 * This is the panel that replaced the conversion-rate headline. Conversion
 * over thirty days is a number a manager can do nothing about this afternoon;
 * "Ahmed has nine leads nobody has called" is one they can act on in a minute,
 * which is why every column here counts work left undone and every figure is a
 * link to the leads behind it.
 *
 * The counts come from /dashboard/workload, which applies the signed-in user's
 * own branch scope — a team leader sees their branch and an admin sees all of
 * them, and the panel never asks for more than that.
 */
export default function TeamWorkload({ params, agents = [] }) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const [agent, setAgent] = useState('');

  const query = { ...params, ...(agent ? { agent } : {}) };

  const workload = useQuery({
    queryKey: ['dashboard', 'workload', query],
    queryFn: async () => (await api.get('/dashboard/workload', { params: query })).data.data,
  });

  const rows = workload.data?.agents ?? [];
  const summary = workload.data?.summary;

  return (
    <Card>
      <CardHeader
        title={t('dashboard.workload')}
        subtitle={t('dashboard.workloadHint', { minutes: summary?.responseMinutes ?? 10 })}
        action={
          <Select value={agent} onChange={(e) => setAgent(e.target.value)} className="w-auto min-w-[11rem]">
            <option value="">{t('dashboard.allAgents')}</option>
            {agents.map((a) => (
              <option key={a.agentId ?? a._id} value={a.agentId ?? a._id}>
                {a.name}
              </option>
            ))}
          </Select>
        }
      />

      {workload.isLoading ? (
        <LoadingBlock rows={4} className="p-4" />
      ) : rows.length === 0 ? (
        <EmptyState title={t('dashboard.noDataYet')} className="py-10" />
      ) : (
        <>
          {/* The three numbers the whole branch is judged on, before the
              per-person breakdown that explains them. */}
          <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
            <Tile
              Icon={PhoneOff}
              label={t('dashboard.unanswered')}
              value={formatNumber(summary?.unanswered, locale)}
              tone={summary?.unanswered > 0 ? 'rose' : 'slate'}
              to="/leads?status=new"
            />
            <Tile
              Icon={Timer}
              label={t('dashboard.late', { minutes: summary?.responseMinutes ?? 10 })}
              value={formatNumber(summary?.late, locale)}
              tone={summary?.late > 0 ? 'amber' : 'slate'}
              to="/leads?status=new&sort=oldest"
            />
            <Tile
              Icon={CalendarClock}
              label={t('dashboard.overdueFollowUps')}
              value={formatNumber(summary?.overdueFollowUps, locale)}
              tone={summary?.overdueFollowUps > 0 ? 'amber' : 'slate'}
              to="/leads?followUpDue=true"
            />
            <Tile
              Icon={AlertTriangle}
              label={t('dashboard.needsAttention')}
              value={formatNumber(rows.filter((r) => r.needsAttention).length, locale)}
              tone={rows.some((r) => r.needsAttention) ? 'rose' : 'slate'}
            />
          </div>

          <div className="overflow-x-auto scroll-thin">
            <table className="w-full min-w-[46rem] text-sm">
              <thead>
                <tr className="border-y border-slate-100 text-xs font-bold uppercase tracking-wide text-slate-400">
                  <th className="px-5 py-3 text-start">{t('team.name')}</th>
                  <th className="px-3 py-3 text-start">{t('dashboard.assignedCount')}</th>
                  <th className="px-3 py-3 text-start">{t('dashboard.unanswered')}</th>
                  <th className="px-3 py-3 text-start">{t('dashboard.lateShort')}</th>
                  <th className="px-3 py-3 text-start">{t('dashboard.overdueFollowUps')}</th>
                  <th className="px-3 py-3 text-start">{t('dashboard.openLeads')}</th>
                  <th className="px-5 py-3 text-start">{t('dashboard.avgResponse')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => (
                  <tr
                    key={a.agentId}
                    className={cx(
                      'border-b border-slate-50 last:border-0 hover:bg-slate-50',
                      a.needsAttention && 'bg-rose-50/40',
                    )}
                  >
                    <td className="px-5 py-3">
                      <Link to={`/leads?assignedTo=${a.agentId}`} className="flex items-center gap-2.5">
                        <Avatar name={a.name} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate font-bold text-slate-900">{a.name}</p>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {!a.isAvailable && (
                              <span className="text-xs text-slate-400">{t('dashboard.unavailable')}</span>
                            )}
                            {a.needsAttention && (
                              <Badge className="bg-rose-50 text-rose-700 ring-rose-200">
                                {t('dashboard.needsAttention')}
                              </Badge>
                            )}
                          </div>
                        </div>
                      </Link>
                    </td>
                    <td className="px-3 py-3 font-semibold tabular-nums">{formatNumber(a.assigned, locale)}</td>
                    <Count value={a.unanswered} to={`/leads?assignedTo=${a.agentId}&status=new`} locale={locale} />
                    <Count value={a.late} to={`/leads?assignedTo=${a.agentId}&status=new&sort=oldest`} locale={locale} />
                    <Count
                      value={a.overdueFollowUps}
                      to={`/leads?assignedTo=${a.agentId}&followUpDue=true`}
                      locale={locale}
                    />
                    <td className="px-3 py-3 tabular-nums text-slate-600">{formatNumber(a.open, locale)}</td>
                    <td className="px-5 py-3 tabular-nums text-slate-600">
                      {a.avgResponseMinutes ? formatMinutes(a.avgResponseMinutes, t) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {summary?.attentionThreshold > 0 && (
            <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
              {t('dashboard.attentionThreshold', { count: summary.attentionThreshold })}
            </p>
          )}
        </>
      )}
    </Card>
  );
}

const TILE_TONES = {
  rose: 'bg-rose-50 text-rose-600',
  amber: 'bg-amber-50 text-amber-600',
  slate: 'bg-slate-100 text-slate-500',
};

function Tile({ Icon, label, value, tone, to }) {
  const body = (
    <>
      <span className={cx('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', TILE_TONES[tone])}>
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0">
        <p className="text-xl font-black tabular-nums text-slate-900">{value}</p>
        <p className="truncate text-xs font-semibold text-slate-500">{label}</p>
      </div>
    </>
  );

  const className = 'flex items-center gap-3 rounded-xl bg-slate-50/70 px-3 py-2.5';
  if (!to) return <div className={className}>{body}</div>;
  return (
    <Link to={to} className={cx(className, 'transition hover:bg-slate-100')}>
      {body}
    </Link>
  );
}

/** A count that is zero in grey and a link when there is something to open. */
function Count({ value, to, locale }) {
  if (!value) return <td className="px-3 py-3 tabular-nums text-slate-300">0</td>;
  return (
    <td className="px-3 py-3">
      <Link to={to} className="font-bold tabular-nums text-rose-600 hover:underline">
        {formatNumber(value, locale)}
      </Link>
    </td>
  );
}
