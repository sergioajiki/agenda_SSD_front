import { ReactNode } from "react";
import {
  ONLINE_ROOM,
  PHYSICAL_ROOMS,
  getRoomColor,
  getRoomInitial,
  isOnlineMeeting,
} from "@/utils/roomStyles";
import "./styles/RoomLegend.css";

// Online por último: não é sala, mas filtra do mesmo jeito.
const ROOMS = [...PHYSICAL_ROOMS, ONLINE_ROOM];

const ROOM_LABEL: Record<string, string> = {
  APOIO: "Apoio",
  CIEGES: "CIEGES",
  "SALA WEB": "Sala Web",
  [ONLINE_ROOM]: "Online",
};

/** Dica ao passar o mouse — "da Apoio" não serve para Online, que não é sala. */
function getToggleTitle(room: string, isSelected: boolean): string {
  if (isSelected) {
    return `Mostrando só ${isOnlineMeeting(room) ? "reuniões online" : ROOM_LABEL[room]} — clique para ver todas`;
  }
  return isOnlineMeeting(room)
    ? "Mostrar só reuniões online"
    : `Mostrar só reuniões da ${ROOM_LABEL[room]}`;
}

/** Navegação do período exibido — mês (visão mensal) ou semana (semanal). */
export type PeriodNav = {
  label: string;
  shortLabel: string; // versão compacta ("Nov/25", "29/11–5/12") — usada no celular, ver CSS
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  prevAriaLabel: string;
  nextAriaLabel: string;
  todayAriaLabel: string;
};

type RoomLegendProps = {
  selectedRoom: string | null;
  onToggle: (room: string) => void;
  // Navegação do período: mora aqui (e não numa barra própria de cada visão)
  // pra liberar altura pro calendário e manter mês e semana iguais.
  periodNav?: PeriodNav;
  // Controles extras da visão, no fim da barra, depois da navegação (ex.: na
  // semanal, a engrenagem com "Seg–Sex" e o intervalo de horas)
  tools?: ReactNode;
};

export default function RoomLegend({ selectedRoom, onToggle, periodNav, tools }: RoomLegendProps) {
  return (
    <div className="room-legend">
      <div className="room-legend-rooms">
        {ROOMS.map((room) => {
          const isSelected = selectedRoom === room;
          const isDimmed = selectedRoom !== null && !isSelected;

          return (
            <button
              type="button"
              key={room}
              className={`room-legend-item${isSelected ? " selected" : ""}${isDimmed ? " dimmed" : ""}`}
              onClick={() => onToggle(room)}
              aria-pressed={isSelected}
              title={getToggleTitle(room, isSelected)}
            >
              <span className="room-legend-full">
                <span
                  className="room-legend-dot"
                  style={{ backgroundColor: getRoomColor(room) }}
                />
                {ROOM_LABEL[room]}
              </span>
              <span
                className="room-legend-compact"
                style={{ backgroundColor: getRoomColor(room) }}
              >
                {getRoomInitial(room)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Grupo da direita: navegação do período e, no fim, os ajustes da visão */}
      <div className="room-legend-right">
        {periodNav && (
          <div className="room-legend-month-nav">
            <button
              type="button"
              onClick={periodNav.onPrev}
              aria-label={periodNav.prevAriaLabel}
            >
              ◀
            </button>
            {/* No celular o rótulo do mês também leva pro mês atual — some o
                botão "Hoje" separado (ver CSS) e o rótulo assume a função,
                já que espaço é curto ali. No desktop o botão dedicado abaixo
                continua a forma principal de fazer isso; clicar no rótulo
                funciona nos dois tamanhos, só não é destacado visualmente
                como clicável fora do celular. */}
            <button
              type="button"
              className="room-legend-month-label"
              onClick={periodNav.onToday}
              aria-label={periodNav.todayAriaLabel}
            >
              <span className="room-legend-month-label-full">{periodNav.label}</span>
              <span className="room-legend-month-label-short">{periodNav.shortLabel}</span>
            </button>
            <button
              type="button"
              onClick={periodNav.onNext}
              aria-label={periodNav.nextAriaLabel}
            >
              ▶
            </button>
            <button
              type="button"
              className="room-legend-today"
              onClick={periodNav.onToday}
            >
              Hoje
            </button>
          </div>
        )}
        {tools}
      </div>
    </div>
  );
}
