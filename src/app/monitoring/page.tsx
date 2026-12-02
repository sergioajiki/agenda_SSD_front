"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import api from "@/services/api"; // ⬅️ Usa a API configurada no axios
import UserManagement from "@/components/UserManagement";
import DisplaySettingsPanel from "@/components/DisplaySettingsPanel";
import BackupPanel from "@/components/BackupPanel";
import ReportPanel from "@/components/ReportPanel";
import AboutPanel from "@/components/AboutPanel";
import FloatingMessage from "@/components/FloatingMessage";
import { getStoredAuth } from "@/utils/authStorage";
import { useFloatingMessage } from "@/hooks/useFloatingMessage";
import {
  SESSION_WARNING_DURATION_MS,
  SESSION_WARNING_MESSAGE,
  getSessionEndReason,
  sessionEndMessage,
  useSessionActivity,
} from "@/hooks/useSessionActivity";
import "./styles/Monitoring.css";

// Tempo pra ler o aviso de sessão expirada antes de voltar pra agenda.
const SESSION_REDIRECT_DELAY_MS = 4000;

/**
 * 🔹 Estrutura dos dados retornados pelo backend (LogUpdateDto)
 */
type LogUpdateDto = {
  id: number;
  meetingId: number | null;
  action: string;
  changedFields: string;
  logDateTime: string;
  updatedBy: {
    id: number;
    name: string;
  };
};

/**
 * 🔹 Página de Monitoramento de Logs (Monitoring)
 * Exibe todos os logs de alterações (criação, edição, exclusão)
 * com atualização automática a cada 30 segundos.
 */
