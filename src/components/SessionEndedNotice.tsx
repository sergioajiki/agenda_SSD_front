"use client";

import { useEffect, useState } from "react";
import {
  SessionNotice,
  clearSessionNotice,
  getSessionNotice,
} from "@/utils/authStorage";
import "./styles/SessionEndedNotice.css";

/**
 * Aviso fixo de "sua sessão foi encerrada", com o motivo e o horário.
 *
 * O toast some em segundos, e quem caiu por inatividade, por definição, não
 * estava olhando a tela — este aviso fica até ser fechado ou até o próximo
 * login (useAuth.setUser limpa). Gravado por useSessionActivity; lido ao
 * abrir a página (ex.: /monitoring volta pra cá depois da queda) e a cada
 * "auth:unauthorized".
 */
export default function SessionEndedNotice() {
  const [notice, setNotice] = useState<SessionNotice | null>(null);

  useEffect(() => {
    const sync = () => setNotice(getSessionNotice());
    sync();
    window.addEventListener("auth:unauthorized", sync);
    // Login/fechamento em outra aba também tira o aviso desta.
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("auth:unauthorized", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  if (!notice) return null;

  const text =
    notice.reason === "idle"
      ? "Sua sessão foi encerrada por inatividade (15 minutos sem uso)."
      : "Sua sessão expirou.";

  const dismiss = () => {
    clearSessionNotice();
    setNotice(null);
  };

  return (
    <div className="session-ended-notice" role="status">
      <span>
        🔒 {text} Faça login novamente para continuar.
      </span>
      <button type="button" onClick={dismiss} aria-label="Fechar aviso">
        ×
      </button>
    </div>
  );
}
