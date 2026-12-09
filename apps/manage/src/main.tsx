import { lazy, Suspense } from 'react';
import { ChartColumn, ChartNoAxesCombined, Monitor } from 'lucide-react';
import { mountAdmin } from './app';
import { EmptyState } from './components/console';
import { t } from './lib/copy';

const OperationsMetricsPage = lazy(() => import('./pages/metrics').then(module => ({ default: module.OperationsMetricsPage })));
const operationsMetrics = <Suspense fallback={<EmptyState loading message="" />}><OperationsMetricsPage /></Suspense>;
const preserveDateRange = ['from', 'to'] as const;

// Community operations are one complete group: adoption, DSH and model usage.
// Commercial, Cloud, search and mobile installation reporting stay with their
// editions rather than appearing as empty entries here.
mountAdmin({
  extraRoutes: [{ path: '/metrics', element: operationsMetrics }],
  extraNavGroups: [{
    label: t('operations'),
    items: [
      { href: '/metrics', label: t('opsOverview'), icon: ChartNoAxesCombined, preserveQuery: preserveDateRange },
      { href: '/metrics', label: t('opsDsh'), icon: Monitor, query: { view: 'dsh' }, preserveQuery: preserveDateRange },
      { href: '/metrics', label: t('opsCollaboration'), icon: ChartColumn, query: { view: 'collaboration' }, preserveQuery: preserveDateRange },
      { href: '/metrics', label: t('opsResources'), icon: ChartColumn, query: { view: 'resources' }, preserveQuery: preserveDateRange },
      { href: '/metrics', label: t('opsTokens'), icon: ChartColumn, query: { view: 'tokens' }, preserveQuery: preserveDateRange },
    ],
  }],
});
