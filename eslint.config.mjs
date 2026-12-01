import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Next 16: o eslint-config-next já exporta flat config, sem o FlatCompat.
const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Regras novas do react-hooks 7 (React Compiler), que chegaram com o
    // Next 16. Apontam padrões que funcionam (setState dentro de useEffect,
    // ref atualizada no render) mas que o Compiler prefere de outro jeito.
    // Ficam como aviso até uma revisão própria, fora do upgrade.
    rules: {
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/refs": "warn",
    },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts"]),
]);

export default eslintConfig;
