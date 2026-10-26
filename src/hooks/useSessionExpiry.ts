"use client";

import { useEffect, useRef } from "react";
import { clearStoredAuth, getTokenExpiryMs } from "@/utils/authStorage";

/** Antecedência do aviso de que a sessão vai expirar. */
export const SESSION_WARNING_MS = 2 * 60 * 1000;

export const SESSION_WARNING_MESSAGE =
  "⏳ Sua sessão expira em 2 minutos. Salve o que estiver fazendo — depois será preciso fazer login novamente.";
export const SESSION_EXPIRED_MESSAGE = "⚠️ Sessão expirada. Faça login novamente.";

/** O aviso fica mais tempo na tela que os toasts comuns (3s), pra não passar despercebido. */
export const SESSION_WARNING_DURATION_MS = 15000;

/**
 * Derruba a sessão no instante em que o JWT expira, avisando antes.
 *
 * O 401 do interceptor em services/api.ts só acontece numa ação protegida
 * (criar/editar/excluir): o polling da agenda usa GET público, que o back
 * aceita mesmo com token vencido. Sem isso, a tela continuava "logada" até o
 * usuário tentar salvar algo.
 *
 * Ao expirar, dispara o mesmo evento "auth:unauthorized" do interceptor —
 * quem já trata 401 trata expiração do mesmo jeito.
 */
export function useSessionExpiry(token: string | null | undefined, onWarning: () => void) {
  // Ref pra não reagendar os timers a cada render só porque o callback mudou.
  const onWarningRef = useRef(onWarning);
  onWarningRef.current = onWarning;

  useEffect(() => {
    if (!token) return;
    const expiresAt = getTokenExpiryMs(token);
    if (expiresAt === null) return;

    let warned = false;
    let expired = false;

    const warn = () => {
      if (warned || expired) return;
      // Sessão restaurada já vencida: pula direto pra expiração, sem aviso.
      if (Date.now() >= expiresAt) return expire();
      warned = true;
      onWarningRef.current();
    };

    const expire = () => {
      if (expired) return;
      expired = true;
      clearStoredAuth();
      window.dispatchEvent(new Event("auth:unauthorized"));
    };

    // setTimeout atrasa com a aba em segundo plano ou o notebook suspenso,
    // então também confere ao voltar pra aba.
    const checkNow = () => {
      const remaining = expiresAt - Date.now();
      if (remaining <= 0) expire();
      else if (remaining <= SESSION_WARNING_MS) warn();
    };

    const now = Date.now();
    const warnTimer = window.setTimeout(warn, Math.max(0, expiresAt - SESSION_WARNING_MS - now));
    const expireTimer = window.setTimeout(expire, Math.max(0, expiresAt - now));
    document.addEventListener("visibilitychange", checkNow);
    window.addEventListener("focus", checkNow);
    return () => {
      window.clearTimeout(warnTimer);
      window.clearTimeout(expireTimer);
      document.removeEventListener("visibilitychange", checkNow);
      window.removeEventListener("focus", checkNow);
    };
  }, [token]);
}
