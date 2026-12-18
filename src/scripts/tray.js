/* ==================================
 * IMPORTS                          *
================================== */

import { Menu, Tray, nativeImage } from "electron";
import path from "node:path";
import { fileURLToPath } from "node:url";

/* ==================================
 * CONSTANTS                        *
================================== */

const ROOT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

/* ==================================
 * STATE                            *
================================== */

// Kept in module scope so the tray icon isn't garbage collected.
let tray = null;

/* ==================================
 * TRAY                             *
================================== */

/**
 * Creates the system tray icon used while the app runs in the background.
 *
 * @param {() => void} showWindow - Opens the main window.
 * @returns {void}
 */
export function createTray(showWindow) {
  if (tray) return;

  const icon = nativeImage.createFromPath(path.join(ROOT_DIR, "logo.png")).resize({ width: 16, height: 16 });
  tray = new Tray(icon);
  tray.setToolTip("ElectroBoard");
  tray.setContextMenu(
    // No quit here on purpose: quitting needs the pin, via the in-app button.
    Menu.buildFromTemplate([{ label: "Open ElectroBoard", click: showWindow }]),
  );
  tray.on("click", showWindow);
}
