"use client";

import { useEffect, useState } from "react";
import { LoginResponse } from "@/models/Auth";
import { MessageType } from "@/hooks/useFloatingMessage";
import {
  clearSessionNotice,
  clearStoredAuth,
  getStoredAuth,
  setStoredAuth,
} from "@/utils/authStorage";
import {
  SESSION_WARNING_DURATION_MS,
  SESSION_WARNING_MESSAGE,
  getSessionEndReason,
  sessionEndMessage,
  useSessionActivity,
} from "@/hooks/useSessionActivity";

export function useAuth(
  showMessage: (msg: string, type?: MessageType, duration?: number) => void
) {
  const [user, setUserState] = useState<LoginResponse | null>(null);

  // Restaura a sessão salva no navegador só depois de montar no cliente — se
  // fizesse isso já no useState inicial, o HTML renderizado no servidor
  // (onde não existe localStorage) e o primeiro render no navegador podiam
  // divergir e gerar erro de hidratação do Next.
  useEffect(() => {
    const stored = getStoredAuth();
    if (stored) {
      setUserState(stored);
    }
  }, []);

  /** Atualiza o estado e mantém a sessão salva (ou limpa, se null) em sincronia. */
  const setUser = (userData: LoginResponse | null) => {
    if (userData) {
      setStoredAuth(userData);
      // Logou de novo: o aviso de "sessão encerrada" já cumpriu o papel.
      clearSessionNotice();
    } else {
      clearStoredAuth();
    }
    setUserState(userData);
  };

  /** Login simples */
  const login = (userData: LoginResponse) => {
    setUser(userData);
    showMessage("🔓 Login realizado!", "success");
  };

  /** Logout padrão */
  const logout = () => {
    setUser(null);
    showMessage("✔ Logout realizado", "info");
  };

  // Disparado pelo interceptor de services/api.ts (401 do back) e por
  // useSessionActivity (inatividade) — a sessão cai de verdade sem o usuário
  // precisar clicar em "Sair", com a mensagem do motivo.
  useEffect(() => {
    const handleUnauthorized = (event: Event) => {
      setUserState(null);
      clearStoredAuth();
      showMessage(sessionEndMessage(getSessionEndReason(event)), "warning", SESSION_WARNING_DURATION_MS);
    };
    window.addEventListener("auth:unauthorized", handleUnauthorized);
    return () => window.removeEventListener("auth:unauthorized", handleUnauthorized);
  }, [showMessage]);

  // Sessão por inatividade: renova o token enquanto há uso e avisa antes de
  // derrubar quem ficou parado — ver useSessionActivity.
  useSessionActivity(Boolean(user), {
    onWarning: () => showMessage(SESSION_WARNING_MESSAGE, "warning", SESSION_WARNING_DURATION_MS),
    // Só o token muda; nome/role/etc. vêm atualizados do back de brinde.
    onRefreshed: (fresh) => setUserState(fresh),
  });

  /** Controle opcional para modal/tela de cadastro */
  const [showRegister, setShowRegister] = useState(false);

  const toggleRegister = () => setShowRegister(prev => !prev);

  return {
    user,
    login,
    logout,
    showRegister,
    toggleRegister,
    setUser
  };
}
