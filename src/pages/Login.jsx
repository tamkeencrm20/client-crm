import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Languages, Lock, Mail, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useLocale } from '../context/LocaleContext.jsx';
import { errorMessage } from '../lib/api.js';
import { Button, Field, Input } from '../components/ui/index.jsx';

/**
 * Sign in.
 *
 * One column, centred, with the logo at the top — not the split brand panel
 * this used to be. The split read as two unrelated screens on a phone: a
 * teal band of marketing copy, then a scroll down to the only thing anyone
 * came here to do. A single card puts the mark, the heading and the two
 * fields on one axis, and everything stays above the fold on a 375px screen.
 */
export default function Login() {
  const { t } = useTranslation();
  const { login, expired, dismissExpired } = useAuth();
  const { locale, setLocale } = useLocale();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(expired ? t('auth.sessionExpired') : '');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (expired) dismissExpired();
  }, [expired, dismissExpired]);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(email.trim(), password);
    } catch (err) {
      setError(errorMessage(err, t('common.somethingWrong')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col bg-slate-50">
      {/* A wash of the brand colours behind the card, rather than a solid
          block beside it. It gives the page somewhere to breathe without
          competing with the form for attention. */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[42vh] min-h-[18rem]"
        style={{
          background:
            'linear-gradient(170deg, #006473 0%, #00596a 55%, transparent 100%)',
        }}
        aria-hidden
      />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[42vh] min-h-[18rem] opacity-30"
        style={{
          backgroundImage:
            'radial-gradient(circle at 18% 22%, #36748b 0, transparent 45%), radial-gradient(circle at 82% 10%, #f76a0c 0, transparent 42%)',
        }}
        aria-hidden
      />

      <div className="relative z-10 flex flex-1 items-center justify-center px-5 py-10">
        <div className="w-full max-w-md">
          {/* Language sits above the card and outside it: it is a setting for
              the page, not a field of the form. */}
          <div className="mb-5 flex justify-center">
            <button
              type="button"
              onClick={() => setLocale(locale === 'ar' ? 'en' : 'ar')}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1.5 text-sm font-bold text-white/90 backdrop-blur transition hover:bg-white/25"
            >
              <Languages className="h-[18px] w-[18px]" />
              {locale === 'ar' ? 'English' : 'العربية'}
            </button>
          </div>

          <div className="rounded-3xl bg-white p-6 shadow-[0_24px_60px_-20px_rgba(8,52,60,0.45)] ring-1 ring-black/5 sm:p-8">
            {/* The wordmark is black on transparent, so it needs the white
                card under it — which is exactly where it is now. */}
            <img
              src="/logo.png"
              alt={t('app.fullName')}
              width={720}
              height={371}
              className="mx-auto h-auto w-48 sm:w-56"
            />

            <div className="mt-6 text-center">
              <h1 className="text-xl font-black text-slate-900 sm:text-2xl">{t('auth.welcome')}</h1>
              <p className="mt-1.5 text-sm text-slate-500">{t('auth.welcomeSub')}</p>
            </div>

            <div className="my-6 h-px bg-slate-100" />

            <form onSubmit={submit} className="space-y-4" noValidate>
              <Field label={t('auth.email')} required>
                <div className="relative">
                  <Mail className="pointer-events-none absolute start-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
                  <Input
                    type="email"
                    autoComplete="username"
                    dir="ltr"
                    required
                    autoFocus
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@tamkeentraining.com"
                    className="ps-11 text-start"
                  />
                </div>
              </Field>

              <Field label={t('auth.password')} required>
                <div className="relative">
                  <Lock className="pointer-events-none absolute start-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
                  <Input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    dir="ltr"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="px-11 text-start"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute end-3 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 transition hover:text-slate-600"
                    tabIndex={-1}
                    aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                  >
                    {showPassword ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
                  </button>
                </div>
              </Field>

              {error && (
                <div
                  role="alert"
                  className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 ring-1 ring-inset ring-rose-200"
                >
                  {error}
                </div>
              )}

              <Button type="submit" size="lg" loading={busy} className="w-full">
                {busy ? t('auth.signingIn') : t('auth.signIn')}
              </Button>
            </form>
          </div>

          <p className="mt-6 text-center text-xs text-slate-400">
            © {new Date().getFullYear()} {t('app.fullName')}
          </p>
        </div>
      </div>
    </div>
  );
}
