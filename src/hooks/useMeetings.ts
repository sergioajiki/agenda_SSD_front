import { useCallback, useEffect, useRef, useState } from "react";
import { getMeetings, deleteMeeting } from "@/services/meetingService";
import { MeetingResponse } from "@/models/Meetings";
import { MessageType } from "@/hooks/useFloatingMessage";
import { todayYmd } from "@/utils/dateUtils";
import { useSessionValue } from "@/hooks/useSessionValue";

const SELECTED_DATE_KEY = "agenda_ssd_selected_date";

/**
 * ================================================================================
 * useMeetings — Hook responsável por gerenciar TODO o ciclo de vida das reuniões
 * ================================================================================
 * Este hook controla:
 *   • carregamento das reuniões do backend
 *   • filtragem por data selecionada
 *   • atualização automática (polling)
 *   • exclusão de reuniões
 *   • controle de edição de reunião
 *   • estado da sincronização (indicador discreto — ver SyncIndicator.tsx)
 *
 * É o núcleo da lógica da agenda. Mantém o Page.tsx limpo e organizado.
 * ================================================================================
 */

const POLL_INTERVAL_MS = 30000;

/**
 * Estado da sincronização com o servidor, mostrado pelo SyncIndicator (a
 * bolinha no canto inferior direito, que substituiu o balão "Atualizando..."
 * que subia a cada 30s).
 */
export type SyncStatus = {
  syncing: boolean;            // busca em andamento (a bolinha pulsa)
  lastSyncAt: Date | null;     // última busca que deu certo
  offlineSince: Date | null;   // primeira falha da queda atual (null = conectado)
  lastChange: { count: number; at: Date } | null; // alterações trazidas pela última busca automática que trouxe alguma
};

/**
 * Quantas reuniões entraram, saíram ou mudaram entre duas buscas (o "N
 * alterações" da bolinha de sincronização). Exportada para os testes
 * (useMeetings.test.ts).
 */
export function countChanges(previous: MeetingResponse[], next: MeetingResponse[]): number {
  const signature = (m: MeetingResponse) =>
    [m.title, m.meetingDate, m.timeStart, m.timeEnd, m.meetingRoom].join("|");
  const before = new Map(previous.map((m) => [m.id, signature(m)]));
  let changes = 0;
  for (const m of next) {
    const old = before.get(m.id);
    if (old === undefined || old !== signature(m)) changes++;
    before.delete(m.id);
  }
  return changes + before.size; // o que sobrou em "before" foi excluído
}

