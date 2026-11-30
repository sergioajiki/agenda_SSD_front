"use client";

import { useEffect, useRef, useState } from "react";
import { SyncStatus } from "@/hooks/useMeetings";
import "./styles/SyncIndicator.css";

// Quanto tempo cada aviso passageiro fica expandido antes de voltar a ser só
// a bolinha
const CHANGE_VISIBLE_MS = 5000;   // "1 alteração"
const OFFLINE_EXPANDED_MS = 6000; // "Sem conexão com o servidor, tentando de novo" → "Sem conexão"
const BACK_VISIBLE_MS = 4000;     // "Conectado"

function hhmm(date: Date): string {
  return date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

/**
 * Bolinha de sincronização no canto inferior direito — substituiu o balão
 * "🔄 Atualizando..." que subia a cada 30 segundos, com ou sem novidade
 * (opção "compacta, flutuante" do runbook da agenda, 30/11/2026).
 *
 * - Rotina: só a bolinha verde, que pulsa durante a busca. O horário da
 *   última atualização fica na dica ao passar o mouse.
 * - Alteração trazida pela busca automática: "1 alteração" por alguns segundos.
 * - Queda do servidor: é o único aviso (sem balão de erro). Expande com a
 *   frase inteira nos primeiros segundos e depois fica "Sem conexão".
 * - Volta do servidor: "Conectado" por alguns segundos.
 */
export default function SyncIndicator({ status }: { status: SyncStatus }) {
  const { syncing, lastSyncAt, offlineSince, lastChange } = status;

  // Quando a conexão volta (offlineSince deixa de existir), mostra "Conectado"
  const [backAt, setBackAt] = useState<Date | null>(null);
  const wasOffline = useRef(false);
  useEffect(() => {
    if (offlineSince) {
      wasOffline.current = true;
    } else if (wasOffline.current) {
      wasOffline.current = false;
      setBackAt(new Date());
    }
  }, [offlineSince]);

  // Relógio só pra recolher os avisos passageiros na hora certa: agenda um
  // re-render para o próximo vencimento, em vez de um intervalo contínuo.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const deadlines = [
      lastChange && lastChange.at.getTime() + CHANGE_VISIBLE_MS,
      offlineSince && offlineSince.getTime() + OFFLINE_EXPANDED_MS,
      backAt && backAt.getTime() + BACK_VISIBLE_MS,
    ].filter((t): t is number => typeof t === "number" && t > Date.now());
    if (deadlines.length === 0) return;
    const timeout = setTimeout(() => setNow(Date.now()), Math.min(...deadlines) - Date.now() + 50);
    return () => clearTimeout(timeout);
  }, [lastChange, offlineSince, backAt, now]);

  let state: "idle" | "loading" | "changed" | "offline" | "back" = "idle";
  let text = "";
  let tip: string;
  let emphasis = false;

  if (offlineSince) {
    state = "offline";
    const expanded = now - offlineSince.getTime() < OFFLINE_EXPANDED_MS;
    emphasis = expanded;
    text = expanded ? "Sem conexão com o servidor, tentando de novo" : "Sem conexão";
    tip = `Sem conexão com o servidor desde ${hhmm(offlineSince)}. Tentando de novo.`;
  } else if (backAt && now - backAt.getTime() < BACK_VISIBLE_MS) {
    state = "back";
    text = "Conectado";
    tip = `Conexão restabelecida às ${hhmm(backAt)}`;
  } else if (lastChange && now - lastChange.at.getTime() < CHANGE_VISIBLE_MS) {
    state = "changed";
    text = `${lastChange.count} ${lastChange.count > 1 ? "alterações" : "alteração"}`;
    tip = `${text} às ${hhmm(lastChange.at)}`;
  } else if (lastSyncAt) {
    tip = `Atualizado às ${hhmm(lastSyncAt)}`;
  } else {
    state = "loading";
    tip = "Carregando a agenda...";
  }

  return (
    <div
      className={`sync-indicator sync-indicator--${state}${syncing ? " is-syncing" : ""}${
        text ? " has-text" : ""
      }${emphasis ? " is-emphasis" : ""}`}
      role="status"
      aria-live="polite"
      title={tip}
    >
      <span className="sync-indicator-dot" aria-hidden="true" />
      {/* Na rotina, o leitor de tela ouve um texto fixo (sem o horário, que
          mudaria a cada 30s e seria anunciado toda vez); o horário fica na dica */}
      {text ? (
        <span>{text}</span>
      ) : (
        <span className="sync-indicator-sr">
          {state === "loading" ? "Carregando a agenda" : "Agenda atualizada"}
        </span>
      )}
    </div>
  );
}
