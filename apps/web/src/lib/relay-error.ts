import { RelayError } from '@dsh-teamwork/relay-client';
import { useTranslations } from 'use-intl';

type Operation = 'read' | 'write';

/** Only an unacknowledged write needs a session check before retrying. */
export function canRetryRelayError(error: unknown, operation: Operation) {
  return operation === 'read' || !(error instanceof RelayError && error.code === 'team_verification_pending' && error.retryable !== true);
}

export function useRelayError() {
  const t = useTranslations('relayErrors');
  return (error: unknown, operation: Operation) => {
    if (!(error instanceof RelayError)) return t('unavailable');
    if (!canRetryRelayError(error, operation)) return t('verification_check_session');
    return t(t.has(error.code) ? error.code : 'unavailable');
  };
}
