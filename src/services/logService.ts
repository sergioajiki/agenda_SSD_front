import api from "./api";
import { LogUpdateDto } from "@/models/Log";

/** Todos os registros de criação, edição e exclusão de reuniões (só ADMIN), do mais recente ao mais antigo. */
export const getLogs = async (): Promise<LogUpdateDto[]> => {
  const response = await api.get<LogUpdateDto[]>("/api/logs");
  return [...response.data].sort(
    (a, b) => new Date(b.logDateTime).getTime() - new Date(a.logDateTime).getTime()
  );
};
