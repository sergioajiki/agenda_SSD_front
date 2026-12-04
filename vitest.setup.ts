// Comparações de DOM do Testing Library (toBeInTheDocument, toBeDisabled…)
// disponíveis em todos os testes.
import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

// Desmonta o que cada teste desenhou. O Testing Library só faz isso sozinho
// com `globals: true` no Vitest; sem isso, as telas de um teste ficariam na
// página do seguinte.
afterEach(() => {
  cleanup();
});
