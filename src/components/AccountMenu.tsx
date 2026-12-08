"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import LoginForm from "@/components/LoginForm";
import AccountModal from "@/components/AccountModal";
import { LoginResponse } from "@/models/Auth";
import { MessageType } from "@/hooks/useFloatingMessage";
import "./styles/AccountMenu.css";

type AccountMenuProps = {
  user: LoginResponse | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  showMessage: (msg: string, type?: MessageType, duration?: number) => void;
};

/** Iniciais do nome para o círculo do menu ("Ana Souza" → "AS"). */
function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "?";
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase();
}

/**
 * 🔹 Conta, no fim da barra de cima (desde 1.5.0, no lugar do login e dos
 * botões que ocupavam a barra inteira):
 * - logado: nome com menu (Minha conta e, para ADMIN, Monitoramento) e o
 *   botão Sair à vista;
 * - sem login: botão "Login", que abre o formulário só quando preciso.
 *   Desde 1.7.0 ele é discreto (contorno, ícone e ▾, "pressionado" quando
 *   aberto) e se chama "Login" — antes era "Entrar", igual ao botão do
 *   formulário, e com os dois na tela não ficava claro qual clicar. Entrar,
 *   agora, é só o botão forte do formulário.
 *
 * O TopBar monta este componente com `key` pelo usuário, então o menu
 * começa fechado a cada login ou saída.
 */
export default function AccountMenu({ user, login, logout, showMessage }: AccountMenuProps) {
  const [open, setOpen] = useState(false);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  // Fecha ao clicar fora ou com Esc
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!user) {
    return (
      <div className="account-menu" ref={rootRef}>
        <button
          type="button"
          className={`account-login-btn${open ? " is-open" : ""}`}
          onClick={() => setOpen((current) => !current)}
          aria-expanded={open}
          aria-haspopup="dialog"
        >
          <span className="account-login-icon" aria-hidden="true">👤</span>
          Login
          <span className="account-login-caret" aria-hidden="true">{open ? "▴" : "▾"}</span>
        </button>
        {open && (
          <div className="account-menu-pop account-menu-pop--login" role="dialog" aria-label="Login">
            <LoginForm onLogin={login} showMessage={showMessage} />
          </div>
        )}
      </div>
    );
  }

  const handleLogout = () => {
    logout();
    showMessage("✔ Você saiu do sistema.", "info", 2000);
  };

  // Trocar o próprio e-mail invalida o token atual (o JWT usa o e-mail como
  // subject) — desloga de verdade e pede para entrar de novo com o e-mail novo.
  const handleEmailChanged = () => {
    setShowAccountModal(false);
    logout();
    showMessage("✔ E-mail atualizado! Faça login novamente.", "info", 4000);
  };

  const firstName = user.name.trim().split(/\s+/)[0] ?? user.name;

  return (
    <div className="account-menu" ref={rootRef}>
      <button
        type="button"
        className="account-menu-btn"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-haspopup="menu"
        title={user.name}
      >
        <span className="account-avatar" aria-hidden="true">{initials(user.name)}</span>
        <span className="account-name">{firstName}</span>
        <span className="account-caret" aria-hidden="true">▾</span>
      </button>

      <button type="button" className="account-logout" onClick={handleLogout}>
        Sair
      </button>

      {open && (
        <div className="account-menu-pop" role="menu">
          <div className="account-menu-head">
            {user.name}
            <small>{user.email}</small>
          </div>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              setShowAccountModal(true);
            }}
          >
            Minha conta
          </button>
          {/* Link de verdade, na mesma janela (desde 1.6.0; antes abria
              outra aba). Quem quiser as duas lado a lado usa Ctrl+clique.
              A agenda guarda visão, mês e dia na sessão para a volta. */}
          {user.role === "ADMIN" && (
            <Link href="/monitoring" role="menuitem" onClick={() => setOpen(false)}>
              Monitoramento
            </Link>
          )}
        </div>
      )}

      {showAccountModal && (
        <AccountModal
          loggedUser={user}
          onClose={() => setShowAccountModal(false)}
          onEmailChanged={handleEmailChanged}
        />
      )}
    </div>
  );
}
