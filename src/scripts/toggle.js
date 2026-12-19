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
import { isOverwriteActive } from "./remote.js";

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
export function applyToggle(action) {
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
  // Local changes are refused while the online overwrite is in control.
  ipcMain.handle("toggle:set", (event, action) => applyToggle(isOverwriteActive() ? "get" : action));
  ipcMain.handle("videos:next", () => getNextPlayAt());
  ipcMain.handle("videos:getSettings", () => getVideoSettings());
  ipcMain.handle("videos:setSettings", (event, input) =>
    isOverwriteActive() ? getVideoSettings() : setVideoSettings(input),
  );
  ipcMain.handle("videos:defaultSettings", () => getDefaultVideoSettings());
}
