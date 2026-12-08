/**
 * Seções do monitoramento (menu lateral, desde 1.6.0), na ordem do menu.
 * `hash` é o endereço de cada uma (/monitoring#usuarios): o botão Voltar do
 * navegador passa entre seções, e um F5 continua na mesma.
 */
export type AdminSection = "overview" | "logs" | "users" | "holidays" | "display" | "backup" | "reports" | "about";

export type AdminSectionInfo = {
  key: AdminSection;
  hash: string;
  group: string;
  label: string;
  icon: string;
  title: string;
  subtitle: string;
};

export const ADMIN_SECTIONS: AdminSectionInfo[] = [
  { key: "overview", hash: "visao-geral", group: "Operação", label: "Visão geral", icon: "◉", title: "Visão geral", subtitle: "O estado do sistema numa olhada" },
  { key: "logs", hash: "atividade", group: "Operação", label: "Atividade", icon: "↺", title: "Atividade", subtitle: "Quem mexeu em reuniões e quem importou feriados" },
  { key: "users", hash: "usuarios", group: "Cadastros", label: "Usuários", icon: "☺", title: "Usuários", subtitle: "Acesso à agenda e ao monitoramento" },
  { key: "holidays", hash: "feriados", group: "Cadastros", label: "Feriados", icon: "✱", title: "Feriados", subtitle: "Importados de planilha, um ano por vez" },
  { key: "display", hash: "exibicao", group: "Recepção", label: "Exibição no display", icon: "▭", title: "Exibição no display", subtitle: "O que aparece na tela da recepção (/display)" },
  { key: "backup", hash: "backup", group: "Dados", label: "Backup", icon: "⛁", title: "Backup", subtitle: "Cópia do banco de dados" },
  { key: "reports", hash: "relatorios", group: "Dados", label: "Relatórios", icon: "▤", title: "Relatórios", subtitle: "Agenda em planilha do Excel" },
  { key: "about", hash: "sobre", group: "Sistema", label: "Sobre", icon: "ⓘ", title: "Sobre", subtitle: "Versão e situação do sistema" },
];

/** Seção pelo hash do endereço ("#usuarios"); sem hash ou desconhecido → Visão geral. */
export function sectionFromHash(hash: string): AdminSectionInfo {
  const clean = hash.replace(/^#/, "");
  return ADMIN_SECTIONS.find((s) => s.hash === clean) ?? ADMIN_SECTIONS[0];
}
