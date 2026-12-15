import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FileUp } from 'lucide-react';
import api, { errorMessage } from '../../lib/api.js';
import { useLocale } from '../../context/LocaleContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { formatNumber } from '../../lib/format.js';
import { Button, Card, CardHeader } from '../ui/index.jsx';

/**
 * Move spreadsheet uploads that predate the imported list into it.
 *
 * `isCold` is newer than the records it describes, so every sheet uploaded
 * before this month stayed in the main list, mixed in with the leads the
 * centre is paying for right now — the one thing the split exists to stop.
 *
 * It counts first and writes only on a second, explicit press. Three
 * thousand rows is not a number to move on a stray click.
 *
 * Anyone already interested or enrolled stays in the live list. That is the
 * rule the CRM applies from now on — interest moves a record into the live
 * pipeline — so applying it backwards keeps the two consistent, instead of
 * filing away a deal an agent is in the middle of closing.
 */
export default function BackfillImported() {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const toast = useToast();
  const qc = useQueryClient();
  const [report, setReport] = useState(null);

  const run = useMutation({
    mutationFn: async (apply) =>
      (await api.post('/leads/maintenance/backfill-imported', { apply, onlyNew: false })).data.data,
    onSuccess: (data) => {
      setReport(data);
      if (data.applied) {
        toast.success(t('backfill.done', { count: data.moved }));
        qc.invalidateQueries({ queryKey: ['leads'] });
        qc.invalidateQueries({ queryKey: ['dashboard'] });
      }
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const n = (v) => formatNumber(v ?? 0, locale);

  return (
    <Card>
      <CardHeader title={t('backfill.title')} subtitle={t('backfill.subtitle')} />

      <div className="space-y-4 px-5 py-4 sm:px-6">
        <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">{t('backfill.rule')}</p>

        {report && (
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-slate-200 sm:grid-cols-4">
            <Figure label={t('backfill.imported')} value={n(report.imported)} />
            <Figure label={t('backfill.withoutFlag')} value={n(report.withoutFlag)} />
            <Figure
              label={report.applied ? t('backfill.moved') : t('backfill.wouldMove')}
              value={n(report.applied ? report.moved : report.wouldMove)}
              tone="text-brand-700"
            />
            {/* Who is staying put, and why. */}
            <Figure
              label={t('backfill.staying')}
              value={n(report.withoutFlag - (report.applied ? report.moved : report.wouldMove))}
              tone="text-amber-700"
            />
          </div>
        )}

        {report && !report.applied && report.wouldMove > 0 && (
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
            {t('backfill.confirm', { count: report.wouldMove })}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => run.mutate(false)} loading={run.isPending && !run.variables}>
            <FileUp className="h-4 w-4" />
            {t('backfill.count')}
          </Button>

          {/* Only after the numbers are on screen. */}
          {report && !report.applied && report.wouldMove > 0 && (
            <Button onClick={() => run.mutate(true)} loading={run.isPending && run.variables === true}>
              {t('backfill.apply')}
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}

function Figure({ label, value, tone = 'text-slate-800' }) {
  return (
    <div className="bg-white px-4 py-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`mt-1 text-lg font-black tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}
