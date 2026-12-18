/* ==================================
 * IMPORTS                          *
================================== */

import { app } from "electron";
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { quitApp } from "./quit.js";

/* ==================================
 * CONSTANTS                        *
================================== */

const REPO = "testtesting80-bot/ElectroBoard";
const VERSION_URL = `https://raw.githubusercontent.com/${REPO}/main/version.json`;
const INSTALLER_NAME = "ElectroBoard-Setup.exe";
const INSTALLER_URL = `https://github.com/${REPO}/releases/latest/download/${INSTALLER_NAME}`;
const CHECK_INTERVAL_MS = 60 * 60 * 1000;

/* ==================================
 * VERSION HELPERS                  *
================================== */

/**
 * Compares two dotted version strings, e.g. "0.2" vs "0.1.0".
 * Missing parts count as 0, so "0.1" equals "0.1.0".
 *
 * @param {string} a - First version.
 * @param {string} b - Second version.
 * @returns {boolean} True when a is higher than b.
 */
function isNewerVersion(a, b) {
  const partsA = a.split(".").map(Number);
  const partsB = b.split(".").map(Number);
  const length = Math.max(partsA.length, partsB.length);

  for (let index = 0; index < length; index++) {
    const numberA = partsA[index] || 0;
    const numberB = partsB[index] || 0;
    if (numberA === numberB) continue;
    return numberA > numberB;
  }

  return false;
}

/**
 * Reads the latest version number from version.json on GitHub.
 *
 * @returns {Promise<string | null>} Latest version, or null if it could not be read.
 */
async function fetchLatestVersion() {
  try {
    const response = await fetch(`${VERSION_URL}?t=${Date.now()}`);
    if (!response.ok) return null;

    const data = await response.json();
    if (!data.version) return null;

    return String(data.version);
  } catch {
    return null;
  }
}

/* ==================================
 * INSTALL                          *
================================== */

/**
 * Downloads the newest installer from the latest GitHub release.
 *
 * @returns {Promise<string | null>} Path to the downloaded installer, or null on failure.
 */
async function downloadInstaller() {
  try {
    const response = await fetch(INSTALLER_URL);
    if (!response.ok) return null;

    const filePath = path.join(app.getPath("temp"), INSTALLER_NAME);
    await fs.writeFile(filePath, Buffer.from(await response.arrayBuffer()));
    return filePath;
  } catch {
    return null;
  }
}

/**
 * Runs the installer silently and quits this version.
 * The installer replaces the old install and starts the new version (--force-run).
 *
 * @param {string} installerPath - Path to the downloaded installer.
 * @returns {void}
 */
function runInstaller(installerPath) {
  const child = spawn(installerPath, ["/S", "--force-run"], {
    detached: true,
    stdio: "ignore",
  });
  child.unref();
  quitApp();
}

/* ==================================
 * UPDATE CHECK                     *
================================== */

/**
 * Checks GitHub for a newer version and installs it when found.
 *
 * @returns {Promise<void>}
 */
async function checkForUpdate() {
  const latestVersion = await fetchLatestVersion();
  if (!latestVersion) return;
  if (!isNewerVersion(latestVersion, app.getVersion())) return;

  const installerPath = await downloadInstaller();
  if (!installerPath) return;

  runInstaller(installerPath);
}

/**
 * Starts checking for updates now and then every hour.
 * Only runs for the installed app, never during development.
 *
 * @returns {void}
 */
export function startUpdateChecks() {
  if (!app.isPackaged) return;

  checkForUpdate();
  setInterval(checkForUpdate, CHECK_INTERVAL_MS);
}
