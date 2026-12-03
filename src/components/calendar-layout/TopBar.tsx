"use client";

import Image from "next/image";
import AccountMenu from "@/components/AccountMenu";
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
  // Espaço da navegação do período: o mês (CenterPanel) e a semana
  // (WeeklyView) desenham ◀ período ▶ Hoje ⚙ aqui, por portal (PeriodNav)
  periodSlotRef: (el: HTMLDivElement | null) => void;
};

/**
 * 🔹 Barra de cima, numa linha só (desde 1.5.0): logo, Mensal/Semanal,
 * navegação do período, Agendar e a conta. Antes eram duas barras — esta e
 * a da legenda com a navegação —, e o login sem sessão ocupava a barra com o
 * formulário inteiro. A legenda virou o filtro do painel do dia.
 */
export default function TopBar({
  user,
  login,
  logout,
  view,
  setView,
  onNewMeeting,
  showMessage,
  periodSlotRef,
}: TopBarProps) {
  return (
    <header className="calendar-topbar">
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

      <div className="topbar-period" ref={periodSlotRef} />

      <div className="topbar-spacer" />

      <button className="btn-new-meeting" onClick={onNewMeeting}>
        + Agendar
      </button>

      <AccountMenu
        key={user?.id ?? "anon"}
        user={user}
        login={login}
        logout={logout}
        showMessage={showMessage}
      />
    </header>
  );
}
