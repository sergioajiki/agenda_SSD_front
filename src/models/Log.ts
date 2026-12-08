/** Resposta de GET /api/logs (LogUpdateDto no back). */
export type LogUpdateDto = {
  id: number;
  meetingId: number | null;
  action: string; // CREATE | UPDATE | DELETE | HOLIDAYS (importação de feriados, 1.7.0)
  changedFields: string | null;
  logDateTime: string;
  // Quem fez a ação. Desde a 1.6.0, na edição e na exclusão é quem alterou;
  // até a 1.5.0 era o dono da reunião (registros antigos continuam assim).
  updatedBy: {
    id: number;
    name: string;
  } | null;
};
