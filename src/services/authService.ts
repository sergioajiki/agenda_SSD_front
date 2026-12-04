import api from "./api"
import axios from "axios";
import { ApiErrorResponse } from "@/models/ApiErrorResponse";
import { LoginRequest, LoginResponse } from "@/models/Auth";

/**
 * 🔹 Efetua login do usuário
 * @param credentials email e senha
 * @returns Dados do usuário autenticado
 */
export const loginUser = async (
  credentials: LoginRequest
): Promise<LoginResponse> => {
  try {
    const response = await api.post<LoginResponse>("/api/user/login", credentials);
    return response.data;
  } catch (error: unknown) {
    if (axios.isAxiosError<ApiErrorResponse>(error)) {
      // O back responde sem corpo e, desde a 1.6.1, sempre 401 quando o
      // login não entra (senha errada, desativado ou e-mail não cadastrado —
      // antes este último era 400). O 400 continua tratado igual, por
      // segurança. Mesma mensagem sempre: não revela quais e-mails existem.
      const status = error.response?.status;
      if (status === 401 || status === 400) {
        throw new Error("E-mail ou senha incorretos.");
      }
      if (!error.response) {
        throw new Error("Falha de comunicação com o servidor.");
      }
      throw new Error(error.response.data?.message || "Erro ao autenticar usuário.");
    }
    throw new Error("Falha de comunicação com o servidor.");
  }
};
/**
 * 🔹 Troca o token atual (ainda válido) por um novo, com a validade completa.
 * Chamado só enquanto o usuário está ativo — ver hooks/useSessionActivity.
 * Um 401 aqui já derruba a sessão pelo interceptor de services/api.ts.
 */
export const refreshSession = async (): Promise<LoginResponse> => {
  const response = await api.post<LoginResponse>("/api/user/refresh-token");
  return response.data;
};
