import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Testes do front (Vitest). Rodar: `npm test` (uma vez) ou
 * `npm run test:watch` (fica observando os arquivos).
 *
 * - Os testes ficam ao lado do código, em `*.test.ts` / `*.test.tsx`.
 * - Ambiente jsdom: um navegador simulado, para testar componentes e o que
 *   usa window/sessionStorage. Funções puras rodam nele sem problema.
 * - O alias "@/..." é o mesmo do tsconfig.json.
 */
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: ["./vitest.setup.ts"],
  },
});
