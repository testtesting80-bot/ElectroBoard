/* ==================================
 * IMPORTS                          *
================================== */

import { BrowserWindow, screen } from "electron";
import path from "node:path";
import { fileURLToPath } from "node:url";

/* ==================================
 * CONSTANTS                        *
================================== */

const ROOT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SIZE = 56;
const MARGIN = 16;
// 3 numbers of 1 second each, plus a little time for the last fade.
export const HINT_LEAD_MS = 3000;
const HINT_TOTAL_MS = 3600;

/* ==================================
 * STATE                            *
================================== */

let hintWindow = null;
let hideTimer = null;

/* ==================================
 * HINT                             *
================================== */

/**
 * Closes the countdown hint if it is showing.
 *
 * @returns {void}
 */
export function hideHint() {
  clearTimeout(hideTimer);
  hideTimer = null;
  if (hintWindow && !hintWindow.isDestroyed()) hintWindow.destroy();
  hintWindow = null;
}

/**
 * Shows a small 3, 2, 1 countdown in the top-right corner of the screen.
 * It floats above everything, ignores the mouse and never takes focus,
 * so it can't interrupt whatever is on the board.
 *
 * @returns {void}
 */
export function showHint() {
  hideHint();

  const { x, y, width } = screen.getPrimaryDisplay().workArea;
  const window = new BrowserWindow({
    x: x + width - SIZE - MARGIN,
    y: y + MARGIN,
    width: SIZE,
    height: SIZE,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    focusable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  hintWindow = window;

  window.setAlwaysOnTop(true, "screen-saver");
  window.setIgnoreMouseEvents(true);
  window.once("ready-to-show", () => {
    if (hintWindow === window) window.showInactive();
  });
  window.loadFile(path.join(ROOT_DIR, "frontend", "hint.html"));

  hideTimer = setTimeout(hideHint, HINT_TOTAL_MS);
}
