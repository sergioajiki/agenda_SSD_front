"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { MeetingResponse } from "@/models/Meetings";
import RoomLegend from "@/components/RoomLegend";

// Funções utilitárias
import {
  addDays,
  startOfWeek,
  ymd,
  generateHours,
  parseDateString,
} from "@/utils/dateUtils";
import {
  getRoomColor,
  getRoomInitial,
  isOnlineMeeting,
  PHYSICAL_ROOMS,
} from "@/utils/roomStyles";

import "./styles/WeeklyView.css";

// Preferências da visão semanal guardadas no navegador, pra não voltarem ao
// padrão a cada abertura: intervalo de horas (Início/Fim) e "Seg–Sex".
const WEEK_PREFS_KEY = "agenda_ssd_week_prefs";
const DEFAULT_START_HOUR = "07:00";
const DEFAULT_END_HOUR = "18:00";

type WeekPrefs = { start: string; end: string; weekdaysOnly: boolean };

const DAY_NAMES = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MONTH_SHORT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const WEEKDAY_INDEXES = [1, 2, 3, 4, 5];
const ALL_DAY_INDEXES = [0, 1, 2, 3, 4, 5, 6];

// Relógio da grade: decide a coluna de "hoje" e quais horários já passaram.
// Um minuto basta — e também vira o dia sozinho se a página ficar aberta
// depois da meia-noite.
const CLOCK_TICK_MS = 60_000;

// Altura de cada meia hora na grade. 36px cabe uma linha de título numa
// reunião de 30 min; reuniões maiores crescem na proporção.
const SLOT_HEIGHT_PX = 36;

// Faixa livre à direita de cada coluna de dia, que os blocos nunca cobrem
// (como no Google Agenda): é por ela que se agenda num horário que já tem
// reunião — outra sala, ou online — sem precisar do botão "+ Agendar".
const WEEK_GUTTER_PX = 18;

// Medidas do texto do bloco (ver .week-block em WeeklyView.css): título 12px
// com line-height 1.25, horário 11px, 3px de padding em cima e embaixo.
const BLOCK_LINE_PX = 15;
const BLOCK_TIME_PX = 15;
const BLOCK_PADDING_PX = 6;

/**
 * Quantas linhas inteiras de título cabem no bloco, e se ainda sobra espaço
 * pro horário. O título é cortado com "…" nessa última linha (line-clamp), em
 * vez de a borda do bloco cortar uma linha no meio. O horário só entra quando
 * o título ainda fica com pelo menos uma linha depois dele. Ao passar o mouse,
 * o bloco se abre com tudo (ver .week-block:hover no CSS).
 */
function blockTextFit(blockHeight: number): { lines: number; showTime: boolean } {
  const available = blockHeight - BLOCK_PADDING_PX;
  const linesWithoutTime = Math.max(1, Math.floor(available / BLOCK_LINE_PX));
  const linesWithTime = Math.floor((available - BLOCK_TIME_PX) / BLOCK_LINE_PX);
  return linesWithTime >= 1
    ? { lines: linesWithTime, showTime: true }
    : { lines: linesWithoutTime, showTime: false };
}

/** "HH:mm" (ou "HH:mm:ss") → minutos desde 00:00 */
function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.slice(0, 5).split(":").map(Number);
  return h * 60 + m;
}

type PositionedMeeting = {
  meeting: MeetingResponse;
  startMin: number;
  endMin: number;
  lane: number;  // faixa (coluna) dentro do grupo de reuniões que se sobrepõem
  lanes: number; // quantas faixas o grupo tem — a largura do bloco é 1/lanes
};

/**
 * Distribui as reuniões de um dia em faixas lado a lado. Reuniões que se
 * sobrepõem (direta ou encadeadamente) formam um grupo; cada uma vai na
 * primeira faixa livre do grupo, e todas do grupo dividem a largura pelo
 * número de faixas que ele precisou.
 */
function layoutDay(dayMeetings: MeetingResponse[]): PositionedMeeting[] {
  const sorted = dayMeetings
    .map((meeting) => ({
      meeting,
      startMin: toMinutes(meeting.timeStart),
      endMin: toMinutes(meeting.timeEnd),
      lane: 0,
      lanes: 1,
    }))
    .sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);

  const result: PositionedMeeting[] = [];
  let group: PositionedMeeting[] = [];
  let laneEnds: number[] = [];
  let groupEnd = -1;

  const closeGroup = () => {
    group.forEach((item) => (item.lanes = laneEnds.length));
    result.push(...group);
    group = [];
    laneEnds = [];
  };

  for (const item of sorted) {
    if (item.startMin >= groupEnd) {
      closeGroup();
      groupEnd = -1;
    }
    let lane = laneEnds.findIndex((end) => end <= item.startMin);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(item.endMin);
    } else {
      laneEnds[lane] = item.endMin;
    }
    item.lane = lane;
    group.push(item);
    groupEnd = Math.max(groupEnd, item.endMin);
  }
  closeGroup();
  return result;
}

