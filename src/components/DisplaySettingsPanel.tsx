"use client";

import { useEffect, useRef, useState } from "react";
import {
  deleteBanner,
  getBannerUrl,
  getDisplaySettings,
  updateDisplaySettings,
  uploadBanner,
} from "@/services/displaySettingsService";
import {
  DisplayBannerEffect,
  DisplayBannerPosition,
  DisplayBannerSize,
  DisplayCarouselMode,
  DisplaySettingsResponse,
} from "@/models/DisplaySettings";
import BannerMiniature from "./BannerMiniature";
import "./styles/DisplaySettingsPanel.css";

const MIN_SECONDS = 2;
const MAX_SECONDS = 15;

// Mesmos limites do backend (DisplaySettingsService / DisplayBannerService) —
// checados aqui também pro admin não esperar o servidor recusar.
const MIN_BANNER_DURATION = 5;
const MAX_BANNER_DURATION = 60;
const MIN_BANNER_INTERVAL = 1;
const MAX_BANNER_INTERVAL = 30;
const MAX_BANNER_BYTES = 1024 * 1024;
const ACCEPTED_TYPES = ["image/png", "image/jpeg"];

// O /display é desenhado em 900x575 e escalado pra tela inteira — por isso o
// recomendado é o dobro do espaço que o banner ocupa, pra imagem não borrar
// numa tela Full HD. Em 1/4, 1/9 e 1/16 o espaço é 1/2, 1/3 e 1/4 de cada
// lado — sempre com a mesma proporção.
const DESIGN_WIDTH = 900;
const DESIGN_HEIGHT = 575;
const DESIGN_RATIO = DESIGN_WIDTH / DESIGN_HEIGHT;
const RATIO_TOLERANCE = 0.05;

// min = espaço que o banner ocupa no desenho (abaixo disso, aviso de borrado).
const BANNER_AREA: Record<DisplayBannerSize, { width: number; height: number; recommended: string }> = {
  FULL: { width: DESIGN_WIDTH, height: DESIGN_HEIGHT, recommended: "1800 × 1150" },
  QUARTER: { width: DESIGN_WIDTH / 2, height: Math.round(DESIGN_HEIGHT / 2), recommended: "900 × 575" },
  NINTH: { width: DESIGN_WIDTH / 3, height: Math.round(DESIGN_HEIGHT / 3), recommended: "600 × 384" },
  SIXTEENTH: { width: DESIGN_WIDTH / 4, height: Math.round(DESIGN_HEIGHT / 4), recommended: "450 × 288" },
};

const POSITION_LABELS: Record<DisplayBannerPosition, string> = {
  TOP_LEFT: "Superior esquerdo",
  TOP_RIGHT: "Superior direito",
  BOTTOM_LEFT: "Inferior esquerdo",
  BOTTOM_RIGHT: "Inferior direito",
};

type StatusMessage = { text: string; type: "success" | "error" };

// Informações do arquivo recém-escolhido. Depois de recarregar a página só a
// imagem volta (pela URL do backend) — nome e tamanho do arquivo se perdem.
type LocalFileInfo = { name: string; sizeBytes: number };

// Arquivo escolhido aguardando confirmação; url é um object URL só pra prévia.
type PendingFile = { file: File; url: string; width: number; height: number };

