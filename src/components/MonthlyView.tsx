"use client";

import { MeetingResponse } from "@/models/Meetings";
import { useEffect, useRef, useState } from "react";
import { getRoomColor } from "@/utils/roomStyles";
import { todayYmd, ymd } from "@/utils/dateUtils";
import { DEFAULT_FIT_LINES, cellLayout, fitLinesFor } from "@/utils/monthCell";
import MarqueeTitle from "./MarqueeTitle";
import { useHolidays } from "@/hooks/useHolidays";
import { affects, holidayKindText, holidayShortLabel, isOptional, meetingWarning } from "@/utils/holidayLookup";
import "./styles/MonthlyView.css";

const DAY_NAMES = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const WEEKDAY_COLUMNS = [1, 2, 3, 4, 5];
const ALL_COLUMNS = [0, 1, 2, 3, 4, 5, 6];

/** Altura mínima de cada semana: abaixo disso a grade rola em vez de espremer */
const MIN_ROW_PX = 90;

type MonthlyCalendarProps = {
  meetings: MeetingResponse[];             // Lista de todas as reuniões recebidas do backend
  onDayClick?: (dateStr: string) => void;  // Callback ao clicar em um dia (ex: atualizar cards)
  selectedDate?: string;                   // Data atualmente selecionada (para destacar visualmente)
  selectedRoom?: string | null;            // Filtro de sala ativo (via legenda) — só afeta a lista de itens, não as bolinhas
  currentDate: Date;                       // Mês atualmente exibido — controlado pelo CenterPanel (nav mora na legenda)
  hideWeekend?: boolean;                   // "Seg–Sex" (engrenagem): esconde as colunas de sábado e domingo
  holidayStyle?: "band" | "stripes";       // Feriados (engrenagem): fundo liso ou listrado
  // "+" no dia: abre o agendamento com a data. Só é passado com usuário
  // logado — sem ele, o "+" não aparece (em vez de mostrar e depois avisar).
  onAddMeeting?: (dateStr: string) => void;
};

