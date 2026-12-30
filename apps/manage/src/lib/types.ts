/** What /api/admin answers (the route index describes the same responses). */
import type { DailyReport, TokenReport } from './metrics';

export interface AdminUserRow {
  id: string;
  email: string;
  name: string | null;
  locale: string | null;
  /** ISO 8601, UTC */
  createdAt: string;
}

export interface AdminUsersPage {
  users: (AdminUserRow & { dsh: DshListMetrics })[];
  total: number;
  page: number;
  totalPages: number;
}

export type WorkspaceUsageReport = DailyReport['collaboration']['workspaceUsage'];
export type ModelUsageReport = Pick<TokenReport, 'from' | 'to' | 'asOf' | 'totals' | 'days'>;
export type DshCounts = { registered: number; online: number };
export type DshListMetrics = DshCounts & {
  paired: number;
  activeToday: number;
  lastActiveAt: string | null;
};

export type AdminUserDetail = {
  user: AdminUserRow;
  teams: { id: string; name: string; role: string }[];
  dsh: DshCounts;
  devices: { os: string | null; dshVersion: string; pluginVersion: string | null; lastSeenAt: string; online: boolean }[];
  mobile: { signIns: number; lastUsedAt: string | null };
  usage: ModelUsageReport;
};

export type AdminTeamUsage = { dsh: DshCounts; usage: ModelUsageReport; workspaceUsage: WorkspaceUsageReport };

export interface AdminStats {
  teams: number;
  users: number;
  newInWeek: number;
}
