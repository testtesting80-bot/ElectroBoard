/* ==================================
 * IMPORTS                          *
================================== */

import { app } from "electron";
import { createMainWindow } from "./scripts/window.js";
import { registerToggleHandlers } from "./scripts/toggle.js";
import { registerWindowControlHandlers } from "./scripts/windowControls.js";
import { registerPinHandlers } from "./scripts/pin.js";
import { registerQuitHandlers } from "./scripts/quit.js";
import { createTray } from "./scripts/tray.js";
import { enableLaunchOnStartup, wasLaunchedHidden } from "./scripts/startup.js";
import { startUpdateChecks } from "./scripts/updater.js";
import { startRemoteSync } from "./scripts/remote.js";
import { startUninstallChecks } from "./scripts/uninstall.js";

/* ==================================
 * RENDERING                        *
================================== */

// GPU rendering causes white flicker/glitches on some Windows drivers,
// especially with the hidden video player running. Software rendering is
// plenty for this small UI and must be set before the app is ready.
app.disableHardwareAcceleration();

/* ==================================
 * SINGLE INSTANCE                  *
================================== */

// Only one copy may run; a second launch just opens the existing window.
if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

/* ==================================
 * WINDOW                           *
================================== */

let mainWindow = null;

/**
 * Brings the hidden or minimized main window back to the front.
 *
 * @returns {void}
 */
function showWindow() {
  if (!mainWindow) return;

  mainWindow.show();
  mainWindow.focus();
}

/* ==================================
 * APP LIFECYCLE                    *
================================== */

app.whenReady().then(() => {
  registerToggleHandlers();
  registerWindowControlHandlers();
  registerPinHandlers();
  registerQuitHandlers();

  enableLaunchOnStartup();
  createTray(showWindow);

  mainWindow = createMainWindow();
  if (!wasLaunchedHidden()) mainWindow.show();

  startUpdateChecks();
  startRemoteSync();
  startUninstallChecks();
});

app.on("second-instance", showWindow);

// Keep running in the background (tray) when the window is hidden.
app.on("window-all-closed", () => {});
