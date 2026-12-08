/** Bounded browser Performance entries, available locally in DevTools without recording conversation content. */
export function dshTiming(stage: string, ms: number, detail?: { bytes?: number; rows?: number }) {
  if (typeof performance?.measure !== 'function') return;
  const name = 'dsh.' + stage;
  if (performance.getEntriesByName(name).length >= 100) performance.clearMeasures(name);
  performance.measure(name, { start: Math.max(0, performance.now() - ms), end: performance.now(), detail });
}

/** Size diagnostics serialize decoded JSON only when explicitly enabled in this browser. */
export function measurePayload(stage: 'list' | 'snapshot', value: unknown) {
  try {
    if (localStorage.getItem('dsh.measurePayload') === '1') {
      dshTiming(stage + '-payload', 0, { bytes: new TextEncoder().encode(JSON.stringify(value)).length });
    }
  } catch { /* Browser storage and profiling are optional. */ }
}

let entered = typeof location === 'undefined' ? '' : location.pathname;
let start = 0;
function mark(path: string) {
  entered = path;
  start = performance.now();
}
if (typeof window !== 'undefined') {
  document.addEventListener('click', event => {
    const link = event.target instanceof Element && event.target.closest('a');
    if (!link || link.origin !== location.origin || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (link.pathname !== location.pathname) mark(link.pathname);
  }, true);
  window.addEventListener('popstate', () => mark(location.pathname));
}
/** Direct loads start at navigation time zero. Client-side links include discovery and unlock. */
export function dshNavigationStart() {
  return entered === location.pathname ? start : performance.now();
}
