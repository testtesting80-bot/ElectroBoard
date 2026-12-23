/* ==================================
 * CONSTANTS                        *
================================== */

const MAX_PIN_LENGTH = 8;

/* ==================================
 * ELEMENTS                         *
================================== */

const pinView = document.getElementById("pinView");
const mainView = document.getElementById("mainView");
const pinDisplay = document.getElementById("pinDisplay");
const pinMessage = document.getElementById("pinMessage");
const keypad = document.getElementById("keypad");
const keys = keypad.querySelectorAll(".key");

const statusLabel = document.getElementById("status");
const enableButton = document.getElementById("enableButton");
const disableButton = document.getElementById("disableButton");
const minimizeButton = document.getElementById("minimizeButton");
const closeButton = document.getElementById("closeButton");
const quitButton = document.getElementById("quitButton");
const countdownLabel = document.getElementById("countdown");
const settingsView = document.getElementById("settingsView");
const settingsForm = document.getElementById("settingsForm");
const settingsMessage = document.getElementById("settingsMessage");
const settingsButton = document.getElementById("settingsButton");
const settingsBackButton = document.getElementById("settingsBackButton");
const settingsResetButton = document.getElementById("settingsResetButton");
const volumeSlider = document.getElementById("volumeSlider");
const volumeInput = document.getElementById("volumeInput");
const overwriteNotice = document.getElementById("overwriteNotice");
const settingsNotice = document.getElementById("settingsNotice");

/* ==================================
 * STATE                            *
================================== */

let enteredPin = "";
let isChecking = false;
let nextVideoAt = null;
let isWaitingForTimes = false;
let isVideoPlaying = false;
let isLocked = false;
let lastEnabled = false;

/* ==================================
 * PIN SCREEN                       *
================================== */

/**
 * Shows the typed digits on screen.
 *
 * @returns {void}
 */
function renderPin() {
  pinDisplay.classList.remove("is-error");
  // Show one dot per digit so the pin stays hidden.
  pinDisplay.textContent = "•".repeat(enteredPin.length);
}

/**
 * Shows a message under the pin title and optionally flags an error.
 *
 * @param {string} message - Text to show.
 * @param {boolean} isError - Whether to show the error shake.
 * @returns {void}
 */
function showPinMessage(message, isError) {
  pinMessage.textContent = message;
  if (!isError) return;

  // Re-trigger the shake animation on every wrong attempt.
  pinDisplay.classList.remove("is-error");
  void pinDisplay.offsetWidth;
  pinDisplay.classList.add("is-error");
}

/**
 * Locks or unlocks the keypad while the pin is being checked.
 *
 * @param {boolean} isLocked - Whether the keys should be disabled.
 * @returns {void}
 */
function setKeypadLocked(isLocked) {
  isChecking = isLocked;
  keys.forEach((key) => (key.disabled = isLocked));
}

/**
 * Sends the typed pin to the main process and reacts to the result.
 *
 * @returns {Promise<void>}
 */
async function submitPin() {
  if (enteredPin.length === 0) return;

  setKeypadLocked(true);
  showPinMessage("Checking...", false);
  const result = await window.electroBoard.verifyPin(enteredPin);
  setKeypadLocked(false);

  switch (result) {
    case "ok":
      unlockApp();
      return;
    case "offline":
      showPinMessage("Couldn't reach the server. Try again.", true);
      return;
    default:
      enteredPin = "";
      showPinMessage("Wrong pin. Try again.", true);
      pinDisplay.textContent = "";
      return;
  }
}

/**
 * Handles a single keypad press.
 *
 * @param {string} key - A digit, "clear" or "enter".
 * @returns {void}
 */
function handleKey(key) {
  if (isChecking) return;

  switch (key) {
    case "enter":
      submitPin();
      return;
    case "clear":
      enteredPin = "";
      renderPin();
      return;
    default:
      if (enteredPin.length >= MAX_PIN_LENGTH) return;
      enteredPin += key;
      renderPin();
      return;
  }
}

