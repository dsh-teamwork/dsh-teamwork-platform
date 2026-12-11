import { RelayError } from '@dsh-teamwork/relay-client';
import { useTranslations } from 'use-intl';

/** A refusal needs a settings change; an unacknowledged submission needs a session check. */
export function canRetryRelayError(error: unknown) {
  return !(error instanceof RelayError) || (error.code !== 'not_allowed' && (error.code !== 'team_verification_pending' || error.retryable === true));
}

export function useRelayError() {
  const t = useTranslations('relayErrors');
  return (error: unknown) => {
    if (!(error instanceof RelayError)) return t('unavailable');
    if (error.code === 'team_verification_pending' && error.retryable !== true) return t('verification_check_session');
    return t(t.has(error.code) ? error.code : 'unavailable');
  };
}
