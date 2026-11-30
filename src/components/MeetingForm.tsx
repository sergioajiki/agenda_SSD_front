"use client";

import { useState, useEffect } from "react";
import { createMeeting, updateMeeting } from "@/services/meetingService";
import { MeetingRequest, MeetingResponse } from "@/models/Meetings";
import { ONLINE_ROOM, PHYSICAL_ROOMS, isOnlineMeeting } from "@/utils/roomStyles";
import { todayYmd } from "@/utils/dateUtils";
import "./styles/MeetingForm.css";

const DEFAULT_ROOM = PHYSICAL_ROOMS[0];

type MeetingFormProps = {
  onMeetingAdded: () => void;          // 🔹 Callback para atualizar lista após salvar
  isBlocked: boolean;                  // 🔹 Bloqueia o formulário se usuário não estiver logado
  userId?: number;                     // 🔹 ID do usuário logado
  editMeeting?: MeetingResponse | null;// 🔹 Dados da reunião sendo editada (opcional)
  onCancelEdit?: () => void;           // 🔹 Função chamada ao cancelar edição
  selectedDate?: string | null;        // 🔹 Data clicada no calendário
  initialTimeStart?: string | null;    // 🔹 Horário clicado na semanal ("HH:mm") — preenche início e fim
  initialRoom?: string | null;         // 🔹 Sala física livre naquele horário — já vem selecionada
};

