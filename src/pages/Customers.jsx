import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Search, Users2, Wallet } from 'lucide-react';
import api from '../lib/api.js';
import { useLocale } from '../context/LocaleContext.jsx';
import { bilingual, formatDate, formatMoney, formatNumber, formatPhone } from '../lib/format.js';
import {
  Badge,
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  Input,
  LoadingBlock,
  Pagination,
} from '../components/ui/index.jsx';

/**
 * People, rather than enquiries.
 *
 * The leads list answers "what came in"; this answers "who are they". Someone
 * who took a diploma in Ajman and another in Dubai is two rows there and one
 * row here, which is the only view in which "what has this person paid us"
 * is a question with an answer.
 */
export default function Customers() {
  const { t } = useTranslation();
  const { locale } = useLocale();

  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState('recent');

  // Typing a phone number should not fire a query per digit.
  useEffect(() => {
    const id = setTimeout(() => {
      setDebounced(search);
      setPage(1);
    }, 350);
    return () => clearTimeout(id);
  }, [search]);

  const customers = useQuery({
    queryKey: ['customers', { search: debounced, page, sort }],
    queryFn: async () =>
      (await api.get('/customers', { params: { search: debounced || undefined, page, sort, limit: 25 } })).data,
    keepPreviousData: true,
  });

  if (customers.isError) return <ErrorState error={customers.error} onRetry={customers.refetch} />;

  const rows = customers.data?.data ?? [];
  const meta = customers.data?.pagination;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title={t('customers.title')}
          subtitle={t('customers.subtitle')}
          action={
            meta ? <Badge className="bg-brand-50 text-brand-700 ring-brand-200">{formatNumber(meta.total, locale)}</Badge> : null
          }
        />

        <div className="flex flex-wrap gap-2 px-5 pb-4 sm:px-6">
          <div className="relative min-w-[14rem] flex-1">
            <Search className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 start-3" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('customers.searchPlaceholder')}
              className="ps-9"
            />
          </div>
          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="recent">{t('customers.sortRecent')}</option>
            <option value="registrations">{t('customers.sortRegistrations')}</option>
            <option value="paid">{t('customers.sortPaid')}</option>
          </select>
        </div>
      </Card>

      {customers.isLoading ? (
        <LoadingBlock />
      ) : rows.length === 0 ? (
        <EmptyState icon={Users2} title={t('customers.none')} hint={t('customers.noneHint')} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((c) => (
            <Link
              key={c.phone}
              to={`/customers/${c.phone}`}
              className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 transition hover:ring-brand-300"
            >
              <p className="truncate font-bold text-slate-800">{c.fullName}</p>
              <p dir="ltr" className="text-start text-xs text-slate-500">{formatPhone(c.phone)}</p>

              <div className="mt-3 flex flex-wrap gap-1.5">
                <Badge className="bg-slate-100 text-slate-600 ring-slate-200">
                  {t('customers.registrationCount', { count: c.registrations })}
                </Badge>
                {c.branches.map((b) => (
                  <Badge key={b._id} className="bg-brand-50 text-brand-700 ring-brand-200">
                    {bilingual(b.name)}
                  </Badge>
                ))}
              </div>

              {(c.paid !== 0 || c.outstanding !== 0) && (
                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                  <span className="text-slate-500">
                    <Wallet className="inline h-3.5 w-3.5 me-1" />
                    {formatMoney(c.paid, locale)}
                  </span>
                  {c.outstanding > 0 && (
                    <span className="font-bold text-amber-700">
                      {t('customers.outstanding')}: {formatMoney(c.outstanding, locale)}
                    </span>
                  )}
                </div>
              )}

              <p className="mt-2 text-[11px] text-slate-400">
                {t('customers.since')} {formatDate(c.firstSeenAt, locale)}
              </p>
            </Link>
          ))}
        </div>
      )}

      {meta && meta.pages > 1 && <Pagination page={meta.page} pages={meta.pages} onChange={setPage} />}
    </div>
  );
}
