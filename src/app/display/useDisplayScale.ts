"use client";

import { useEffect, useState } from "react";

/** Tamanho de referência em que o layout do painel foi desenhado e validado. */
export const DESIGN_WIDTH = 900;
export const DESIGN_HEIGHT = 575;

type DisplayScale = {
  /** Fator de escala aplicado ao painel inteiro. */
  scale: number;
  /** Largura/altura do painel em px "de projeto" (antes de escalar). */
  width: number;
  height: number;
};

const INITIAL: DisplayScale = { scale: 1, width: DESIGN_WIDTH, height: DESIGN_HEIGHT };

/**
 * Faz o painel ocupar a janela inteira, qualquer que seja o aparelho.
 *
 * Em vez de redesenhar o layout fluido, escala o painel de 900x575 por inteiro
 * (fontes, linhas, logo — tudo junto), pelo lado que limitar primeiro. O outro
 * lado é estendido em px de projeto até cobrir a janela, então não sobram
 * faixas vazias quando a proporção da tela não é exatamente 900:575 (ex.:
 * 16:9 ganha largura extra, que o layout flex absorve).
 *
 * Numa smart TV cuja janela já tem ~900x575 o resultado fica praticamente
 * igual ao de antes; num monitor 1920x1080 tudo cresce ~1,9x.
 */
export function useDisplayScale(): DisplayScale {
  const [state, setState] = useState<DisplayScale>(INITIAL);

  useEffect(() => {
    const update = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const scale = Math.min(vw / DESIGN_WIDTH, vh / DESIGN_HEIGHT);
      setState({
        scale,
        width: Math.max(DESIGN_WIDTH, vw / scale),
        height: Math.max(DESIGN_HEIGHT, vh / scale),
      });
    };

    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  return state;
}
