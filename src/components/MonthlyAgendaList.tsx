"use client";

import { MeetingResponse } from "@/models/Meetings";
import { getRoomColor, getRoomInitial } from "@/utils/roomStyles";
import { todayYmd, ymd } from "@/utils/dateUtils";
import { useHolidays } from "@/hooks/useHolidays";
import { affects, holidayKindText, holidayShortLabel, isOptional } from "@/utils/holidayLookup";
import "./styles/MonthlyAgendaList.css";

const WEEKDAY_NAMES = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

type MonthlyAgendaListProps = {
  meetings: MeetingResponse[];
  currentDate: Date;               // Mês exibido — mesmo controle do CenterPanel
  selectedRoom?: string | null;    // Filtro de sala ativo (via legenda)
  selectedDate?: string;           // Dia selecionado — para destacar o grupo
  onDayClick: (dateStr: string) => void;
};

/**
 * Substitui a grade de 7 colunas abaixo de 768px: uma lista vertical rolável,
 * um grupo por dia com reuniões (dias vazios não aparecem — não há grade pra
 * preencher). Tocar num dia só seleciona a data (mesmo `onDayClick` da grade);
 * quem mostra os detalhes com editar/excluir é o RightPanel, que já empilha
 * embaixo desde a etapa anterior.
 */
export default function MonthlyAgendaList({
  meetings,
  currentDate,
  selectedRoom = null,
  selectedDate,
  onDayClick,
}: MonthlyAgendaListProps) {
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = todayYmd();
  const holidays = useHolidays([year]);

  const dayGroups = Array.from({ length: daysInMonth }, (_, i) => i + 1)
    .map((day) => {
      const dateObj = new Date(year, month, day);
      const dateStr = ymd(dateObj);
      const dailyMeetings = meetings.filter((m) => m.meetingDate === dateStr);
      const roomFiltered = selectedRoom
        ? dailyMeetings.filter((m) => m.meetingRoom === selectedRoom)
        : dailyMeetings;
      const sorted = [...roomFiltered].sort((a, b) =>
        a.timeStart.localeCompare(b.timeStart)
      );
      return { day, dateObj, dateStr, meetings: sorted, holiday: holidays.get(dateStr) };
    })
    // Dias com reunião, e também os feriados (mesmo sem reunião)
    .filter((group) => group.meetings.length > 0 || group.holiday);

  if (dayGroups.length === 0) {
    return <p className="agenda-empty">Nenhuma reunião neste mês.</p>;
  }

  return (
    <ul className="agenda-list">
      {dayGroups.map(({ day, dateObj, dateStr, meetings: dayMeetings, holiday }) => {
        let groupClass = "agenda-day-group";
        if (dateStr === today) groupClass += " today";
        if (dateStr === selectedDate) groupClass += " selected";

        return (
          <li
            key={dateStr}
            className={groupClass}
            onClick={() => onDayClick(dateStr)}
          >
            <p className="agenda-day-header">
              {WEEKDAY_NAMES[dateObj.getDay()]} {day}
              {holiday && (
                <span
                  className={`agenda-day-holiday${isOptional(holiday) ? " optional" : ""}`}
                  title={`${holiday.title} · ${holidayKindText(holiday)}`}
                >
                  {holidayShortLabel(holiday)}
                </span>
              )}
            </p>
            <ul className="agenda-row-list">
              {dayMeetings.map((m) => (
                <li key={m.id} className="agenda-row">
                  <span className="agenda-row-time">
                    {affects(holiday, m.timeStart) && <span aria-label="Cai no feriado">⚠ </span>}
                    {m.timeStart}
                  </span>
                  <span
                    className="agenda-row-room"
                    style={{ backgroundColor: getRoomColor(m.meetingRoom) }}
                  >
                    {getRoomInitial(m.meetingRoom)}
                  </span>
                  <span className="agenda-row-title">{m.title}</span>
                </li>
              ))}
            </ul>
          </li>
        );
      })}
    </ul>
  );
}
