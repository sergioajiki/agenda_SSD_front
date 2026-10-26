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
