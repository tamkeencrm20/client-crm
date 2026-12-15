import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { UserMinus } from 'lucide-react';
import api, { errorMessage } from '../../lib/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { bilingual } from '../../lib/format.js';
import { Badge, Button, Card, CardHeader } from '../ui/index.jsx';

/**
 * Accounts still carrying the team leader role, after the role was removed.
 *
 * The card shows itself only while such accounts exist and disappears for
 * good once they are gone — a one-off cleanup, not a permanent control for
 * deleting colleagues, which is not something a settings page should keep
 * offering.
 *
 * An account still holding leads is listed but not deleted. Removing it
 * would leave those leads pointing at nobody, which takes them off every
 * list at once and leaves no one able to find them again; they have to be
 * handed to someone first.
 */
export default function RetiredLeaders() {
  const { t } = useTranslation();
  const toast = useToast();
  const qc = useQueryClient();

  const found = useQuery({
    queryKey: ['retired-leaders'],
    queryFn: async () => (await api.get('/users/maintenance/retired-leaders')).data.data,
  });

  const remove = useMutation({
    mutationFn: async () => (await api.post('/users/maintenance/retired-leaders/remove')).data.data,
    onSuccess: (data) => {
      toast.success(t('retiredLeaders.done', { count: data.removed }));
      if (data.kept.length) toast.error(t('retiredLeaders.kept', { count: data.kept.length }));
      qc.invalidateQueries({ queryKey: ['retired-leaders'] });
      qc.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  // Nothing left to clean up, or we cannot tell yet: show nothing at all.
  if (!found.data?.count) return null;

  const { users } = found.data;

  return (
    <Card>
      <CardHeader title={t('retiredLeaders.title')} subtitle={t('retiredLeaders.subtitle')} />

      <ul className="divide-y divide-slate-100">
        {users.map((u) => (
          <li key={u._id} className="flex items-center justify-between gap-3 px-5 py-3 sm:px-6">
            <div className="min-w-0">
              <p className="truncate font-bold text-slate-700">{u.name}</p>
              <p dir="ltr" className="truncate text-start text-xs text-slate-500">{u.email}</p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {u.branch && (
                <Badge className="bg-brand-50 text-brand-700 ring-brand-200">{bilingual(u.branch.name)}</Badge>
              )}
              {u.leads > 0 ? (
                <Badge className="bg-amber-50 text-amber-800 ring-amber-200">
                  {t('retiredLeaders.holdsLeads', { count: u.leads })}
                </Badge>
              ) : (
                <Badge className="bg-slate-100 text-slate-500 ring-slate-200">
                  {t('retiredLeaders.safe')}
                </Badge>
              )}
            </div>
          </li>
        ))}
      </ul>

      <div className="space-y-3 px-5 py-4 sm:px-6">
        {found.data.blocked > 0 && (
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
            {t('retiredLeaders.blockedHint', { count: found.data.blocked })}
          </p>
        )}
        <Button variant="danger" onClick={() => remove.mutate()} loading={remove.isPending}>
          <UserMinus className="h-4 w-4" />
          {t('retiredLeaders.remove')}
        </Button>
      </div>
    </Card>
  );
}
