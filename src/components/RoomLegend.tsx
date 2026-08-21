import { getRoomColor, getRoomInitial } from "@/utils/roomStyles";
import "./styles/RoomLegend.css";

const ROOMS = ["APOIO", "CIEGES", "SALA WEB"];

const ROOM_LABEL: Record<string, string> = {
  APOIO: "Apoio",
  CIEGES: "CIEGES",
  "SALA WEB": "Sala Web",
};

type MonthNav = {
  label: string;
  shortLabel: string; // versão compacta ("Nov/25") — usada no celular, ver CSS
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
};

type RoomLegendProps = {
  selectedRoom: string | null;
  onToggle: (room: string) => void;
  monthNav?: MonthNav; // Só passado na visão mensal — navegação de mês mora aqui pra liberar altura nas células
};

export default function RoomLegend({ selectedRoom, onToggle, monthNav }: RoomLegendProps) {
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
              title={
                isSelected
                  ? `Mostrando só ${ROOM_LABEL[room]} — clique para ver todas as salas`
                  : `Mostrar só reuniões da ${ROOM_LABEL[room]}`
              }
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

      {monthNav && (
        <div className="room-legend-month-nav">
          <button
            type="button"
            onClick={monthNav.onPrev}
            aria-label="Mês anterior"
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
            onClick={monthNav.onToday}
            aria-label="Ir para o mês atual"
          >
            <span className="room-legend-month-label-full">{monthNav.label}</span>
            <span className="room-legend-month-label-short">{monthNav.shortLabel}</span>
          </button>
          <button
            type="button"
            onClick={monthNav.onNext}
            aria-label="Próximo mês"
          >
            ▶
          </button>
          <button
            type="button"
            className="room-legend-today"
            onClick={monthNav.onToday}
          >
            Hoje
          </button>
        </div>
      )}
    </div>
  );
}
