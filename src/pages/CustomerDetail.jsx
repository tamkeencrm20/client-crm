import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, GraduationCap, Plus } from 'lucide-react';
import api, { errorMessage } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useLocale } from '../context/LocaleContext.jsx';
import { useBranches } from '../hooks/useReferenceData.js';
import { useToast } from '../context/ToastContext.jsx';
import { canEditLeads, STATUS_STYLES } from '../lib/constants.js';
import { bilingual, formatDate, formatPhone } from '../lib/format.js';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  Field,
  Input,
  LoadingBlock,
  Modal,
  Select,
  Textarea,
} from '../components/ui/index.jsx';

/**
 * Everything one person has done with the centre, on one page.
 *
 * Someone who takes a diploma in Ajman and another in Dubai is two unrelated
 * rows in the lead list. Here they are one person, with every diploma they
 * have enrolled in and the branch each was taken at.
 */
export default function CustomerDetail() {
  const { phone } = useParams();
  const { t } = useTranslation();
  const { locale } = useLocale();
  const { user } = useAuth();
  const [enrolOpen, setEnrolOpen] = useState(false);

  const customer = useQuery({
    queryKey: ['customers', 'detail', phone],
    queryFn: async () => (await api.get(`/customers/${phone}`)).data.data,
  });

  if (customer.isLoading) return <LoadingBlock />;
  if (customer.isError) return <ErrorState error={customer.error} onRetry={customer.refetch} />;

  const c = customer.data;
  const canRecord = canEditLeads(user);

  return (
    <div className="space-y-4">
      <Link to="/customers" className="inline-flex items-center gap-1 text-sm font-bold text-brand-600 hover:text-brand-700">
        <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
        {t('customers.backToList')}
      </Link>

      <Card>
        <div className="px-5 py-5 sm:px-6">
          <h1 className="text-xl font-black text-slate-800">{c.fullName}</h1>
          <p dir="ltr" className="text-start text-sm text-slate-500">{formatPhone(c.phone)}</p>
          {c.email && <p dir="ltr" className="text-start text-sm text-slate-500">{c.email}</p>}
          <p className="mt-1 text-xs text-slate-400">
            {t('customers.since')} {formatDate(c.firstSeenAt, locale)}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-px border-t border-slate-100 bg-slate-100">
          <Figure label={t('customers.registrationsLabel')} value={c.totals.registrations} />
          <Figure label={t('customers.diplomas')} value={c.totals.diplomas} />
          <Figure label={t('customers.enrolled')} value={c.totals.enrolled} />
        </div>
      </Card>

      <Card>
        <CardHeader
          title={t('customers.registrationsLabel')}
          subtitle={t('customers.registrationsHint')}
          action={
            canRecord ? (
              <Button variant="secondary" onClick={() => setEnrolOpen(true)}>
                <Plus className="h-4 w-4" />
                {t('customers.addRegistration')}
              </Button>
            ) : null
          }
        />
        <ul className="divide-y divide-slate-100">
          {c.registrations.map((r) => (
            <li key={r._id}>
              <Link to={`/leads/${r._id}`} className="flex items-start gap-3 px-5 py-3 transition hover:bg-slate-50 sm:px-6">
                <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold text-slate-700">{r.courseRaw || t('customers.generalEnquiry')}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <Badge className={STATUS_STYLES[r.status]?.chip ?? 'bg-slate-100 text-slate-600 ring-slate-200'}>
                      {t(`status.${r.status}`)}
                    </Badge>
                    {r.branch && (
                      <Badge className="bg-brand-50 text-brand-700 ring-brand-200">{bilingual(r.branch.name)}</Badge>
                    )}
                    <span className="text-[11px] text-slate-400">{formatDate(r.createdAt, locale)}</span>
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </Card>

      {canRecord && (
        <RegistrationModal
          open={enrolOpen}
          onClose={() => setEnrolOpen(false)}
          customer={c}
          phone={phone}
        />
      )}
    </div>
  );
}

function Figure({ label, value, tone = 'text-slate-800' }) {
  return (
    <div className="bg-white px-5 py-4">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`mt-1 text-lg font-black ${tone}`}>{value}</p>
    </div>
  );
}

/**
 * Another diploma for someone already here.
 *
 * A repeated phone number is refused everywhere else, and should be: two
 * agents ringing one person is how a centre loses them. This is the one
 * place it is deliberate rather than accidental — their existing
 * registrations are on the screen behind this form, so whoever opens it can
 * already see what they are adding to.
 */
function RegistrationModal({ open, onClose, customer, phone }) {
  const { t } = useTranslation();
  const toast = useToast();
  const qc = useQueryClient();
  const { data: branches } = useBranches();

  const [form, setForm] = useState({
    courseRaw: '',
    branch: customer.registrations[0]?.branch?._id ?? '',
    dealValue: '',
  });
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const mutate = useMutation({
    mutationFn: (payload) => api.post('/leads', payload),
    onSuccess: () => {
      toast.success(t('customers.registrationAdded'));
      qc.invalidateQueries({ queryKey: ['customers', 'detail', phone] });
      qc.invalidateQueries({ queryKey: ['leads'] });
      onClose();
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const submit = (e) => {
    e.preventDefault();
    if (!form.courseRaw.trim() || !form.branch) return;
    mutate.mutate({
      fullName: customer.fullName,
      phone: customer.phone,
      email: customer.email || undefined,
      courseRaw: form.courseRaw.trim(),
      branch: form.branch,
      dealValue: form.dealValue ? Number(form.dealValue) : undefined,
      source: 'walk_in',
      // Says out loud that the repeated number is the point.
      anotherRegistration: true,
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('customers.addRegistration')}
      footer={
        <>
          <Button variant="secondary" type="button" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button form="registration-form" type="submit" loading={mutate.isPending}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <form id="registration-form" onSubmit={submit} className="space-y-4">
        <p className="rounded-xl bg-brand-50 px-4 py-3 text-sm text-brand-800">
          {t('customers.addRegistrationHint', { name: customer.fullName })}
        </p>

        <Field label={t('leads.course')} required>
          <Input value={form.courseRaw} onChange={set('courseRaw')} />
        </Field>

        <Field label={t('leads.branch')} required>
          <Select value={form.branch} onChange={set('branch')}>
            <option value="">{t('common.select')}</option>
            {(branches ?? []).map((b) => (
              <option key={b._id} value={b._id}>
                {bilingual(b.name)}
              </option>
            ))}
          </Select>
        </Field>

        <Field label={t('leads.dealValue')} hint={t('common.optional')}>
          <Input type="number" step="0.01" dir="ltr" className="text-start" value={form.dealValue} onChange={set('dealValue')} />
        </Field>
      </form>
    </Modal>
  );
}
