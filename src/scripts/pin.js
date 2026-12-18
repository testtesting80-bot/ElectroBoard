/* ==================================
 * IMPORTS                          *
================================== */

import { ipcMain } from "electron";

/* ==================================
 * CONSTANTS                        *
================================== */

const PIN_URL = "https://raw.githubusercontent.com/testtesting80-bot/ElectroBoard/main/pin.json";

/* ==================================
 * PIN LOGIC                        *
================================== */

/**
 * Fetches the current pin code from the GitHub repository.
 * A timestamp is added so a fresh copy is read instead of a cached one.
 *
 * @returns {Promise<string | null>} The pin as a string, or null if it could not be read.
 */
async function fetchPin() {
  try {
    const response = await fetch(`${PIN_URL}?t=${Date.now()}`);
    if (!response.ok) return null;

    const data = await response.json();
    if (data.pincode === undefined) return null;

    return String(data.pincode);
  } catch {
    return null;
  }
}

/**
 * Checks an entered pin against the one stored on GitHub.
 *
 * @param {string} enteredPin - Digits typed on the keypad.
 * @returns {Promise<"ok" | "wrong" | "offline">} Result of the check.
 */
async function verifyPin(enteredPin) {
  const pin = await fetchPin();
  if (pin === null) return "offline";
  if (enteredPin !== pin) return "wrong";
  return "ok";
}

/**
 * Registers IPC handlers the renderer uses to check the pin.
 *
 * @returns {void}
 */
export function registerPinHandlers() {
  ipcMain.handle("pin:verify", (event, enteredPin) => verifyPin(String(enteredPin)));
}
