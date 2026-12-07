// Dados de teste dos feriados (não é um arquivo de teste: não termina em .test.ts).

/** A lista de 2027 enviada pela equipe em 07/12/2026, exatamente como veio. */
export const LIST_2027 = [
  "data;titulo;tipo",
  "2027-01-01;Confraternização Universal;nacional",
  "2027-02-08;Carnaval;facultativo",
  "2027-02-09;Carnaval;facultativo",
  "2027-02-10;Quarta-feira de Cinzas (ponto facultativo até às 13h);facultativo",
  "2027-03-25;Ponto facultativo;facultativo",
  "2027-03-26;Paixão de Cristo;nacional",
  "2027-04-21;Tiradentes;nacional",
  "2027-05-01;Dia Mundial do Trabalho;nacional",
  "2027-05-27;Corpus Christi;facultativo",
  "2027-05-28;Ponto facultativo;facultativo",
  "2027-09-06;Ponto facultativo;facultativo",
  "2027-09-07;Independência do Brasil;nacional",
  "2027-10-11;Criação do Estado;estadual",
  "2027-10-12;Nossa Senhora Aparecida;nacional",
  "2027-10-13;Dia do Servidor Público (antecipação do dia 28 de outubro);facultativo",
  "2027-11-01;Ponto facultativo;facultativo",
  "2027-11-02;Finados;nacional",
  "2027-11-15;Proclamação da República;nacional",
  "2027-11-20;Dia Nacional de Zumbi e da Consciência Negra;nacional",
  "2027-12-24;Véspera do Natal;facultativo",
  "2027-12-25;Natal;nacional",
  "2027-12-31;Véspera do Ano Novo;facultativo",
].join("\n");

/** A mesma lista com o Dia do Servidor adiado de 13/10 para 28/10. */
export const LIST_2027_MOVED = LIST_2027.replace(
  "2027-10-13;Dia do Servidor Público (antecipação do dia 28 de outubro);facultativo",
  "2027-10-28;Dia do Servidor Público;facultativo",
);

export const toBytes = (text: string) => new TextEncoder().encode(text);
