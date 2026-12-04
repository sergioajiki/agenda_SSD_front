"use client";

import MonthlyCalendar from "@/components/MonthlyView";
import MonthlyAgendaList from "@/components/MonthlyAgendaList";
import WeeklyView from "@/components/WeeklyView";
import PeriodNav from "@/components/PeriodNav";
import ViewSettings, {
  ViewSettingsNote,
  ViewSettingsRow,
  WeekdaysToggle,
} from "@/components/ViewSettings";
import { useCalendarPrefs } from "@/hooks/useCalendarPrefs";
import { useSessionValue } from "@/hooks/useSessionValue";
import { parseDateString } from "@/utils/dateUtils";
import { MeetingResponse } from "@/models/Meetings";

import "./CenterPanel.css";

/** "2026-12" → 1º de dezembro de 2026; vazio ou inválido → mês atual. */
function monthFromKey(key: string): Date {
  const match = /^(\d{4})-(\d{2})$/.exec(key);
  if (!match) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  }
  return new Date(Number(match[1]), Number(match[2]) - 1, 1);
}

/**
 * Tipagem das props recebidas pelo CenterPanel.
 *
 * - view: controla se a visualização será "monthly" (mensal) ou "weekly" (semanal).
 * - meetings: lista completa de reuniões (sem filtro de sala) — o próprio
 *   calendário decide o que exibir com base em `selectedRoom`, pra manter
 *   os indicadores de "tem outra reunião aqui" mesmo com o filtro ativo.
 * - onDayClick: função disparada quando um dia é clicado no calendário.
 * - selectedRoom: filtro por sala (escolhido no painel do dia, RoomFilter).
 * - periodSlot: espaço na barra de cima onde vai a navegação do período.
 * - selectedDate: dia atualmente selecionado — usado só pela agenda de celular,
 *   pra destacar o grupo correspondente (a grade de mês já cuida disso sozinha
 *   com estado local).
 */
type Props = {
  view: "monthly" | "weekly";   // Qual visualização deve ser exibida
  meetings: MeetingResponse[];  // Lista de reuniões
  onDayClick: (date: string) => void; // Callback acionado ao clicar em um dia
  selectedRoom: string | null;
  periodSlot: HTMLElement | null; // barra de cima: navegação do período (PeriodNav)
  selectedDate?: string;
  onSlotClick?: (date: string, timeStart: string, room?: string) => void; // horário clicado na semanal (+ sala livre)
  onAddMeeting?: (date: string) => void; // "+" no dia da mensal (só com usuário logado)
};

/**
 * 🔹 CenterPanel
 *
 * Este componente funciona como um "switch" entre o calendário mensal e semanal.
 * Ele NÃO contém lógica interna — apenas decide qual componente exibir,
 * baseado no estado externo `view`.
 */
