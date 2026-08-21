"use client";

import { useEffect, useState } from "react";
import { getDisplaySettings, updateDisplaySettings } from "@/services/displaySettingsService";
import { DisplayCarouselMode } from "@/models/DisplaySettings";
import "./styles/DisplaySettingsPanel.css";

const MIN_SECONDS = 2;
const MAX_SECONDS = 15;

/**
 * 🔹 Configuração da tela de recepção (/display) — admin only.
 * Guardada no backend (não no navegador de quem mexe aqui): a TV roda numa
 * máquina separada de quem administra, então só um valor persistido no
 * servidor chega até lá.
 */
export default function DisplaySettingsPanel() {
  const [secondsPerCard, setSecondsPerCard] = useState<number>(6);
  const [mode, setMode] = useState<DisplayCarouselMode>("MARQUEE");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const data = await getDisplaySettings();
        setSecondsPerCard(data.secondsPerCard);
        setMode(data.mode);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Erro ao carregar configuração da tela.");
      } finally {
        setLoading(false);
      }
    };
    fetchSettings();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMessage(null);
    try {
      const updated = await updateDisplaySettings({ secondsPerCard, mode });
      setSecondsPerCard(updated.secondsPerCard);
      setMode(updated.mode);
      setStatusMessage({ text: "✅ Configuração salva.", type: "success" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao salvar configuração.";
      setStatusMessage({ text: `❌ ${msg}`, type: "error" });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <p>Carregando configuração...</p>;
  }

  if (error) {
    return <p className="display-settings-error">{error}</p>;
  }

  return (
    <div className="display-settings-panel">
      <p className="display-settings-intro">
        Controla a faixa &quot;Próximos dias&quot; da tela de recepção (<code>/display</code>).
        Vale pra qualquer TV que esteja mostrando a agenda — não precisa reiniciar nada,
        a mudança aparece sozinha no próximo ciclo de atualização.
      </p>

      <form className="display-settings-form" onSubmit={handleSave}>
        <div className="display-settings-field">
          <label htmlFor="display-mode">Modo de exibição</label>
          <select
            id="display-mode"
            value={mode}
            disabled={saving}
            onChange={(e) => setMode(e.target.value as DisplayCarouselMode)}
          >
            <option value="MARQUEE">Letreiro contínuo</option>
            <option value="PAGED">Carrossel paginado</option>
          </select>
        </div>

        <div className="display-settings-field">
          <label htmlFor="display-speed">
            Velocidade — segundos por item ({MIN_SECONDS} a {MAX_SECONDS})
          </label>
          <input
            id="display-speed"
            type="number"
            min={MIN_SECONDS}
            max={MAX_SECONDS}
            step={0.5}
            value={secondsPerCard}
            disabled={saving}
            onChange={(e) => setSecondsPerCard(Number(e.target.value))}
          />
        </div>

        <button type="submit" disabled={saving} className="display-settings-save">
          {saving ? "Salvando..." : "Salvar"}
        </button>
      </form>

      {statusMessage && (
        <p className={`display-settings-status ${statusMessage.type}`}>{statusMessage.text}</p>
      )}
    </div>
  );
}