/**
 * Maps a physical keyboard press to a keypad key.
 *
 * @param {KeyboardEvent} event - Keyboard event.
 * @returns {void}
 */
function handleKeyboard(event) {
  if (!mainView.classList.contains("hidden")) return;

  switch (event.key) {
    case "Enter":
      handleKey("enter");
      return;
    case "Backspace":
    case "Escape":
      handleKey("clear");
      return;
    default:
      if (!/^[0-9]$/.test(event.key)) return;
      handleKey(event.key);
      return;
  }
}

/**
 * Resets to the pin screen so the pin must be entered again.
 *
 * @returns {void}
 */
function lockApp() {
  enteredPin = "";
  renderPin();
  showPinMessage("Type the pin to unlock.", false);
  mainView.classList.add("hidden");
  settingsView.classList.add("hidden");
  pinView.classList.remove("hidden");
}

/**
 * Swaps the pin screen for the main screen.
 *
 * @returns {void}
 */
function unlockApp() {
  pinView.classList.add("hidden");
  mainView.classList.remove("hidden");
  window.electroBoard.getState().then(render);
}

/* ==================================
 * MAIN SCREEN                      *
================================== */

/**
 * Updates the UI so only the opposite action can be clicked.
 *
 * @param {boolean} isEnabled - Current toggle state.
 * @returns {void}
 */
function render(isEnabled) {
  lastEnabled = isEnabled;
  // Nothing can be toggled here while the online overwrite is in control.
  enableButton.disabled = isLocked || isEnabled;
  disableButton.disabled = isLocked || !isEnabled;
  statusLabel.textContent = isEnabled ? "Active" : "Inactive";
  statusLabel.classList.toggle("is-on", isEnabled);
}

/**
 * Sends a toggle action to the main process and re-renders.
 *
 * @param {"enable" | "disable"} action - Requested action.
 * @returns {Promise<void>}
 */
async function handleToggle(action) {
  const isEnabled = await window.electroBoard.setState(action);
  render(isEnabled);
}

/* ==================================
 * VIDEO COUNTDOWN                  *
================================== */

/**
 * Updates the "next video" countdown text.
 *
 * @returns {void}
 */
