/* ==================================
 * IMPORTS                          *
================================== */

import { app, ipcMain } from "electron";

/* ==================================
 * STATE                            *
================================== */

let isQuitting = false;

/* ==================================
 * QUIT LOGIC                       *
================================== */

/**
 * Tells whether the app is fully quitting (instead of hiding to the background).
 *
 * @returns {boolean} True once a real quit was requested.
 */
export function getIsQuitting() {
  return isQuitting;
}

/**
 * Fully quits the app, including the background process.
 *
 * @returns {void}
 */
export function quitApp() {
  isQuitting = true;
  app.quit();
}

/**
 * Registers the IPC handler for the in-app quit button.
 *
 * @returns {void}
 */
export function registerQuitHandlers() {
  ipcMain.on("app:quit", quitApp);
}
