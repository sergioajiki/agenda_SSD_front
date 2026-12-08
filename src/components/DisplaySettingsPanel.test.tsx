import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { DisplaySettingsResponse } from "@/models/DisplaySettings";
import { getDisplaySettings } from "@/services/displaySettingsService";
import DisplaySettingsPanel from "./DisplaySettingsPanel";
import { bannerPlacementText } from "./BannerMiniature";

vi.mock("@/services/displaySettingsService", () => ({
  getDisplaySettings: vi.fn(),
  updateDisplaySettings: vi.fn(),
  uploadBanner: vi.fn(),
  deleteBanner: vi.fn(),
  getBannerUrl: (v: number) => `http://api/banner?v=${v}`,
}));

const SETTINGS: DisplaySettingsResponse = {
  secondsPerCard: 6,
  mode: "MARQUEE",
  bannerEnabled: true,
  bannerDurationSeconds: 15,
  bannerIntervalMinutes: 2,
  bannerSize: "QUARTER",
  bannerPosition: "BOTTOM_RIGHT",
  bannerEffect: "FADE",
  bannerVersion: 123,
};

const screenBox = () => screen.getByRole("img", { name: /Como fica na tela/ });
const bannerBox = () => screenBox().querySelector(".banner-mini-banner")!;

beforeEach(() => {
  vi.mocked(getDisplaySettings).mockReset().mockResolvedValue(SETTINGS);
});

// 1.7.0: aba "Exibição no display" com a miniatura da tela.
describe("DisplaySettingsPanel — miniatura da tela", () => {
  it("mostra o banner atual no tamanho e no canto salvos", async () => {
    render(<DisplaySettingsPanel />);
    expect(await screen.findByText("Banner da recepção")).toBeInTheDocument();
    expect(screen.getByText("1/4 da tela, no canto inferior direito")).toBeInTheDocument();
    expect(bannerBox()).toHaveClass("quarter", "bottom-right");
    expect(bannerBox().querySelector("img")).toHaveAttribute("src", "http://api/banner?v=123");
  });

  it("muda na hora, antes de salvar, ao trocar tamanho e canto", async () => {
    render(<DisplaySettingsPanel />);
    await screen.findByText("Banner da recepção");
    fireEvent.change(screen.getByLabelText("Tamanho na tela"), { target: { value: "SIXTEENTH" } });
    fireEvent.change(screen.getByLabelText("Canto"), { target: { value: "TOP_LEFT" } });
    expect(bannerBox()).toHaveClass("sixteenth", "top-left");
    expect(screen.getByText("1/16 da tela, no canto superior esquerdo")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Tamanho na tela"), { target: { value: "FULL" } });
    expect(bannerBox()).toHaveClass("full");
    expect(screen.getByText("tela cheia, no lugar da agenda")).toBeInTheDocument();
  });

  it("sem imagem enviada, a miniatura mostra só o retângulo “Banner”", async () => {
    vi.mocked(getDisplaySettings).mockResolvedValue({ ...SETTINGS, bannerVersion: null, bannerEnabled: false });
    render(<DisplaySettingsPanel />);
    await screen.findByText("Banner da recepção");
    expect(bannerBox().querySelector("img")).toBeNull();
    expect(bannerBox()).toHaveTextContent("Banner");
  });

  it("textos de posição", () => {
    expect(bannerPlacementText("NINTH", "TOP_RIGHT")).toBe("1/9 da tela, no canto superior direito");
    expect(bannerPlacementText("FULL", "BOTTOM_LEFT")).toBe("tela cheia, no lugar da agenda");
  });
});
