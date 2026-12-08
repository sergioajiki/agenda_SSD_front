# Testes do front — lista completa

> **Gerado automaticamente** por `npm run test:docs` a partir dos nomes dos testes. Não edite à mão: mude o teste (ou as descrições em `scripts/test-docs.mjs`) e gere de novo. O CI roda `npm run test:docs:check` e reprova o commit se esta lista não bater com os testes.

**238 testes em 24 arquivos.** Rodar: `npm test`. Como e por que os testes são feitos assim: `docs/DOCUMENTACAO_TECNICA.md`, seção 6.

🐞 = o teste protege a correção de um defeito real (regra: toda correção vem com um teste).

## Resumo

| Arquivo | Área | Testes |
|---|---|---:|
| [`components/AccountMenu.test.tsx`](#srccomponentsaccountmenutesttsx) | Conta | 9 |
| [`components/DisplaySettingsPanel.test.tsx`](#srccomponentsdisplaysettingspaneltesttsx) | Monitoramento | 4 |
| [`components/HolidayDayForm.test.tsx`](#srccomponentsholidaydayformtesttsx) | Monitoramento | 7 |
| [`components/HolidayPanel.test.tsx`](#srccomponentsholidaypaneltesttsx) | Monitoramento | 12 |
| [`components/MeetingForm.test.tsx`](#srccomponentsmeetingformtesttsx) | Agendamento | 27 |
| [`components/MeetingRow.test.tsx`](#srccomponentsmeetingrowtesttsx) | Painel do dia | 12 |
| [`components/MonthlyView.test.tsx`](#srccomponentsmonthlyviewtesttsx) | Agenda mensal | 4 |
| [`components/RoomFilter.test.tsx`](#srccomponentsroomfiltertesttsx) | Barra e filtro | 8 |
| [`components/UserManagement.test.tsx`](#srccomponentsusermanagementtesttsx) | Monitoramento | 6 |
| [`components/admin/ActivityLog.test.tsx`](#srccomponentsadminactivitylogtesttsx) | Monitoramento | 11 |
| [`hooks/useCalendarPrefs.test.ts`](#srchooksusecalendarprefstestts) | Agenda | 7 |
| [`hooks/useHolidays.test.tsx`](#srchooksuseholidaystesttsx) | Feriados | 5 |
| [`hooks/useMeetings.test.ts`](#srchooksusemeetingstestts) | Sincronização | 5 |
| [`hooks/useSessionValue.test.ts`](#srchooksusesessionvaluetestts) | Agenda | 6 |
| [`utils/agendaReport.test.ts`](#srcutilsagendareporttestts) | Relatório Excel | 17 |
| [`utils/authStorage.test.ts`](#srcutilsauthstoragetestts) | Sessão | 7 |
| [`utils/dateUtils.test.ts`](#srcutilsdateutilstestts) | Datas | 16 |
| [`utils/displayRows.test.ts`](#srcutilsdisplayrowstestts) | TV da recepção | 6 |
| [`utils/holidayDiff.test.ts`](#srcutilsholidaydifftestts) | Feriados | 12 |
| [`utils/holidayExport.test.ts`](#srcutilsholidayexporttestts) | Feriados | 9 |
| [`utils/holidayImport.test.ts`](#srcutilsholidayimporttestts) | Feriados | 26 |
| [`utils/holidayLookup.test.ts`](#srcutilsholidaylookuptestts) | Feriados | 9 |
| [`utils/monthCell.test.ts`](#srcutilsmonthcelltestts) | Agenda mensal | 8 |
| [`utils/roomStyles.test.ts`](#srcutilsroomstylestestts) | Salas | 5 |
| **Total** | | **238** |

## Defeitos corrigidos protegidos por teste

| Teste | Defeito |
|---|---|
| `utils/displayRows.test.ts` › online encerrada fica na lista (esmaecida na tela), embaixo das salas | 08/12/2026 (1.7.0) — na TV, a reunião online sumia assim que terminava; agora fica esmaecida, como as das salas, até a vaga ser necessária. |
| `utils/holidayImport.test.ts` › colunas alinhadas com espaços (como veio colado) | 08/12/2026 (1.7.0, antes do deploy) — .txt com as colunas separadas por espaços não importava (“Não achei as colunas”). |
| `utils/holidayImport.test.ts` › separado por tab, salvo como “Unicode” (UTF-16) pelo Bloco de Notas | 08/12/2026 (1.7.0, antes do deploy) — .txt salvo como Unicode (UTF-16) era lido como “d a t a” e não importava. |
| `utils/dateUtils.test.ts` › lê o mês guardado como AAAA-MM | 04/12/2026 — as setas da agenda mensal pararam de trocar o mês (a expressão regular perdeu as barras invertidas). |
| `utils/dateUtils.test.ts` › às 23h ainda é o mesmo dia (sem pular para amanhã pelo UTC) | até 30/11/2026 — depois das 20h, “hoje” virava o dia seguinte e o formulário recusava reunião para o próprio dia. |
| `utils/dateUtils.test.ts` › recusa dia que não existe no mês (31/02, 31/04, 29/02 fora de ano bissexto) | 04/12/2026 (etapa 3 dos testes) — 31/02 era aceito e virava 03/03. |
| `utils/monthCell.test.ts` › a linha do +N conta: célula de 2 linhas com +N não quebra o título | 03/12/2026 — em tela de 1024 px, o título quebrava em 2 linhas e a célula ganhava barra de rolagem. |
| `components/UserManagement.test.tsx` › cancelando, nada é salvo e o select continua no perfil atual | M3, 1.6.0 — o perfil mudava na hora, sem confirmação: um clique errado dava ou tirava o acesso de ADMIN. |
| `components/admin/ActivityLog.test.tsx` › falha numa atualização: a lista anterior fica, com aviso | 1.6.0 — a atualização a cada 30 s trocava a tabela por “Carregando…” e, se falhasse, a lista sumia. |

## src/components/AccountMenu.test.tsx

Menu do nome: Entrar, Minha conta, Monitoramento (só ADMIN) e Sair.

**AccountMenu**

1. sem login: só o botão Login, que abre o formulário
2. sem login: “Login” na barra fica “pressionado” ao abrir e “Entrar” do formulário é o que entra
3. logado: iniciais, primeiro nome e Sair à vista; menu fechado
4. USER: o menu tem Minha conta, sem Monitoramento
5. ADMIN: Monitoramento é um link na mesma janela
6. fecha com Esc e com clique fora
7. clique dentro do menu não fecha
8. Sair desloga e avisa
9. nome de uma palavra só: uma inicial

## src/components/DisplaySettingsPanel.test.tsx

Exibição no display: a miniatura da tela mostra o banner no tamanho e no canto escolhidos, antes de salvar.

**DisplaySettingsPanel — miniatura da tela**

1. mostra o banner atual no tamanho e no canto salvos
2. muda na hora, antes de salvar, ao trocar tamanho e canto
3. sem imagem enviada, a miniatura mostra só o retângulo “Banner”
4. textos de posição

## src/components/HolidayDayForm.test.tsx

Feriados: incluir ou alterar um dia só — data já ocupada, sábado/domingo, reuniões já marcadas, mudança de data e erro do servidor.

**HolidayDayForm**

1. incluir: envia data, nome sem espaços sobrando, tipo e dia inteiro
2. meio expediente: “Até 13:00” vai como until
3. data que já tem feriado: avisa qual é e não deixa enviar
4. sem nome ou sem data, não deixa enviar
5. avisa sábado/domingo e as reuniões já marcadas no dia (sem bloquear)
6. alterar: começa preenchido; mudar a data explica que o dia antigo volta a ser comum
7. erro do servidor aparece no formulário, que continua preenchido

## src/components/HolidayPanel.test.tsx

Feriados: prévia da importação (novos, erros, movido, reuniões já marcadas), Importar, anos gravados, apagar um ano com confirmação, incluir/editar/excluir um dia e o alerta de remoção em massa (servidor simulado).

**HolidayPanel — importar**

1. primeira importação da lista de 2027: prévia com 22 novos e 3 avisos; Importar envia o ano inteiro
2. arquivo com erro: linha em vermelho com o motivo e Importar desabilitado
3. arquivo que não dá para ler: mensagem, sem tabela nem Importar
4. Dia do Servidor movido para 28/10: MOVIDO, reuniões já marcadas e as linhas iguais recolhidas
5. falha do servidor ao gravar: mensagem do backend e a prévia continua para tentar de novo

**HolidayPanel — anos gravados**

6. mostra os anos com a quantidade; clicar lista os feriados do ano
7. apagar o ano pede confirmação na tela; cancelar não apaga, confirmar envia a lista vazia

**HolidayPanel — um dia por vez**

8. “+ Incluir um dia” grava só aquele dia (não chama a troca do ano)
9. Editar numa linha: muda o Dia do Servidor de 13/10 para 28/10
10. Excluir numa linha pede confirmação ali mesmo
11. importar um arquivo só com o dia novo: alerta que o ano inteiro seria trocado
12. a lista completa com uma linha a mais não mostra o alerta

## src/components/MeetingForm.test.tsx

Formulário: sala livre ou ocupada antes de salvar, horário, validação, envio e o aviso de feriado com “Marcar mesmo assim?” (servidor simulado).

**MeetingForm — sala ocupada**

1. sem horário, as salas pedem data e horário
2. horário clicado na semanal: início e fim meia hora depois; sala livre já escolhida
3. sala ocupada no horário: aviso, botão Salvar travado e linha do tempo aberta
4. as outras salas aparecem livres; trocar para uma delas tira o aviso
5. sala ocupada que não está escolhida fica desabilitada
6. encostar no fim da outra reunião não é conflito (10:00 depois de 09:00–10:00)
7. terminar exatamente quando a outra começa também não é conflito
8. reunião de outro dia não ocupa a sala
9. Online não reserva sala: some a escolha de sala e o conflito
10. voltar de Online para Presencial reabre na última sala escolhida

**MeetingForm — horário**

11. escolher o início sem término propõe 1 h
12. trocar o início mantém a duração
13. o término não passa de 18:30

**MeetingForm — salvar**

14. sem título não salva e mostra o erro no campo
15. sem horário não salva
16. sem login avisa e não chama o servidor
17. nova reunião: envia título sem espaços sobrando e avisa o pai
18. reunião online é enviada com a sala ONLINE
19. erro do servidor aparece no aviso e o formulário continua preenchido
20. edição: a própria reunião não conta como conflito e salva com updateMeeting
21. bloqueado (sem login na agenda): campos desabilitados e sem botões de salvar

**MeetingForm — feriado**

22. a data escolhida é feriado: aviso logo abaixo da data
23. salvar num feriado: primeiro pergunta, sem chamar o servidor; “Marcar mesmo assim” salva
24. “Voltar” fecha a pergunta e não salva
25. meio expediente até 13h: às 14:00 salva direto, com o aviso de que fica fora
26. meio expediente até 13h: às 11:00 pergunta
27. editar reunião que já estava nesse feriado: salva sem perguntar de novo

## src/components/MeetingRow.test.tsx

Lista do dia: quem pode editar e excluir, reunião terminada e “agora”.

**MeetingRow**

1. mostra horário sem segundos, título, sala e quem marcou
2. dono vê editar e excluir
3. outra pessoa (USER) não vê os botões
4. sem login não vê os botões
5. ADMIN vê os botões mesmo não sendo dono
6. editar chama onEdit com a reunião
7. excluir pede confirmação: cancelando, nada acontece
8. excluir confirmado chama onDelete com o id
9. antes de começar: sem destaque
10. acontecendo: destaque 'agora' e não dá para editar (mas dá para excluir)
11. terminada: fica apagada, sem 'agora'
12. no fim exato já conta como terminada

## src/components/MonthlyView.test.tsx

Feriados no mês: faixa com o nome (violeta ou cinza), ⚠ nas reuniões dentro do feriado e a linha que a faixa ocupa na célula.

**MonthlyView — feriados**

1. faixa com o nome no alto da célula; feriado em violeta, ponto facultativo em cinza
2. fundo listrado por padrão; com “Faixa” na engrenagem, fundo liso
3. reunião dentro do feriado ganha o ⚠; depois do meio expediente, não
4. a faixa ocupa uma linha: num dia de feriado cabe uma reunião a menos antes do “+N”

## src/components/RoomFilter.test.tsx

Filtro por sala do painel do dia e navegação do período (◀ Mês ▶ Hoje) na barra de cima.

**RoomFilter**

1. as três salas e Online, com o número de reuniões do dia (0 quando não tem)
2. sem filtro: nenhuma marcada, nenhuma apagada
3. com uma sala escolhida: ela marcada, as outras apagadas
4. clicar avisa qual sala
5. a dica do Online não fala em sala

**PeriodNav**

6. sem o espaço da barra ainda montado, não desenha nada
7. desenha dentro do espaço da barra, não onde foi usado
8. setas, rótulo e Hoje chamam as ações certas

## src/components/UserManagement.test.tsx

Usuários: confirmação ao trocar o perfil (M3) e a própria conta protegida.

**UserManagement — troca de perfil**

1. tornar ADMIN pergunta antes, explicando o que muda
2. cancelando, nada é salvo e o select continua no perfil atual 🐞
3. confirmando, salva só a role nova, com os outros dados como estão
4. tirar o ADMIN usa a outra pergunta
5. erro do servidor aparece e a tela continua no perfil antigo
6. o próprio perfil não pode ser trocado

## src/components/admin/ActivityLog.test.tsx

Atividade: filtros por pessoa e por ação, importação de feriados e falha na atualização automática.

**ActivityLog**

1. primeira carga mostra 'Carregando…', depois a tabela com todos
2. o filtro de pessoas lista os nomes (em ordem), não IDs
3. filtrar por pessoa
4. filtrar por ação, e combinar com pessoa
5. filtros sem resultado avisam
6. filtrar não chama o servidor de novo
7. sem autor e sem reunião: 'Desconhecido' e '—'
8. feriados: filtro “Feriados”, local “Feriados” e o resumo em frase
9. falha na primeira carga: mensagem de erro
10. falha numa atualização: a lista anterior fica, com aviso 🐞
11. com o espaço do topo fixo, os filtros vão para lá

## src/hooks/useCalendarPrefs.test.ts

Preferências da engrenagem: Seg–Sex e intervalo de horas da semanal.

**useCalendarPrefs**

1. padrão: 07:00–18:00, só dias úteis, feriados listrados
2. lê o que estava salvo
3. ignora horário inválido ou início depois do fim, mas aproveita o resto
4. feriados: “Faixa” ou “Listras” é lembrado; valor desconhecido fica no padrão
5. trocar o fundo dos feriados salva no navegador
6. valor corrompido não quebra: fica o padrão
7. mudar salva no navegador

## src/hooks/useHolidays.test.tsx

Feriados da agenda buscados por ano, uma vez só, atualizados a cada 5 minutos; sem servidor, a agenda fica sem feriados e sem erro.

**HolidayProvider / useHolidays**

1. busca o ano atual e o seguinte, um ano inteiro por chamada
2. um ano que a agenda pede (navegando até 2028) é buscado uma vez só
3. falha do servidor: a agenda fica sem feriados, sem erro
4. a cada 5 minutos busca de novo: um feriado importado aparece sem F5
5. fora do provider (componente sozinho): mapa vazio, sem chamar o servidor

## src/hooks/useMeetings.test.ts

Contagem de reuniões novas, alteradas e excluídas mostrada pela bolinha (“N alterações”).

**countChanges**

1. nada mudou: 0, mesmo com a lista em outra ordem
2. conta reunião nova, excluída e alterada
3. título, data, horários e sala contam como alteração
4. nome de quem marcou sozinho não conta (não aparece na agenda como mudança)
5. primeira busca contra lista vazia conta tudo como novo

## src/hooks/useSessionValue.test.ts

Visão, mês, semana e dia lembrados na aba, para a volta do monitoramento.

**useSessionValue**

1. sem nada guardado, devolve o valor padrão
2. lê o que já estava guardado na aba
3. guardar atualiza a tela e o sessionStorage
4. dois componentes com a mesma chave enxergam a mesma mudança
5. chaves diferentes não se misturam
6. sem sessionStorage (navegador bloqueando), continua funcionando em memória

## src/utils/agendaReport.test.ts

Gera o .xlsx de verdade e lê de volta: abas, período, fórmulas, ocupação por sala, opções e dias úteis sem os feriados.

**semanas do mês**

1. mondayOf volta para a segunda-feira (domingo pertence à semana anterior)
2. dezembro/2026: 5 semanas, a primeira começando em novembro
3. fevereiro/2026 (dia 1 num domingo): começa na segunda de janeiro e para em fevereiro

**nome do arquivo**

4. mensal e semanal

**relatório mensal**

5. abas na ordem: Resumo, Reuniões e uma por semana
6. só entram as reuniões do mês, em ordem, com duração por fórmula
7. Resumo: total, dias úteis e ocupação de cada sala no expediente de 11 h
8. com a aba Reuniões, as contagens do Resumo são fórmulas; sem ela, valores
9. sem reuniões online, elas saem da lista, do total e da tabela de salas
10. sem 'quem agendou', a coluna some da lista
11. nenhuma aba escolhida: recusa gerar

**relatório semanal**

12. abas Resumo, Grade e Reuniões, só com a semana escolhida

**feriados no relatório**

13. fevereiro/2027: 20 dias de semana, 18 úteis (Carnaval sai, Cinzas até 13h fica)
14. feriado no sábado não muda a conta (dezembro/2027: Natal num sábado)
15. lista vazia (nenhum feriado importado): conta seg–sex
16. lista que não pôde ser carregada: não desconta e a nota avisa
17. reportRange: as datas que o relatório cobre, para buscar os feriados

## src/utils/authStorage.test.ts

Validade do token, sessão salva no navegador, última atividade e aviso de sessão encerrada.

**getTokenExpiryMs**

1. lê o exp do token, em milissegundos
2. token sem exp ou ilegível: null

**sessão salva no navegador**

3. guarda, lê e apaga
4. valor corrompido vira null em vez de quebrar a tela

**última atividade (compartilhada entre abas)**

5. guarda o instante e ignora valor inválido

**aviso de sessão encerrada**

6. vale só na aba (sessionStorage) e some ao limpar
7. apaga o aviso antigo que versões anteriores deixavam no localStorage

## src/utils/dateUtils.test.ts

Mês guardado da agenda, dias e semanas, “hoje” no fuso local, leitura e formatação de datas e os horários da grade.

**monthFromKey**

1. lê o mês guardado como AAAA-MM 🐞
2. sem mês guardado, fica no mês de hoje
3. ignora texto inválido e mês fora de 1–12
4. é o inverso de monthKey

**monthKey**

5. escreve AAAA-MM com o mês em dois dígitos

**ymd, addDays e startOfWeek**

6. ymd usa a data local, sem passar por UTC
7. addDays atravessa a virada de mês e de ano
8. startOfWeek volta para o domingo, com hora zerada

**todayYmd**

9. às 23h ainda é o mesmo dia (sem pular para amanhã pelo UTC) 🐞

**parseDateString**

10. aceita AAAA-MM-DD, DD/MM/AAAA, DD.MM.AAAA e AAAA/MM/DD
11. recusa vazio, formato errado, mês e dia fora da faixa
12. recusa dia que não existe no mês (31/02, 31/04, 29/02 fora de ano bissexto) 🐞

**formatação e horários**

13. formata em DD-MM-AAAA e AAAA-MM-DD
14. normalizeDateString troca barras e pontos por hífen
15. combineYmdAndHHmm junta data e hora no horário local
16. generateHours lista as 48 meias horas, de 00:00 a 23:30

## src/utils/displayRows.test.ts

Quais reuniões de hoje entram na lista da TV: salas primeiro, online embaixo ou na faixa, encerradas esmaecidas até precisarem da vaga, “+N mais tarde”.

**pickDisplayRows**

1. online encerrada fica na lista (esmaecida na tela), embaixo das salas 🐞
2. todas as online já terminaram: continuam na lista enquanto houver vaga
3. encerrada só sai para dar lugar a uma que ainda vai acontecer (fica a mais recente)
4. com vaga, a online encerrada mais recente fica no lugar de uma sala encerrada mais antiga
5. online que ainda vão acontecer não cabem com as salas: vão todas para a faixa; encerrada não vai
6. sem online: salas como antes (encerradas preenchem as vagas, +N quando não cabe)

## src/utils/holidayDiff.test.ts

Prévia da importação: novos, alterados, removidos, feriado movido de dia e reuniões já marcadas nos dias que viram feriado.

**diffHolidays**

1. primeira importação: tudo novo, nada removido
2. a mesma lista de novo: as 22 linhas iguais, nada muda
3. Dia do Servidor de 13/10 para 28/10: 1 movido (não novo + removido), e as reuniões de 28/10 contadas
4. um dos quatro “Ponto facultativo” mudando de dia não vira movido: fica 1 novo + 1 removido
5. mesma data com outro título, tipo ou horário fica como alterada
6. feriado tirado do arquivo aparece como removido; anos fora do arquivo não são tocados
7. meio expediente: conta só as reuniões que começam antes do horário
8. reuniões em datas que já eram feriado não entram no aviso
9. linhas com erro ficam de fora da comparação

**títulos**

10. baseTitle ignora parênteses, acentos e maiúsculas
11. shortTitle tira os parênteses e mantém os acentos
12. meetingsInside: dia inteiro conta todas as reuniões da data

## src/utils/holidayExport.test.ts

“Baixar a lista atual”: a planilha gerada volta igual ao importar, colunas no formato da equipe; texto da importação na Atividade.

**Baixar a lista atual (.xlsx)**

1. importar de volta a lista baixada não muda nada (22 iguais)
2. colunas data · titulo · tipo, como a lista da equipe; sem coluna de expediente quando o título já diz o horário
3. horário que o título não diz ganha a coluna expediente, e volta igual
4. nome do arquivo

**Atividade: texto da importação**

5. resume o que o backend registrou
6. texto fora do formato aparece como veio

**Atividade: um dia só (incluir, alterar, excluir)**

7. frases de cada operação; mudança de data diz de onde veio
8. título com vírgula e sinal de igual chega inteiro
9. importação ou dia só

## src/utils/holidayImport.test.ts

Leitura da planilha de feriados (.xlsx e .csv): a lista real de 2027, erros e avisos por linha, formatos de data e horário, “até às 13h” no título, acentos do Excel.

**lista real de 2027 (data;titulo;tipo)**

1. lê as 22 linhas sem nenhum erro
2. avisa os 3 feriados que caem em sábado (01/05, 20/11 e 25/12), sem bloquear
3. Quarta-feira de Cinzas: expediente até 13:00, lido do título
4. tipos em minúsculas viram NACIONAL, ESTADUAL e FACULTATIVO
5. vira a lista de 2027 para o backend, em ordem de data, com acentos preservados

**arquivo com erros**

6. 5 erros e 1 aviso, cada um com a linha da planilha e o motivo
7. dd/mm/aaaa e a coluna de expediente (14h) são aceitos
8. linhas com erro não vão para o backend (as duas de 21/04 têm erro)
9. expediente fora do horário da agenda (antes de 07:00 ou depois de 18:00) é erro

**arquivo que não dá para importar**

10. vazio, só com cabeçalho ou sem as colunas de data e título
11. mais de 100 feriados num ano
12. extensão que não é .xlsx, .csv nem .txt

**formatos do CSV**

13. a mesma lista salva como .txt é lida igual ao .csv (também separada por tab)
14. separador vírgula ou tab, e aspas com separador dentro
15. CSV salvo pelo Excel em português (windows-1252) mantém os acentos
16. BOM no início e linhas em branco são ignorados
17. tipo vazio vira FERIADO; cabeçalho com Nome e Descrição também serve

**células**

18. datas: Date do Excel (UTC), número de série, dd/mm/aaaa, aaaa-mm-dd
19. horários: 13:00, 13h, 13h30, fração do dia do Excel; 25:00 é inválido
20. horário no título: “até às 13h”, “até 13h30”, “até as 13:30”; “até 2027” não é horário

**planilha .xlsx**

21. lê datas e horários do Excel, texto formatado e a primeira aba
22. arquivo que não é planilha de verdade volta como problema de leitura, sem quebrar a tela
23. parseHolidayRows aceita as células do ExcelJS (fórmula e link viram o resultado/texto)

**lista .txt de 2026–2027 enviada em 08/12**

24. colunas alinhadas com espaços (como veio colado) 🐞
25. separado por tab, salvo como “Unicode” (UTF-16) pelo Bloco de Notas 🐞
26. um espaço só não separa colunas: título com espaços fica inteiro

## src/utils/holidayLookup.test.ts

Se uma reunião cai dentro do feriado (dia inteiro ou meio expediente), textos do tipo e do horário, nome curto para a agenda.

**affects: a reunião cai dentro do feriado?**

1. dia inteiro: qualquer horário
2. meio expediente até 13h: 09:00 e 12:30 sim; 13:00 e 14:00 não
3. sem feriado no dia: nunca

**textos**

4. tipo por extenso, com o horário do meio expediente
5. nome curto sem os parênteses, para a faixa do mês e a etiqueta da semana
6. horas: 13:00 → 13h, 13:30 → 13h30
7. ponto facultativo é a variante cinza

**apoio**

8. mapa por data
9. anos de um intervalo (a semana pode cruzar o ano)

## src/utils/monthCell.test.ts

Quantas reuniões cabem em cada célula do mês, o “+N” e quando o título quebra em linhas.

**fitLinesFor**

1. cabe uma linha a cada 23 px, descontado o cabeçalho da célula
2. nunca menos de 2 linhas, mesmo em célula muito baixa

**cellLayout**

3. sem reunião: nada aparece e não há +N
4. cabe tudo: mostra todas, sem +N
5. não cabe: uma linha vai para o +N
6. título quebra em linhas só quando sobram 2 linhas por reunião
7. a linha do +N conta: célula de 2 linhas com +N não quebra o título 🐞
8. no máximo 3 linhas de título com uma reunião e 2 com mais

## src/utils/roomStyles.test.ts

Sala física ou online, cores, iniciais e nomes de exibição.

**salas**

1. Online não é sala física, e a Sala Web é
2. o filtro tem as 3 salas e o Online por último
3. cada local tem cor e inicial próprias
4. nomes de exibição
5. sala desconhecida não quebra: cor roxa de 'mistura', inicial e nome do próprio texto
