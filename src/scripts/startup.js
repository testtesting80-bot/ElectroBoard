/* ==================================
 * IMPORTS                          *
================================== */

import { app } from "electron";

/* ==================================
 * CONSTANTS                        *
================================== */

const HIDDEN_FLAG = "--hidden";

/* ==================================
 * STARTUP                          *
================================== */

/**
 * Registers the app to launch when Windows starts.
 * Only runs for the installed app, so dev runs don't register electron.exe.
 *
 * @returns {void}
 */
export function enableLaunchOnStartup() {
  if (!app.isPackaged) return;

  app.setLoginItemSettings({
    openAtLogin: true,
    args: [HIDDEN_FLAG],
  });
}

/**
 * Tells whether the app was started by Windows at login.
 *
 * @returns {boolean} True when it should start hidden in the background.
 */
export function wasLaunchedHidden() {
  return process.argv.includes(HIDDEN_FLAG);
}
