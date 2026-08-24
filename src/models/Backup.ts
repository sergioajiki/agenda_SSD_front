// Backup avulso do banco (POST /api/backup) — complementa o backup agendado
// semanal que já roda sozinho no servidor; existe pra quando alguém precisa
// de uma cópia fora desse prazo, opcionalmente numa pasta escolhida.
export interface BackupRequest {
  directory?: string;
}

export interface BackupResult {
  filePath: string;
  sizeBytes: number;
  createdAt: string;
}
