"use client";

import { ReactNode, useEffect, useRef, useState } from "react";
import "./styles/ViewSettings.css";

type ViewSettingsProps = {
  // Dica ao passar o mouse: o que está valendo (o ícone sozinho não mostra)
  summary: string;
  // Ponto âmbar no ícone: algum ajuste foi contornado pelo conteúdo (ex.: o
  // fim de semana voltou porque tem reunião, ou a grade foi ampliada)
  flagged?: boolean;
  label: string; // nome acessível do botão e do painel
  children: ReactNode; // linhas do painel (ver ViewSettingsRow)
};

/**
 * Engrenagem no fim da barra da agenda + painel suspenso com os ajustes de
 * exibição da visão (mensal: "Seg–Sex"; semanal: "Seg–Sex" e horário). São
 * ajustes que quase nunca mudam — ficam atrás de um ícone pra não competir
 * com a navegação, que se usa o tempo todo. Fecha ao clicar fora ou com Esc.
 */
export default function ViewSettings({ summary, flagged = false, label, children }: ViewSettingsProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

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

  return (
    <div className="view-settings" ref={rootRef}>
      <button
        type="button"
        className="view-settings-btn"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={label}
        title={summary}
      >
        <span aria-hidden="true">⚙</span>
        {flagged && <span className="view-settings-flag" aria-hidden="true" />}
      </button>

      {open && (
        <div className="view-settings-panel" role="dialog" aria-label={label}>
          {children}
        </div>
      )}
    </div>
  );
}

/** Uma linha do painel: rótulo pequeno em cima, controle embaixo */
export function ViewSettingsRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="view-settings-row">
      <span className="view-settings-label">{label}</span>
      {children}
    </div>
  );
}

/** Aviso âmbar dentro do painel (ex.: por que o fim de semana continua visível) */
export function ViewSettingsNote({ children }: { children: ReactNode }) {
  return <p className="view-settings-note">{children}</p>;
}

type WeekdaysToggleProps = {
  weekdaysOnly: boolean;
  onChange: (weekdaysOnly: boolean) => void;
  // "Seg–Sex" está ligado, mas o período tem reunião no fim de semana
  weekendForced?: boolean;
};

type HolidayStyleToggleProps = {
  value: "band" | "stripes";
  onChange: (value: "band" | "stripes") => void;
};

/** "Faixa | Listras" — fundo do dia de feriado (1.7.0), o mesmo nas duas visões */
export function HolidayStyleToggle({ value, onChange }: HolidayStyleToggleProps) {
  return (
    <div className="view-settings-toggle" role="group" aria-label="Fundo dos feriados">
      <button
        type="button"
        aria-pressed={value === "band"}
        onClick={() => onChange("band")}
        title="Dia de feriado com o fundo colorido liso"
      >
        Faixa
      </button>
      <button
        type="button"
        aria-pressed={value === "stripes"}
        onClick={() => onChange("stripes")}
        title="Dia de feriado com o fundo listrado"
      >
        Listras
      </button>
    </div>
  );
}

/** "Seg–Sex | Semana" — o mesmo controle nas duas visões */
export function WeekdaysToggle({ weekdaysOnly, onChange, weekendForced = false }: WeekdaysToggleProps) {
  return (
    <div className="view-settings-toggle" role="group" aria-label="Dias exibidos">
      <button
        type="button"
        aria-pressed={weekdaysOnly}
        onClick={() => onChange(true)}
        title={
          weekdaysOnly && weekendForced
            ? "Sábado e domingo continuam visíveis porque têm reunião marcada"
            : "Esconder sábado e domingo"
        }
      >
        Seg–Sex
      </button>
      <button type="button" aria-pressed={!weekdaysOnly} onClick={() => onChange(false)}>
        Semana
      </button>
    </div>
  );
}
