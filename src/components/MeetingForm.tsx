"use client";

import { useState, useEffect, useMemo } from "react";
import { createMeeting, updateMeeting } from "@/services/meetingService";
import { MeetingRequest, MeetingResponse } from "@/models/Meetings";
import { ONLINE_ROOM, PHYSICAL_ROOMS, getRoomColor, isOnlineMeeting } from "@/utils/roomStyles";
import { todayYmd } from "@/utils/dateUtils";
import { useHolidays } from "@/hooks/useHolidays";
import { affects, holidayKindText } from "@/utils/holidayLookup";
import RoomDayTimeline, {
  TIMELINE_FIRST_MIN,
  TIMELINE_LAST_MIN,
  fromMinutes,
  toMinutes,
} from "./RoomDayTimeline";
import "./styles/MeetingForm.css";

const DEFAULT_ROOM = PHYSICAL_ROOMS[0];
const DEFAULT_DURATION_MIN = 60;

/** Horários de 07:30 até 18:30 em intervalos de 30 minutos. */
const ALL_TIMES: string[] = [];
for (let m = TIMELINE_FIRST_MIN; m <= TIMELINE_LAST_MIN; m += 30) ALL_TIMES.push(fromMinutes(m));
const START_TIMES = ALL_TIMES.slice(0, -1);

