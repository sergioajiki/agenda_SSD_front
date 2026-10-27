// Configuração da tela pública de recepção (/display) — como a faixa
// "Próximos dias" se move e a que velocidade, e o banner que se alterna com a
// agenda. Guardada no backend (não em localStorage): a TV roda numa máquina
// separada de quem administra.
export type DisplayCarouselMode = "MARQUEE" | "PAGED";

// FULL = tela inteira, no lugar da agenda; QUARTER = 1/4, NINTH = 1/9 e
// SIXTEENTH = 1/16 da tela (logo), num canto, por cima da agenda.
export type DisplayBannerSize = "FULL" | "QUARTER" | "NINTH" | "SIXTEENTH";

// Canto do banner fora da tela cheia (em FULL fica guardado, sem efeito).
export type DisplayBannerPosition = "TOP_LEFT" | "TOP_RIGHT" | "BOTTOM_LEFT" | "BOTTOM_RIGHT";

// FADE = aparece/some com opacidade; SLIDE_UP = sobe de baixo da tela e desce.
export type DisplayBannerEffect = "FADE" | "SLIDE_UP";

export interface DisplaySettingsResponse {
  secondsPerCard: number;
  mode: DisplayCarouselMode;
  bannerEnabled: boolean;
  bannerDurationSeconds: number;
  // Minutos de agenda entre o fim de uma exibição do banner e o início da próxima.
  bannerIntervalMinutes: number;
  bannerSize: DisplayBannerSize;
  bannerPosition: DisplayBannerPosition;
  bannerEffect: DisplayBannerEffect;
  // Muda a cada imagem enviada (null = nenhuma imagem). Vai na URL da imagem
  // (?v=) pra TV só baixar de novo quando ela de fato mudar.
  bannerVersion: number | null;
}

// Campos de banner opcionais: omitidos, o backend mantém o valor atual.
export interface DisplaySettingsRequest {
  secondsPerCard: number;
  mode: DisplayCarouselMode;
  bannerEnabled?: boolean;
  bannerDurationSeconds?: number;
  bannerIntervalMinutes?: number;
  bannerSize?: DisplayBannerSize;
  bannerPosition?: DisplayBannerPosition;
  bannerEffect?: DisplayBannerEffect;
}
