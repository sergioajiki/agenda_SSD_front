import { BackupRequest, BackupResult } from "@/models/Backup";
import { ApiErrorResponse } from "@/models/ApiErrorResponse";
import api from "./api";
import axios from "axios";

/**
 * 🔹 Cria um backup avulso do banco agora (somente ADMIN). Pasta de destino
 * opcional — se omitida, o backend usa a mesma pasta do backup agendado.
 */
export const createBackup = async (
  request?: BackupRequest
): Promise<BackupResult> => {
  try {
    const response = await api.post<BackupResult>("/api/backup", request ?? {});
    return response.data;
  } catch (error: unknown) {
    if (axios.isAxiosError<ApiErrorResponse>(error)) {
      const apiDetail = error.response?.data?.detail;
      const apiMessage = error.response?.data?.message;

      throw new Error(apiDetail || apiMessage || "Erro desconhecido ao criar backup");
    }

    if (error instanceof Error) {
      throw new Error(error.message || "Erro inesperado ao criar backup");
    }

    throw new Error("Erro desconhecido ao criar backup");
  }
};

/**
 * 🔹 Gera um backup fresco e baixa direto no navegador de quem chamou —
 * não fica salvo no servidor (ver POST /api/backup/download no back).
 * Dispara o download do navegador via um link temporário; não devolve nada,
 * só resolve/rejeita conforme o pedido deu certo ou não.
 */
export const downloadBackupToDevice = async (): Promise<void> => {
  try {
    const response = await api.post("/api/backup/download", null, {
      responseType: "blob",
    });

    const disposition = response.headers["content-disposition"] as string | undefined;
    const match = disposition?.match(/filename="?([^"]+)"?/);
    const filename = match?.[1] ?? `agendadb_backup_${Date.now()}.zip`;

    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) {
      // responseType "blob" também transforma o corpo de erro em Blob — o
      // Problem em JSON que o back manda não vem pronto pra ler, precisa
      // decodificar manualmente antes de tentar extrair a mensagem.
      const data = error.response?.data;
      if (data instanceof Blob) {
        let parsedMessage: string | null = null;
        try {
          const text = await data.text();
          const parsed: ApiErrorResponse = JSON.parse(text);
          parsedMessage = parsed.detail || parsed.message || null;
        } catch {
          // Corpo do erro não veio em JSON legível — segue pra mensagem genérica abaixo.
        }
        throw new Error(parsedMessage || "Erro desconhecido ao baixar backup");
      }
    }

    if (error instanceof Error) {
      throw new Error(error.message || "Erro inesperado ao baixar backup");
    }

    throw new Error("Erro desconhecido ao baixar backup");
  }
};
