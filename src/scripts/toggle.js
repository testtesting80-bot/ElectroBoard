/* ==================================
 * IMPORTS                          *
================================== */

import { ipcMain } from "electron";
import {
  startVideos,
  stopVideos,
  getNextPlayAt,
  getVideoSettings,
  setVideoSettings,
  getDefaultVideoSettings,
} from "./videos.js";

/* ==================================
 * STATE                            *
================================== */

let isEnabled = false;

/* ==================================
 * TOGGLE LOGIC                     *
================================== */

/**
 * Applies a toggle action and returns the resulting state.
 * Repeating the current state is ignored.
 *
 * @param {"enable" | "disable"} action - Requested action.
 * @returns {boolean} Whether the app is enabled after the action.
 */
function applyToggle(action) {
  switch (action) {
    case "enable":
      if (isEnabled) return isEnabled;
      isEnabled = true;
      startVideos();
      return isEnabled;
    case "disable":
      if (!isEnabled) return isEnabled;
      isEnabled = false;
      stopVideos();
      return isEnabled;
    default:
      return isEnabled;
  }
}

/**
 * Registers IPC handlers the renderer uses to read and change the toggle.
 *
 * @returns {void}
 */
export function registerToggleHandlers() {
  ipcMain.handle("toggle:get", () => isEnabled);
  ipcMain.handle("toggle:set", (event, action) => applyToggle(action));
  ipcMain.handle("videos:next", () => getNextPlayAt());
  ipcMain.handle("videos:getSettings", () => getVideoSettings());
  ipcMain.handle("videos:setSettings", (event, input) => setVideoSettings(input));
  ipcMain.handle("videos:defaultSettings", () => getDefaultVideoSettings());
}
