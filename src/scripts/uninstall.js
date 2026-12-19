/* ==================================
 * IMPORTS                          *
================================== */

import { app } from "electron";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { quitApp } from "./quit.js";

/* ==================================
 * CONSTANTS                        *
================================== */

const REPO = "testtesting80-bot/ElectroBoard";
const UNINSTALL_URL = `https://raw.githubusercontent.com/${REPO}/main/uninstall.json`;
const CHECK_INTERVAL_MS = 5 * 60 * 1000;

/* ==================================
 * STATE                            *
================================== */

let isUninstalling = false;

/* ==================================
 * HELPERS                          *
================================== */

/**
 * Reads uninstall.json from GitHub. Trailing commas are tolerated.
 *
 * @returns {Promise<boolean>} True only when "uninstall" is exactly true.
 */
async function shouldUninstall() {
  try {
    const response = await fetch(`${UNINSTALL_URL}?t=${Date.now()}`);
    if (!response.ok) return false;

    const text = (await response.text()).replace(/,\s*([}\]])/g, "$1");
    return JSON.parse(text).uninstall === true;
  } catch {
    // Offline or bad file: never uninstall by accident.
    return false;
  }
}

/**
 * Finds the uninstaller that the installer placed next to the app's .exe.
 *
 * @returns {string | null} Path to the uninstaller, or null if missing.
 */
function findUninstaller() {
  const installDir = path.dirname(app.getPath("exe"));
  const filePath = path.join(installDir, `Uninstall ${app.getName()}.exe`);
  return fs.existsSync(filePath) ? filePath : null;
}

/* ==================================
 * UNINSTALL                        *
================================== */

/**
 * Removes the app from startup, runs the uninstaller silently and quits.
 *
 * @returns {Promise<void>}
 */
async function checkUninstall() {
  if (isUninstalling || !(await shouldUninstall())) return;

  const uninstaller = findUninstaller();
  if (!uninstaller) return;

  isUninstalling = true;
  app.setLoginItemSettings({ openAtLogin: false });

  const child = spawn(uninstaller, ["/S"], { detached: true, stdio: "ignore" });
  child.unref();
  quitApp();
}

/**
 * Checks uninstall.json now and then every few minutes.
 * Only runs for the installed app, never during development.
 *
 * @returns {void}
 */
export function startUninstallChecks() {
  if (!app.isPackaged) return;

  checkUninstall();
  setInterval(checkUninstall, CHECK_INTERVAL_MS);
}
