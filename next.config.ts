import type { NextConfig } from "next";
import { execSync } from "child_process";
import packageJson from "./package.json";

/**
 * Commit do build, para a aba "Sobre" do monitoramento. O `-c
 * safe.directory=*` evita o erro de "dubious ownership" quando o build roda
 * com um usuário diferente do dono da pasta. Sem git (ex.: build a partir de
 * um zip), fica vazio — a aba mostra "sem commit".
 */
function gitCommit(): string {
  try {
    return execSync("git -c safe.directory=* rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return "";
  }
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Só para o `next dev`: o Next 16 bloqueia, por padrão, os arquivos de
  // desenvolvimento (/_next/*) pedidos por outro endereço que não localhost.
  // A máquina de desenvolvimento abre a agenda pelo IP. Não afeta o build de
  // produção do notebook.
  allowedDevOrigins: ["10.26.57.174"],
  // Versão (package.json), hora do build e commit, fixados no momento do
  // `npm run build` — lidos em utils/appInfo.ts.
  env: {
    NEXT_PUBLIC_APP_VERSION: packageJson.version,
    NEXT_PUBLIC_BUILD_TIME: new Date().toISOString(),
    NEXT_PUBLIC_GIT_COMMIT: gitCommit(),
  },
};

export default nextConfig;