/** "HH:mm" do horário de meia hora que contém o instante (ex.: "18:40" → "18:30"). */
function floorToHalfHour(hhmm: string): string {
  const [h, m] = hhmm.slice(0, 5).split(":").map(Number);
  return `${String(h).padStart(2, "0")}:${m < 30 ? "00" : "30"}`;
}

/** Último horário de meia hora ocupado por uma reunião que termina em "HH:mm". */
function lastSlotBefore(timeEnd: string): string {
  const [h, m] = timeEnd.slice(0, 5).split(":").map(Number);
  const minutes = Math.max(0, h * 60 + m - 1);
  return floorToHalfHour(`${Math.floor(minutes / 60)}:${minutes % 60}`);
}

/** Rótulo da semana: "29 nov – 5 dez 2026" (completo) e "29/11–5/12" (celular). */
function weekLabels(weekStart: Date): { label: string; shortLabel: string } {
  const end = addDays(weekStart, 6);
  const label = `${weekStart.getDate()} ${MONTH_SHORT[weekStart.getMonth()]} – ${end.getDate()} ${MONTH_SHORT[end.getMonth()]} ${end.getFullYear()}`;
  const shortLabel = `${weekStart.getDate()}/${weekStart.getMonth() + 1}–${end.getDate()}/${end.getMonth() + 1}`;
  return { label, shortLabel };
}

/** Domingo da semana de uma data "YYYY-MM-DD" (ou da semana atual, sem data). */
function weekStartOf(dateStr?: string | null): Date {
  return startOfWeek(dateStr ? parseDateString(dateStr) : new Date());
}

type WeeklyCalendarProps = {
  meetings: MeetingResponse[];
  onDayClick?: (dateStr: string) => void;
  // Filtro de sala ativo (via legenda) — só afeta os títulos exibidos, não a cor da célula
  selectedRoom?: string | null;
  onRoomToggle: (room: string) => void;
  // Dia selecionado na agenda: a semanal abre na semana dele e o destaca
  selectedDate?: string;
  // Clique num horário livre (e ainda por vir): abre "+ Agendar" com data e hora
  // room = primeira sala física livre naquele horário (pré-seleciona no formulário)
  onSlotClick?: (dateStr: string, timeStart: string, room?: string) => void;
};