function renderCountdown() {
  countdownLabel.classList.toggle("hidden", nextVideoAt === null && !isWaitingForTimes && !isVideoPlaying);
  countdownLabel.classList.toggle("is-playing", isVideoPlaying);
  if (isVideoPlaying) {
    countdownLabel.textContent = "▶ Video playing in the background";
    return;
  }
  if (isWaitingForTimes) {
    countdownLabel.textContent = "Waiting for lesson times...";
    return;
  }
  if (nextVideoAt === null) return;

  const seconds = Math.max(0, Math.ceil((nextVideoAt - Date.now()) / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = String(Math.floor((seconds % 3600) / 60)).padStart(2, "0");
  const rest = String(seconds % 60).padStart(2, "0");
  const time = hours > 0 ? `${hours}:${minutes}:${rest}` : `${minutes}:${rest}`;
  countdownLabel.textContent = seconds === 0 ? "Playing video..." : `Next video in ${time}`;
}

/**
 * Stores a new play time sent by the main process.
 *
 * @param {{ nextAt: number | null, waiting: boolean, playing: boolean }} schedule - Next play time.
 * @returns {void}
 */
function setNextVideo(schedule) {
  nextVideoAt = schedule?.nextAt ?? null;
  isWaitingForTimes = Boolean(schedule?.waiting);
  isVideoPlaying = Boolean(schedule?.playing);
  renderCountdown();
}

/* ==================================
 * ADVANCED SETTINGS                *
================================== */

/**
 * Puts settings values into the form fields.
 *
 * @param {Record<string, number>} values - Settings to show.
 * @returns {void}
 */
function fillSettingsForm(values) {
  for (const [key, value] of Object.entries(values)) {
    const input = settingsForm.elements.namedItem(key);
    if (!input) continue;
    if (input.type === "checkbox") input.checked = Boolean(value);
    else input.value = value;
  }
  volumeSlider.value = volumeInput.value;
}

/**
 * Opens the settings screen with the current values.
 *
 * @returns {Promise<void>}
 */
async function openSettings() {
  settingsMessage.textContent = "";
  fillSettingsForm(await window.electroBoard.getVideoSettings());
  mainView.classList.add("hidden");
  settingsView.classList.remove("hidden");
}

/**
 * Goes back from settings to the main screen.
 *
 * @returns {void}
 */
function closeSettings() {
  settingsView.classList.add("hidden");
  mainView.classList.remove("hidden");
}

/**
 * Saves the form and shows the cleaned values the main process kept.
 *
 * @param {SubmitEvent} event - Form submit event.
 * @returns {Promise<void>}
 */
async function saveSettings(event) {
  event.preventDefault();
  const input = Object.fromEntries(new FormData(settingsForm));
  // Unchecked boxes are left out of FormData, so send the checkbox explicitly.
  input.useLessonTimes = settingsForm.elements.namedItem("useLessonTimes").checked;
  fillSettingsForm(await window.electroBoard.setVideoSettings(input));
  settingsMessage.textContent = "Saved.";
}

/**
 * Fills the form with the default values (saved on Save).
 *
 * @returns {Promise<void>}
 */
async function resetSettings() {
  fillSettingsForm(await window.electroBoard.getDefaultVideoSettings());
  settingsMessage.textContent = "Defaults loaded. Press Save to keep them.";
}

/* ==================================
 * INIT                             *
================================== */

keys.forEach((key) => key.addEventListener("click", () => handleKey(key.dataset.key)));
document.addEventListener("keydown", handleKeyboard);

enableButton.addEventListener("click", () => handleToggle("enable"));
disableButton.addEventListener("click", () => handleToggle("disable"));
minimizeButton.addEventListener("click", () => window.electroBoard.windowAction("minimize"));
closeButton.addEventListener("click", () => window.electroBoard.windowAction("close"));
settingsButton.addEventListener("click", openSettings);
settingsBackButton.addEventListener("click", closeSettings);
settingsResetButton.addEventListener("click", resetSettings);
settingsForm.addEventListener("submit", saveSettings);
// Keep the volume slider and number box in step with each other.
volumeSlider.addEventListener("input", () => (volumeInput.value = volumeSlider.value));
volumeInput.addEventListener("input", () => {
  const value = Math.min(500, Math.max(0, Number(volumeInput.value) || 0));
  volumeSlider.value = value;
});
quitButton.addEventListener("click", () => window.electroBoard.quit());
window.electroBoard.onLock(lockApp);
window.electroBoard.onVideoSchedule(setNextVideo);
window.electroBoard.getNextVideo().then(setNextVideo);
setInterval(renderCountdown, 1000);

/**
 * Locks every control while the online overwrite is in control.
 *
 * @param {boolean} locked - Whether the overwrite is active.
 * @returns {void}
 */
function setLocked(locked) {
  isLocked = Boolean(locked);
  overwriteNotice.classList.toggle("hidden", !isLocked);
  settingsNotice.classList.toggle("hidden", !isLocked);
  for (const element of settingsForm.elements) element.disabled = isLocked;
  if (isLocked) settingsMessage.textContent = "";
  render(lastEnabled);
}

// Settings, on/off or the lock changed from manual_overwrite.json online.
window.electroBoard.onRemoteApplied(({ isEnabled, settings, locked }) => {
  setLocked(locked);
  render(isEnabled);
  if (!settingsView.classList.contains("hidden")) fillSettingsForm(settings);
});
window.electroBoard.isOverwriteActive().then(setLocked);

// Version tag on the home screen.
window.electroBoard.getVersion().then((version) => {
  document.getElementById("versionLabel").textContent = `v${version}`;
});
