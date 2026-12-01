/**
 * Versão do front, fixada no `npm run build` (ver next.config.ts). Em
 * `npm run dev` a hora do build é a hora em que o servidor de dev subiu.
 */
export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION || "dev";
export const APP_BUILD_TIME = process.env.NEXT_PUBLIC_BUILD_TIME || "";
export const APP_GIT_COMMIT = process.env.NEXT_PUBLIC_GIT_COMMIT || "";
