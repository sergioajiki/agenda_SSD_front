import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { UserResponse } from "@/models/User";
import { getUsers, updateUser } from "@/services/userService";
import { setStoredAuth } from "@/utils/authStorage";
import UserManagement from "./UserManagement";

vi.mock("@/services/userService", () => ({
  getUsers: vi.fn(),
  searchUsers: vi.fn(),
  updateUser: vi.fn(),
  deactivateUser: vi.fn(),
  reactivateUser: vi.fn(),
  resetPassword: vi.fn(),
  createUser: vi.fn(),
}));

const ADMIN: UserResponse = { id: "1", name: "Administrador", email: "admin@exemplo.gov.br", role: "ADMIN", enabled: true };
const ANA: UserResponse = { id: "2", name: "Ana Souza", email: "ana@exemplo.gov.br", matricula: "123", role: "USER", enabled: true };

const roleSelect = async (name: string) => {
  const row = (await screen.findByText(name)).closest("tr")!;
  return within(row).getByRole("combobox");
};

beforeEach(() => {
  vi.mocked(getUsers).mockResolvedValue([ADMIN, ANA]);
  vi.mocked(updateUser).mockReset();
  // Quem está logado: o administrador (não pode mudar o próprio perfil)
  setStoredAuth({ id: 1, name: "Administrador", email: "admin@exemplo.gov.br", role: "ADMIN", token: "t", mustChangePassword: false });
});

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

// M3 (1.6.0): trocar o perfil pede confirmação; antes um clique errado no
// select dava ou tirava o acesso de administrador na hora.
describe("UserManagement — troca de perfil", () => {
  it("tornar ADMIN pergunta antes, explicando o que muda", async () => {
    render(<UserManagement />);
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    fireEvent.change(await roleSelect("Ana Souza"), { target: { value: "ADMIN" } });
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("Tornar Ana Souza administrador(a)?"));
    expect(confirm.mock.calls[0][0]).toContain("editar e excluir qualquer reunião");
  });

  it("cancelando, nada é salvo e o select continua no perfil atual", async () => {
    render(<UserManagement />);
    vi.spyOn(window, "confirm").mockReturnValue(false);
    const select = await roleSelect("Ana Souza");
    fireEvent.change(select, { target: { value: "ADMIN" } });
    expect(updateUser).not.toHaveBeenCalled();
    expect(select).toHaveValue("USER");
  });

  it("confirmando, salva só a role nova, com os outros dados como estão", async () => {
    render(<UserManagement />);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    vi.mocked(updateUser).mockResolvedValue({ ...ANA, role: "ADMIN" });
    fireEvent.change(await roleSelect("Ana Souza"), { target: { value: "ADMIN" } });
    expect(await screen.findByText("✅ Role de Ana Souza alterada para ADMIN.")).toBeInTheDocument();
    expect(updateUser).toHaveBeenCalledWith(2, { name: "Ana Souza", email: "ana@exemplo.gov.br", matricula: "123", role: "ADMIN" });
    expect(await roleSelect("Ana Souza")).toHaveValue("ADMIN");
  });

  it("tirar o ADMIN usa a outra pergunta", async () => {
    vi.mocked(getUsers).mockResolvedValue([ADMIN, { ...ANA, role: "ADMIN" }]);
    render(<UserManagement />);
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    fireEvent.change(await roleSelect("Ana Souza"), { target: { value: "USER" } });
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("Tirar o acesso de administrador de Ana Souza?"));
  });

  it("erro do servidor aparece e a tela continua no perfil antigo", async () => {
    render(<UserManagement />);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    vi.mocked(updateUser).mockRejectedValue(new Error("Sem permissão."));
    fireEvent.change(await roleSelect("Ana Souza"), { target: { value: "ADMIN" } });
    expect(await screen.findByText("❌ Sem permissão.")).toBeInTheDocument();
    expect(await roleSelect("Ana Souza")).toHaveValue("USER");
  });

  it("o próprio perfil não pode ser trocado", async () => {
    render(<UserManagement />);
    expect(await roleSelect("Administrador")).toBeDisabled();
    expect(await roleSelect("Ana Souza")).toBeEnabled();
  });
});