export function useMeetings(
  userId: number | undefined,
  showMessage: (msg: string, type?: MessageType) => void
) {
  /**
   * 📌 Lista completa das reuniões trazidas do backend
   */
  const [meetings, setMeetings] = useState<MeetingResponse[]>([]);

  /**
   * 📌 Data atualmente selecionada no calendário (YYYY-MM-DD)
   * - começa no dia de hoje;
   * - guardada na sessão da aba (useSessionValue): quem vai ao
   *   monitoramento e volta encontra o mesmo dia selecionado (1.6.0).
   */
  const [storedDate, setSelectedDate] = useSessionValue(SELECTED_DATE_KEY, "");
  const selectedDate = storedDate || todayYmd();

  /**
   * 📌 Lista de reuniões filtradas pela data selecionada
   */
  const [selectedMeetings, setSelectedMeetings] = useState<MeetingResponse[]>([]);

  /**
   * 📌 Controla qual reunião está em modo de edição
   * - null → nenhuma sendo editada
   */
  const [editingMeeting, setEditingMeeting] = useState<MeetingResponse | null>(null);

  /**
   * 📌 Estado da sincronização (bolinha no canto inferior direito)
   */
  const [syncStatus, setSyncStatus] = useState<SyncStatus>({
    syncing: false,
    lastSyncAt: null,
    offlineSince: null,
    lastChange: null,
  });

  // Data selecionada e última lista recebida em refs: a busca lê os valores
  // atuais sem depender deles — assim fetchMeetings é estável e o timer de 30s
  // não reinicia a cada clique num dia (antes reiniciava).
  const selectedDateRef = useRef(selectedDate);
  useEffect(() => {
    selectedDateRef.current = selectedDate;
  }, [selectedDate]);
  const lastDataRef = useRef<MeetingResponse[] | null>(null);

  // ============================================================================
  // 🔹 Carregar reuniões do backend
  // ============================================================================
  /**
   * Faz a busca no servidor e atualiza:
   *   • todas as reuniões
   *   • reuniões filtradas pela data selecionada
   *
   * O parâmetro keepDate define se a data atual deve ser mantida ou resetada.
   */
  const fetchMeetings = useCallback(
    async (keepDate: boolean = true, source: "user" | "poll" = "user") => {
      setSyncStatus((s) => ({ ...s, syncing: true }));
      try {
        const data = await getMeetings();
        const previous = lastDataRef.current;
        lastDataRef.current = data;
        setMeetings(data);

        // Define qual data usar na filtragem
        const dateToUse = keepDate ? selectedDateRef.current : todayYmd();

        setSelectedDate(dateToUse);
        setSelectedMeetings(data.filter((m) => m.meetingDate === dateToUse));

        // Só a busca automática conta alterações: depois de uma ação da
        // própria pessoa (criar, excluir), avisar "1 alteração" seria eco.
        const changes = source === "poll" && previous ? countChanges(previous, data) : 0;
        const now = new Date();
        setSyncStatus((s) => ({
          syncing: false,
          lastSyncAt: now,
          offlineSince: null,
          lastChange: changes > 0 ? { count: changes, at: now } : s.lastChange,
        }));
      } catch {
        // Sem balão de erro: quem avisa a queda é a bolinha (SyncIndicator),
        // uma vez só, em vez de um balão vermelho a cada 30s.
        setSyncStatus((s) => ({
          ...s,
          syncing: false,
          offlineSince: s.offlineSince ?? new Date(),
        }));
      }
    },
    [setSelectedDate]
  );

  /**
   * Executa a busca inicial assim que o hook é carregado.
   */
  useEffect(() => {
    fetchMeetings();
  }, [fetchMeetings]);

  // ============================================================================
  // 🔹 Atualização automática (polling)
  // ============================================================================
  /**
   * A cada 30 segundos recarrega as reuniões, mantendo a data selecionada.
   * O resultado aparece no SyncIndicator (sem balão).
   */
  useEffect(() => {
    const interval = setInterval(() => {
      fetchMeetings(true, "poll");
    }, POLL_INTERVAL_MS);

    return () => clearInterval(interval);
  }, [fetchMeetings]);

  // ============================================================================
  // 🔹 Selecionar data no calendário
  // ============================================================================
  /**
   * Atualiza o dia selecionado e filtra reuniões da data clicada.
   */
  const handleDayClick = (dateStr: string) => {
    setSelectedDate(dateStr);
    setSelectedMeetings(meetings.filter((m) => m.meetingDate === dateStr));
  };

  // ============================================================================
  // 🔹 Excluir reunião
  // ============================================================================
  /**
   * Exclui uma reunião do backend.
   * Regras:
   *   • usuário precisa estar logado
   *   • após excluir, recarrega a lista
   */
  const handleDelete = async (id: number) => {
    if (!userId) {
      showMessage("⚠️ É necessário estar logado para excluir.", "warning");
      return;
    }

    try {
      await deleteMeeting(id);
      await fetchMeetings(true);
      showMessage("🗑️ Reunião excluída com sucesso!", "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao excluir reunião.";
      showMessage(`❌ ${msg}`, "error");
    }
  };

  // ============================================================================
  // 🔹 Colocar reunião em modo de edição
  // ============================================================================
  /**
   * Permite edição apenas se:
   *   • a reunião ainda não começou
   */
  const handleEdit = (meeting: MeetingResponse) => {
    const now = new Date();
    const start = new Date(`${meeting.meetingDate}T${meeting.timeStart}`);

    if (start <= now) {
      showMessage("⛔ Não é possível editar uma reunião que já iniciou.", "error");
      return;
    }

    setEditingMeeting(meeting);
  };

  // ============================================================================
  // 🔹 Retorno da API do hook
  // ============================================================================
  return {
    meetings,
    selectedDate,
    selectedMeetings,
    syncStatus,
    editingMeeting,
    setEditingMeeting,
    fetchMeetings,
    handleDayClick,
    handleDelete,
    handleEdit,
  };
}