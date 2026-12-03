"use client";

import { FILTER_ROOMS, getRoomColor, getRoomLabel, isOnlineMeeting } from "@/utils/roomStyles";
import "./styles/RoomFilter.css";

/** Dica ao passar o mouse — "da Apoio" não serve para Online, que não é sala. */
function getToggleTitle(room: string, isSelected: boolean): string {
  if (isSelected) {
    return `Mostrando só ${isOnlineMeeting(room) ? "reuniões online" : getRoomLabel(room)} — clique para ver todas`;
  }
  return isOnlineMeeting(room)
    ? "Mostrar só reuniões online"
    : `Mostrar só reuniões da ${getRoomLabel(room)}`;
}

type RoomFilterProps = {
  selectedRoom: string | null;
  onToggle: (room: string) => void;
  // Reuniões de cada sala no dia selecionado (sem o filtro aplicado)
  counts: Record<string, number>;
};

/**
 * 🔹 Legenda das salas, que também filtra (desde 1.5.0 fica no topo do
 * painel do dia, em vez de numa barra própria acima do calendário). Clicar
 * numa sala mostra só ela no calendário e na lista; clicar de novo volta a
 * mostrar todas. O número é quantas reuniões a sala tem no dia selecionado.
 */
export default function RoomFilter({ selectedRoom, onToggle, counts }: RoomFilterProps) {
  return (
    <div className="room-filter" role="group" aria-label="Filtrar por sala">
      {FILTER_ROOMS.map((room) => {
        const isSelected = selectedRoom === room;
        const isDimmed = selectedRoom !== null && !isSelected;
        return (
          <button
            type="button"
            key={room}
            className={`room-filter-item${isSelected ? " selected" : ""}${isDimmed ? " dimmed" : ""}`}
            onClick={() => onToggle(room)}
            aria-pressed={isSelected}
            title={getToggleTitle(room, isSelected)}
          >
            <span className="room-filter-dot" style={{ backgroundColor: getRoomColor(room) }} />
            <span className="room-filter-name">{getRoomLabel(room)}</span>
            <span className="room-filter-count">{counts[room] ?? 0}</span>
          </button>
        );
      })}
    </div>
  );
}
