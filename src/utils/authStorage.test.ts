import { beforeEach, describe, expect, it } from "vitest";
import {
  clearSessionNotice,
  clearStoredAuth,
  getLastActivityMs,
  getSessionNotice,
  getStoredAuth,
  getTokenExpiryMs,
  markActivity,
  setSessionNotice,
  setStoredAuth,
} from "./authStorage";
import { LoginResponse } from "@/models/Auth";

/** Monta um JWT só com o payload que interessa (a assinatura não é conferida no front). */
const b64url = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
const jwt = (payload: object) => `${b64url({ alg: "HS256" })}.${b64url(payload)}.assinatura`;

const auth: LoginResponse = {
  id: 2,
  name: "Ana Souza",
  email: "ana@exemplo.local",
  role: "USER",
  token: jwt({ sub: "ana@exemplo.local", exp: 1_900_000_000 }),
  mustChangePassword: false,
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe("getTokenExpiryMs", () => {
  it("lê o exp do token, em milissegundos", () => {
    expect(getTokenExpiryMs(auth.token)).toBe(1_900_000_000_000);
  });

  it("token sem exp ou ilegível: null", () => {
    expect(getTokenExpiryMs(jwt({ sub: "x" }))).toBeNull();
    expect(getTokenExpiryMs("nao-e-token")).toBeNull();
  });
});

describe("sessão salva no navegador", () => {
  it("guarda, lê e apaga", () => {
    expect(getStoredAuth()).toBeNull();
    setStoredAuth(auth);
    expect(getStoredAuth()).toEqual(auth);
    clearStoredAuth();
    expect(getStoredAuth()).toBeNull();
  });

  it("valor corrompido vira null em vez de quebrar a tela", () => {
    localStorage.setItem("agenda_ssd_auth", "{quebrado");
    expect(getStoredAuth()).toBeNull();
  });
});

describe("última atividade (compartilhada entre abas)", () => {
  it("guarda o instante e ignora valor inválido", () => {
    expect(getLastActivityMs()).toBeNull();
    markActivity(1_700_000_000_000);
    expect(getLastActivityMs()).toBe(1_700_000_000_000);
    localStorage.setItem("agenda_ssd_last_activity", "abc");
    expect(getLastActivityMs()).toBeNull();
  });
});

describe("aviso de sessão encerrada", () => {
  it("vale só na aba (sessionStorage) e some ao limpar", () => {
    setSessionNotice({ reason: "idle", at: 123 });
    expect(getSessionNotice()).toEqual({ reason: "idle", at: 123 });
    expect(localStorage.getItem("agenda_ssd_session_notice")).toBeNull();
    clearSessionNotice();
    expect(getSessionNotice()).toBeNull();
  });

  it("apaga o aviso antigo que versões anteriores deixavam no localStorage", () => {
    localStorage.setItem("agenda_ssd_session_notice", JSON.stringify({ reason: "idle", at: 1 }));
    expect(getSessionNotice()).toBeNull();
    expect(localStorage.getItem("agenda_ssd_session_notice")).toBeNull();
  });
});
