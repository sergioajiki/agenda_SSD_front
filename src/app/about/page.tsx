import React from "react";

import { healthService } from "@/services/healthService";
import { HealthData } from "@/models/Health";
import { APP_VERSION } from "@/utils/appInfo";

/**
 * Rota pública e simples: só nome, versão e se o servidor responde. O
 * detalhe (build, commit, memória, dados, backup, novidades) fica na aba
 * "Sobre" do /monitoring, só para ADMIN — memória e números do sistema não
 * precisam ficar abertos a qualquer um.
 */
export default async function AboutPage() {
  let healthData: HealthData | null = null;

  try {
    healthData = (await healthService()) as HealthData;
  } catch (error) {
    console.error("Erro ao obter informações de health", error);
  }

  return (
    <div style={{ padding: 24, color: "#222" }}>
      <h1>Agenda SSD</h1>
      <ul style={{ listStyle: "none", marginTop: 12, lineHeight: 1.7 }}>
        <li>
          <strong>Versão da tela:</strong> {APP_VERSION}
        </li>
        <li>
          <strong>Versão do servidor:</strong> {healthData?.version ?? "sem resposta"}
        </li>
        <li>
          <strong>Servidor:</strong> {healthData ? (healthData.status === "UP" ? "no ar" : healthData.status) : "sem resposta"}
        </li>
      </ul>
    </div>
  );
}
