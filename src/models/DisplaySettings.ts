// Configuração da tela pública de recepção (/display) — como a faixa
// "Próximos dias" se move e a que velocidade. Guardada no backend (não em
// localStorage): a TV roda numa máquina separada de quem administra.
export type DisplayCarouselMode = "MARQUEE" | "PAGED";

export interface DisplaySettingsResponse {
  secondsPerCard: number;
  mode: DisplayCarouselMode;
}

export interface DisplaySettingsRequest {
  secondsPerCard: number;
  mode: DisplayCarouselMode;
}
