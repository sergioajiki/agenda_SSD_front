"use client";

import CalendarLayout from "@/components/calendar-layout/CalendarLayout";
import TopBar from "@/components/calendar-layout/TopBar";
import MeetingModal from "@/components/calendar-layout/MeetingModal";
import CenterPanel from "@/components/calendar-layout/CenterPanel";
import RightPanel from "@/components/calendar-layout/RightPanel";
import FloatingMessage from "@/components/FloatingMessage";
import SessionEndedNotice from "@/components/SessionEndedNotice";
import SyncIndicator from "@/components/SyncIndicator";
import ForcedPasswordChangeModal from "@/components/ForcedPasswordChangeModal";

import { loginUser } from "@/services/authService";

import { useFloatingMessage } from "@/hooks/useFloatingMessage";
import { useAuth } from "@/hooks/useAuth";
import { useMeetings } from "@/hooks/useMeetings";
import { useEffect, useState } from "react";
import { useSessionValue } from "@/hooks/useSessionValue";
import { HolidayProvider } from "@/hooks/useHolidays";

export default function CalendarPage() {
  /* 🔹 Hook de mensagens flutuantes (global) */
  const { floatingMessage, showMessage } = useFloatingMessage();

  /* 🔹 Hook de autenticação */
  const { user, logout, setUser } = useAuth(showMessage);

  /* 🔹 Hook de reuniões */
  const {
    meetings,
    selectedDate,
    editingMeeting,
    syncStatus,
    setEditingMeeting,
    handleDayClick,
    handleDelete,
    handleEdit,
    fetchMeetings,
  } = useMeetings(user?.id, showMessage);

  /* 🔹 Alternância entre mensal/semanal — guardada na sessão da aba, para
   * voltar do monitoramento na mesma visão (1.6.0) */
  const [storedView, setStoredView] = useSessionValue("agenda_ssd_view", "monthly");
  const view: "monthly" | "weekly" = storedView === "weekly" ? "weekly" : "monthly";
  const setView = setStoredView as (v: "monthly" | "weekly") => void;

  /* 🔹 Abaixo de 768px o alternador some da barra (ver TopBar) — "Semana"
   * não tem tratamento próprio nessa largura ainda. Sem isto, alguém que
   * escolheu Semanal num tablet largo e girou pra retrato ficaria preso
   * na grade quebrada, sem nenhuma forma de voltar pro Mensal. */
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 768px)");
    const syncViewToWidth = () => {
      if (mq.matches) setView("monthly");
    };
    syncViewToWidth();
    mq.addEventListener("change", syncViewToWidth);
    return () => mq.removeEventListener("change", syncViewToWidth);
  }, [setView]);

  /* 🔹 Filtro por sala — ativado no painel do dia (RoomFilter) */
  const [selectedRoom, setSelectedRoom] = useState<string | null>(null);
  const toggleRoomFilter = (room: string) => {
    setSelectedRoom((prev) => (prev === room ? null : room));
  };

  /* 🔹 Espaço da barra de cima onde o mês/semana desenham a navegação
   * (PeriodNav, por portal). Estado, e não ref, para o calendário redesenhar
   * quando a barra montar. */
  const [periodSlot, setPeriodSlot] = useState<HTMLElement | null>(null);

  /* 🔹 Controla a abertura do modal de nova reunião (edição abre via editingMeeting) */
  const [isNewMeetingOpen, setIsNewMeetingOpen] = useState(false);
  // Horário clicado na semanal — o formulário abre com início/fim preenchidos
  const [newMeetingTime, setNewMeetingTime] = useState<string | null>(null);
  // Sala livre naquele horário — pré-selecionada, pra não cair em conflito
  const [newMeetingRoom, setNewMeetingRoom] = useState<string | null>(null);
  const isMeetingModalOpen = isNewMeetingOpen || !!editingMeeting;

  const closeMeetingModal = () => {
    setIsNewMeetingOpen(false);
    setNewMeetingTime(null);
    setNewMeetingRoom(null);
    setEditingMeeting(null);
  };

  /** "+ Agendar" — pela barra (timeStart null) ou por um horário livre da semanal */
  const openNewMeeting = (timeStart: string | null = null, room: string | null = null) => {
    if (!user) {
      showMessage("⚠️ Faça login para agendar uma reunião.", "warning");
      return;
    }
    setNewMeetingTime(timeStart);
    setNewMeetingRoom(room);
    setIsNewMeetingOpen(true);
  };

  /** "+" num dia da mensal: seleciona o dia e abre o agendamento com a data */
  const handleAddOnDay = (dateStr: string) => {
    handleDayClick(dateStr);
    openNewMeeting();
  };

  /** Clique num horário da semanal: seleciona o dia e abre o agendamento */
  const handleSlotClick = (dateStr: string, timeStart: string, room?: string) => {
    handleDayClick(dateStr);
    openNewMeeting(timeStart, room ?? null);
  };

  /**
   * 🔥 LOGIN ALINHADO AO LoginForm
   * (email: string, password: string) => Promise<void>
   */
  const login = async (email: string, password: string): Promise<void> => {
    const userData = await loginUser({ email, password });
    setUser(userData);
    showMessage("Login realizado com sucesso!", "success");
  };

  return (
    <HolidayProvider>
    {!user && <SessionEndedNotice />}
    {user?.mustChangePassword && (
      <ForcedPasswordChangeModal
        onSuccess={() => {
          setUser({ ...user, mustChangePassword: false });
          showMessage("✅ Senha definida! Você já pode usar o sistema.", "success");
        }}
      />
    )}
    <CalendarLayout
      top={
        <TopBar
          user={user}
          login={login}
          logout={logout}
          view={view}
          setView={setView}
          onNewMeeting={() => openNewMeeting()}
          showMessage={showMessage}
          periodSlotRef={setPeriodSlot}
        />
      }
      center={
        <CenterPanel
          view={view}
          meetings={meetings}
          onDayClick={handleDayClick}
          selectedRoom={selectedRoom}
          periodSlot={periodSlot}
          selectedDate={selectedDate}
          onSlotClick={handleSlotClick}
          // Sem login o "+" nem aparece (o botão "Agendar" da barra avisa)
          onAddMeeting={user ? handleAddOnDay : undefined}
        />
      }
      right={
        <RightPanel
          meetings={meetings}
          selectedDate={selectedDate}
          selectedRoom={selectedRoom}
          onRoomToggle={toggleRoomFilter}
          onDayClick={handleDayClick}
          userId={user?.id}
          userRole={user?.role}
          onDelete={handleDelete}
          onEdit={handleEdit}
        />
      }
      modal={
        isMeetingModalOpen && (
          <MeetingModal
            onClose={closeMeetingModal}
            onMeetingAdded={() => {
              fetchMeetings(true);
              showMessage("✅ Reunião cadastrada com sucesso!", "success");
              closeMeetingModal();
            }}
            isBlocked={!user}
            userId={user?.id}
            editMeeting={editingMeeting}
            selectedDate={selectedDate}
            initialTimeStart={editingMeeting ? null : newMeetingTime}
            initialRoom={editingMeeting ? null : newMeetingRoom}
            meetings={meetings}
          />
        )
      }
      syncIndicator={<SyncIndicator status={syncStatus} />}
      floatingMessage={
        floatingMessage && (
          <FloatingMessage
            key={floatingMessage.text}
            text={floatingMessage.text}
            type={floatingMessage.type}
            duration={floatingMessage.duration}
          />
        )
      }
    />
    </HolidayProvider>
  );
}
