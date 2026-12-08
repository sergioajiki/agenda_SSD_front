"use client";

import { MeetingResponse } from "@/models/Meetings";
import { Holiday } from "@/models/Holiday";
import { getRoomColor, getRoomLabel } from "@/utils/roomStyles";
import { affects, meetingWarning } from "@/utils/holidayLookup";
import "./styles/MeetingRow.css";

type MeetingRowProps = {
  meeting: MeetingResponse;
  now: Date;
  userId?: number | null;
  userRole?: string | null;
  onDelete?: (id: number) => void;
  onEdit?: (meeting: MeetingResponse) => void;
  /** Feriado do dia da reunião (1.7.0): se ela cair dentro dele, ganha o ⚠ */
  holiday?: Holiday;
};

const hhmm = (time: string) => time.slice(0, 5);

/**
 * 🔹 Uma reunião na lista compacta do painel do dia (desde 1.5.0, no lugar
 * dos cartões). Horário à esquerda, faixa na cor da sala, título em até 2
 * linhas e "sala · quem marcou". O que já terminou fica apagado e o que está
 * acontecendo ganha o destaque "agora". Editar e excluir seguem as regras do
 * cartão antigo: só o dono ou um ADMIN, e não se edita o que já começou.
 */
export default function MeetingRow({ meeting, now, userId, userRole, onDelete, onEdit, holiday }: MeetingRowProps) {
  const onHoliday = affects(holiday, meeting.timeStart);
  const canModify = userId === meeting.userId || userRole === "ADMIN";
  const start = new Date(`${meeting.meetingDate}T${hhmm(meeting.timeStart)}`);
  const end = new Date(`${meeting.meetingDate}T${hhmm(meeting.timeEnd)}`);
  const started = start <= now;
  const ended = end <= now;
  const happening = started && !ended;

  const handleDeleteClick = () => {
    if (window.confirm(`Excluir a reunião "${meeting.title}"?`)) {
      onDelete?.(meeting.id);
    }
  };

  let rowClass = "meeting-row";
  if (ended) rowClass += " meeting-row--past";
  if (happening) rowClass += " meeting-row--now";

  return (
    <li
      className={rowClass}
      style={{ "--room-color": getRoomColor(meeting.meetingRoom) } as React.CSSProperties}
    >
      <span className="meeting-row-time">
        {hhmm(meeting.timeStart)}
        <small>{hhmm(meeting.timeEnd)}</small>
      </span>
      <span className="meeting-row-bar" aria-hidden="true" />
      <span className="meeting-row-body">
        <span className="meeting-row-title" title={meeting.title}>
          {meeting.title}
        </span>
        <span className="meeting-row-meta">
          {happening && <span className="meeting-row-now">agora</span>}
          {onHoliday && holiday && (
            <span className="meeting-row-holiday" title={meetingWarning(holiday)}>
              ⚠ feriado
            </span>
          )}
          {getRoomLabel(meeting.meetingRoom)} · {meeting.userName}
        </span>
      </span>

      {canModify && (onEdit || onDelete) && (
        <span className="meeting-row-actions">
          {onEdit && (
            <button
              type="button"
              onClick={() => onEdit(meeting)}
              disabled={started}
              title={started ? "Não é possível editar uma reunião que já começou" : "Editar reunião"}
              aria-label="Editar reunião"
            >
              ✏️
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={handleDeleteClick}
              title="Excluir reunião"
              aria-label="Excluir reunião"
            >
              🗑️
            </button>
          )}
        </span>
      )}
    </li>
  );
}