export default function MonthlyView({
  meetings,
  onDayClick,
  selectedDate,
  selectedRoom = null,
  currentDate,
  hideWeekend = false,
  holidayStyle = "stripes",
  onAddMeeting,
}: MonthlyCalendarProps) {
  // 🔹 Estado interno para armazenar a data clicada (para destacar visualmente)
  const [localSelectedDate, setLocalSelectedDate] = useState<string | null>(null);

  // 🔹 Linhas de reunião que cabem numa célula (ver DEFAULT_FIT_LINES)
  const gridRef = useRef<HTMLDivElement>(null);
  const [fitLines, setFitLines] = useState(DEFAULT_FIT_LINES);
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      const cell = grid.querySelector<HTMLElement>(".calendar-cell");
      if (!cell) return;
      const lines = fitLinesFor(cell.clientHeight);
      setFitLines((current) => (current === lines ? current : lines));
    });
    observer.observe(grid);
    return () => observer.disconnect();
  }, []);

  // 🔹 Sincroniza o estado local com a prop recebida do componente pai
  useEffect(() => {
    if (selectedDate) {
      setLocalSelectedDate(selectedDate);
    }
  }, [selectedDate]);

  // 🔹 Extrai o ano e o mês atuais
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  // 🔹 Feriados do ano exibido (1.7.0): faixa com o nome no alto da célula
  const holidays = useHolidays([year]);

  // 🔹 Define o primeiro e o último dia do mês
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const daysInMonth = lastDay.getDate();
  const startDay = firstDay.getDay(); // 0 = domingo, 6 = sábado

  // 🔹 Guarda a data de hoje no formato YYYY-MM-DD
  const today = todayYmd();

  /**
   * 🔹 Retorna todas as reuniões que acontecem em determinado dia
   * (comparando meeting.meetingDate com a data formatada do dia)
   */
  const getMeetingsForDay = (day: number) => {
    const dateStr = ymd(new Date(year, month, day));
    return meetings.filter((m) => m.meetingDate === dateStr);
  };

  // 🔹 Ao clicar em uma célula do calendário
  const handleDayClick = (dateStr: string) => {
    setLocalSelectedDate(dateStr);      //
    if (onDayClick) onDayClick(dateStr);
  };

  // 🔹 Semanas do mês (linhas de 7, com null fora do mês). Com "Seg–Sex", só
  // as colunas de segunda a sexta aparecem, e some a linha que não teria
  // nenhum dia do mês nelas (ex.: agosto/2026, cuja 1ª semana só tem o
  // sábado 1 e o domingo 2) — senão sobraria uma linha inteira vazia.
  const columns = hideWeekend ? WEEKDAY_COLUMNS : ALL_COLUMNS;
  const slots: (number | null)[] = [
    ...Array.from({ length: startDay }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (slots.length % 7 !== 0) slots.push(null);
  const weeks: (number | null)[][] = [];
  for (let i = 0; i < slots.length; i += 7) weeks.push(slots.slice(i, i + 7));
  const cells = weeks
    .filter((week) => columns.some((col) => week[col] !== null))
    .flatMap((week) => columns.map((col) => week[col]));

  return (
    <div className="calendar-container">
      {/* ===== Estrutura de grade (7 ou 5 colunas) x N semanas ===== */}
      <div
        className="calendar-grid"
        ref={gridRef}
        style={{
          gridTemplateColumns: `repeat(${columns.length}, 1fr)`,
          // Cabeçalho + uma linha por semana, dividindo a altura da tela
          gridTemplateRows: `auto repeat(${cells.length / columns.length}, minmax(${MIN_ROW_PX}px, 1fr))`,
        }}
      >
        {/* Cabeçalho com dias da semana */}
        {columns.map((col) => (
          <div key={DAY_NAMES[col]} className="calendar-day-header">
            {DAY_NAMES[col]}
          </div>
        ))}

        {/* Dias do mês (e espaços vazios antes do 1º / depois do último) */}
        {cells.map((day, i) => {
          if (day === null) {
            return <div key={`empty-${i}`} className="calendar-cell empty"></div>;
          }
          const dateStr = ymd(new Date(year, month, day));
          const dailyMeetings = getMeetingsForDay(day);
          const isToday = dateStr === today; // destaca o dia atual

          let cellClass = "calendar-cell";
          if (isToday) cellClass += " today";

          // 🔹 Feriado: faixa violeta com o nome (ponto facultativo em cinza)
          const holiday = holidays.get(dateStr);
          if (holiday) cellClass += isOptional(holiday) ? " holiday optional" : " holiday";
          if (holiday && holidayStyle === "stripes") cellClass += " stripes";

          // 🟢 NOVO — aplica borda azul na célula selecionada
          const isSelected = localSelectedDate === dateStr;
          if (isSelected) cellClass += " selected";

          // 🔹 Uma bolinha por reunião do dia, na ordem dos horários — vira o
          // grupo de bolinhas ao lado do número. Usa sempre TODAS as reuniões
          // do dia, mesmo com filtro de sala ativo, pra continuar indicando
          // que há outras reuniões marcadas naquele dia.
          const meetingDotsToday = [...dailyMeetings].sort((a, b) =>
            a.timeStart.localeCompare(b.timeStart)
          );

          // 🔹 A lista de itens exibida, sim, respeita o filtro de sala
          const roomFilteredMeetings = selectedRoom
            ? dailyMeetings.filter((m) => m.meetingRoom === selectedRoom)
            : dailyMeetings;

          // 🔹 Ordena por horário e resume o excesso em "+N"
          const sortedMeetings = [...roomFilteredMeetings].sort((a, b) =>
            a.timeStart.localeCompare(b.timeStart)
          );
          // Quantas aparecem, quantas vão para o "+N", e se o título quebra
          // em linhas (regras e motivos em utils/monthCell.ts). O título
          // inteiro fica no title (dica ao passar o mouse) e no painel do dia.
          // A faixa do feriado ocupa uma linha da célula
          const layout = cellLayout(sortedMeetings.length, holiday ? Math.max(1, fitLines - 1) : fitLines);
          const visibleMeetings = sortedMeetings.slice(0, layout.visible);
          const hiddenCount = layout.hidden;
          const useWrapMode = layout.wrap;
          const titleLines = layout.titleLines;

          return (
            <div
              key={day}
              className={cellClass}
              onClick={() => handleDayClick(dateStr)}
            >
              <div className="calendar-day-head">
                <span className="calendar-day-number">{day}</span>
                {/* À direita: bolinhas das salas e, no canto, o "+" */}
                <span className="calendar-day-end">
                  {meetingDotsToday.length > 0 && (
                    <span className="day-room-dots">
                      {meetingDotsToday.map((m) => (
                        <span
                          key={m.id}
                          className="day-room-dot"
                          style={{ backgroundColor: getRoomColor(m.meetingRoom) }}
                        />
                      ))}
                    </span>
                  )}
                  {/* Atalho de agendamento (o botão "Agendar" da barra continua):
                      de hoje em diante, aparece ao passar o mouse */}
                  {onAddMeeting && dateStr >= today && (
                    <button
                      type="button"
                      className="calendar-day-add"
                      aria-label={`Agendar reunião em ${dateStr.split("-").reverse().join("/")}`}
                      title="Agendar neste dia"
                      onClick={(e) => {
                        e.stopPropagation(); // não dispara também o clique da célula
                        setLocalSelectedDate(dateStr);
                        onAddMeeting(dateStr);
                      }}
                    >
                      +
                    </button>
                  )}
                </span>
              </div>

              {holiday && (
                <div className="calendar-holiday-band" title={`${holiday.title} · ${holidayKindText(holiday)}`}>
                  {holidayShortLabel(holiday)}
                </div>
              )}

              {/* Lista resumida das reuniões do dia */}
              <ul className="meeting-list">
                {visibleMeetings.map((m) => (
                  <li
                    key={m.id}
                    className={`meeting-item${useWrapMode ? " meeting-item--wrap" : ""}${affects(holiday, m.timeStart) ? " meeting-item--holiday" : ""}`}
                    style={{ backgroundColor: getRoomColor(m.meetingRoom) }}
                    title={`${m.timeStart} · ${m.title}${holiday && affects(holiday, m.timeStart) ? ` — ⚠ ${meetingWarning(holiday)}` : ""}`}
                  >
                    <span className="meeting-time">{m.timeStart}</span>
                    {useWrapMode ? (
                      <span
                        className="meeting-title-wrap"
                        style={{ ["--title-lines" as string]: titleLines }}
                      >
                        {m.title}
                      </span>
                    ) : (
                      <MarqueeTitle text={m.title} />
                    )}
                  </li>
                ))}
                {hiddenCount > 0 && (
                  <li className="meeting-more">
                    +{hiddenCount} reuni{hiddenCount > 1 ? "ões" : "ão"}
                  </li>
                )}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}