// Arredonda pra cima: 1,04 MB vira "1,1 MB", não "1,0 MB" (que pareceria
// dentro do limite na mensagem de erro).
function formatSize(bytes: number): string {
  if (bytes >= MAX_BANNER_BYTES) {
    const mb = Math.ceil((bytes / MAX_BANNER_BYTES) * 10) / 10;
    return `${mb.toLocaleString("pt-BR")} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function readImageDimensions(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      reject(new Error("Não foi possível ler a imagem. O arquivo pode estar corrompido."));
      URL.revokeObjectURL(url);
    };
    img.src = url;
  });
}

// Avisos não bloqueiam o envio — a imagem funciona, só pode não ficar ideal.
function dimensionWarnings(width: number, height: number, size: DisplayBannerSize): string[] {
  const warnings: string[] = [];
  const min = BANNER_AREA[size];
  if (width < min.width || height < min.height) {
    warnings.push(`Imagem menor que ${min.width} × ${min.height} px: pode ficar borrada na tela.`);
  }
  if (Math.abs(width / height - DESIGN_RATIO) / DESIGN_RATIO > RATIO_TOLERANCE) {
    warnings.push(`Proporção diferente de ${DESIGN_WIDTH} × ${DESIGN_HEIGHT}: vão sobrar faixas na tela.`);
  }
  return warnings;
}

/**
 * 🔹 Configuração da tela de recepção (/display) — admin only.
 * Guardada no backend (não no navegador de quem mexe aqui): a TV roda numa
 * máquina separada de quem administra, então só um valor persistido no
 * servidor chega até lá.
 */
export default function DisplaySettingsPanel() {
  // Último estado confirmado pelo servidor. Cada formulário manda os campos
  // do outro a partir daqui, e não do que está digitado e ainda não salvo.
  const [saved, setSaved] = useState<DisplaySettingsResponse | null>(null);

  const [secondsPerCard, setSecondsPerCard] = useState<number>(6);
  const [mode, setMode] = useState<DisplayCarouselMode>("MARQUEE");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<StatusMessage | null>(null);

  // Erro do botão Pausar/Retomar, mostrado ao lado dele.
  const [exhibitionError, setExhibitionError] = useState<string | null>(null);
  const [bannerDuration, setBannerDuration] = useState<number>(15);
  const [bannerInterval, setBannerInterval] = useState<number>(2);
  const [bannerSize, setBannerSize] = useState<DisplayBannerSize>("FULL");
  const [bannerPosition, setBannerPosition] = useState<DisplayBannerPosition>("BOTTOM_RIGHT");
  const [bannerEffect, setBannerEffect] = useState<DisplayBannerEffect>("FADE");
  const [bannerBusy, setBannerBusy] = useState(false);
  const [bannerStatus, setBannerStatus] = useState<StatusMessage | null>(null);
  // Mensagens de escolher/enviar/remover a imagem — aparecem logo abaixo
  // desses botões; as do "Salvar configurações do banner" ficam ao lado dele.
  const [imageStatus, setImageStatus] = useState<StatusMessage | null>(null);
  const [bannerWarnings, setBannerWarnings] = useState<string[]>([]);
  const [localFile, setLocalFile] = useState<LocalFileInfo | null>(null);
  const [previewSize, setPreviewSize] = useState<{ width: number; height: number } | null>(null);
  // Arquivo escolhido e já validado, mas ainda NÃO enviado: a imagem atual
  // continua no servidor (e na TV) até o admin confirmar a troca.
  const [pendingFile, setPendingFile] = useState<PendingFile | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Libera a prévia local (object URL) ao trocar de arquivo ou sair da tela.
  useEffect(() => {
    if (!pendingFile) return;
    return () => URL.revokeObjectURL(pendingFile.url);
  }, [pendingFile]);

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const data = await getDisplaySettings();
        setSaved(data);
        setSecondsPerCard(data.secondsPerCard);
        setMode(data.mode);
        setBannerDuration(data.bannerDurationSeconds);
        setBannerInterval(data.bannerIntervalMinutes);
        setBannerSize(data.bannerSize);
        setBannerPosition(data.bannerPosition);
        setBannerEffect(data.bannerEffect);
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
      // Sem campos de banner = backend mantém os atuais.
      const updated = await updateDisplaySettings({ secondsPerCard, mode });
      setSaved(updated);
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

  const handleFileChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Limpa pra escolher o mesmo arquivo de novo disparar onChange outra vez.
    e.target.value = "";
    // Seletor cancelado: nada muda (nem a imagem atual, nem uma prévia pendente).
    if (!file) return;

    setImageStatus(null);
    setBannerStatus(null);
    setBannerWarnings([]);
    setPendingFile(null);

    if (!ACCEPTED_TYPES.includes(file.type)) {
      setImageStatus({ text: "❌ Formato não aceito. Envie um arquivo PNG ou JPG.", type: "error" });
      return;
    }
    if (file.size > MAX_BANNER_BYTES) {
      setImageStatus({
        text: `❌ O arquivo tem ${formatSize(file.size)}. O tamanho máximo é 1 MB.`,
        type: "error",
      });
      return;
    }

    let width: number;
    let height: number;
    try {
      ({ width, height } = await readImageDimensions(file));
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Não foi possível ler a imagem.";
      setImageStatus({ text: `❌ ${msg}`, type: "error" });
      return;
    }

    // Só mostra a prévia — o envio (que substitui a imagem atual) espera a
    // confirmação em handleConfirmUpload.
    setBannerWarnings(dimensionWarnings(width, height, bannerSize));
    setPendingFile({ file, url: URL.createObjectURL(file), width, height });
  };

  const handleConfirmUpload = async () => {
    if (!pendingFile) return;
    const { file } = pendingFile;

    setBannerBusy(true);
    setImageStatus(null);
    setBannerStatus(null);
    try {
      const updated = await uploadBanner(file);
      setSaved(updated);
      setLocalFile({ name: file.name, sizeBytes: file.size });
      setPendingFile(null);
      setImageStatus({
        text: updated.bannerEnabled
          ? "✅ Imagem enviada. Ela aparece na tela de recepção em até 30 segundos."
          : "✅ Imagem enviada. O banner continua pausado — use \"Retomar exibição\" para mostrá-lo.",
        type: "success",
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao enviar a imagem.";
      setImageStatus({ text: `❌ ${msg}`, type: "error" });
    } finally {
      setBannerBusy(false);
    }
  };

  const handleCancelUpload = () => {
    setPendingFile(null);
    setBannerWarnings([]);
    setImageStatus(null);
  };

  const handleRemove = async () => {
    if (!window.confirm("Remover a imagem do banner? Ele deixa de aparecer na tela de recepção.")) return;

    setBannerBusy(true);
    setImageStatus(null);
    setBannerStatus(null);
    setBannerWarnings([]);
    try {
      const updated = await deleteBanner();
      setSaved(updated);
      setExhibitionError(null);
      setLocalFile(null);
      setPreviewSize(null);
      setImageStatus({ text: "✅ Imagem removida e banner desativado.", type: "success" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao remover a imagem.";
      setImageStatus({ text: `❌ ${msg}`, type: "error" });
    } finally {
      setBannerBusy(false);
    }
  };

  // Pausar/retomar vale na hora (a TV pega em até 30s) e só mexe nisso: o PUT
  // vai sem os outros campos do banner, então ajustes digitados e ainda não
  // salvos não são gravados de carona.
  const handleToggleExhibition = async () => {
    if (!saved) return;

    setBannerBusy(true);
    setExhibitionError(null);
    try {
      const updated = await updateDisplaySettings({
        secondsPerCard: saved.secondsPerCard,
        mode: saved.mode,
        bannerEnabled: !saved.bannerEnabled,
      });
      setSaved(updated);
    } catch (err) {
      setExhibitionError(err instanceof Error ? err.message : "Erro ao alterar a exibição.");
    } finally {
      setBannerBusy(false);
    }
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!saved) return;

    setBannerBusy(true);
    setBannerStatus(null);
    setImageStatus(null);
    try {
      // Sem bannerEnabled: exibir/pausar é o botão próprio, que vale na hora —
      // salvar os ajustes não liga nem desliga o banner.
      const updated = await updateDisplaySettings({
        secondsPerCard: saved.secondsPerCard,
        mode: saved.mode,
        bannerDurationSeconds: bannerDuration,
        bannerIntervalMinutes: bannerInterval,
        bannerSize,
        bannerPosition,
        bannerEffect,
      });
      setSaved(updated);
      setBannerDuration(updated.bannerDurationSeconds);
      setBannerInterval(updated.bannerIntervalMinutes);
      setBannerSize(updated.bannerSize);
      setBannerPosition(updated.bannerPosition);
      setBannerEffect(updated.bannerEffect);
      setBannerStatus({ text: "✅ Salvo.", type: "success" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao salvar o banner.";
      setBannerStatus({ text: `❌ ${msg}`, type: "error" });
    } finally {
      setBannerBusy(false);
    }
  };

  if (loading) {
    return <p>Carregando configuração...</p>;
  }

  if (error) {
    return <p className="display-settings-error">{error}</p>;
  }

  const bannerVersion = saved?.bannerVersion ?? null;
  const hasImage = bannerVersion !== null;
  // Estado confirmado pelo servidor — não há mais rascunho local de "exibir".
  const isShowing = hasImage && Boolean(saved?.bannerEnabled);
  const area = BANNER_AREA[bannerSize];

  return (
    <div className="display-settings-panel">
      <p className="display-settings-intro">
        Vale para qualquer aparelho que esteja mostrando o <code>/display</code> — smart TV, monitor ou
        notebook. Não precisa reiniciar nada: a mudança aparece sozinha no próximo ciclo de atualização.
      </p>

      {/* Duas colunas em tela larga (1.7.0): antes era uma coluna de 480 px no
          meio da página, com o banner lá embaixo. */}
      <div className="display-settings-grid">
      <div className="display-settings-col">
      <form className="display-settings-form" onSubmit={handleSave}>
        <h3 className="banner-title">Próximos dias</h3>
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

      <form className="display-settings-form banner-form" onSubmit={handleSaveBanner}>
        <h3 className="banner-title">Banner da recepção</h3>

        <div className="banner-body">
        {/* Esquerda: a imagem (atual ou nova), troca e situação */}
        <div className="banner-col">

        <div className="banner-requirements">
          <div>Tamanho máximo<b>1 MB</b></div>
          <div>Formatos<b>PNG ou JPG</b></div>
          <div>Recomendado<b>{area.recommended} px</b></div>
        </div>
        <p className="banner-hint">
          A imagem será ajustada ao {bannerSize === "FULL" ? "tamanho da tela" : "espaço do banner"},
          sem cortar nem distorcer. Se a proporção for diferente de {DESIGN_WIDTH} × {DESIGN_HEIGHT},
          sobram faixas nas laterais.
          {bannerSize === "SIXTEENTH" && " Para logo, prefira PNG com fundo transparente."}
        </p>

        {hasImage ? (
          <div className="banner-preview">
            {/* eslint-disable-next-line @next/next/no-img-element -- imagem dinâmica do backend, sem otimização do Next */}
            <img
              src={getBannerUrl(bannerVersion)}
              alt="Banner atual"
              onLoad={(e) =>
                setPreviewSize({
                  width: e.currentTarget.naturalWidth,
                  height: e.currentTarget.naturalHeight,
                })
              }
            />
            <div className="banner-preview-info">
              <span className="banner-preview-name">{localFile?.name ?? "Imagem atual"}</span>
              {(previewSize || localFile) && (
                <span>
                  {previewSize && `${previewSize.width} × ${previewSize.height} px`}
                  {previewSize && localFile && " · "}
                  {localFile && formatSize(localFile.sizeBytes)}
                </span>
              )}
              {localFile && !pendingFile && bannerWarnings.length === 0 && (
                // Checado contra o tamanho escolhido no momento da escolha.
                <span className="banner-ok">✓ Dentro do limite e na proporção recomendada</span>
              )}
            </div>
          </div>
        ) : (
          !pendingFile && <p className="banner-empty">Nenhuma imagem enviada.</p>
        )}

        {pendingFile && (
          <div className="banner-preview banner-pending">
            {/* eslint-disable-next-line @next/next/no-img-element -- prévia local (object URL), sem otimização do Next */}
            <img src={pendingFile.url} alt="Nova imagem, ainda não enviada" />
            <div className="banner-preview-info">
              <span className="banner-pending-label">
                {hasImage ? "Nova imagem — substitui a atual" : "Nova imagem"} (ainda não enviada)
              </span>
              <span className="banner-preview-name">{pendingFile.file.name}</span>
              <span>
                {pendingFile.width} × {pendingFile.height} px · {formatSize(pendingFile.file.size)}
              </span>
              {bannerWarnings.length === 0 && (
                <span className="banner-ok">✓ Dentro do limite e na proporção recomendada</span>
              )}
              <div className="banner-actions">
                <button
                  type="button"
                  className="banner-button primary"
                  disabled={bannerBusy}
                  onClick={handleConfirmUpload}
                >
                  {bannerBusy ? "Enviando..." : hasImage ? "Trocar imagem" : "Enviar imagem"}
                </button>
                <button
                  type="button"
                  className="banner-button"
                  disabled={bannerBusy}
                  onClick={handleCancelUpload}
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        )}

        {bannerWarnings.length > 0 && (
          <ul className="banner-warnings">
            {bannerWarnings.map((w) => (
              <li key={w}>⚠️ {w}</li>
            ))}
          </ul>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPTED_TYPES.join(",")}
          hidden
          onChange={handleFileChosen}
        />
        <div className="banner-actions">
          <button
            type="button"
            className="banner-button"
            disabled={bannerBusy}
            onClick={() => fileInputRef.current?.click()}
          >
            {hasImage ? "Escolher outra imagem" : "Escolher imagem"}
          </button>
          {hasImage && (
            <button
              type="button"
              className="banner-button danger"
              disabled={bannerBusy || pendingFile !== null}
              onClick={handleRemove}
            >
              Remover banner
            </button>
          )}
        </div>

        {imageStatus && (
          <p className={`display-settings-status image-status ${imageStatus.type}`}>{imageStatus.text}</p>
        )}

        {hasImage && (
          <div className={`banner-exhibition ${isShowing ? "showing" : "paused"}`}>
            <span className="banner-exhibition-state">
              {isShowing ? "● Em exibição" : "⏸ Pausado"}
            </span>
            <button
              type="button"
              className="banner-button"
              disabled={bannerBusy}
              onClick={handleToggleExhibition}
            >
              {isShowing ? "Pausar exibição" : "Retomar exibição"}
            </button>
            {exhibitionError && (
              <span className="banner-exhibition-error">❌ {exhibitionError}</span>
            )}
          </div>
        )}
        </div>

        {/* Direita: os ajustes e a miniatura de como fica na tela */}
        <div className="banner-col">
        <div className="banner-row">
          <div className="display-settings-field">
            <label htmlFor="banner-size">Tamanho na tela</label>
            <select
              id="banner-size"
              value={bannerSize}
              disabled={bannerBusy}
              onChange={(e) => setBannerSize(e.target.value as DisplayBannerSize)}
            >
              <option value="FULL">Tela cheia</option>
              <option value="QUARTER">1/4 da tela, sobre a agenda</option>
              <option value="NINTH">1/9 da tela, sobre a agenda</option>
              <option value="SIXTEENTH">1/16 da tela, para logo</option>
            </select>
          </div>
          <div className="display-settings-field">
            <label htmlFor="banner-position">Canto</label>
            <select
              id="banner-position"
              value={bannerPosition}
              disabled={bannerBusy || bannerSize === "FULL"}
              onChange={(e) => setBannerPosition(e.target.value as DisplayBannerPosition)}
            >
              {(Object.keys(POSITION_LABELS) as DisplayBannerPosition[]).map((p) => (
                <option key={p} value={p}>
                  {POSITION_LABELS[p]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="banner-row">
          <div className="display-settings-field">
            <label htmlFor="banner-effect">Efeito</label>
            <select
              id="banner-effect"
              value={bannerEffect}
              disabled={bannerBusy}
              onChange={(e) => setBannerEffect(e.target.value as DisplayBannerEffect)}
            >
              <option value="FADE">Fade</option>
              <option value="SLIDE_UP">Subir de baixo</option>
            </select>
          </div>
        </div>

        <div className="banner-row">
          <div className="display-settings-field">
            <label htmlFor="banner-duration">Duração na tela (segundos)</label>
            <input
              id="banner-duration"
              type="number"
              min={MIN_BANNER_DURATION}
              max={MAX_BANNER_DURATION}
              step={1}
              value={bannerDuration}
              disabled={bannerBusy}
              onChange={(e) => setBannerDuration(Number(e.target.value))}
            />
            <span className="banner-hint">de {MIN_BANNER_DURATION} a {MAX_BANNER_DURATION}</span>
          </div>
          <div className="display-settings-field">
            <label htmlFor="banner-interval">Mostrar a cada (minutos)</label>
            <input
              id="banner-interval"
              type="number"
              min={MIN_BANNER_INTERVAL}
              max={MAX_BANNER_INTERVAL}
              step={1}
              value={bannerInterval}
              disabled={bannerBusy}
              onChange={(e) => setBannerInterval(Number(e.target.value))}
            />
            <span className="banner-hint">
              de {MIN_BANNER_INTERVAL} a {MAX_BANNER_INTERVAL} · tempo de agenda entre exibições
            </span>
          </div>
        </div>

        <BannerMiniature
          size={bannerSize}
          position={bannerPosition}
          imageUrl={pendingFile?.url ?? (hasImage ? getBannerUrl(bannerVersion) : null)}
        />
        </div>
        </div>

        <div className="banner-footer">
          <button type="submit" disabled={bannerBusy} className="display-settings-save">
            {bannerBusy ? "Aguarde..." : "Salvar configurações do banner"}
          </button>

          {bannerStatus && (
            <p className={`display-settings-status banner-status ${bannerStatus.type}`}>{bannerStatus.text}</p>
          )}
        </div>
      </form>
      </div>
    </div>
  );
}
