/* ==================================
 * IMPORTS                          *
================================== */

import { BrowserWindow, ipcMain } from "electron";
import { getVideoSettings, setVideoSettings } from "./videos.js";
import { applyToggle } from "./toggle.js";

/* ==================================
 * CONSTANTS                        *
================================== */

const REPO = "testtesting80-bot/ElectroBoard";
const OVERWRITE_URL = `https://raw.githubusercontent.com/${REPO}/main/manual_overwrite.json`;
const CHECK_INTERVAL_MS = 60 * 1000;

/* ==================================
 * STATE                            *
================================== */

// Last applied file contents, so each online change is applied only once and
// local changes made afterwards at the board are not reverted every minute.
let lastApplied = null;

// While true the board is controlled online only: local changes are refused.
let overwriteActive = false;

/**
 * Tells whether the online overwrite is currently in control.
 *
 * @returns {boolean} True while "overwrite" is true online.
 */
export function isOverwriteActive() {
  return overwriteActive;
}

/* ==================================
 * HELPERS                          *
================================== */

/**
 * Reads manual_overwrite.json from GitHub. Trailing commas are tolerated.
 *
 * @returns {Promise<object | null>} Parsed file, or null on failure.
 */
async function fetchOverwrite() {
  try {
    const response = await fetch(`${OVERWRITE_URL}?t=${Date.now()}`);
    if (!response.ok) return null;

    const text = (await response.text()).replace(/,\s*([}\]])/g, "$1");
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * Turns the online file's "settings" block into the app's settings shape.
 * Anything missing keeps its current local value.
 *
 * @param {object} remote - The "settings" block.
 * @returns {object} Settings input for setVideoSettings.
 */
function toLocalSettings(remote) {
  const next = { ...getVideoSettings() };
  if (remote?.time_between?.from !== undefined) next.minWaitMinutes = remote.time_between.from;
  if (remote?.time_between?.to !== undefined) next.maxWaitMinutes = remote.time_between.to;
  if (remote?.play_time?.from !== undefined) next.minPlaySeconds = remote.play_time.from;
  if (remote?.play_time?.to !== undefined) next.maxPlaySeconds = remote.play_time.to;
  if (remote?.give_up?.time !== undefined) next.startTimeoutSeconds = remote.give_up.time;
  if (remote?.volume?.max !== undefined) next.volume = remote.volume.max;
  if (typeof remote?.lesson_only?.enabled === "boolean") next.useLessonTimes = remote.lesson_only.enabled;
  return next;
}

/**
 * Tells every app window that the state or settings changed remotely.
 *
 * @param {boolean} isEnabled - Toggle state after applying.
 * @returns {void}
 */
function broadcast(isEnabled) {
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send("remote:applied", { isEnabled, settings: getVideoSettings(), locked: overwriteActive });
  }
}

/* ==================================
 * SYNC                             *
================================== */

/**
 * Applies the online file when "overwrite" is true and it changed since last time.
 *
 * @returns {Promise<void>}
 */
async function checkOverwrite() {
  const data = await fetchOverwrite();
  // Offline: keep the last known lock state.
  if (!data) return;

  if (data.overwrite !== true) {
    // Turning overwrite off and on again re-applies the same values.
    lastApplied = null;
    if (overwriteActive) {
      overwriteActive = false;
      broadcast(applyToggle("get"));
    }
    return;
  }

  const wasActive = overwriteActive;
  overwriteActive = true;

  const fingerprint = JSON.stringify(data);
  if (fingerprint === lastApplied) {
    if (!wasActive) broadcast(applyToggle("get"));
    return;
  }
  lastApplied = fingerprint;

  if (data.settings) setVideoSettings(toLocalSettings(data.settings));

  // "enabled" wins if both are true; both false leaves the board as it is.
  let isEnabled = applyToggle("get");
  if (data.status?.enabled === true) isEnabled = applyToggle("enable");
  else if (data.status?.disabled === true) isEnabled = applyToggle("disable");

  broadcast(isEnabled);
}

/**
 * Checks the online overwrite file now and then every minute.
 *
 * @returns {void}
 */
export function startRemoteSync() {
  ipcMain.handle("remote:get", () => overwriteActive);
  checkOverwrite();
  setInterval(checkOverwrite, CHECK_INTERVAL_MS);
}
