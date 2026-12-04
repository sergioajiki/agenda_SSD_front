"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Valor de texto guardado no sessionStorage desta aba — sobrevive a sair e
 * voltar para a página (ex.: agenda → monitoramento → agenda, desde que o
 * monitoramento abre na mesma janela, 1.6.0), mas não a fechar a aba.
 *
 * useSyncExternalStore em vez de useState + useEffect: no primeiro desenho
 * (que tem que bater com o HTML gerado no build) vale o `fallback`; logo em
 * seguida o React troca pelo valor guardado, sem aviso de "hydration".
 * Sem acesso ao sessionStorage (navegador bloqueando), o valor fica só em
 * memória e tudo continua funcionando, só não sobrevive à troca de página.
 */
const CHANGE_EVENT = "agenda-session-value";
const memory = new Map<string, string>();

function read(key: string): string | null {
  try {
    const stored = sessionStorage.getItem(key);
    if (stored !== null) return stored;
  } catch {
    // sem sessionStorage: cai na memória
  }
  return memory.get(key) ?? null;
}

export function useSessionValue(key: string, fallback: string): [string, (value: string) => void] {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const handler = (e: Event) => {
        if ((e as CustomEvent<string>).detail === key) onChange();
      };
      window.addEventListener(CHANGE_EVENT, handler);
      return () => window.removeEventListener(CHANGE_EVENT, handler);
    },
    [key]
  );

  const value = useSyncExternalStore(
    subscribe,
    () => read(key) ?? fallback,
    () => fallback
  );

  const setValue = useCallback(
    (next: string) => {
      if (read(key) === next) return;
      memory.set(key, next);
      try {
        sessionStorage.setItem(key, next);
      } catch {
        // sem sessionStorage: fica só na memória
      }
      window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: key }));
    },
    [key]
  );

  return [value, setValue];
}
