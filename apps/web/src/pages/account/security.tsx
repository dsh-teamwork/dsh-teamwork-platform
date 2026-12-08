/**
 * `/account/security`: how the account is reached. Its sign-in email; what an
 * edition adds (passkeys, editionSecurity); the password, where the instance
 * holds passwords; and the entry to account deletion. The plugin's and the phone
 * app's sign-ins are the devices page's.
 */

import { Check, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { useTranslations } from 'use-intl';

import { Failure } from '@/components/page';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { authError, type AuthError } from '@/lib/auth-error';
import { editionSecurity } from '@/lib/edition';
import { useSession } from '@/lib/session';

import { AccountHeading, Section } from './layout';

const PASSWORD_MIN = 10;

export function SecurityPage() {
  const Security = editionSecurity()?.account;
  const t = useTranslations('account');
  const { session } = useSession();
  const user = session.user;
  if (!user) return null;
  return (
    <>
      <AccountHeading title={t('pages.security')} description={t('securityHint')} />
      <Section title={t('email')} description={user.email ? t('emailHint') : t('noEmail')}>
        {user.email && <p className="text-sm font-medium">{user.email}</p>}
      </Section>
      {Security && <Security />}
      {session.doors.password && <PasswordSection />}
      <Section
        title={t('session')}
        description={t.rich('sessionHint', { devices: (chunks) => <Link to="/account/devices" className="underline underline-offset-4 hover:text-foreground">{chunks}</Link> })}
      />
      <Section title={t('pages.delete')} description={t('deleteHint')} action={
        <Button asChild variant="outline" className="text-destructive hover:text-destructive">
          <Link to="/account/delete"><Trash2 aria-hidden />{t('pages.delete')}</Link>
        </Button>
      } />
    </>
  );
}

function PasswordSection() {
  const t = useTranslations('account');
  const tp = useTranslations('password');
  const te = useTranslations('authErrors');
  const [current, setCurrent] = useState('');
  const [replacement, setReplacement] = useState('');
  const [error, setError] = useState<AuthError | null>(null);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);

  return (
    <Section title={t('password')} description={t('passwordHint')}>
      <form
        className="grid max-w-md gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          setDone(false);
          setPending(true);
          try {
            await api('auth/password/change', { body: { current, next: replacement } });
            setCurrent('');
            setReplacement('');
            setDone(true);
            toast.success(t('passwordChanged'));
          } catch (failure) {
            setError(authError(failure));
          } finally {
            setPending(false);
          }
        }}
      >
        <Label htmlFor="current-password">{tp('current')}</Label>
        <Input id="current-password" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
        <Label htmlFor="new-password">{tp('next')}</Label>
        <Input id="new-password" type="password" autoComplete="new-password" minLength={PASSWORD_MIN} required value={replacement} onChange={(e) => setReplacement(e.target.value)} />
        <p className="text-xs text-muted-foreground">{tp('hint')}</p>
        <Failure message={error && te(error)} />
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={pending}>
            {t('passwordSubmit')}
          </Button>
          {done && (
            <span className="flex items-center gap-1 text-sm text-muted-foreground">
              <Check className="size-4" aria-hidden />
              {t('passwordChanged')}
            </span>
          )}
        </div>
      </form>
    </Section>
  );
}
