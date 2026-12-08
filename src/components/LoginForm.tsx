"use client";

import { useState, FormEvent, ChangeEvent } from "react";
import { MessageType } from "@/hooks/useFloatingMessage";
// Se o editor marcar erro ts(2882) aqui, é falso positivo do TS embutido do
// editor (não do projeto) — ver .vscode/settings.json (typescript.tsdk).
import "./styles/LoginForm.css";

type LoginFormProps = {
  onLogin: (email: string, password: string) => Promise<void>;
  showMessage?: (msg: string, type?: MessageType, duration?: number) => void;
};

/**
 * Formulário de login. Desde 1.5.0 aparece no menu "Entrar" da barra de cima
 * (AccountMenu); a sessão aberta (nome, Minha conta, Monitoramento, Sair)
 * também passou para o AccountMenu.
 */

export default function LoginForm({ onLogin, showMessage }: LoginFormProps) {
  const [formData, setFormData] = useState({ email: "", password: "" });
  const [isLoading, setIsLoading] = useState(false);
  const [isError, setIsError] = useState(false);

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((p) => ({ ...p, [name]: value }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setIsError(false);

    try {
      await onLogin(formData.email, formData.password);
      showMessage?.("🔓 Login realizado com sucesso!", "success", 3000);
    } catch (err) {
      setIsError(true);
      const msg = err instanceof Error ? err.message : "Erro ao autenticar";
      showMessage?.(`❌ ${msg}`, "error", 4000);
    } finally {
      setIsLoading(false);
    }
  };
  // ============================================================
  // 🔹 FORMULÁRIO DE LOGIN
  // ============================================================
  return (
    <div className="login-form-container-vertical">
      <h2 className="form-title">Login</h2>

      <form onSubmit={handleSubmit} className="login-form-vertical">
        <label htmlFor="loginEmail">E-mail</label>
        <input
          id="loginEmail"
          type="email"
          name="email"
          placeholder="Digite seu e-mail"
          value={formData.email}
          onChange={handleChange}
          required
          autoComplete="username"
          // Abre pronto para digitar: o formulário só aparece quando a pessoa clica em "Entrar"
          autoFocus
        />

        <label htmlFor="loginPassword">Senha</label>
        <input
          id="loginPassword"
          type="password"
          name="password"
          placeholder="Digite sua senha"
          value={formData.password}
          onChange={handleChange}
          required
          autoComplete="current-password"
        />

        <button type="submit" disabled={isLoading}>
          {isLoading ? "Entrando..." : "Entrar"}
        </button>

        {isError && (
          <p className="error-message">
            ⚠️ Falha ao autenticar. Verifique os dados.
          </p>
        )}
      </form>
    </div>
  );
}
