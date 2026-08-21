"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import LoginForm from "@/components/LoginForm";
import { LoginResponse } from "@/models/Auth";
import { MessageType } from "@/hooks/useFloatingMessage";

import "./TopBar.css";

type TopBarProps = {
  user: LoginResponse | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;

  view: "monthly" | "weekly";
  setView: (v: "monthly" | "weekly") => void;

  onNewMeeting: () => void;

  showMessage: (msg: string, type?: MessageType, duration?: number) => void;
};

export default function TopBar({
  user,
  login,
  logout,
  view,
  setView,
  onNewMeeting,
  showMessage,
}: TopBarProps) {
  // 🔹 Painel de conta/login no celular — abaixo de 768px a alternância
  // Mensal/Semanal some (ver seção 22 do doc de sugestões: "Semana" não se
  // sustenta nessa largura) e o login vira um menu que abre sob demanda,
  // em vez de ficar sempre visível espremido na barra.
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLElement>(null);

  // Fecha ao trocar o estado de login (entrou ou saiu)
  useEffect(() => {
    setAccountMenuOpen(false);
  }, [user]);

  // Fecha ao tocar/clicar fora do menu
  useEffect(() => {
    if (!accountMenuOpen) return;

    const handleOutsideClick = (e: MouseEvent) => {
      if (!accountMenuRef.current?.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [accountMenuOpen]);

  return (
    <header className="calendar-topbar" ref={accountMenuRef}>
      <Image
        src="/logotipo_ssd_no_background.png"
        alt="Logo SSD"
        className="topbar-logo"
        width={130}
        height={60}
        priority
      />

      <div className={`seg-toggle${view === "weekly" ? " second" : ""}`}>
        <span className="seg-thumb" />
        <button
          type="button"
          className={`seg-option${view === "monthly" ? " active" : ""}`}
          onClick={() => setView("monthly")}
        >
          Mensal
        </button>

        <button
          type="button"
          className={`seg-option${view === "weekly" ? " active" : ""}`}
          onClick={() => setView("weekly")}
        >
          Semanal
        </button>
      </div>

      <button className="btn-new-meeting" onClick={onNewMeeting}>
        Agendar
      </button>

      <div className="topbar-spacer" />

      <button
        type="button"
        className="topbar-hamburger"
        onClick={() => setAccountMenuOpen((open) => !open)}
        aria-label={accountMenuOpen ? "Fechar menu da conta" : "Abrir menu da conta"}
        aria-expanded={accountMenuOpen}
      >
        ☰
      </button>

      <div className={`topbar-auth${accountMenuOpen ? " mobile-open" : ""}`}>
        <LoginForm
          onLogin={login}
          onLogout={logout}
          loggedUser={user}
          showMessage={showMessage}
        />
      </div>
    </header>
  );
}
