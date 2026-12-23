/* ==================================
 * IMPORTS                          *
================================== */

import { app, BrowserWindow, ipcMain } from "electron";

/* ==================================
 * WINDOW CONTROLS                  *
================================== */

/**
 * Applies a titlebar action to the window that sent it.
 *
 * @param {Electron.IpcMainEvent} event - IPC event from the renderer.
 * @param {"minimize" | "close"} action - Requested window action.
 * @returns {void}
 */
function applyWindowAction(event, action) {
  const window = BrowserWindow.fromWebContents(event.sender);
  if (!window) return;

  switch (action) {
    case "minimize":
      window.minimize();
      return;
    case "close":
      window.close();
      return;
    default:
      return;
  }
}

/**
 * Registers IPC handlers for the custom titlebar buttons.
 *
 * @returns {void}
 */
export function registerWindowControlHandlers() {
  ipcMain.on("window:action", applyWindowAction);
  ipcMain.handle("app:version", () => app.getVersion());
}
