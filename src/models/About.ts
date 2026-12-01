/** Resposta de GET /api/admin/about (AboutDto no back). Datas em ISO-8601. */
export interface AboutData {
  version: string;
  buildTime: string | null;
  commit: string | null;
  commitTime: string | null;
  javaVersion: string;
  startedAt: string;
  uptimeSeconds: number;
  memoryUsedMb: number;
  memoryTotalMb: number;
  memoryMaxMb: number;
  databaseUp: boolean;
  databaseSizeBytes: number | null;
  meetingsTotal: number;
  meetingsUpcoming: number;
  activeUsers: number;
  lastBackupFile: string | null;
  lastBackupAt: string | null;
}