export default function MeetingForm({
  onMeetingAdded,
  isBlocked,
  userId,
  editMeeting,
  onCancelEdit,
  selectedDate,
  initialTimeStart,
  initialRoom,
}: MeetingFormProps) {
  /** 🔹 Estados controlados */
  const [title, setTitle] = useState("");           // Título da reunião
  const [meetingRoom, setMeetingRoom] = useState(DEFAULT_ROOM); // Sala escolhida, ou "ONLINE"
  // Última sala física escolhida — ao voltar de Online para Presencial, o
  // select reabre nela em vez de pular de volta para a primeira da lista.
  const [lastPhysicalRoom, setLastPhysicalRoom] = useState(DEFAULT_ROOM);
  const isOnline = isOnlineMeeting(meetingRoom);
  const [meetingDate, setMeetingDate] = useState("");       // Data da reunião
  const [timeStart, setTimeStart] = useState("");           // Horário de início
  const [timeEnd, setTimeEnd] = useState("");               // Horário de término
  const [message, setMessage] = useState<{
    text: string;
    type: "success" | "error" | "warning" | "";
  }>({ text: "", type: "" });  // Exibe mensagens temporárias (success | error | warning)

  /** 🔹 Gera os horários disponíveis de 07:30 até 18:30 em intervalos de 30 minutos */
  const generateTimeOptions = () => {
    const times: string[] = [];
    let hour = 7;
    let minute = 30;
    while (hour < 19) {
      times.push(`${String(hour).padStart(2, "0")}:${minute === 0 ? "00" : "30"}`);
      minute += 30;
      if (minute === 60) {
        minute = 0;
        hour++;
      }
    }
    return times;
  };
  const allTimes = generateTimeOptions();

  /** 🔹 Limpa os campos do formulário (não notifica o pai) */
  const clearFields = () => {
    setTitle("");
    setMeetingRoom(DEFAULT_ROOM);
    setLastPhysicalRoom(DEFAULT_ROOM);
    setMeetingDate("");
    setTimeStart("");
    setTimeEnd("");
  };

  /** 🔹 Quando entra em modo edição, preenche os campos com os dados da reunião */
  useEffect(() => {
    if (editMeeting) {
      setTitle(editMeeting.title || "");
      const room = editMeeting.meetingRoom || DEFAULT_ROOM;
      setMeetingRoom(room);
      setLastPhysicalRoom(isOnlineMeeting(room) ? DEFAULT_ROOM : room);
      setMeetingDate(editMeeting.meetingDate || "");
      setTimeStart(editMeeting.timeStart?.substring(0, 5) || "");
      setTimeEnd(editMeeting.timeEnd?.substring(0, 5) || "");
    } else {
      clearFields(); // limpa tudo se não estiver editando
    }
  }, [editMeeting]);

  /** 🔹 Quando o usuário clica em um dia no calendário */
  useEffect(() => {
    if (selectedDate && !editMeeting) {
      setMeetingDate(selectedDate); // Preenche o campo de data automaticamente
    }
  }, [selectedDate, editMeeting]);

  /**
   * 🔹 Quando o modal abre a partir de um horário da semanal: início = horário
   * clicado e fim = meia hora depois. Só preenche o que existe nas opções do
   * formulário (07:30–18:30); fora disso, fica só a data.
   */
  useEffect(() => {
    if (!initialTimeStart || editMeeting) return;
    const startIndex = allTimes.indexOf(initialTimeStart);
    if (startIndex === -1) return;
    setTimeStart(initialTimeStart);
    setTimeEnd(allTimes[startIndex + 1] ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- allTimes é fixo
  }, [initialTimeStart, editMeeting]);

  /** 🔹 Sala livre no horário clicado (semanal): evita cair no conflito da sala padrão */
  useEffect(() => {
    if (!initialRoom || editMeeting || !PHYSICAL_ROOMS.includes(initialRoom)) return;
    setMeetingRoom(initialRoom);
    setLastPhysicalRoom(initialRoom);
  }, [initialRoom, editMeeting]);

  /** 🔹 Reseta o formulário após salvar (não notifica o pai) */
  const resetForm = () => {
    clearFields();
  };

  /** 🔹 Cancela a edição em andamento — limpa e avisa o pai */
  const cancelEdit = () => {
    clearFields();
    if (onCancelEdit) onCancelEdit();
  };

  /** 🔹 Troca entre Presencial (sala física) e Online (sem sala) */
  const setOnline = (online: boolean) => {
    setMeetingRoom(online ? ONLINE_ROOM : lastPhysicalRoom);
  };

  const handleRoomChange = (room: string) => {
    setMeetingRoom(room);
    setLastPhysicalRoom(room);
  };

  /** 🔹 Define a data mínima possível (hoje) */
  const todayDate = todayYmd();

  /** 🔹 Filtra os horários de término para mostrar apenas opções após o início */
  const filteredEndTimes = timeStart
    ? allTimes.filter((t) => t > timeStart)
    : allTimes;

  /** 🔹 Submissão do formulário */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Bloqueia se usuário não autenticado
    if (!userId) {
      setTempMessage("⚠️ Faça login para agendar uma reunião.", "warning");
      return;
    }

    // Valida intervalo de horários
    if (timeStart >= timeEnd) {
      setTempMessage("⚠️ O horário final deve ser posterior ao inicial.", "warning");
      return;
    }

    // Monta objeto para enviar ao backend — o dono da reunião é resolvido no
    // back a partir do token de quem está logado, não precisa mandar userId aqui.
    const meeting: MeetingRequest = {
      title,
      meetingRoom,
      meetingDate,
      timeStart,
      timeEnd,
    };

    try {
      // Se estiver editando, atualiza
      if (editMeeting) {
        await updateMeeting(editMeeting.id, meeting);
        setTempMessage("✅ Reunião atualizada com sucesso!", "success");
      }
      // Caso contrário, cria nova
      else {
        await createMeeting(meeting);
        setTempMessage("✅ Reunião cadastrada com sucesso!", "success");
      }

      onMeetingAdded(); // atualiza a lista
      resetForm(); // limpa o formulário            
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Erro ao salvar reunião.";
      setTempMessage("❌ " + msg, "error");
    }
  };

  /** 🔹 Mostra mensagem temporária e desaparece em 3s */
  const setTempMessage = (text: string, type: "success" | "error" | "warning") => {
    setMessage({ text, type });
    setTimeout(() => setMessage({ text: "", type: "" }), 3000);
  };
  return (
    <div className="meeting-form-container">
      <h3>{editMeeting ? "Editar Reunião" : "Agendar Reunião"}</h3>

      <form onSubmit={handleSubmit} className="meeting-form">
        {/* 🔹 Campo de título */}
        <label htmlFor="meetingTitle">Título</label>
        <input
          id="meetingTitle"
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          disabled={isBlocked}
          required
        />

        {/* 🔹 Campo de data (mínimo = hoje) */}
        <label htmlFor="meetingDate">Data</label>
        <input
          id="meetingDate"
          type="date"
          value={meetingDate}
          min={todayDate}
          onChange={(e) => setMeetingDate(e.target.value)}
          disabled={isBlocked}
          required
        />

        {/* 🔹 Seleção de horários */}
        <div className="time-row">
          <div className="time-field">
            <label htmlFor="meetingTimeStart">Início</label>
            <select
              id="meetingTimeStart"
              value={timeStart}
              onChange={(e) => {
                setTimeStart(e.target.value);
                setTimeEnd(""); // limpa término ao mudar início
              }}
              disabled={isBlocked}
              required
            >
              <option value="">Selecione</option>
              {allTimes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="time-field">
            <label htmlFor="meetingTimeEnd">Término</label>
            <select
              id="meetingTimeEnd"
              value={timeEnd}
              onChange={(e) => setTimeEnd(e.target.value)}
              disabled={isBlocked || !timeStart}
              required
            >
              <option value="">Selecione</option>
              {filteredEndTimes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 🔹 Local: Presencial (escolhe a sala) ou Online (não ocupa sala) */}
        <span className="meeting-form-label" id="meetingLocationLabel">Local</span>
        <div
          className="location-toggle"
          role="group"
          aria-labelledby="meetingLocationLabel"
        >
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
            Reunião online não ocupa sala. Pode haver outra no mesmo horário.
          </p>
        ) : (
          <>
            <label htmlFor="meetingRoom">Sala</label>
            <select
              id="meetingRoom"
              value={meetingRoom}
              onChange={(e) => handleRoomChange(e.target.value)}
              required
              disabled={isBlocked}
            >
              {PHYSICAL_ROOMS.map((room) => (
                <option key={room} value={room}>
                  {room}
                </option>
              ))}
            </select>
          </>
        )}


        {!isBlocked && (
          <div className="form-buttons">
            <button type="submit" className="btn-submit">
              {editMeeting ? "Atualizar" : "Cadastrar"}
            </button>
            {editMeeting && (
              <button type="button" className="btn-cancel" onClick={cancelEdit}>
                Cancelar
              </button>
            )}
          </div>
        )}

        {/* 🔹 Mensagem flutuante (não empurra conteúdo) */}
        {message.text && (
          <div className={`floating-message ${message.type}`}>{message.text}</div>
        )}
      </form>

    </div>
  );
}
