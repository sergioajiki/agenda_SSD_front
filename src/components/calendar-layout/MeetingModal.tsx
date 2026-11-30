"use client";
import { useEffect } from "react";
import MeetingForm from "@/components/MeetingForm";
import { MeetingResponse } from "@/models/Meetings";

import "./MeetingModal.css";

type MeetingModalProps = {
  onClose: () => void;
  onMeetingAdded: () => void;
  isBlocked: boolean;
  userId?: number;
  editMeeting?: MeetingResponse | null;
  selectedDate?: string | null;
  initialTimeStart?: string | null; // horário clicado na semanal
  initialRoom?: string | null;      // sala livre naquele horário
  meetings?: MeetingResponse[];     // reuniões já carregadas — sala livre/ocupada no formulário
};

export default function MeetingModal({
  onClose,
  onMeetingAdded,
  isBlocked,
  userId,
  editMeeting,
  selectedDate,
  initialTimeStart,
  initialRoom,
  meetings,
}: MeetingModalProps) {
  /* Fecha o modal ao pressionar Esc */
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div className="meeting-modal-overlay" onClick={onClose}>
      <div className="meeting-modal" onClick={(e) => e.stopPropagation()}>
        <button
          className="meeting-modal-close"
          onClick={onClose}
          aria-label="Fechar"
        >
          ×
        </button>

        <MeetingForm
          onMeetingAdded={onMeetingAdded}
          isBlocked={isBlocked}
          userId={userId}
          editMeeting={editMeeting}
          onCancelEdit={onClose}
          selectedDate={selectedDate}
          initialTimeStart={initialTimeStart}
          initialRoom={initialRoom}
          meetings={meetings}
        />
      </div>
    </div>
  );
}