export default function CenterPanel({
  view,
  meetings,
  onDayClick,
  selectedRoom,
  periodSlot,
  selectedDate,
  onSlotClick,
  onAddMeeting,
}: Props) {
  // 🔹 Mês exibido no calendário mensal — mora aqui; a navegação é desenhada
  // na barra de cima (PeriodNav, por portal).
  // Guardado na sessão da aba como "AAAA-MM" (vazio = mês atual), para
  // voltar do monitoramento no mesmo mês (1.6.0).
  const [storedMonth, setStoredMonth] = useSessionValue("agenda_ssd_month", "");
  const currentDate = monthFromKey(storedMonth);
  const setCurrentDate = (update: (prev: Date) => Date) => {
    const next = update(currentDate);
    setStoredMonth(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`);
  };

  const handlePrevMonth = () => {
    setCurrentDate((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  const handleGoToToday = () => {
    setCurrentDate(() => new Date());
  };

  const monthCapitalized =
    currentDate
      .toLocaleString("pt-BR", { month: "long" }) // "novembro"
      .charAt(0)
      .toUpperCase() +
    currentDate.toLocaleString("pt-BR", { month: "long" }).slice(1); // "Novembro"

  const formattedMonth = `${monthCapitalized} de ${currentDate.getFullYear()}`;

  // 🔹 "Seg–Sex" na mensal — a mesma preferência da semanal. Sábado e domingo
  // voltam sozinhos se o mês exibido tiver reunião num deles (nenhuma
  // reunião fica escondida), e a engrenagem ganha o ponto âmbar.
  const { prefs, updatePrefs } = useCalendarPrefs();
  const monthPrefix = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}-`;
  const monthWeekendHasMeetings = meetings.some((m) => {
    if (!m.meetingDate.startsWith(monthPrefix)) return false;
    const day = parseDateString(m.meetingDate).getDay();
    return day === 0 || day === 6;
  });
  const weekendForced = prefs.weekdaysOnly && monthWeekendHasMeetings;
  const hideWeekend = prefs.weekdaysOnly && !monthWeekendHasMeetings;

  const monthTools = (
    <ViewSettings
      label="Exibição do mês"
      summary={`Exibição: ${prefs.weekdaysOnly ? "Seg–Sex" : "Semana inteira"}`}
      flagged={weekendForced}
    >
      <ViewSettingsRow label="Dias">
        <WeekdaysToggle
          weekdaysOnly={prefs.weekdaysOnly}
          onChange={(value) => updatePrefs({ weekdaysOnly: value })}
          weekendForced={weekendForced}
        />
      </ViewSettingsRow>
      {weekendForced && (
        <ViewSettingsNote>
          Sábado e domingo continuam visíveis porque este mês tem reunião no fim de semana.
        </ViewSettingsNote>
      )}
      <p className="view-settings-hint">Vale também para a agenda semanal.</p>
    </ViewSettings>
  ); // "Novembro de 2025"

  // 🔹 Versão compacta pro celular — "Nov/25" em vez de "Novembro de 2025",
  // que não cabe ao lado da legenda de salas nessa largura (ver seção 22 do
  // doc de sugestões).
  const formattedMonthShort = `${monthCapitalized.slice(0, 3)}/${String(
    currentDate.getFullYear()
  ).slice(-2)}`; // "Nov/25"

  // 🔹 A navegação do período vai para a barra de cima, nas duas visões. Na
  // mensal ela é montada aqui (o mês mora neste componente); na semanal, o
  // próprio WeeklyView a monta, com os controles dele ("Seg–Sex", intervalo
  // de horas), que dependem do estado de lá.
  return (
    <>
      {view === "monthly" && (
        <PeriodNav
          target={periodSlot}
          tools={monthTools}
          nav={{
            label: formattedMonth,
            shortLabel: formattedMonthShort,
            onPrev: handlePrevMonth,
            onNext: handleNextMonth,
            onToday: handleGoToToday,
            prevAriaLabel: "Mês anterior",
            nextAriaLabel: "Próximo mês",
            todayAriaLabel: "Ir para o mês atual",
          }}
        />
      )}

      {/* 🔹 Se a view for "monthly", renderiza o calendário mensal.
          Os dois formatos abaixo (grade e agenda) ficam sempre montados —
          o CSS decide qual aparece por largura de tela (ver CenterPanel.css).
          Renderizar via CSS, não via JS, evita divergência de hidratação no
          Next.js (o servidor não sabe a largura real do dispositivo). */}
      {/* 🔹 Caso contrário, renderiza o semanal */}
      {view === "monthly" ? (
        <>
          <div className="month-view-grid">
            <MonthlyCalendar
              meetings={meetings}     // Passa as reuniões para o calendário mensal
              onDayClick={onDayClick} // Passa a função ao clicar no dia
              selectedRoom={selectedRoom}
              currentDate={currentDate}
              hideWeekend={hideWeekend}
              onAddMeeting={onAddMeeting}
            />
          </div>
          <div className="month-view-agenda">
            <MonthlyAgendaList
              meetings={meetings}
              onDayClick={onDayClick}
              selectedRoom={selectedRoom}
              selectedDate={selectedDate}
              currentDate={currentDate}
            />
          </div>
        </>
      ) : (
        <WeeklyView
          meetings={meetings}     // Mesmo props, mas agora para o calendário semanal
          onDayClick={onDayClick}
          selectedRoom={selectedRoom}
          periodSlot={periodSlot}
          selectedDate={selectedDate}
          onSlotClick={onSlotClick}
          prefs={prefs}
          onPrefsChange={updatePrefs}
        />
      )}
    </>
  );
}
