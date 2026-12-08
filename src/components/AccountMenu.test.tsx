import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { LoginResponse } from "@/models/Auth";
import AccountMenu from "./AccountMenu";

const user = (role: "ADMIN" | "USER"): LoginResponse => ({
  id: 2,
  name: "Ana Maria Souza",
  email: "ana@exemplo.gov.br",
  role,
  token: "t",
  mustChangePassword: false,
});

function renderMenu(u: LoginResponse | null) {
  const logout = vi.fn();
  const showMessage = vi.fn();
  render(<AccountMenu user={u} login={vi.fn()} logout={logout} showMessage={showMessage} />);
  return { logout, showMessage };
}

const openMenu = () => fireEvent.click(screen.getByRole("button", { name: /Ana/ }));

// Menu do nome na barra de cima (1.5.0): Minha conta e, para ADMIN,
// Monitoramento na mesma janela (1.6.0).
describe("AccountMenu", () => {
  it("sem login: só o botão Login, que abre o formulário", () => {
    renderMenu(null);
    const entrar = screen.getByRole("button", { name: "Login" });
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(entrar);
    expect(screen.getByRole("dialog", { name: "Login" })).toBeInTheDocument();
    expect(entrar).toHaveAttribute("aria-expanded", "true");
  });

  // 1.7.0: os dois "Entrar" (barra e formulário) eram iguais e confundiam.
  // A barra passou a dizer "Login"; "Entrar" ficou só no formulário.
  it("sem login: “Login” na barra fica “pressionado” ao abrir e “Entrar” do formulário é o que entra", () => {
    renderMenu(null);
    const bar = screen.getByRole("button", { name: "Login" });
    expect(screen.queryByRole("button", { name: "Entrar" })).toBeNull();
    expect(bar).not.toHaveClass("is-open");
    fireEvent.click(bar);
    expect(bar).toHaveClass("is-open");
    const dialog = screen.getByRole("dialog", { name: "Login" });
    expect(screen.getByRole("heading", { name: "Login" })).toBeInTheDocument();
    expect(dialog.querySelector("button[type=submit]")).toHaveTextContent("Entrar");
    expect(screen.getByLabelText("E-mail")).toHaveFocus();
    fireEvent.click(bar);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("logado: iniciais, primeiro nome e Sair à vista; menu fechado", () => {
    renderMenu(user("USER"));
    expect(screen.getByText("AS")).toBeInTheDocument();
    expect(screen.getByText("Ana")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sair" })).toBeInTheDocument();
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("USER: o menu tem Minha conta, sem Monitoramento", () => {
    renderMenu(user("USER"));
    openMenu();
    expect(screen.getByRole("menuitem", { name: "Minha conta" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Monitoramento" })).toBeNull();
    expect(screen.getByText("ana@exemplo.gov.br")).toBeInTheDocument();
  });

  it("ADMIN: Monitoramento é um link na mesma janela", () => {
    renderMenu(user("ADMIN"));
    openMenu();
    const link = screen.getByRole("menuitem", { name: "Monitoramento" });
    expect(link).toHaveAttribute("href", "/monitoring");
    expect(link).not.toHaveAttribute("target");
  });

  it("fecha com Esc e com clique fora", () => {
    renderMenu(user("ADMIN"));
    openMenu();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();

    openMenu();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("clique dentro do menu não fecha", () => {
    renderMenu(user("ADMIN"));
    openMenu();
    fireEvent.mouseDown(screen.getByText("ana@exemplo.gov.br"));
    expect(screen.getByRole("menu")).toBeInTheDocument();
  });

  it("Sair desloga e avisa", () => {
    const { logout, showMessage } = renderMenu(user("USER"));
    fireEvent.click(screen.getByRole("button", { name: "Sair" }));
    expect(logout).toHaveBeenCalled();
    expect(showMessage).toHaveBeenCalledWith("✔ Você saiu do sistema.", "info", 2000);
  });

  it("nome de uma palavra só: uma inicial", () => {
    renderMenu({ ...user("USER"), name: "administrador" });
    expect(screen.getByText("A")).toBeInTheDocument();
  });
});
