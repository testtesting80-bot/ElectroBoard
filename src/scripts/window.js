/* ==================================
 * IMPORTS                          *
================================== */

import { BrowserWindow } from "electron";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getIsQuitting } from "./quit.js";

/* ==================================
 * CONSTANTS                        *
================================== */

const ROOT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

/* ==================================
 * WINDOW                           *
================================== */

/**
 * Creates the small, fixed-size main window (hidden until shown).
 *
 * @returns {BrowserWindow} The created window.
 */
export function createMainWindow() {
  const window = new BrowserWindow({
    width: 520,
    height: 820,
    show: false,
    resizable: false,
    maximizable: false,
    frame: false,
    backgroundColor: "#7ec8ff",
    icon: path.join(ROOT_DIR, "logo.png"),
    webPreferences: {
      preload: path.join(ROOT_DIR, "scripts", "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Lock the app again whenever it is minimized.
  window.on("minimize", () => window.webContents.send("app:lock"));

  // Closing hides to the background and locks; only a real quit closes it.
  window.on("close", (event) => {
    if (getIsQuitting()) return;

    event.preventDefault();
    window.webContents.send("app:lock");
    window.hide();
  });

  window.loadFile(path.join(ROOT_DIR, "frontend", "index.html"));
  return window;
}
