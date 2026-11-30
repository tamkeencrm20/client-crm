import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BellOff, Check, Share, Plus, Smartphone, AlertTriangle } from 'lucide-react';

import api, { errorMessage } from '../../lib/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import { enablePush, isIos, PushState, pushState } from '../../lib/push.js';
import { Badge, Button, Card, CardHeader } from '../ui/index.jsx';

/**
 * Turning notifications on, and explaining what is in the way when they will
 * not turn on.
 *
 * This screen carries more weight than it looks. Push is the whole reason the
 * site was made installable, and every step that can fail does so silently:
 * a person can believe they are covered while nothing will ever reach them.
 * So the component reports exactly which of the three requirements — an
 * installed app, granted permission, a registered device — is missing, and
 * what to do about that one.
 */
export default function PushNotifications() {
  const { t } = useTranslation();
  const toast = useToast();
  const qc = useQueryClient();

  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  // Kept so the person can tell us what actually went wrong, instead of
  // "the button does nothing".
  const [failure, setFailure] = useState(null);

  const refreshState = useCallback(async () => setState(await pushState()), []);

  useEffect(() => {
    refreshState();
    // The person may install the app or change permission in another tab or
    // in system settings, and neither fires an event here. Re-reading when
    // the tab regains focus keeps the screen from lying about the state.
    const onFocus = () => refreshState();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refreshState]);

  const { data: registration } = useQuery({
    queryKey: ['devices', 'me'],
    queryFn: async () => (await api.get('/devices/me')).data.data,
  });

  const sendTest = useMutation({
    mutationFn: async () => (await api.post('/devices/test')).data.data,
    onSuccess: (result) => {
      if (result.sent > 0) {
        // The count matters: someone with a phone and a laptop registered
        // should see 2, and seeing 1 tells them which one to go and fix.
        toast.success(t('push.testSentCount', { count: result.sent }));
        return;
      }
      // `skipped` means the server never tried: no Firebase credential, or
      // one it cannot read. Telling the person to enable notifications would
      // send them to fix a phone that is not broken.
      if (result.skipped) toast.error(t('push.testServerNotReady'));
      else if (result.failed > 0) toast.error(t('push.testFailed', { count: result.failed }));
      else toast.error(t('push.testNoDevice'));
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const enable = async () => {
    setBusy(true);
    setFailure(null);
    try {
      const result = await enablePush();
      setState(result.state);

      if (result.state === PushState.ENABLED) {
        toast.success(t('push.enabled'));
        qc.invalidateQueries({ queryKey: ['devices', 'me'] });
      } else if (result.state === PushState.DENIED) {
        toast.error(t('push.deniedToast'));
      } else if (result.state === PushState.NOT_REGISTERED) {
        // The failure that used to be silent. The hint names the likely
        // cause; the raw message is shown underneath because it is the only
        // thing that lets someone else diagnose it from a screenshot.
        setFailure({ reason: result.reason, hint: result.hint });
        toast.error(t('push.registerFailed'));
      }
    } finally {
      setBusy(false);
    }
  };

  const activeCount = registration?.activeCount ?? 0;

  // Permission alone is not "on". Until the token is stored against the
  // account the server has nothing to send to, which is exactly the state
  // that produced "notifications are on" and "no registered device" at the
  // same time. `registration` being undefined means the check is still in
  // flight, so the screen waits rather than accusing.
  const registered = registration === undefined || activeCount > 0;
  const effectiveState =
    state === PushState.ENABLED && !registered ? PushState.NOT_REGISTERED : state;

  return (
    <Card>
      <CardHeader
        title={t('push.title')}
        action={
          effectiveState === PushState.ENABLED ? (
            <Badge className="bg-emerald-100 text-emerald-700 ring-emerald-200" dot="bg-emerald-500">
              {t('push.on')}
            </Badge>
          ) : (
            <Badge className="bg-amber-100 text-amber-800 ring-amber-200" dot="bg-amber-500">
              {t('push.off')}
            </Badge>
          )
        }
      />

      <div className="space-y-4 p-5">
        <p className="text-sm text-slate-600">{t('push.intro')}</p>

        {/* The server's half. A person can do everything right on their phone
            and still receive nothing, and until this said so the only symptom
            was a test that failed for no stated reason. */}
        {registration && !registration.pushConfigured && (
          <Notice tone="amber" Icon={AlertTriangle} title={t('push.serverNotReady')}>
            {t('push.serverNotReadyHelp')}
          </Notice>
        )}

        {effectiveState === PushState.NOT_CONFIGURED && (
          <Notice tone="amber" Icon={AlertTriangle} title={t('push.notConfigured')}>
            {t('push.notConfiguredHelp')}
          </Notice>
        )}

        {effectiveState === PushState.NEEDS_INSTALL && <IosInstallGuide />}

        {effectiveState === PushState.UNSUPPORTED && (
          <Notice tone="amber" Icon={AlertTriangle} title={t('push.unsupported')}>
            {t('push.unsupportedHelp')}
          </Notice>
        )}

        {effectiveState === PushState.DENIED && (
          <Notice tone="rose" Icon={BellOff} title={t('push.denied')}>
            {t('push.deniedHelp')}
          </Notice>
        )}

        {effectiveState === PushState.PROMPTABLE && (
          <Button onClick={enable} loading={busy}>
            <Bell className="h-4 w-4" />
            {t('push.enable')}
          </Button>
        )}

        {effectiveState === PushState.NOT_REGISTERED && (
          <div className="space-y-3">
            <Notice tone="amber" Icon={AlertTriangle} title={t('push.notRegistered')}>
              <p>{t('push.notRegisteredHelp')}</p>
              {failure?.hint && <p className="mt-1 font-semibold">{t(`push.hint_${failure.hint}`)}</p>}
              {failure?.reason && (
                <p dir="ltr" className="mt-2 break-all rounded-lg bg-white/60 p-2 text-start font-mono text-[11px] text-slate-600">
                  {failure.reason}
                </p>
              )}
            </Notice>
            <Button onClick={enable} loading={busy}>
              <Bell className="h-4 w-4" />
              {t('push.retry')}
            </Button>
          </div>
        )}

        {effectiveState === PushState.ENABLED && (
          <div className="space-y-3">
            <Notice tone="emerald" Icon={Check} title={t('push.enabledTitle')}>
              {t('push.devicesRegistered', { count: activeCount })}
            </Notice>
            <Button
              variant="secondary"
              onClick={() => sendTest.mutate()}
              loading={sendTest.isPending}
            >
              <Smartphone className="h-4 w-4" />
              {t('push.sendTest')}
            </Button>
            <p className="text-xs text-slate-500">{t('push.testHint')}</p>
          </div>
        )}
      </div>
    </Card>
  );
}

/**
 * The iPhone path, spelled out.
 *
 * Safari delivers push only to a site the person has added to their home
 * screen, and only when that was done from Safari itself — not from Chrome,
 * not from a link opened inside WhatsApp. Nothing warns them: the permission
 * prompt simply never appears, and they come away believing it is on. Hence
 * three numbered steps with the actual icons they will be looking at.
 */
function IosInstallGuide() {
  const { t } = useTranslation();

  return (
    <div className="rounded-xl bg-sky-50 p-4 ring-1 ring-sky-200">
      <p className="mb-1 text-sm font-bold text-sky-900">{t('push.iosTitle')}</p>
      <p className="mb-3 text-xs text-sky-800">{t('push.iosWhy')}</p>

      <ol className="space-y-3">
        <IosStep n="1" Icon={Share} text={t('push.iosStep1')} />
        <IosStep n="2" Icon={Plus} text={t('push.iosStep2')} />
        <IosStep n="3" Icon={Bell} text={t('push.iosStep3')} />
      </ol>

      <p className="mt-3 text-xs font-semibold text-sky-900">{t('push.iosSafariOnly')}</p>
    </div>
  );
}

function IosStep({ n, Icon, text }) {
  return (
    <li className="flex items-start gap-3">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-600 text-xs font-bold text-white">
        {n}
      </span>
      <span className="flex items-center gap-2 text-sm text-sky-900">
        <Icon className="h-4 w-4 shrink-0" />
        {text}
      </span>
    </li>
  );
}

const TONES = {
  amber: 'bg-amber-50 text-amber-900 ring-amber-200',
  rose: 'bg-rose-50 text-rose-900 ring-rose-200',
  emerald: 'bg-emerald-50 text-emerald-900 ring-emerald-200',
};

function Notice({ tone, Icon, title, children }) {
  return (
    <div className={`flex items-start gap-2 rounded-xl p-3 text-sm ring-1 ${TONES[tone]}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        <p className="mt-0.5 text-xs opacity-90">{children}</p>
      </div>
    </div>
  );
}

export { isIos };
