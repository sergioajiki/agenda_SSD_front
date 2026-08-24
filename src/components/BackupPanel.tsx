"use client";

import { useEffect, useState } from "react";
import { createBackup, downloadBackupToDevice } from "@/services/backupService";
import { BackupResult } from "@/models/Backup";
import "./styles/BackupPanel.css";

const RECENT_DIRS_KEY = "agenda-ssd-backup-recent-dirs";
const MAX_RECENT_DIRS = 5;

// Só lembra o que ESTE navegador já digitou — conveniência local, não
// sincroniza entre admins/máquinas diferentes. Sem acesso a localStorage
// (aba anônima, navegador bloqueando), simplesmente não sugere nada.
function loadRecentDirs(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_DIRS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveRecentDir(dir: string): string[] {
  try {
    const updated = [dir, ...loadRecentDirs().filter((d) => d !== dir)].slice(0, MAX_RECENT_DIRS);
    localStorage.setItem(RECENT_DIRS_KEY, JSON.stringify(updated));
    return updated;
  } catch {
    return loadRecentDirs();
  }
}

/**
 * 🔹 Backup avulso do banco (/monitoring, admin only) — complementa o
 * backup agendado semanal que já roda sozinho no servidor (ver
 * DatabaseBackupService no back). Serve pra quando é preciso um backup
 * fora desse prazo, por exemplo antes de uma atualização.
 *
 * A pasta de destino é sempre no servidor onde o backend roda, não no
 * computador de quem está usando esta tela — um seletor de pasta nativo do
 * navegador escolheria uma pasta daqui, não de lá, então seria enganoso.
 * Em vez disso: alterna entre "pasta padrão" (um clique, sem digitar nada)
 * e "outra pasta" só quando precisa, e sugere pastas já usadas antes por
 * este navegador pra não redigitar caminho longo toda vez.
 */
export default function BackupPanel() {
  const [useCustomDir, setUseCustomDir] = useState(false);
  const [directory, setDirectory] = useState("");
  const [recentDirs, setRecentDirs] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [lastResult, setLastResult] = useState<BackupResult | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const [downloading, setDownloading] = useState(false);
  const [downloadStatus, setDownloadStatus] = useState<{ text: string; type: "success" | "error" } | null>(null);

  useEffect(() => {
    setRecentDirs(loadRecentDirs());
  }, []);

  const handleBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMessage(null);
    try {
      const trimmedDir = useCustomDir ? directory.trim() : "";
      const result = await createBackup(trimmedDir ? { directory: trimmedDir } : undefined);
      setLastResult(result);
      setStatusMessage({ text: "✅ Backup criado com sucesso.", type: "success" });
      if (trimmedDir) {
        setRecentDirs(saveRecentDir(trimmedDir));
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao criar backup.";
      setStatusMessage({ text: `❌ ${msg}`, type: "error" });
    } finally {
      setSaving(false);
    }
  };

  const handleDownload = async () => {
    setDownloading(true);
    setDownloadStatus(null);
    try {
      await downloadBackupToDevice();
      setDownloadStatus({ text: "✅ Download iniciado.", type: "success" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao baixar backup.";
      setDownloadStatus({ text: `❌ ${msg}`, type: "error" });
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="backup-panel">
      <p className="backup-panel-intro">
        Um backup do banco já roda sozinho toda semana no servidor. Use isto
        aqui só quando precisar de uma cópia <strong>fora desse prazo</strong> —
        por exemplo, antes de uma atualização.
      </p>

      <form className="backup-panel-form" onSubmit={handleBackup}>
        <fieldset className="backup-panel-destination" disabled={saving}>
          <legend>Destino</legend>
          <label className="backup-panel-radio">
            <input
              type="radio"
              name="backup-destination"
              checked={!useCustomDir}
              onChange={() => setUseCustomDir(false)}
            />
            Pasta padrão do servidor
          </label>
          <label className="backup-panel-radio">
            <input
              type="radio"
              name="backup-destination"
              checked={useCustomDir}
              onChange={() => setUseCustomDir(true)}
            />
            Outra pasta no servidor
          </label>
        </fieldset>

        {useCustomDir && (
          <div className="backup-panel-field">
            <label htmlFor="backup-directory">Caminho no servidor</label>
            <input
              id="backup-directory"
              type="text"
              placeholder="Ex.: D:\Backups\Agenda"
              value={directory}
              disabled={saving}
              onChange={(e) => setDirectory(e.target.value)}
            />
            <p className="backup-panel-hint">
              É uma pasta na máquina onde o sistema roda — não neste computador.
            </p>

            {recentDirs.length > 0 && (
              <div className="backup-panel-recent">
                <span className="backup-panel-recent-label">Usadas antes:</span>
                {recentDirs.map((dir) => (
                  <button
                    type="button"
                    key={dir}
                    className="backup-panel-chip"
                    disabled={saving}
                    onClick={() => setDirectory(dir)}
                    title={dir}
                  >
                    {dir}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <button type="submit" disabled={saving} className="backup-panel-save">
          {saving ? "Gerando backup..." : "Fazer backup agora"}
        </button>
      </form>

      {statusMessage && (
        <p className={`backup-panel-status ${statusMessage.type}`}>{statusMessage.text}</p>
      )}

      {lastResult && (
        <div className="backup-panel-result">
          <p><strong>Arquivo:</strong> {lastResult.filePath}</p>
          <p><strong>Tamanho:</strong> {(lastResult.sizeBytes / 1024).toFixed(0)} KB</p>
          <p><strong>Criado em:</strong> {new Date(lastResult.createdAt).toLocaleString("pt-BR")}</p>
        </div>
      )}

      <div className="backup-panel-download">
        <p className="backup-panel-download-intro">
          Prefere uma cópia <strong>fora do servidor</strong>, direto neste
          computador? Gera um backup novo e baixa na hora — não fica salvo
          em nenhuma pasta do servidor.
        </p>
        <button
          type="button"
          className="backup-panel-download-btn"
          disabled={downloading}
          onClick={handleDownload}
        >
          {downloading ? "Gerando arquivo..." : "⬇ Baixar cópia para este computador"}
        </button>
        {downloadStatus && (
          <p className={`backup-panel-status ${downloadStatus.type}`}>{downloadStatus.text}</p>
        )}
      </div>
    </div>
  );
}
