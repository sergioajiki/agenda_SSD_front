/**
 * Novidades de cada versão, mostradas na aba "Sobre" do monitoramento.
 *
 * A cada deploy: suba a versão no package.json (front) e no pom.xml (back),
 * sempre o mesmo número, e acrescente a versão nova NO TOPO desta lista.
 * Formato MAIOR.MENOR.CORREÇÃO — deploy com novidades sobe o número do meio,
 * deploy só de correções sobe o último.
 */
export type ChangelogEntry = {
  version: string;
  /** Mês/ano do deploy, como aparece na tela (ex.: "dez/2026"). */
  date: string;
  changes: string[];
};

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: "1.7.0",
    date: "dez/2026",
    changes: [
      "Feriados na agenda: o mês, a semana e o dia mostram feriados e pontos facultativos, inclusive meio expediente (ex.: até 13h)",
      "Nova seção Feriados no monitoramento: importa a lista do ano em planilha (.xlsx, .csv ou .txt), com prévia do que muda, e permite incluir, alterar ou excluir um dia só",
      "Ao marcar reunião num feriado, o formulário avisa e pergunta antes; reuniões já marcadas nesses dias aparecem com ⚠",
      "Engrenagem de exibição: feriados com fundo liso (Faixa) ou listrado (Listras)",
      "Tela da recepção mostra o feriado do dia; reunião online encerrada fica esmaecida, como as das salas",
      "Relatório em Excel desconta dos dias úteis os dias sem expediente",
      "Botão da barra passou a se chamar Login, diferente do Entrar do formulário",
      "Aba Exibição no display (antes Exibição da TV) em duas colunas, com uma miniatura da tela que mostra onde e de que tamanho o banner aparece",
    ],
  },
  {
    version: "1.6.1",
    date: "dez/2026",
    changes: [
      "Login mais seguro: a resposta não revela mais se um e-mail está cadastrado",
    ],
  },
  {
    version: "1.6.0",
    date: "dez/2026",
    changes: [
      "Monitoramento com menu lateral, abrindo numa Visão geral: servidor, reuniões de hoje, ocupação das salas, backup, alertas e atividade recente",
      "Monitoramento abre na mesma janela, com “Voltar à agenda”; a agenda volta na mesma visão, mês, semana e dia",
      "Atividade (antigo Logs) registra quem de fato editou ou excluiu a reunião, filtra por pessoa e ação e não pisca mais ao atualizar",
      "Trocar o perfil de um usuário (usuário/administrador) pede confirmação",
    ],
  },
  {
    version: "1.5.0",
    date: "dez/2026",
    changes: [
      "Barra de cima numa linha só: navegação do mês/semana junto de Mensal/Semanal, e Minha conta e Monitoramento no menu do nome",
      "Sem login, o formulário fica atrás do botão Entrar",
      "Legenda das salas virou filtro no painel do dia, com quantas reuniões cada sala tem",
      "Lista do dia mais compacta, com o que está acontecendo agora e o próximo dia com reunião",
      "Agenda mensal ocupa a tela toda e mostra mais reuniões por dia em telas grandes",
    ],
  },
  {
    version: "1.4.0",
    date: "dez/2026",
    changes: [
      "Relatório da agenda em Excel (aba Relatórios, só ADMIN): mensal ou semanal, com resumo de ocupação das salas, lista das reuniões e grade de cada semana",
      "Escolha das abas do relatório e das opções: quem agendou, reuniões online e cor por local",
    ],
  },
  {
    version: "1.3.1",
    date: "dez/2026",
    changes: [
      "Atualização interna da base da tela (Next.js 16), sem mudança no uso",
      "Ajustes de configuração do servidor que simplificam os próximos deploys",
    ],
  },
  {
    version: "1.3.0",
    date: "dez/2026",
    changes: [
      "Reunião online: não ocupa sala e aparece em âmbar com “@”",
      "Agenda semanal revisada: títulos longos, agendar em horário já ocupado, barra com engrenagem de exibição",
      "Agenda mensal: “Seg–Sex”, “+” no dia para agendar e título limitado a 2 ou 3 linhas",
      "Novo formulário de agendamento: salas livres e ocupadas antes de salvar e linha do tempo do dia",
      "Tela de recepção: reuniões online nas linhas livres ou numa faixa própria",
      "Aviso de atualização discreto, no canto da tela",
      "Tema claro fixo: textos legíveis com o Windows em modo escuro",
      "Aba “Sobre” no monitoramento",
    ],
  },
  {
    version: "1.2.0",
    date: "out/2026",
    changes: [
      "Sessão encerrada após 15 minutos sem uso, com aviso",
      "Banner da recepção alternando com a agenda, com tamanho, posição e efeito configuráveis",
    ],
  },
  {
    version: "1.1.0",
    date: "ago/2026",
    changes: [
      "Tela de recepção (/display) para a TV, configurável no monitoramento",
      "Proteção contra marca na tela da TV",
      "Agenda adaptada para celular e telas grandes",
      "Backup do banco: automático, manual e download",
    ],
  },
  {
    version: "1.0.0",
    date: "jul/2026",
    changes: [
      "Primeira implantação na rede local",
      "Cores por sala, com a Sala Web, legenda que filtra e letreiro nos títulos",
      "Login e gerenciamento de usuários e senhas",
    ],
  },
];
