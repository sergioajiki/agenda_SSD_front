"use client";

import { Fragment } from "react";
import { MeetingResponse } from "@/models/Meetings";
import { PHYSICAL_ROOMS, getRoomColor } from "@/utils/roomStyles";
import "./styles/RoomDayTimeline.css";

// Mesma faixa de horários do formulário de agendamento (07:30–18:30).
export const TIMELINE_FIRST_MIN = 7 * 60 + 30;
export const TIMELINE_LAST_MIN = 18 * 60 + 30;
const SLOT_MIN = 30;
const SLOTS = (TIMELINE_LAST_MIN - TIMELINE_FIRST_MIN) / SLOT_MIN;
const HOUR_LABELS = [8, 10, 12, 14, 16, 18];

export const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.slice(0, 5).split(":").map(Number);
  return h * 60 + m;
};

export const fromMinutes = (min: number) =>
  `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

const pct = (min: number) => {
  const clamped = Math.min(Math.max(min, TIMELINE_FIRST_MIN), TIMELINE_LAST_MIN);
  return ((clamped - TIMELINE_FIRST_MIN) / (TIMELINE_LAST_MIN - TIMELINE_FIRST_MIN)) * 100;
};

type Props = {
  /** Reuniões do dia escolhido (sem a que está sendo editada). */
  dayMeetings: MeetingResponse[];
  /** Horário/sala escolhidos no formulário, desenhados por cima. */
  selection: { room: string; start: string; end: string } | null;
  conflict: boolean;
  disabled?: boolean;
  /** Clique num horário de uma sala: o formulário escolhe a sala e o início. */
  onPick: (room: string, start: string) => void;
};

/**
 * Linha do tempo do dia no formulário de agendamento: uma linha por sala
 * física, com as reuniões já marcadas e o horário escolhido. Cada meia hora
 * é um botão — clicar escolhe a sala e o início (a duração é mantida).
 */
export default function RoomDayTimeline({ dayMeetings, selection, conflict, disabled, onPick }: Props) {
  return (
    <div className="room-timeline" role="group" aria-label="Linha do tempo do dia">
      <div className="room-timeline-inner">
        <div className="room-timeline-hours" aria-hidden="true">
          {HOUR_LABELS.map((h) => (
            <span key={h} style={{ left: `${pct(h * 60)}%` }}>
              {String(h).padStart(2, "0")}h
            </span>
          ))}
        </div>

        {PHYSICAL_ROOMS.map((room) => {
          const color = getRoomColor(room);
          const events = dayMeetings.filter((m) => m.meetingRoom === room);
          const selected = selection && selection.room === room ? selection : null;

          return (
            <Fragment key={room}>
              <div className="room-timeline-name">
                <span className="room-timeline-dot" style={{ background: color }} />
                {room}
              </div>
              <div
                className="room-timeline-track"
                style={{ gridTemplateColumns: `repeat(${SLOTS}, 1fr)`, ["--rc" as string]: color }}
              >
                {Array.from({ length: SLOTS }, (_, k) => {
                  const start = TIMELINE_FIRST_MIN + k * SLOT_MIN;
                  return (
                    <button
                      key={k}
                      type="button"
                      className={`room-timeline-slot${start % 60 === 0 ? " is-hour" : ""}`}
                      aria-label={`${room} às ${fromMinutes(start)}`}
                      onClick={() => onPick(room, fromMinutes(start))}
                      disabled={disabled}
                    />
                  );
                })}
                {events.map((m) => {
                  const left = pct(toMinutes(m.timeStart));
                  const width = pct(toMinutes(m.timeEnd)) - left;
                  return (
                    <span
                      key={m.id}
                      className="room-timeline-event"
                      style={{ left: `${left}%`, width: `${width}%` }}
                      title={`${m.timeStart.slice(0, 5)}–${m.timeEnd.slice(0, 5)} · ${m.title}`}
                    >
                      {m.title}
                    </span>
                  );
                })}
                {selected && (
                  <span
                    className={`room-timeline-selection${conflict ? " is-conflict" : ""}`}
                    style={{
                      left: `${pct(toMinutes(selected.start))}%`,
                      width: `${pct(toMinutes(selected.end)) - pct(toMinutes(selected.start))}%`,
                    }}
                  />
                )}
              </div>
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}