export default function WeeklyView({
  meetings,
  onDayClick,
  selectedRoom = null,
  onRoomToggle,
  selectedDate,
  onSlotClick,
}: WeeklyCalendarProps) {

  /**
   * 🔹 Primeiro dia (domingo) da semana exibida. Abre na semana do dia
   * selecionado — quem escolheu 17/12 no mensal e trocou pro semanal quer ver
   * aquela semana, não a atual.
   */
  const [currentWeekStart, setCurrentWeekStart] =
    useState<Date>(() => weekStartOf(selectedDate));

  // Se o dia selecionado mudar para fora da semana exibida, a semana vai junto.
  // Navegar pelas setas não mexe no dia selecionado, então não briga com isto.
  useEffect(() => {
    if (!selectedDate) return;
    const target = weekStartOf(selectedDate);
    setCurrentWeekStart((current) =>
      ymd(current) === ymd(target) ? current : target
    );
  }, [selectedDate]);

  /** 🔹 Preferências: intervalo de horas e "Seg–Sex" */
  const [startHour, setStartHour] = useState(DEFAULT_START_HOUR);
  const [endHour, setEndHour] = useState(DEFAULT_END_HOUR);
  const [weekdaysOnly, setWeekdaysOnly] = useState(true);

  /** 🔹 Agora (atualizado a cada minuto): dia de hoje e horário atual */
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), CLOCK_TICK_MS);
    return () => clearInterval(interval);
  }, []);
  const today = ymd(now);

  /** 🔹 Gera a lista de horários (00:00 → 23:30) apenas uma vez */
  const allHours = useMemo(() => generateHours(), []);

  // Lê as preferências salvas depois de montar (no servidor não há
  // localStorage, e ler no useState inicial daria diferença de hidratação).
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(WEEK_PREFS_KEY) ?? "null") as Partial<WeekPrefs> | null;
      if (!saved) return;
      if (
        typeof saved.start === "string" &&
        typeof saved.end === "string" &&
        allHours.includes(saved.start) &&
        allHours.includes(saved.end) &&
        saved.start <= saved.end
      ) {
        setStartHour(saved.start);
        setEndHour(saved.end);
      }
      if (typeof saved.weekdaysOnly === "boolean") setWeekdaysOnly(saved.weekdaysOnly);
    } catch {
      // armazenamento bloqueado ou valor corrompido: fica o padrão
    }
  }, [allHours]);

  const savePrefs = (prefs: WeekPrefs) => {
    setStartHour(prefs.start);
    setEndHour(prefs.end);
    setWeekdaysOnly(prefs.weekdaysOnly);
    try {
      localStorage.setItem(WEEK_PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // sem armazenamento: vale só até recarregar
    }
  };

  // Início nunca passa do fim (e vice-versa): o outro lado acompanha. Antes,
  // "Início 15:00 / Fim 09:00" deixava a grade vazia, sem aviso.
  const handleStartChange = (value: string) =>
    savePrefs({ start: value, end: value > endHour ? value : endHour, weekdaysOnly });
  const handleEndChange = (value: string) =>
    savePrefs({ start: value < startHour ? value : startHour, end: value, weekdaysOnly });
  const handleWeekdaysChange = (value: boolean) =>
    savePrefs({ start: startHour, end: endHour, weekdaysOnly: value });

  /** 🔹 Reuniões da semana exibida (base dos ajustes automáticos abaixo) */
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
   * 🔹 Dias exibidos. Com "Seg–Sex", sábado e domingo saem e as colunas úteis
   * ganham a largura — mas voltam sozinhos se a semana tiver reunião neles,
   * pra nenhuma reunião ficar escondida.
   */
  const weekendHasMeetings = weekMeetings.some((m) => {
    const day = parseDateString(m.meetingDate).getDay();
    return day === 0 || day === 6;
  });
  const dayIndexes =
    weekdaysOnly && !weekendHasMeetings ? WEEKDAY_INDEXES : ALL_DAY_INDEXES;

  /** 🔹 Navegação semanal (fica na barra da legenda, como a do mês) */
  const prevWeek = () => setCurrentWeekStart((p) => addDays(p, -7));
  const nextWeek = () => setCurrentWeekStart((p) => addDays(p, +7));
  // "Hoje" volta pra semana atual e seleciona o dia de hoje no painel da direita
  const goToToday = () => {
    setCurrentWeekStart(startOfWeek(new Date()));
    onDayClick?.(ymd(new Date()));
  };

  const { label: weekLabel, shortLabel: weekShortLabel } = weekLabels(currentWeekStart);

  /** 🔹 Geometria da grade: começo, altura e posição da hora atual */
  const gridStartMin = toMinutes(displayedHours[0] ?? DEFAULT_START_HOUR);
  const gridEndMin = gridStartMin + displayedHours.length * 30;
  const gridHeight = displayedHours.length * SLOT_HEIGHT_PX;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const nowTop =
    nowMin >= gridStartMin && nowMin <= gridEndMin
      ? ((nowMin - gridStartMin) / 30) * SLOT_HEIGHT_PX
      : null;

  // Ao abrir a semana atual, rola a grade até perto da hora atual (com uma
  // hora de folga acima). Só na troca de semana — não a cada minuto, pra não
  // puxar a tela de quem está rolando.
  const bodyRef = useRef<HTMLDivElement>(null);
  const showsToday =
    ymd(currentWeekStart) <= today && today <= ymd(addDays(currentWeekStart, 6));
  useEffect(() => {
    const body = bodyRef.current;
    if (!body || !showsToday || nowTop === null) return;
    body.scrollTop = Math.max(0, nowTop - 2 * SLOT_HEIGHT_PX);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- de propósito: só ao trocar de semana
  }, [currentWeekStart, showsToday]);

  /**
   * 🔹 Horário livre sob o mouse (pra mostrar o "+ 14:00" antes do clique).
   * Só horários que ainda não terminaram — no passado não se agenda.
   */
  const [hoverSlot, setHoverSlot] = useState<{
    dateStr: string;
    index: number;
    occupied: boolean; // o horário já tem reunião: o "+" aparece só na faixa livre
  } | null>(null);

  /** Reuniões do dia que ocupam (mesmo que em parte) a meia hora de índice `index` */
  const meetingsInSlot = (dateStr: string, index: number) => {
    const slotStart = toMinutes(displayedHours[index]);
    return weekMeetings.filter(
      (m) =>
        m.meetingDate === dateStr &&
        toMinutes(m.timeStart) < slotStart + 30 &&
        toMinutes(m.timeEnd) > slotStart
    );
  };

  /** Primeira sala física sem reunião naquele horário (undefined se todas ocupadas) */
  const freeRoomInSlot = (dateStr: string, index: number) => {
    const taken = new Set(meetingsInSlot(dateStr, index).map((m) => m.meetingRoom));
    return PHYSICAL_ROOMS.find((room) => !taken.has(room));
  };

  /** Índice da meia hora (em displayedHours) na altura do evento, ou null */
  const slotIndexAt = (e: React.MouseEvent<HTMLDivElement>): number | null => {
    const rect = e.currentTarget.getBoundingClientRect();
    const index = Math.floor((e.clientY - rect.top) / SLOT_HEIGHT_PX);
    return index >= 0 && index < displayedHours.length ? index : null;
  };

  const isSlotPast = (dateStr: string, index: number) =>
    dateStr < today ||
    (dateStr === today && toMinutes(displayedHours[index]) + 30 <= nowMin);

  const handleColumnMouseMove = (e: React.MouseEvent<HTMLDivElement>, dateStr: string) => {
    const overBlock = (e.target as HTMLElement).closest(".week-block");
    const index = overBlock ? null : slotIndexAt(e);
    const next =
      onSlotClick && index !== null && !isSlotPast(dateStr, index)
        ? { dateStr, index, occupied: meetingsInSlot(dateStr, index).length > 0 }
        : null;
    setHoverSlot((current) =>
      current?.dateStr === next?.dateStr &&
      current?.index === next?.index &&
      current?.occupied === next?.occupied
        ? current
        : next
    );
  };

  /** Clique na coluna: horário livre e futuro abre o agendamento; senão só seleciona o dia */
  const handleColumnClick = (e: React.MouseEvent<HTMLDivElement>, dateStr: string) => {
    const index = slotIndexAt(e);
    if (onSlotClick && index !== null && !isSlotPast(dateStr, index)) {
      onSlotClick(dateStr, displayedHours[index], freeRoomInSlot(dateStr, index));
    } else {
      onDayClick?.(dateStr);
    }
  };

  /**
   * 🔹 Painel de exibição (engrenagem no fim da barra): "Seg–Sex | Semana" e o
   * intervalo de horas. São ajustes que quase nunca mudam — ficam guardados
   * atrás de um ícone pra não competir com a navegação da semana, que se usa
   * o tempo todo. Fecha ao clicar fora ou com Esc.
   */
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!settingsOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!settingsRef.current?.contains(e.target as Node)) setSettingsOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSettingsOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [settingsOpen]);

  // O ícone não mostra o que está valendo — a dica ao passar o mouse mostra
  const settingsSummary = `Exibição: ${weekdaysOnly ? "Seg–Sex" : "Semana inteira"} · ${startHour}–${endHour}${
    rangeExpanded ? ` (ampliado para ${displayedHours[0]}–${displayedHours[displayedHours.length - 1]})` : ""
  }`;

  const weekTools = (
    <div className="week-settings" ref={settingsRef}>
      <button
        type="button"
        className="week-settings-btn"
        onClick={() => setSettingsOpen((open) => !open)}
        aria-expanded={settingsOpen}
        aria-haspopup="dialog"
        aria-label="Exibição da semana"
        title={settingsSummary}
      >
        <span aria-hidden="true">⚙</span>
        {/* Ponto âmbar: a grade foi ampliada além do intervalo escolhido */}
        {rangeExpanded && <span className="week-settings-flag" aria-hidden="true" />}
      </button>

      {settingsOpen && (
        <div className="week-settings-panel" role="dialog" aria-label="Exibição da semana">
          <div className="week-settings-row">
            <span className="week-settings-label">Dias</span>
            <div className="week-days-toggle" role="group" aria-label="Dias exibidos">
              <button
                type="button"
                aria-pressed={weekdaysOnly}
                onClick={() => handleWeekdaysChange(true)}
                title={
                  weekdaysOnly && weekendHasMeetings
                    ? "Sábado/domingo aparecem porque têm reunião marcada nesta semana"
                    : "Esconder sábado e domingo"
                }
              >
                Seg–Sex
              </button>
              <button
                type="button"
                aria-pressed={!weekdaysOnly}
                onClick={() => handleWeekdaysChange(false)}
              >
                Semana
              </button>
            </div>
          </div>

          {/* 🔹 Intervalo de horas exibido */}
          <div className="week-settings-row">
            <span className="week-settings-label">Horário exibido</span>
            <div className="calendar-hour-range">
              <select
                value={startHour}
                onChange={(e) => handleStartChange(e.target.value)}
                aria-label="Início do intervalo de horas"
              >
                {allHours.map((h) => (
                  <option key={h}>{h}</option>
                ))}
              </select>
              <span aria-hidden="true">–</span>
              <select
                value={endHour}
                onChange={(e) => handleEndChange(e.target.value)}
                aria-label="Fim do intervalo de horas"
              >
                {allHours.map((h) => (
                  <option key={h}>{h}</option>
                ))}
              </select>
            </div>
          </div>

          {rangeExpanded && (
            <p className="calendar-hour-range-note">
              A grade foi ampliada para {displayedHours[0]}–
              {displayedHours[displayedHours.length - 1]} porque há reunião nesta
              semana fora do horário escolhido.
            </p>
          )}
        </div>
      )}
    </div>
  );

  return (
    <>
      <RoomLegend
        selectedRoom={selectedRoom}
        onToggle={onRoomToggle}
        tools={weekTools}
        periodNav={{
          label: weekLabel,
          shortLabel: weekShortLabel,
          onPrev: prevWeek,
          onNext: nextWeek,
          onToday: goToToday,
          prevAriaLabel: "Semana anterior",
          nextAriaLabel: "Próxima semana",
          todayAriaLabel: "Ir para a semana atual",
        }}
      />

      <div className="weekly-calendar2v">
        {/* =================== GRADE DO CALENDÁRIO =================== */}
        <div
          className="calendar-grid2v"
          style={{
            "--week-days": dayIndexes.length,
            "--slot-height": `${SLOT_HEIGHT_PX}px`,
          } as React.CSSProperties}
        >

          {/* 🔹 Cabeçalho com os dias da semana */}
          <div className="calendar-header2v">
            {/* Coluna vazia (para alinhar com horários) */}
            <div className="calendar-time-col2v"></div>

            {dayIndexes.map((dayIdx) => {
              const date = addDays(currentWeekStart, dayIdx);
              const dateStr = ymd(date);
              let headClass = "calendar-day-col2v";
              if (dateStr === today) headClass += " today";
              if (dateStr === selectedDate) headClass += " selected";

              return (
                <div
                  key={dayIdx}
                  className={headClass}
                  onClick={() => onDayClick?.(dateStr)}
                >
                  {/* Numa linha só ("Seg 30/11"): libera ~15px de altura pra grade */}
                  {DAY_NAMES[dayIdx]}{" "}
                  {String(date.getDate()).padStart(2, "0")}/{String(date.getMonth() + 1).padStart(2, "0")}
                </div>
              );
            })}
          </div>

          {/* =================== CORPO DA GRADE ===================
              Uma coluna por dia, com as reuniões em blocos posicionados pelo
              horário (do início ao fim, sem repetir o título a cada meia
              hora). Reuniões ao mesmo tempo dividem a largura em faixas. */}
          <div className="calendar-body2v" ref={bodyRef}>
            <div className="week-columns">

              {/* Coluna da esquerda com os horários */}
              <div className="week-time-col" style={{ height: gridHeight }}>
                {displayedHours.map((time, i) => (
                  <span
                    key={time}
                    className={`week-time-label${time.endsWith(":30") ? " half" : ""}`}
                    style={{ top: i * SLOT_HEIGHT_PX }}
                  >
                    {time}
                  </span>
                ))}
              </div>

              {/* Colunas dos dias */}
              {dayIndexes.map((dayIdx) => {
                const date = addDays(currentWeekStart, dayIdx);
                const dateStr = ymd(date);
                const isToday = dateStr === today;

                let colClass = "week-day-col";
                if (isToday) colClass += " today";
                if (dateStr < today) colClass += " past-day";

                const dayMeetings = layoutDay(
                  weekMeetings.filter((m) => m.meetingDate === dateStr)
                );

                return (
                  <div
                    key={dayIdx}
                    className={colClass}
                    style={{ height: gridHeight }}
                    onClick={(e) => handleColumnClick(e, dateStr)}
                    onMouseMove={(e) => handleColumnMouseMove(e, dateStr)}
                    onMouseLeave={() => setHoverSlot(null)}
                  >
                    {/* "+ 14:00" no horário livre sob o mouse */}
                    {hoverSlot?.dateStr === dateStr && (
                      <div
                        className={`week-slot-hover${hoverSlot.occupied ? " week-slot-hover--gutter" : ""}`}
                        style={{
                          top: hoverSlot.index * SLOT_HEIGHT_PX,
                          height: SLOT_HEIGHT_PX,
                        }}
                      >
                        {hoverSlot.occupied ? "+" : `+ ${displayedHours[hoverSlot.index]}`}
                      </div>
                    )}

                    {/* Hoje: o que já passou fica cinza, e a linha vermelha
                        marca a hora atual (atualizada a cada minuto) */}
                    {isToday && nowTop !== null && (
                      <>
                        <div className="week-past-shade" style={{ height: nowTop }} />
                        <div className="week-now-line" style={{ top: nowTop }} />
                      </>
                    )}

                    {dayMeetings.map(({ meeting: m, startMin, endMin, lane, lanes }) => {
                      const roomColor = getRoomColor(m.meetingRoom);
                      const top = ((startMin - gridStartMin) / 30) * SLOT_HEIGHT_PX;
                      const height = ((endMin - startMin) / 30) * SLOT_HEIGHT_PX;
                      const blockHeight = Math.max(height - 2, 14);
                      const { lines, showTime } = blockTextFit(blockHeight);
                      const isPast =
                        dateStr < today ||
                        (dateStr === today && toMinutes(m.timeEnd) <= nowMin);

                      let blockClass = "week-block";
                      if (isOnlineMeeting(m.meetingRoom)) blockClass += " online";
                      if (isPast) blockClass += " past";
                      // Filtro da legenda: as outras salas ficam apagadas, sem
                      // sumir — continua dando pra ver que o horário tem reunião
                      if (selectedRoom && m.meetingRoom !== selectedRoom) blockClass += " dimmed";
                      // Na última coluna, o bloco aberto pelo mouse cresce pra
                      // esquerda, senão sairia da grade pela direita
                      if (dayIdx === dayIndexes[dayIndexes.length - 1]) blockClass += " opens-left";

                      return (
                        <div
                          key={m.id}
                          className={blockClass}
                          // Posição e tamanho em variáveis CSS: o :hover do CSS
                          // precisa poder trocá-los pra abrir o bloco
                          style={{
                            top: top + 1,
                            "--block-h": `${blockHeight}px`,
                            // As faixas dividem a largura menos a faixa livre da direita
                            "--block-left": `calc((100% - ${WEEK_GUTTER_PX}px) * ${lane / lanes} + 2px)`,
                            "--block-right": `calc((100% - ${WEEK_GUTTER_PX}px) * ${(lanes - lane - 1) / lanes} + ${WEEK_GUTTER_PX + 2}px)`,
                            "--block-w": `calc((100% - ${WEEK_GUTTER_PX}px) / ${lanes} - 4px)`,
                            "--title-lines": lines,
                            borderLeftColor: roomColor,
                            // Tom claro da sala sobre branco (sólido, pra não
                            // misturar com o cinza do passado ou o azul de hoje)
                            background: `linear-gradient(${roomColor}26, ${roomColor}26), #fff`,
                          } as React.CSSProperties}
                          // Clique na reunião: mostra o dia no painel da direita
                          // (não abre agendamento por cima dela)
                          onClick={(e) => {
                            e.stopPropagation();
                            onDayClick?.(dateStr);
                          }}
                        >
                          <div className="week-block-head">
                            <span
                              className="week-block-badge"
                              style={{ backgroundColor: roomColor }}
                              aria-label={m.meetingRoom}
                            >
                              {getRoomInitial(m.meetingRoom)}
                            </span>
                            <span className="week-block-title">{m.title}</span>
                          </div>
                          {/* Horário: visível quando cabe; senão só com o bloco aberto pelo mouse */}
                          <span className={`week-block-time${showTime ? "" : " week-block-time--hover-only"}`}>
                            {m.timeStart.slice(0, 5)}–{m.timeEnd.slice(0, 5)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                );
              })}

            </div>
          </div>
        </div>
      </div>
    </>
  );
}
