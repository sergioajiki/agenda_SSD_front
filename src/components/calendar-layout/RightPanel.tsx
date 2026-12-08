"use client";

import { useEffect, useMemo, useState } from "react";
import MeetingRow from "@/components/MeetingRow";
import { useHolidays } from "@/hooks/useHolidays";
import { holidayKindText, isOptional } from "@/utils/holidayLookup";
import RoomFilter from "@/components/RoomFilter";
import { MeetingResponse } from "@/models/Meetings";
import { addDays, parseDateString, ymd } from "@/utils/dateUtils";
import { getRoomLabel, isOnlineMeeting } from "@/utils/roomStyles";
import "./RightPanel.css";

const DAY_NAMES = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

// Até quantos dias depois do selecionado procurar o "próximo dia com reunião"
const NEXT_DAY_LOOKAHEAD = 7;

// Relógio do "agora"/"já passou" na lista
const CLOCK_TICK_MS = 60_000;

type Props = {
  meetings: MeetingResponse[]; // todas as reuniões (o painel separa o dia e o seguinte)
  selectedDate: string;
  selectedRoom: string | null;
  onRoomToggle: (room: string) => void;
  onDayClick: (date: string) => void;
  userId: number | undefined;
  userRole?: string | undefined;
  onDelete: (id: number) => void;
  onEdit: (m: MeetingResponse) => void;
};

const byStart = (a: MeetingResponse, b: MeetingResponse) => a.timeStart.localeCompare(b.timeStart);

/** "Hoje · Qua 02/12", "Amanhã · Qui 03/12" ou só "Seg 07/12" */
function dayTitle(dateStr: string, today: string): string {
  const date = parseDateString(dateStr);
  const label = `${DAY_NAMES[date.getDay()]} ${dateStr.slice(8, 10)}/${dateStr.slice(5, 7)}`;
  if (dateStr === today) return `Hoje · ${label}`;
  if (dateStr === ymd(addDays(parseDateString(today), 1))) return `Amanhã · ${label}`;
  return label;
}

/**
 * 🔹 Painel do dia (coluna da direita), desde 1.5.0:
 * - no topo, o filtro por sala (a antiga legenda), com quantas reuniões cada
 *   sala tem no dia;
 * - a lista compacta do dia selecionado (MeetingRow);
 * - embaixo, o próximo dia com reunião (até uma semana depois). Clicar no
 *   título dele seleciona aquele dia.
 */
export default function RightPanel({
  meetings,
  selectedDate,
  selectedRoom,
  onRoomToggle,
  onDayClick,
  userId,
  userRole,
  onDelete,
  onEdit,
}: Props) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), CLOCK_TICK_MS);
    return () => clearInterval(interval);
  }, []);
  const today = ymd(now);

  // 🔹 Feriados (1.7.0): faixa acima das reuniões do dia e ⚠ nas que caem nele
  const holidays = useHolidays(selectedDate ? [Number(selectedDate.slice(0, 4))] : []);
  const dayHoliday = selectedDate ? holidays.get(selectedDate) : undefined;

  const dayMeetings = useMemo(
    () => meetings.filter((m) => m.meetingDate === selectedDate).sort(byStart),
    [meetings, selectedDate]
  );

  const counts = useMemo(() => {
    const result: Record<string, number> = {};
    dayMeetings.forEach((m) => (result[m.meetingRoom] = (result[m.meetingRoom] ?? 0) + 1));
    return result;
  }, [dayMeetings]);

  const roomFilter = (m: MeetingResponse) => !selectedRoom || m.meetingRoom === selectedRoom;

  // Próximo dia (depois do selecionado, até uma semana) com reunião visível
  const nextDay = useMemo(() => {
    if (!selectedDate) return null;
    const limit = ymd(addDays(parseDateString(selectedDate), NEXT_DAY_LOOKAHEAD));
    const dates = meetings
      .filter((m) => m.meetingDate > selectedDate && m.meetingDate <= limit)
      .filter((m) => !selectedRoom || m.meetingRoom === selectedRoom)
      .map((m) => m.meetingDate)
      .sort();
    return dates[0] ?? null;
  }, [meetings, selectedDate, selectedRoom]);

  const nextMeetings = nextDay
    ? meetings.filter((m) => m.meetingDate === nextDay).filter(roomFilter).sort(byStart)
    : [];
  const shown = dayMeetings.filter(roomFilter);

  const emptyText = selectedRoom
    ? `Sem reuniões ${isOnlineMeeting(selectedRoom) ? "online" : `da ${getRoomLabel(selectedRoom)}`} neste dia.`
    : "Sem reuniões neste dia.";

  const rowProps = { now, userId, userRole, onDelete, onEdit };

  return (
    <div className="day-panel">
      <RoomFilter selectedRoom={selectedRoom} onToggle={onRoomToggle} counts={counts} />

      <div className="day-panel-list">
        {selectedDate && (
          <>
            <h3 className="day-panel-title">
              {dayTitle(selectedDate, today)}
              <span>
                {shown.length} {shown.length === 1 ? "reunião" : "reuniões"}
              </span>
            </h3>
            {dayHoliday && (
              <p className={`day-panel-holiday${isOptional(dayHoliday) ? " optional" : ""}`}>
                <b>{dayHoliday.title}</b>
                <span>{holidayKindText(dayHoliday)}</span>
              </p>
            )}
            {shown.length > 0 ? (
              <ul className="day-panel-rows">
                {shown.map((m) => (
                  <MeetingRow key={m.id} meeting={m} holiday={dayHoliday} {...rowProps} />
                ))}
              </ul>
            ) : (
              <p className="day-panel-empty">📅 {emptyText}</p>
            )}
          </>
        )}

        {nextDay && (
          <>
            <h3 className="day-panel-title day-panel-title--next">
              <button
                type="button"
                onClick={() => onDayClick(nextDay)}
                title="Mostrar este dia no calendário"
              >
                {dayTitle(nextDay, today)}
              </button>
              <span>
                {nextMeetings.length} {nextMeetings.length === 1 ? "reunião" : "reuniões"}
              </span>
            </h3>
            <ul className="day-panel-rows">
              {nextMeetings.map((m) => (
                <MeetingRow key={m.id} meeting={m} holiday={holidays.get(nextDay)} {...rowProps} />
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
