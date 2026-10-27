"use client";

import { useEffect, useState } from "react";
import { getBannerUrl } from "@/services/displaySettingsService";
import {
  DisplayBannerEffect,
  DisplayBannerPosition,
  DisplayBannerSize,
} from "@/models/DisplaySettings";

type BannerOverlayProps = {
  enabled: boolean;
  version: number | null;
  durationSeconds: number;
  // Minutos de agenda entre o fim de uma exibição do banner e o início da próxima.
  intervalMinutes: number;
  size: DisplayBannerSize;
  position: DisplayBannerPosition;
  effect: DisplayBannerEffect;
};

// Tamanhos de canto (FULL não tem classe: é o .display-banner puro).
const SIZE_CLASS: Record<Exclude<DisplayBannerSize, "FULL">, string> = {
  QUARTER: "display-banner--quarter",
  NINTH: "display-banner--ninth",
  SIXTEENTH: "display-banner--sixteenth",
};

const POSITION_CLASS: Record<DisplayBannerPosition, string> = {
  TOP_LEFT: "display-banner--top-left",
  TOP_RIGHT: "display-banner--top-right",
  BOTTOM_LEFT: "display-banner--bottom-left",
  BOTTOM_RIGHT: "display-banner--bottom-right",
};

type Phase = "agenda" | "banner";

/**
 * Banner da recepção, alternando com a agenda:
 *   agenda ──(intervalo)──▶ banner ──(duração)──▶ agenda ──▶ …
 *
 * Renderizado dentro do .display-card, então herda a escala pra tela inteira
 * e o pixel shift sem código extra. A agenda continua rodando por baixo
 * (relógio, polling, letreiro) — ao voltar, já está atualizada.
 */
export default function BannerOverlay({
  enabled,
  version,
  durationSeconds,
  intervalMinutes,
  size,
  position,
  effect,
}: BannerOverlayProps) {
  const [phase, setPhase] = useState<Phase>("agenda");
  // Versão já baixada com sucesso. O banner só entra com a imagem pronta —
  // nunca aparece um quadro vazio enquanto ela carrega.
  const [loadedVersion, setLoadedVersion] = useState<number | null>(null);

  // Pré-carrega quando a versão muda (imagem trocada no painel). Se falhar,
  // a vez do banner é pulada em silêncio, como o resto do /display faz com
  // erros — o próximo poll de configurações não muda nada, mas uma imagem
  // nova (versão nova) tenta de novo.
  useEffect(() => {
    if (version === null) return;
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (!cancelled) setLoadedVersion(version);
    };
    img.onerror = () => {
      if (!cancelled) setLoadedVersion(null);
    };
    img.src = getBannerUrl(version);
    return () => {
      cancelled = true;
    };
  }, [version]);

  const active = enabled && version !== null && loadedVersion === version;

  // Desativado, removido ou ainda sem imagem pronta: volta pra agenda na hora
  // e o ciclo para. Ao reativar, recomeça pela agenda, nunca pelo banner.
  useEffect(() => {
    if (!active) {
      setPhase("agenda");
      return;
    }
    const delayMs =
      phase === "agenda" ? intervalMinutes * 60_000 : durationSeconds * 1000;
    const timeout = setTimeout(
      () => setPhase(phase === "agenda" ? "banner" : "agenda"),
      delayMs
    );
    return () => clearTimeout(timeout);
  }, [active, phase, intervalMinutes, durationSeconds]);

  const visible = active && phase === "banner";
  const layoutClass =
    size === "FULL"
      ? ""
      : ` ${SIZE_CLASS[size]} ${POSITION_CLASS[position]}`;
  const effectClass = effect === "SLIDE_UP" ? " display-banner--slide-up" : "";

  return (
    <div
      className={`display-banner${layoutClass}${effectClass}${visible ? " display-banner--visible" : ""}`}
      aria-hidden={!visible}
    >
      {loadedVersion !== null && (
        // eslint-disable-next-line @next/next/no-img-element -- imagem dinâmica do backend, sem otimização do Next
        <img src={getBannerUrl(loadedVersion)} alt="" />
      )}
    </div>
  );
}
