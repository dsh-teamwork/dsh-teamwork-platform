import { useEffect, useState } from 'react';

/** A new reader represents a new access grant or target. Delayed reads never cross that boundary. */
export function usePreview<T>(read: (() => Promise<{ value: T; expires: number } | null>) | null) {
  const [copy, setCopy] = useState<{ read: typeof read; value: T; expires: number } | null>(null);
  useEffect(() => {
    if (!read) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    void read().then(entry => {
      if (!active || !entry || entry.expires <= Date.now()) return;
      setCopy({ read, ...entry });
      timer = setTimeout(() => setCopy(null), entry.expires - Date.now());
    });
    return () => { active = false; clearTimeout(timer); };
  }, [read]);
  // eslint-disable-next-line react-hooks/purity -- a resumed tab can render before its expiry timer fires.
  return read && copy?.read === read && copy.expires > Date.now() ? copy.value : null;
}
