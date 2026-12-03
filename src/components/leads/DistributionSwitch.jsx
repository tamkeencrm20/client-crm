import { useTranslation } from 'react-i18next';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Pause, Play } from 'lucide-react';
import api, { errorMessage } from '../../lib/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { isAdmin, managesPlatforms } from '../../lib/constants.js';
import { Button } from '../ui/index.jsx';

/**
 * Stop and restart handing this branch's leads to agents.
 *
 * Exists because of a real morning: a few thousand numbers went in from a
 * spreadsheet, every one was distributed within seconds, and the response
 * clock then declared the lot of them late and shuffled them through the
 * team into the unassigned pile. There was no way to stop it while it
 * happened.
 *
 * Paused, leads still arrive and still appear — they wait in the unassigned
 * queue instead of being pushed at anyone. Nothing is dropped.
 *
 * The media buyer and the admin, and nobody else — the same pair the server
 * enforces. The buyer is the one who turns the traffic on, so they are the
 * one who knows a flood is coming and can close the tap in the same minute.
 * An admin sees one switch per branch; a media buyer only their own.
 */
export default function DistributionSwitch({ branches }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();

  const ownBranchId = String(user?.branch?._id ?? user?.branch ?? '');
  const mine = !managesPlatforms(user)
    ? []
    : isAdmin(user)
      ? (branches ?? [])
      : (branches ?? []).filter((b) => String(b._id) === ownBranchId);

  const toggle = useMutation({
    mutationFn: ({ id, paused }) =>
      api.patch(`/branches/${id}/distribution`, { paused }),
    onSuccess: (_res, { paused }) => {
      qc.invalidateQueries({ queryKey: ['branches'] });
      qc.invalidateQueries({ queryKey: ['leads'] });
      toast.success(t(paused ? 'leads.distributionPaused' : 'leads.distributionResumed'));
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  if (mine.length === 0) return null;

  return (
    <>
      {mine.map((branch) => {
        const paused = Boolean(branch.distributionPaused);
        return (
          <Button
            key={branch._id}
            variant={paused ? 'secondary' : 'ghost'}
            className={paused ? 'ring-1 ring-amber-300 bg-amber-50 text-amber-900' : undefined}
            loading={toggle.isPending && toggle.variables?.id === branch._id}
            onClick={() => toggle.mutate({ id: branch._id, paused: !paused })}
            title={paused ? t('leads.resumeDistributionHint') : t('leads.pauseDistributionHint')}
          >
            {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            <span className="hidden sm:inline">
              {paused ? t('leads.resumeDistribution') : t('leads.pauseDistribution')}
            </span>
            {/* Which branch. Shown whenever there is more than one switch,
                including on a phone where the label is hidden — two identical
                pause icons side by side are worse than no switch at all. */}
            {mine.length > 1 && (
              <span className="text-xs font-bold uppercase">
                <span className="hidden sm:inline">— </span>
                {branch.code}
              </span>
            )}
          </Button>
        );
      })}
    </>
  );
}