const formatDuration = (min: number) => {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} min`;
  return m ? `${h}h${m}` : `${h}h`;
};

type MeetingFormProps = {
  onMeetingAdded: () => void;          // 🔹 Callback para atualizar lista após salvar
  isBlocked: boolean;                  // 🔹 Bloqueia o formulário se usuário não estiver logado
  userId?: number;                     // 🔹 ID do usuário logado
  editMeeting?: MeetingResponse | null;// 🔹 Dados da reunião sendo editada (opcional)
  onCancelEdit?: () => void;           // 🔹 Cancelar / fechar
  selectedDate?: string | null;        // 🔹 Data clicada no calendário
  initialTimeStart?: string | null;    // 🔹 Horário clicado na semanal ("HH:mm") — preenche início e fim
  initialRoom?: string | null;         // 🔹 Sala física livre naquele horário — já vem selecionada
  meetings?: MeetingResponse[];        // 🔹 Reuniões já carregadas — mostram sala livre/ocupada antes de salvar
};

/**
 * Formulário de agendamento (opção D do runbook da agenda semanal):
 * título; data à esquerda e início–término à direita na mesma linha;
 * Presencial ou Online; no Presencial, as salas com "Livre"/"Ocupada" no
 * horário escolhido e a linha do tempo do dia atrás de um botão — que abre
 * sozinha quando a sala escolhida está ocupada. O conflito é mostrado antes
 * de salvar, com as reuniões que a agenda já tem carregadas; o backend
 * continua checando do mesmo jeito.
 */
export default function MeetingForm({
  onMeetingAdded,
  isBlocked,
  userId,
  editMeeting,
  onCancelEdit,
  selectedDate,
  initialTimeStart,
  initialRoom,
  meetings = [],
}: MeetingFormProps) {
  const [title, setTitle] = useState("");
  const [meetingRoom, setMeetingRoom] = useState(DEFAULT_ROOM); // Sala escolhida, ou "ONLINE"
  // Última sala física escolhida — ao voltar de Online para Presencial, reabre nela.
  const [lastPhysicalRoom, setLastPhysicalRoom] = useState(DEFAULT_ROOM);
  const [meetingDate, setMeetingDate] = useState("");
  const [timeStart, setTimeStart] = useState("");
  const [timeEnd, setTimeEnd] = useState("");
  // null = automático (abre sozinha no conflito); true/false = a pessoa escolheu.
  const [timelineOpen, setTimelineOpen] = useState<boolean | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ title?: string; date?: string; time?: string }>({});
  const [serverError, setServerError] = useState("");
  const [saving, setSaving] = useState(false);
  // Data e início para os quais já se perguntou "marcar mesmo assim?" no feriado
  const [holidayAskedFor, setHolidayAskedFor] = useState<string | null>(null);

  const isOnline = isOnlineMeeting(meetingRoom);

  const clearFields = () => {
    setTitle("");
    setMeetingRoom(DEFAULT_ROOM);
    setLastPhysicalRoom(DEFAULT_ROOM);
    setMeetingDate("");
    setTimeStart("");
    setTimeEnd("");
    setTimelineOpen(null);
    setFieldErrors({});
    setServerError("");
  };

  /** 🔹 Modo edição: preenche os campos com a reunião */
  useEffect(() => {
    if (editMeeting) {
      setTitle(editMeeting.title || "");
      const room = editMeeting.meetingRoom || DEFAULT_ROOM;
      setMeetingRoom(room);
      setLastPhysicalRoom(isOnlineMeeting(room) ? DEFAULT_ROOM : room);
      setMeetingDate(editMeeting.meetingDate || "");
      setTimeStart(editMeeting.timeStart?.substring(0, 5) || "");
      setTimeEnd(editMeeting.timeEnd?.substring(0, 5) || "");
      setTimelineOpen(null);
      setFieldErrors({});
      setServerError("");
    } else {
      clearFields();
    }
  }, [editMeeting]);

  /** 🔹 Data clicada no calendário */
  useEffect(() => {
    if (selectedDate && !editMeeting) setMeetingDate(selectedDate);
  }, [selectedDate, editMeeting]);

  /** 🔹 Horário clicado na semanal: início = horário clicado, fim = meia hora depois */
  useEffect(() => {
    if (!initialTimeStart || editMeeting) return;
    const startIndex = ALL_TIMES.indexOf(initialTimeStart);
    if (startIndex === -1 || startIndex === ALL_TIMES.length - 1) return;
    setTimeStart(initialTimeStart);
    setTimeEnd(ALL_TIMES[startIndex + 1]);
  }, [initialTimeStart, editMeeting]);

  /** 🔹 Sala livre no horário clicado (semanal) */
  useEffect(() => {
    if (!initialRoom || editMeeting || !PHYSICAL_ROOMS.includes(initialRoom)) return;
    setMeetingRoom(initialRoom);
    setLastPhysicalRoom(initialRoom);
  }, [initialRoom, editMeeting]);

  /** 🔹 Reuniões do dia escolhido, sem a que está sendo editada */
  const dayMeetings = useMemo(
    () =>
      meetingDate
        ? meetings.filter((m) => m.meetingDate === meetingDate && m.id !== editMeeting?.id)
        : [],
    [meetings, meetingDate, editMeeting]
  );

  const hasTime = !!timeStart && !!timeEnd;

  /** Reunião que ocupa a sala no horário — mesma regra do backend (início < fim do outro e fim > início do outro). */
  const busyMeeting = (room: string): MeetingResponse | undefined => {
    if (!hasTime || isOnlineMeeting(room)) return undefined;
    const s = toMinutes(timeStart);
    const e = toMinutes(timeEnd);
    return dayMeetings.find(
      (m) => m.meetingRoom === room && toMinutes(m.timeStart) < e && toMinutes(m.timeEnd) > s
    );
  };

  const conflict = isOnline ? undefined : busyMeeting(meetingRoom);
  const showTimeline = !isOnline && !!meetingDate && (timelineOpen ?? !!conflict);
  const durationMin = hasTime ? toMinutes(timeEnd) - toMinutes(timeStart) : 0;
  const endTimes = timeStart ? ALL_TIMES.filter((t) => t > timeStart) : ALL_TIMES.slice(1);
  const todayDate = todayYmd();

  /**
   * 🔹 Feriado (1.7.0): avisa assim que a data é escolhida e, ao salvar uma
   * reunião que cai dentro dele, pergunta antes ("Marcar mesmo assim?"). O
   * backend aceita: quem decide é a pessoa. Na edição de uma reunião que já
   * estava nesse feriado, só o aviso, sem perguntar de novo.
   */
  const holidays = useHolidays(meetingDate ? [Number(meetingDate.slice(0, 4))] : []);
  const holiday = meetingDate ? holidays.get(meetingDate) : undefined;
  const onHoliday = !!holiday && (timeStart ? affects(holiday, timeStart) : holiday.until === null);
  const alreadyOnHoliday =
    !!editMeeting && editMeeting.meetingDate === meetingDate && affects(holiday, editMeeting.timeStart);
  const holidayKey = `${meetingDate}|${timeStart}`;
  const askingHoliday = onHoliday && !alreadyOnHoliday && holidayAskedFor === holidayKey;
  const holidayDay = meetingDate.split("-").reverse().slice(0, 2).join("/");

  const clearErrors = () => {
    if (serverError) setServerError("");
  };

  /** Troca o início mantendo a duração (padrão 1h), sem passar de 18:30. */
  const changeStart = (start: string) => {
    const keep = hasTime ? durationMin : DEFAULT_DURATION_MIN;
    const end = Math.min(toMinutes(start) + keep, TIMELINE_LAST_MIN);
    setTimeStart(start);
    setTimeEnd(fromMinutes(end));
    setFieldErrors((f) => ({ ...f, time: undefined }));
    clearErrors();
  };

  const chooseRoom = (room: string) => {
    setMeetingRoom(room);
    if (!isOnlineMeeting(room)) setLastPhysicalRoom(room);
    clearErrors();
  };

  const setOnline = (online: boolean) => {
    setMeetingRoom(online ? ONLINE_ROOM : lastPhysicalRoom);
    clearErrors();
  };

  /** Clique na linha do tempo: escolhe sala e início, mantendo a duração. */
  const pickFromTimeline = (room: string, start: string) => {
    chooseRoom(room);
    changeStart(start);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submit(false);
  };

  /** Valida e salva. holidayConfirmed = a pessoa já respondeu "Marcar mesmo assim". */
  const submit = async (holidayConfirmed: boolean) => {
    if (saving) return;

    if (!userId) {
      setServerError("Faça login para agendar uma reunião.");
      return;
    }

    const errors: typeof fieldErrors = {};
    if (!title.trim()) errors.title = "Dê um título para a reunião.";
    if (!meetingDate) errors.date = "Escolha a data.";
    if (!hasTime) errors.time = "Escolha o horário de início e de término.";
    else if (timeStart >= timeEnd) errors.time = "O término deve ser depois do início.";
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0 || conflict) return;

    if (onHoliday && !alreadyOnHoliday && !holidayConfirmed) {
      setHolidayAskedFor(holidayKey);
      return;
    }

    const meeting: MeetingRequest = {
      title: title.trim(),
      meetingRoom,
      meetingDate,
      timeStart,
      timeEnd,
    };

    setSaving(true);
    try {
      if (editMeeting) await updateMeeting(editMeeting.id, meeting);
      else await createMeeting(meeting);
      clearFields();
      onMeetingAdded(); // o pai fecha a janela e mostra a confirmação
    } catch (error) {
      setServerError(error instanceof Error ? error.message : "Erro ao salvar reunião.");
    } finally {
      setSaving(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLFormElement>) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      e.currentTarget.requestSubmit();
    }
  };

  const roomStatus = (room: string) => {
    if (!meetingDate || !hasTime) return { text: "Escolha data e horário", busy: undefined };
    const busy = busyMeeting(room);
    return busy
      ? { text: `Ocupada ${busy.timeStart.slice(0, 5)}–${busy.timeEnd.slice(0, 5)}`, busy }
      : { text: "Livre", busy: undefined };
  };

  return (
    <form className="meeting-form" onSubmit={handleSubmit} onKeyDown={handleKeyDown} noValidate>
      <div className="meeting-form-body">
        <p className="meeting-form-kicker">{editMeeting ? "Editar reunião" : "Nova reunião"}</p>

        {serverError && (
          <p className="meeting-form-banner" role="alert">
            <b>Não foi possível salvar</b>
            {serverError}
          </p>
        )}

        {/* 🔹 Título */}
        <div className="meeting-form-title-wrap">
          <input
            id="meetingTitle"
            className={`meeting-form-title${fieldErrors.title ? " is-invalid" : ""}`}
            type="text"
            placeholder="Adicionar título"
            aria-label="Título"
            aria-invalid={!!fieldErrors.title}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (fieldErrors.title) setFieldErrors((f) => ({ ...f, title: undefined }));
              clearErrors();
            }}
            disabled={isBlocked}
            autoFocus={!isBlocked}
          />
          {fieldErrors.title && <p className="meeting-form-error">⚠ {fieldErrors.title}</p>}
        </div>

        {/* 🔹 Data (esquerda) e horário (direita) */}
        <div className="meeting-form-row">
          <CalendarIcon />
          <div className="meeting-form-row-main">
            <div className="meeting-form-when">
              <input
                id="meetingDate"
                className="meeting-form-field"
                type="date"
                aria-label="Data"
                value={meetingDate}
                min={todayDate}
                onChange={(e) => {
                  setMeetingDate(e.target.value);
                  setFieldErrors((f) => ({ ...f, date: undefined }));
                  clearErrors();
                }}
                disabled={isBlocked}
              />
              <div className="meeting-form-times">
                <select
                  id="meetingTimeStart"
                  className="meeting-form-field"
                  aria-label="Início"
                  value={timeStart}
                  onChange={(e) => changeStart(e.target.value)}
                  disabled={isBlocked}
                >
                  {!timeStart && <option value="">Início</option>}
                  {START_TIMES.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
                <span className="meeting-form-dash">–</span>
                <select
                  id="meetingTimeEnd"
                  className="meeting-form-field"
                  aria-label="Término"
                  value={timeEnd}
                  onChange={(e) => {
                    setTimeEnd(e.target.value);
                    setFieldErrors((f) => ({ ...f, time: undefined }));
                    clearErrors();
                  }}
                  disabled={isBlocked || !timeStart}
                >
                  {!timeEnd && <option value="">Término</option>}
                  {endTimes.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
                <span className="meeting-form-duration">{hasTime ? formatDuration(durationMin) : ""}</span>
              </div>
            </div>
            {(fieldErrors.date || fieldErrors.time) && (
              <p className="meeting-form-error">⚠ {fieldErrors.date ?? fieldErrors.time}</p>
            )}
            {holiday && (
              <p className={`meeting-form-holiday${onHoliday ? "" : " is-outside"}`}>
                {holidayDay} é <b>{holiday.title}</b> · {holidayKindText(holiday).toLowerCase()}.
                {!onHoliday && timeStart && " Este horário fica fora dele."}
              </p>
            )}
          </div>
        </div>

        {/* 🔹 Local */}
        <div className="meeting-form-row">
          <PinIcon />
          <div className="meeting-form-row-main">
            <div className="location-toggle" role="group" aria-label="Local">
              <button
                type="button"
                id="meetingLocationPresencial"
                aria-pressed={!isOnline}
                onClick={() => setOnline(false)}
                disabled={isBlocked}
              >
                Presencial
              </button>
              <button
                type="button"
                id="meetingLocationOnline"
                aria-pressed={isOnline}
                onClick={() => setOnline(true)}
                disabled={isBlocked}
              >
                Online
              </button>
            </div>

            {isOnline ? (
              <p className="location-hint">
                Nenhuma sala será reservada. O horário não fica bloqueado.
              </p>
            ) : (
              <>
                <div className="room-cards" role="group" aria-label="Sala">
                  {PHYSICAL_ROOMS.map((room) => {
                    const status = roomStatus(room);
                    const selected = meetingRoom === room;
                    return (
                      <button
                        key={room}
                        type="button"
                        className={`room-card${status.busy ? " is-busy" : ""}`}
                        style={{ ["--rc" as string]: getRoomColor(room) }}
                        aria-pressed={selected}
                        disabled={isBlocked || (!!status.busy && !selected)}
                        title={status.busy ? status.busy.title : undefined}
                        onClick={() => chooseRoom(room)}
                      >
                        <b>
                          {room}
                          {selected && <span className="room-card-check" aria-hidden="true">✓</span>}
                        </b>
                        <span>{status.text}</span>
                      </button>
                    );
                  })}
                </div>

                {conflict && (
                  <p className="meeting-form-error" role="alert">
                    ⚠ A {meetingRoom} já tem “{conflict.title}” das {conflict.timeStart.slice(0, 5)} às{" "}
                    {conflict.timeEnd.slice(0, 5)}. Escolha outra sala ou outro horário.
                  </p>
                )}

                {meetingDate && (
                  <button
                    type="button"
                    className="meeting-form-link"
                    aria-expanded={showTimeline}
                    onClick={() => setTimelineOpen(!showTimeline)}
                  >
                    {showTimeline ? "▴ Ocultar linha do tempo" : "▾ Ver linha do tempo do dia"}
                  </button>
                )}

                {showTimeline && (
                  <RoomDayTimeline
                    dayMeetings={dayMeetings}
                    selection={hasTime ? { room: meetingRoom, start: timeStart, end: timeEnd } : null}
                    conflict={!!conflict}
                    disabled={isBlocked}
                    onPick={pickFromTimeline}
                  />
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {!isBlocked && askingHoliday && holiday && (
        <div className="meeting-form-footer meeting-form-footer--holiday" role="alert">
          <p>
            ⚠ {holidayDay} é {holiday.title}. Marcar a reunião mesmo assim?
          </p>
          <button type="button" className="btn-cancel" onClick={() => setHolidayAskedFor(null)}>
            Voltar
          </button>
          <button type="button" className="btn-submit" onClick={() => submit(true)} disabled={saving}>
            {saving ? "Salvando…" : "Marcar mesmo assim"}
          </button>
        </div>
      )}

      {!isBlocked && !askingHoliday && (
        <div className="meeting-form-footer">
          {onCancelEdit && (
            <button type="button" className="btn-cancel" onClick={onCancelEdit}>
              Cancelar
            </button>
          )}
          <button
            type="submit"
            className="btn-submit"
            disabled={saving || !!conflict}
            title={conflict ? "Escolha uma sala livre ou outro horário" : undefined}
          >
            {saving ? "Salvando…" : editMeeting ? "Salvar alterações" : "Salvar"}
          </button>
        </div>
      )}
    </form>
  );
}

function CalendarIcon() {
  return (
    <svg className="meeting-form-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </svg>
  );
}

function PinIcon() {
  return (
    <svg className="meeting-form-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </svg>
  );
}