export default function Monitoring() {
  const router = useRouter();

  // 🔹 Rota antes era 100% pública por URL — agora só ADMIN logado entra.
  // "null" = ainda checando, "true"/"false" = resultado da checagem.
  const [isAuthorized, setIsAuthorized] = useState<boolean | null>(null);
  const [token, setToken] = useState<string | null>(null);

  const { floatingMessage, showMessage } = useFloatingMessage();

  useEffect(() => {
    const auth = getStoredAuth();
    if (!auth || auth.role !== "ADMIN") {
      router.replace("/calendar");
      setIsAuthorized(false);
      return;
    }
    setToken(auth.token);
    setIsAuthorized(true);
  }, [router]);

  // Mesmo controle de sessão da agenda: renova o token enquanto há uso, avisa
  // 2 min antes de cair por inatividade e, ao cair (ou ao receber 401 de
  // qualquer chamada), avisa e volta pra agenda — esta página não tem tela
  // de login própria. Na agenda fica o aviso persistente do motivo.
  useSessionActivity(token !== null, {
    onWarning: () => showMessage(SESSION_WARNING_MESSAGE, "warning", SESSION_WARNING_DURATION_MS),
    onRefreshed: (fresh) => setToken(fresh.token),
  });

  useEffect(() => {
    let redirectTimer: ReturnType<typeof setTimeout> | undefined;
    const handleUnauthorized = (event: Event) => {
      setToken(null);
      showMessage(sessionEndMessage(getSessionEndReason(event)), "warning", SESSION_REDIRECT_DELAY_MS);
      redirectTimer = setTimeout(() => router.replace("/calendar"), SESSION_REDIRECT_DELAY_MS);
    };
    window.addEventListener("auth:unauthorized", handleUnauthorized);
    return () => {
      window.removeEventListener("auth:unauthorized", handleUnauthorized);
      if (redirectTimer) clearTimeout(redirectTimer);
    };
    // showMessage muda a cada render; o listener só precisa do router.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  // 🔹 Aba ativa: logs de auditoria, gestão de acessos, config. da tela de
  // recepção, ou backup avulso do banco
  const [activeTab, setActiveTab] = useState<"logs" | "users" | "display" | "backup" | "reports" | "about">("logs");

  // Lista de logs retornada pela API
  const [logs, setLogs] = useState<LogUpdateDto[]>([]);

  // Estados de controle da interface
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [filterUser, setFilterUser] = useState<number | "">("");
  const [refreshInterval] = useState<number>(30000); // intervalo de atualização (30s)
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);

  /** =======================================================
   * 🔹 Função principal: busca logs do backend
   * ======================================================= */
  const fetchLogs = async () => {
    try {
      setLoading(true);

      /**
       * 📌 Monta a URL conforme o filtro:
       * - Se houver ID de usuário, filtra por ele
       * - Caso contrário, busca todos os logs
       * 
       * ✔ Agora usando rotas relativas
       * ✔ Sem localhost
       * ✔ Compatível com o baseURL do api.ts
       */
      const url =
        filterUser !== ""
          ? `/api/logs/user/${filterUser}`
          : `/api/logs`;

      // Faz a requisição usando a instância api configurada
      const response = await api.get<LogUpdateDto[]>(url);

      // 🔹 Ordena pela data/hora da atualização, mais recente primeiro
      const sortedLogs = [...response.data].sort(
        (a, b) => new Date(b.logDateTime).getTime() - new Date(a.logDateTime).getTime()
      );

      setLogs(sortedLogs);
      setLastUpdate(new Date());
      setError(null);
    } catch {
      setError("❌ Falha ao carregar logs do servidor.");
    } finally {
      setLoading(false);
    }
  };

  /** =======================================================
   * 🔹 Primeira requisição e configuração do refresh automático
   * ======================================================= */
  useEffect(() => {
    if (!isAuthorized) return; // não busca nada antes de confirmar que é ADMIN

    fetchLogs(); // Carregamento inicial

    // Atualiza os logs automaticamente a cada 30s
    const interval = setInterval(fetchLogs, refreshInterval);

    // Limpeza do intervalo ao desmontar
    return () => clearInterval(interval);
  }, [filterUser, isAuthorized]);

  /** =======================================================
   * 🔹 Interface principal
   * ======================================================= */
  if (!isAuthorized) {
    return (
      <div className="monitoring-page">
        <p>Verificando acesso...</p>
      </div>
    );
  }

  return (
    <div className="monitoring-page">
      {floatingMessage && (
        <FloatingMessage
          key={floatingMessage.text}
          text={floatingMessage.text}
          type={floatingMessage.type}
          duration={floatingMessage.duration}
        />
      )}

      <h1>📋 Monitoramento de Atualizações</h1>

      {/* 🔹 Abas: logs de auditoria, gestão de acessos ou config. da tela de recepção */}
      <div className="monitoring-tabs">
        <button
          className={activeTab === "logs" ? "active" : ""}
          onClick={() => setActiveTab("logs")}
        >
          Logs
        </button>
        <button
          className={activeTab === "users" ? "active" : ""}
          onClick={() => setActiveTab("users")}
        >
          Usuários
        </button>
        <button
          className={activeTab === "display" ? "active" : ""}
          onClick={() => setActiveTab("display")}
        >
          Exibição
        </button>
        <button
          className={activeTab === "backup" ? "active" : ""}
          onClick={() => setActiveTab("backup")}
        >
          Backup
        </button>
        <button
          className={activeTab === "reports" ? "active" : ""}
          onClick={() => setActiveTab("reports")}
        >
          Relatórios
        </button>
        <button
          className={activeTab === "about" ? "active" : ""}
          onClick={() => setActiveTab("about")}
        >
          Sobre
        </button>
      </div>

      {activeTab === "users" ? (
        <UserManagement />
      ) : activeTab === "display" ? (
        <DisplaySettingsPanel />
      ) : activeTab === "backup" ? (
        <BackupPanel />
      ) : activeTab === "reports" ? (
        <ReportPanel />
      ) : activeTab === "about" ? (
        <AboutPanel />
      ) : (
        <>
          {/* 🔹 Filtros de busca */}
          <div className="monitoring-filters">
            <input
              type="number"
              placeholder="Filtrar por ID de usuário"
              value={filterUser}
              onChange={(e) =>
                setFilterUser(e.target.value ? Number(e.target.value) : "")
              }
            />
            <button onClick={fetchLogs}>🔄 Atualizar</button>
          </div>

          {/* 🔹 Última atualização */}
          {lastUpdate && (
            <p className="monitoring-last-update">
              Última atualização: {lastUpdate.toLocaleTimeString("pt-BR")}
            </p>
          )}

          {/* 🔹 Conteúdo principal */}
          {loading ? (
            <p>Carregando logs...</p>
          ) : error ? (
            <p className="monitoring-error">{error}</p>
          ) : logs.length === 0 ? (
            <p>Sem registros encontrados.</p>
          ) : (
            <table className="monitoring-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Data/Hora</th>
                  <th>Usuário</th>
                  <th>Ação</th>
                  <th>Reunião</th>
                  <th>Campos Alterados</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id} className={`action-${log.action.toLowerCase()}`}>
                    <td>{log.id}</td>
                    <td>
                      {new Date(log.logDateTime).toLocaleString("pt-BR", {
                        dateStyle: "short",
                        timeStyle: "medium",
                      })}
                    </td>
                    <td>{log.updatedBy?.name ?? "Desconhecido"}</td>
                    <td>{log.action}</td>
                    <td>{log.meetingId ?? "-"}</td>
                    <td>{log.changedFields}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </div>
  );
}
