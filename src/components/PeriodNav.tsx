"use client";

import { ReactNode } from "react";
import { createPortal } from "react-dom";
import "./styles/PeriodNav.css";

/** Navegação do período exibido — mês (visão mensal) ou semana (semanal). */
export type PeriodNavConfig = {
  label: string;
  shortLabel: string; // versão compacta ("Nov/25", "29/11–5/12") — usada no celular, ver CSS
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  prevAriaLabel: string;
  nextAriaLabel: string;
  todayAriaLabel: string;
};

type PeriodNavProps = {
  nav: PeriodNavConfig;
  // Ajustes da visão (engrenagem), logo depois da navegação
  tools?: ReactNode;
  // Onde desenhar: o espaço reservado na barra de cima (TopBar). O estado do
  // período continua em quem o usa (CenterPanel para o mês, WeeklyView para a
  // semana); só o desenho vai para a barra, por portal. Sem o espaço ainda
  // montado (primeiro render), não desenha nada.
  target: HTMLElement | null;
};

/**
 * ◀ Dezembro de 2026 ▶ Hoje ⚙ — na barra de cima, ao lado de Mensal/Semanal
 * (desde a barra única, 1.5.0). Antes ficava numa segunda barra, junto da
 * legenda das salas, que agora é um filtro no painel do dia (RoomFilter).
 */
export default function PeriodNav({ nav, tools, target }: PeriodNavProps) {
  if (!target) return null;
  return createPortal(
    <div className="period-nav">
      <div className="period-nav-arrows">
        <button type="button" onClick={nav.onPrev} aria-label={nav.prevAriaLabel}>
          ◀
        </button>
        {/* No celular o rótulo também leva ao período atual — o botão "Hoje"
            some nessa largura (ver CSS). No desktop, o botão é o caminho
            principal; clicar no rótulo funciona nos dois tamanhos. */}
        <button
          type="button"
          className="period-nav-label"
          onClick={nav.onToday}
          aria-label={nav.todayAriaLabel}
        >
          <span className="period-nav-label-full">{nav.label}</span>
          <span className="period-nav-label-short">{nav.shortLabel}</span>
        </button>
        <button type="button" onClick={nav.onNext} aria-label={nav.nextAriaLabel}>
          ▶
        </button>
        <button type="button" className="period-nav-today" onClick={nav.onToday}>
          Hoje
        </button>
      </div>
      {tools}
    </div>,
    target
  );
}
