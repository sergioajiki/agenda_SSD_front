"use client";

import { useEffect, useRef } from "react";
import { LoginResponse } from "@/models/Auth";
import { refreshSession } from "@/services/authService";
import {
  SessionEndReason,
  clearStoredAuth,
  getLastActivityMs,
  getStoredAuth,
  getTokenExpiryMs,
  markActivity,
  setSessionNotice,
  setStoredAuth,
} from "@/utils/authStorage";

/**
 * Tempo sem mexer na tela até a sessão cair. Não pode passar da validade do
 * token no back (jwt.expiration-ms, 15 min): se passasse, o token venceria
 * antes e a queda seria por "expirada", não por inatividade.
 */
export const IDLE_LIMIT_MS = 15 * 60 * 1000;

/** Antecedência do aviso de que a sessão vai cair por inatividade. */
export const IDLE_WARNING_MS = 2 * 60 * 1000;

/**
 * Renova o token quando faltar menos que isso pra ele vencer. Com token de
 * 15 min, dá no máximo uma renovação a cada ~5 min de uso. Precisa ser maior
 * que IDLE_WARNING_MS: a última renovação acontece antes do aviso, e o token
 * novo tem que durar até o fim da contagem de inatividade.
 */
const REFRESH_BEFORE_EXPIRY_MS = 10 * 60 * 1000;

const CHECK_INTERVAL_MS = 10 * 1000;

// Gravar a atividade a cada mousemove seria escrever no localStorage dezenas
// de vezes por segundo — 5s de precisão sobram pra um limite de 15 min.
const ACTIVITY_WRITE_THROTTLE_MS = 5 * 1000;

const ACTIVITY_EVENTS = ["mousemove", "mousedown", "keydown", "wheel", "touchstart", "scroll"] as const;

export const SESSION_WARNING_MESSAGE =
  "⏳ Sem atividade há 13 minutos. A sessão será encerrada em 2 minutos — mexa o mouse ou pressione uma tecla para continuar.";
export const SESSION_IDLE_MESSAGE =
  "🔒 Sessão encerrada após 15 minutos sem atividade. Faça login novamente.";
export const SESSION_EXPIRED_MESSAGE = "⚠️ Sessão expirada. Faça login novamente.";

/** O aviso fica mais tempo na tela que os toasts comuns (3s), pra não passar despercebido. */
export const SESSION_WARNING_DURATION_MS = 15000;

/** Motivo da queda, quando foi este hook que encerrou a sessão (undefined = 401 do back). */
export function getSessionEndReason(event: Event): SessionEndReason | undefined {
  return (event as CustomEvent<{ reason?: SessionEndReason }>).detail?.reason;
}

export function sessionEndMessage(reason: SessionEndReason | undefined): string {
  return reason === "idle" ? SESSION_IDLE_MESSAGE : SESSION_EXPIRED_MESSAGE;
}

type Options = {
  /** Faltam IDLE_WARNING_MS pra sessão cair por inatividade. */
  onWarning: () => void;
  /** Token renovado (já gravado no localStorage). */
  onRefreshed: (auth: LoginResponse) => void;
};

/**
 * Sessão por inatividade, não por tempo de login.
 *
 * - Qualquer mouse/teclado/toque/rolagem conta como atividade (compartilhada
 *   entre abas pelo localStorage).
 * - Enquanto há atividade, troca o token por um novo antes de ele vencer —
 *   quem está preenchendo uma reunião não é derrubado no meio.
 * - Parado por IDLE_LIMIT_MS: encerra a sessão, deixa um aviso persistente
 *   (ver SessionEndedNotice) e dispara "auth:unauthorized" com o motivo —
 *   o mesmo evento do 401 em services/api.ts, então quem já trata um trata o
 *   outro.
 *
 * Só depende de "está logado ou não": a renovação troca o token sem reiniciar
 * a contagem (renovar não é atividade do usuário).
 */
export function useSessionActivity(signedIn: boolean, { onWarning, onRefreshed }: Options) {
  // Refs pra não reiniciar a contagem a cada render só porque os callbacks mudaram.
  const onWarningRef = useRef(onWarning);
  onWarningRef.current = onWarning;
  const onRefreshedRef = useRef(onRefreshed);
  onRefreshedRef.current = onRefreshed;

  useEffect(() => {
    if (!signedIn) return;

    // Entrar logado (login, F5, abrir a página) já é atividade — sem isso, uma
    // marca antiga de outra sessão derrubaria o login recém-feito.
    markActivity();

    let warned = false;
    let ended = false;
    let refreshing = false;
    let lastWrite = 0;

    const end = (reason: SessionEndReason) => {
      if (ended) return;
      ended = true;
      clearStoredAuth();
      setSessionNotice({ reason, at: Date.now() });
      window.dispatchEvent(new CustomEvent("auth:unauthorized", { detail: { reason } }));
    };

    const check = () => {
      if (ended) return;
      const auth = getStoredAuth();
      // Sessão já limpa (logout nesta ou em outra aba, ou queda já tratada):
      // não há o que contar. Sem disparar evento — um "Sair" normal não deve
      // virar aviso de sessão expirada.
      if (!auth) {
        ended = true;
        return;
      }

      const now = Date.now();
      const idleMs = now - (getLastActivityMs() ?? now);
      if (idleMs >= IDLE_LIMIT_MS) return end("idle");

      const expiresAt = getTokenExpiryMs(auth.token);
      // Só acontece se a renovação falhou (ex.: back fora do ar) até o fim.
      if (expiresAt !== null && now >= expiresAt) return end("expired");

      if (idleMs >= IDLE_LIMIT_MS - IDLE_WARNING_MS) {
        if (!warned) {
          warned = true;
          onWarningRef.current();
        }
        return;
      }

      if (expiresAt !== null && expiresAt - now <= REFRESH_BEFORE_EXPIRY_MS && !refreshing) {
        refreshing = true;
        refreshSession()
          .then((fresh) => {
            if (ended) return;
            setStoredAuth(fresh);
            onRefreshedRef.current(fresh);
          })
          .catch(() => {
            // 401: o interceptor já derruba a sessão. Erro de rede: tenta de
            // novo no próximo check, ainda dentro da validade do token.
          })
          .finally(() => {
            refreshing = false;
          });
      }
    };

    const onActivity = () => {
      const now = Date.now();
      if (now - lastWrite < ACTIVITY_WRITE_THROTTLE_MS) return;
      lastWrite = now;
      markActivity(now);
      // Voltou a mexer depois do aviso: um novo período parado avisa de novo.
      warned = false;
    };

    // setInterval atrasa com a aba em segundo plano ou o notebook suspenso,
    // então também confere ao voltar pra aba.
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };

    const interval = window.setInterval(check, CHECK_INTERVAL_MS);
    ACTIVITY_EVENTS.forEach((evt) =>
      window.addEventListener(evt, onActivity, { passive: true, capture: true })
    );
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", check);
    check();

    return () => {
      window.clearInterval(interval);
      ACTIVITY_EVENTS.forEach((evt) =>
        window.removeEventListener(evt, onActivity, { capture: true })
      );
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", check);
    };
  }, [signedIn]);
}
