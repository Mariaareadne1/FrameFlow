/** True in the browser build (vite.web.config.ts defines it); the Electron build leaves it undefined. */
export const IS_WEB: boolean = typeof __FRAMEFLOW_WEB__ !== 'undefined' && __FRAMEFLOW_WEB__
