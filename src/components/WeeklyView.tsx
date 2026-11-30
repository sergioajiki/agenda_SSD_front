"use client";

import { useEffect, useMemo, useState } from "react";
import { MeetingResponse } from "@/models/Meetings";

// Funções utilitárias
import {
  addDays,
  startOfWeek,
  formatBR,
  ymd,
  generateHours
} from "@/utils/dateUtils";
import {
  getCellRoomClass,
  getRoomColor,
  getRoomInitial,
  isOnlineMeeting,
} from "@/utils/roomStyles";

import "./styles/WeeklyView.css";

// Intervalo de horas escolhido nos seletores Início/Fim — guardado no
// navegador pra não voltar ao padrão a cada abertura da agenda.
const HOUR_RANGE_KEY = "agenda_ssd_week_hours";
const DEFAULT_START_HOUR = "07:00";
const DEFAULT_END_HOUR = "18:00";

/** "HH:mm" do horário de meia hora que contém o instante (ex.: "18:40" → "18:30"). */
function floorToHalfHour(hhmm: string): string {
  const [h, m] = hhmm.slice(0, 5).split(":").map(Number);
  return `${String(h).padStart(2, "0")}:${m < 30 ? "00" : "30"}`;
}

/** Fim da meia hora que começa em "HH:mm" (ex.: "09:30" → "10:00"; "23:30" → "24:00"). */
function halfHourEnd(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const minutes = h * 60 + m + 30;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

// Relógio da grade: decide a coluna de "hoje" e quais horários já passaram.
// Um minuto basta — e também vira o dia sozinho se a página ficar aberta
// depois da meia-noite.
const CLOCK_TICK_MS = 60_000;

/** Último horário de meia hora ocupado por uma reunião que termina em "HH:mm". */
function lastSlotBefore(timeEnd: string): string {
  const [h, m] = timeEnd.slice(0, 5).split(":").map(Number);
  const minutes = Math.max(0, h * 60 + m - 1);
  return floorToHalfHour(`${Math.floor(minutes / 60)}:${minutes % 60}`);
}

type WeeklyCalendarProps = {
  meetings: MeetingResponse[];
  onDayClick?: (dateStr: string) => void;
  selectedRoom?: string | null; // Filtro de sala ativo (via legenda) — só afeta os títulos exibidos, não a cor da célula
};

export default function WeeklyView({
  meetings,
  onDayClick,
  selectedRoom = null,
}: WeeklyCalendarProps) {

  /**
   * 🔹 Estado que mantém o primeiro dia da semana exibida.
   * A semana sempre inicia no domingo, calculado via startOfWeek().
   */
  const [currentWeekStart, setCurrentWeekStart] =
    useState<Date>(() => startOfWeek(new Date()));

  /** 🔹 Estados que controlam o intervalo de horários visível na grade */
  const [startHour, setStartHour] = useState(DEFAULT_START_HOUR);
  const [endHour, setEndHour] = useState(DEFAULT_END_HOUR);

  /** 🔹 Agora (atualizado a cada minuto): dia de hoje e horário atual */
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), CLOCK_TICK_MS);
    return () => clearInterval(interval);
  }, []);
  const today = ymd(now);
  const nowHHmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

  /** 🔹 Gera a lista de horários (00:00 → 23:30) apenas uma vez */
  const allHours = useMemo(() => generateHours(), []);

  // Lê o intervalo salvo depois de montar (no servidor não há localStorage, e
  // ler no useState inicial daria diferença de hidratação).
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(HOUR_RANGE_KEY) ?? "null");
      if (
        saved &&
        allHours.includes(saved.start) &&
        allHours.includes(saved.end) &&
        saved.start <= saved.end
      ) {
        setStartHour(saved.start);
        setEndHour(saved.end);
      }
    } catch {
      // armazenamento bloqueado ou valor corrompido: fica o padrão
    }
  }, [allHours]);

  const saveHourRange = (start: string, end: string) => {
    setStartHour(start);
    setEndHour(end);
    try {
      localStorage.setItem(HOUR_RANGE_KEY, JSON.stringify({ start, end }));
    } catch {
      // sem armazenamento: vale só até recarregar
    }
  };

  // Início nunca passa do fim (e vice-versa): o outro lado acompanha. Antes,
  // "Início 15:00 / Fim 09:00" deixava a grade vazia, sem aviso.
  const handleStartChange = (value: string) =>
    saveHourRange(value, value > endHour ? value : endHour);
  const handleEndChange = (value: string) =>
    saveHourRange(value < startHour ? value : startHour, value);

  /** 🔹 Reuniões da semana exibida (base do ajuste automático do intervalo) */
  const weekMeetings = useMemo(() => {
    const first = ymd(currentWeekStart);
    const last = ymd(addDays(currentWeekStart, 6));
    return meetings.filter((m) => m.meetingDate >= first && m.meetingDate <= last);
  }, [meetings, currentWeekStart]);

  /**
   * 🔹 Horários exibidos: o intervalo escolhido, ampliado quando alguma
   * reunião da semana começa antes ou termina depois dele. Antes, uma
   * reunião às 18:30 com o padrão 07:00–18:00 simplesmente não aparecia.
   */
  const { displayedHours, rangeExpanded } = useMemo(() => {
    let first = startHour;
    let last = endHour;
    for (const m of weekMeetings) {
      const startSlot = floorToHalfHour(m.timeStart);
      const endSlot = lastSlotBefore(m.timeEnd);
      if (startSlot < first) first = startSlot;
      if (endSlot > last) last = endSlot;
    }
    const startIndex = allHours.indexOf(first);
    const endIndex = allHours.indexOf(last) + 1;
    return {
      displayedHours: allHours.slice(startIndex, endIndex),
      rangeExpanded: first !== startHour || last !== endHour,
    };
  }, [startHour, endHour, allHours, weekMeetings]);

  /**
   * 🔹 Texto que aparece acima do calendário:
   * Exemplo: “10/02/2025 - 16/02/2025”
   */
  const weekRangeText = useMemo(() => {
    const end = addDays(currentWeekStart, 6);
    return `${formatBR(currentWeekStart)} - ${formatBR(end)}`;
  }, [currentWeekStart]);

  /** 🔹 Navegação semanal */
  const prevWeek = () => setCurrentWeekStart((p) => addDays(p, -7));
  const nextWeek = () => setCurrentWeekStart((p) => addDays(p, +7));
  const goToCurrentWeek = () => setCurrentWeekStart(startOfWeek(new Date()));

  /**
   * 🔹 Retorna todas as reuniões que ocupam aquele horário específico.
   * Uma reunião aparece em cada intervalo entre timeStart e timeEnd.
   */
  const getMeetingsAt = (dateStr: string, time: string) =>
    meetings.filter(
      (m) =>
        m.meetingDate === dateStr &&
        m.timeStart <= time &&
        m.timeEnd > time
    );

  /** 🔹 Cabeçalho fixo com os nomes dos dias */
  const daysOfWeek = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

  return (
    <div className="weekly-calendar2v">

      {/* =================== CONTROLES DE TOPO =================== */}
      <div className="calendar-controls2v">
        <div className="calendar-buttons">
          <button onClick={prevWeek}>← Semana Anterior</button>
          <button onClick={nextWeek}>Próxima Semana →</button>
          <button onClick={goToCurrentWeek}>Semana Atual</button>
        </div>

        <span className="calendar-range2v">{weekRangeText}</span>

        {/* 🔹 Seleção do intervalo de horas exibido */}
        <div className="calendar-hour-range">
          <label>Início:</label>
          <select value={startHour} onChange={(e) => handleStartChange(e.target.value)}>
            {allHours.map((h) => (
              <option key={h}>{h}</option>
            ))}
          </select>

          <label>Fim:</label>
          <select value={endHour} onChange={(e) => handleEndChange(e.target.value)}>
            {allHours.map((h) => (
              <option key={h}>{h}</option>
            ))}
          </select>

          {rangeExpanded && (
            <span
              className="calendar-hour-range-note"
              title="Há reuniões nesta semana fora do intervalo escolhido"
            >
              ampliado: {displayedHours[0]}–{displayedHours[displayedHours.length - 1]}
            </span>
          )}
        </div>
      </div>

      {/* =================== GRADE DO CALENDÁRIO =================== */}
      <div className="calendar-grid2v">

        {/* 🔹 Cabeçalho com os dias da semana */}
        <div className="calendar-header2v">
          {/* Coluna vazia (para alinhar com horários) */}
          <div className="calendar-time-col2v"></div>

          {daysOfWeek.map((day, i) => {
            const date = addDays(currentWeekStart, i);
            const dateStr = ymd(date);
            const isToday = dateStr === today;

            return (
              <div
                key={i}
                className={`calendar-day-col2v ${isToday ? "today" : ""}`}
                onClick={() => onDayClick?.(dateStr)}
              >
                {day} <br /> {formatBR(date)}
              </div>
            );
          })}
        </div>

        {/* =================== CORPO DA GRADE =================== */}
        <div className="calendar-body2v">

          {displayedHours.map((time, i) => (
            <div key={i} className="calendar-row2v">

              {/* Coluna da esquerda com o horário */}
              <div className="calendar-time-col2v">{time}</div>

              {/* Colunas dos dias */}
              {daysOfWeek.map((_, dayIdx) => {
                const date = addDays(currentWeekStart, dayIdx);
                const dateStr = ymd(date);

                // 🔹 Reuniões que ocupam aquele horário
                const cellMeetings = getMeetingsAt(dateStr, time);

                // 🔹 Cor da célula considera TODAS as salas do horário, mesmo com
                // filtro ativo — continua indicando que há outra reunião ali
                let cellClass = "calendar-cell2v";

                const roomClass = getCellRoomClass(cellMeetings.map((m) => m.meetingRoom));
                // "empty": só célula livre ganha o cinza do hover (ver WeeklyView.css)
                cellClass += roomClass ? ` ${roomClass}` : " empty";

                if (dateStr === today) cellClass += " today";

                // 🔹 Horário que já terminou: fica apagado, como na TV
                const isPast =
                  dateStr < today ||
                  (dateStr === today && halfHourEnd(time) <= nowHHmm);
                if (isPast) cellClass += " past";

                // 🔹 Só os títulos exibidos respeitam o filtro de sala
                const visibleCellMeetings = selectedRoom
                  ? cellMeetings.filter((m) => m.meetingRoom === selectedRoom)
                  : cellMeetings;

                return (
                  <div
                    key={`${i}-${dayIdx}`}
                    className={cellClass}
                    onClick={() => onDayClick?.(dateStr)}
                  >
                    {/* Exibe o título das reuniões */}
                    {/* Selo com a inicial e a cor da sala em cada título: numa
                        célula com duas salas, diz qual título é de qual; a
                        online (que não muda a cor da célula quando divide o
                        horário com uma sala) ganha contorno tracejado. */}
                    {visibleCellMeetings.map((m) => {
                      const roomColor = getRoomColor(m.meetingRoom);
                      return (
                        <div
                          key={m.id}
                          className={`meeting-title${isOnlineMeeting(m.meetingRoom) ? " meeting-title--online" : ""}`}
                          style={{ borderLeftColor: roomColor }}
                          title={`${m.title} · ${m.meetingRoom} · ${m.timeStart}–${m.timeEnd}`}
                        >
                          <span
                            className="meeting-title-badge"
                            style={{ backgroundColor: roomColor }}
                            aria-label={m.meetingRoom}
                          >
                            {getRoomInitial(m.meetingRoom)}
                          </span>
                          <span className="meeting-title-text">{m.title}</span>
                        </div>
                      );
                    })}
                  </div>
                );
              })}

            </div>
          ))}

        </div>
      </div>

    </div>
  );
}
