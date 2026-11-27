import { LoginResponse } from "@/models/Auth";

const AUTH_STORAGE_KEY = "agenda_ssd_auth";

/** Lê a sessão salva no navegador (sobrevive a um F5), ou null se não houver/estiver corrompida. */
export function getStoredAuth(): LoginResponse | null {
  if (typeof window === "undefined") return null;

  const raw = localStorage.getItem(AUTH_STORAGE_KEY);
  if (!raw) return null;

  try {
    return JSON.parse(raw) as LoginResponse;
  } catch {
    return null;
  }
}

export function setStoredAuth(auth: LoginResponse): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(auth));
}

/**
 * Lê o "exp" do JWT (em ms) sem validar a assinatura — serve só pro front
 * saber quando a sessão vai cair; quem valida de verdade continua sendo o back.
 * Retorna null se o token não tiver "exp" ou não puder ser decodificado.
 */
export function getTokenExpiryMs(token: string): number | null {
  try {
    const payload = token.split(".")[1];
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const { exp } = JSON.parse(atob(base64));
    return typeof exp === "number" ? exp * 1000 : null;
  } catch {
    return null;
  }
}

export function clearStoredAuth(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(AUTH_STORAGE_KEY);
}

// Última atividade do usuário (mouse, teclado, toque, rolagem), em ms. Fica
// no localStorage, e não só em memória, pra valer entre abas: quem está
// trabalhando na aba da agenda não perde a sessão por causa da aba do
// /monitoring parada, e vice-versa.
const LAST_ACTIVITY_KEY = "agenda_ssd_last_activity";

export function getLastActivityMs(): number | null {
  if (typeof window === "undefined") return null;
  const value = Number(localStorage.getItem(LAST_ACTIVITY_KEY));
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function markActivity(at: number = Date.now()): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(LAST_ACTIVITY_KEY, String(at));
}

// Aviso de "sessão encerrada" que precisa sobreviver até a pessoa voltar pra
// tela — quem caiu por inatividade, por definição, não estava olhando quando
// o toast apareceu. Fica até ser fechado ou até o próximo login.
//
// Vale só na aba em que a sessão caiu (sessionStorage): sobrevive a F5 e à
// volta do /monitoring pra agenda, mas some ao abrir a agenda numa aba nova
// ou no dia seguinte. Antes ficava no localStorage e aparecia em qualquer
// abertura da agenda — até pra quem nem estava logado — até alguém fechar.
const SESSION_NOTICE_KEY = "agenda_ssd_session_notice";

export type SessionEndReason = "idle" | "expired";

export type SessionNotice = { reason: SessionEndReason; at: number };

/** Remove o aviso antigo que versões anteriores deixavam no localStorage. */
function dropLegacyNotice(): void {
  try {
    localStorage.removeItem(SESSION_NOTICE_KEY);
  } catch {
    // armazenamento bloqueado: nada a limpar
  }
}

export function getSessionNotice(): SessionNotice | null {
  if (typeof window === "undefined") return null;
  dropLegacyNotice();
  try {
    const raw = sessionStorage.getItem(SESSION_NOTICE_KEY);
    return raw ? (JSON.parse(raw) as SessionNotice) : null;
  } catch {
    return null;
  }
}

export function setSessionNotice(notice: SessionNotice): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(SESSION_NOTICE_KEY, JSON.stringify(notice));
  } catch {
    // sem armazenamento: fica só o toast do momento da queda
  }
}

export function clearSessionNotice(): void {
  if (typeof window === "undefined") return;
  dropLegacyNotice();
  try {
    sessionStorage.removeItem(SESSION_NOTICE_KEY);
  } catch {
    // armazenamento bloqueado: nada a limpar
  }
}
