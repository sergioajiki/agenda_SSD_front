"use client";

import type { DisplayBannerPosition, DisplayBannerSize } from "@/models/DisplaySettings";

const SIZE_TEXT: Record<DisplayBannerSize, string> = {
  FULL: "tela cheia, no lugar da agenda",
  QUARTER: "1/4 da tela",
  NINTH: "1/9 da tela",
  SIXTEENTH: "1/16 da tela",
};

const POSITION_TEXT: Record<DisplayBannerPosition, string> = {
  TOP_LEFT: "no canto superior esquerdo",
  TOP_RIGHT: "no canto superior direito",
  BOTTOM_LEFT: "no canto inferior esquerdo",
  BOTTOM_RIGHT: "no canto inferior direito",
};

type Props = {
  size: DisplayBannerSize;
  position: DisplayBannerPosition;
  /** Imagem a mostrar (a nova, ainda não enviada, ou a atual); null = só o retângulo. */
  imageUrl: string | null;
};

/** Texto da miniatura: "1/4 da tela, no canto inferior direito". */
export function bannerPlacementText(size: DisplayBannerSize, position: DisplayBannerPosition): string {
  return size === "FULL" ? SIZE_TEXT.FULL : `${SIZE_TEXT[size]}, ${POSITION_TEXT[position]}`;
}

/**
 * 🔹 Miniatura da tela de recepção (1.7.0, aba "Exibição no display"): um
 * retângulo na proporção 900×575 com a agenda em esquema e o banner por cima,
 * no tamanho e no canto escolhidos — muda na hora, antes de salvar. Antes só
 * dava para saber olhando a TV.
 *
 * Mesmas medidas do /display (app/display/styles/Display.css): 1/4 = metade
 * da largura e da altura, 1/9 = um terço, 1/16 = um quarto, a 24 px da
 * borda (24/900 na largura, 24/575 na altura).
 */
export default function BannerMiniature({ size, position, imageUrl }: Props) {
  const text = bannerPlacementText(size, position);
  const layout = size === "FULL" ? "full" : `${size.toLowerCase()} ${position.toLowerCase().replace("_", "-")}`;

  return (
    <figure className="banner-mini">
      <div className="banner-mini-screen" role="img" aria-label={`Como fica na tela: banner em ${text}`}>
        {/* A agenda, em esquema: cabeçalho, linhas de reunião e a faixa "Próximos dias" */}
        <div className="banner-mini-agenda" aria-hidden="true">
          <span className="banner-mini-head" />
          {[0, 1, 2, 3, 4].map((i) => (
            <span key={i} className="banner-mini-line" />
          ))}
          <span className="banner-mini-strip" />
        </div>
        <div className={`banner-mini-banner ${layout}`} aria-hidden="true">
          {imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- imagem do backend ou prévia local, sem otimização do Next
            <img src={imageUrl} alt="" />
          ) : (
            <span>Banner</span>
          )}
        </div>
      </div>
      <figcaption>
        Como fica na tela: <b>{text}</b>
      </figcaption>
    </figure>
  );
}
