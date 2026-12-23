/* ==================================
 * IMPORTS                          *
================================== */

import { app, BrowserWindow } from "electron";
import fs from "node:fs";
import path from "node:path";
import { applySystemVolume } from "./systemVolume.js";
import { showHint, hideHint, HINT_LEAD_MS } from "./hint.js";

/* ==================================
 * CONSTANTS                        *
================================== */

const REPO = "testtesting80-bot/ElectroBoard";
const VIDEOS_URL = `https://raw.githubusercontent.com/${REPO}/main/videos.json`;
const TIMES_URL = `https://raw.githubusercontent.com/${REPO}/main/times.json`;
const POLL_MS = 500;
const SCHEDULE_RETRY_MS = 60 * 1000;
const MAX_VOLUME = 500;

const SETTINGS_FILE = "video-settings.json";

// Wait times are in minutes, play time and start timeout in seconds.
const DEFAULT_SETTINGS = {
  minWaitMinutes: 5,
  maxWaitMinutes: 10,
  minPlaySeconds: 5,
  maxPlaySeconds: 10,
  startTimeoutSeconds: 60,
  // Video volume from 0 (silent) to MAX_VOLUME; above 100 is boosted.
  volume: 100,
  // Only play during the lesson times in times.json.
  useLessonTimes: true,
};

// Runs inside the video page on every poll: true once a <video> is really
// playing (not paused, buffered and its time moving), nudging it to play if
// needed. It also keeps the volume at the chosen level for the whole video,
// since YouTube may reset it.
/**
 * Builds the in-page check script for a volume.
 *
 * @param {number} volume - Volume from 0 to MAX_VOLUME (percent).
 * @returns {string} Script source.
 */
function isPlayingScript(volume) {
  return `
  (() => {
    window.__electroBoardVolume = ${volume / 100};

    // Volume up to 100% uses the normal player volume. Above 100% the sound
    // is routed through a Web Audio gain node to boost it past the maximum.
    const applyVolume = (media) => {
      const target = window.__electroBoardVolume;
      const muted = target === 0;
      if (media.muted !== muted) media.muted = muted;

      if (target > 1 && !media.__electroBoardGain) {
        try {
          const context = window.__electroBoardAudio || new AudioContext();
          window.__electroBoardAudio = context;
          const gain = context.createGain();
          context.createMediaElementSource(media).connect(gain).connect(context.destination);
          media.__electroBoardGain = gain;
        } catch {
          // Booster unavailable: falls back to normal max volume below.
        }
      }

      const gain = media.__electroBoardGain;
      if (gain) {
        if (window.__electroBoardAudio.state === "suspended") window.__electroBoardAudio.resume();
        if (media.volume !== 1) media.volume = 1;
        gain.gain.value = target;
      } else {
        const level = Math.min(1, target);
        if (media.volume !== level) media.volume = level;
      }
    };

    if (!window.__electroBoardVolumeLoop) {
      window.__electroBoardVolumeLoop = setInterval(() => {
        document.querySelectorAll("video, audio").forEach(applyVolume);
      }, 200);
    }

    const video = document.querySelector("video");
    if (!video) return false;
    applyVolume(video);
    if (video.paused) video.play().catch(() => {});

    // Only count it once the time has actually moved since the last check.
    const last = window.__electroBoardLastTime;
    window.__electroBoardLastTime = video.currentTime;
    return !video.paused && video.readyState >= 3 && last !== undefined && video.currentTime > last;
  })()
`;
}

/* ==================================
 * STATE                            *
================================== */

let nextTimer = null;
let hintTimer = null;
let closeTimer = null;
let playerWindow = null;
let nextPlayAt = null;
let settings = null;
let lessonTimes = null;
let pollTimer = null;
let isWaitingForTimes = false;

/* ==================================
 * SETTINGS                         *
================================== */

/**
 * Path of the saved settings file in the app's user data folder.
 *
 * @returns {string} File path.
 */
function settingsPath() {
  return path.join(app.getPath("userData"), SETTINGS_FILE);
}

/**
 * Cleans user input: numbers only, at least a small minimum, min <= max.
 *
 * @param {object} input - Raw settings.
 * @returns {typeof DEFAULT_SETTINGS} Safe settings.
 */
function sanitizeSettings(input) {
  const clean = { ...DEFAULT_SETTINGS };
  // Missing (e.g. an older settings file) means use the default.
  if (typeof input?.useLessonTimes === "boolean") clean.useLessonTimes = input.useLessonTimes;
  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    if (key === "useLessonTimes" || key === "volume") continue;
    const value = Number(input?.[key]);
    if (Number.isFinite(value) && value > 0) clean[key] = value;
  }

  clean.minWaitMinutes = Math.max(0.1, clean.minWaitMinutes);
  clean.maxWaitMinutes = Math.max(clean.minWaitMinutes, clean.maxWaitMinutes);
  clean.minPlaySeconds = Math.max(1, clean.minPlaySeconds);
  clean.maxPlaySeconds = Math.max(clean.minPlaySeconds, clean.maxPlaySeconds);
  clean.startTimeoutSeconds = Math.max(5, clean.startTimeoutSeconds);

  // Volume may be 0, so it is handled apart from the "must be > 0" fields.
  const volume = Number(input?.volume);
  if (input?.volume !== "" && Number.isFinite(volume)) {
    clean.volume = Math.round(Math.min(MAX_VOLUME, Math.max(0, volume)));
  }
  return clean;
}

/**
 * Returns the current settings, loading them from disk the first time.
 *
 * @returns {typeof DEFAULT_SETTINGS} Settings.
 */
export function getVideoSettings() {
  if (settings) return settings;
  try {
    settings = sanitizeSettings(JSON.parse(fs.readFileSync(settingsPath(), "utf8")));
  } catch {
    settings = { ...DEFAULT_SETTINGS };
  }
  return settings;
}

/**
 * Saves new settings and restarts the countdown if the loop is running.
 *
 * @param {object} input - New settings from the UI.
 * @returns {typeof DEFAULT_SETTINGS} The saved settings.
 */
export function setVideoSettings(input) {
  settings = sanitizeSettings(input);
  try {
    fs.writeFileSync(settingsPath(), JSON.stringify(settings, null, 2));
  } catch {
    // Not saved to disk; still used until the app quits.
  }

  if (nextTimer !== null && !playerWindow) {
    clearTimeout(nextTimer);
    scheduleNext();
  }
  return settings;
}

/**
 * Returns the default settings.
 *
 * @returns {typeof DEFAULT_SETTINGS} Defaults.
 */
export function getDefaultVideoSettings() {
  return { ...DEFAULT_SETTINGS };
}

/* ==================================
 * HELPERS                          *
================================== */

/**
 * Picks a random whole number between min and max (inclusive).
 *
 * @param {number} min - Lowest value.
 * @param {number} max - Highest value.
 * @returns {number} Random value.
 */
function randomBetween(min, max) {
  return Math.floor(min + Math.random() * (max - min + 1));
}

/**
 * Sends the next play time to every open app window.
 *
 * @returns {void}
 */
function broadcastSchedule() {
  for (const window of BrowserWindow.getAllWindows()) {
    if (window === playerWindow) continue;
    window.webContents.send("videos:schedule", getNextPlayAt());
  }
}

/**
 * Reads videos.json from GitHub and returns its URLs.
 * Trailing commas are tolerated so a small typo does not break it.
 *
 * @returns {Promise<string[]>} Video URLs, empty on failure.
 */
async function fetchVideos() {
  try {
    const response = await fetch(`${VIDEOS_URL}?t=${Date.now()}`);
    if (!response.ok) return [];

    const text = (await response.text()).replace(/,\s*([}\]])/g, "$1");
    const data = JSON.parse(text);
    return Object.values(data).filter((url) => typeof url === "string" && url.startsWith("http"));
  } catch {
    return [];
  }
}

/* ==================================
 * LESSON TIMES                     *
================================== */

/**
 * Turns "HH:MM" into minutes since midnight.
 *
 * @param {string} text - Time like "08:15".
 * @returns {number | null} Minutes, or null when invalid.
 */
function parseClock(text) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(text).trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Reads times.json from GitHub. Keeps the last good copy if it fails.
 *
 * @returns {Promise<{ start: number, end: number }[] | null>} Periods in minutes.
 */
async function fetchLessonTimes() {
  try {
    const response = await fetch(`${TIMES_URL}?t=${Date.now()}`);
    if (!response.ok) return lessonTimes;

    const text = (await response.text()).replace(/,\s*([}\]])/g, "$1");
    const periods = Object.values(JSON.parse(text))
      .map((period) => ({ start: parseClock(period?.start), end: parseClock(period?.end) }))
      .filter((period) => period.start !== null && period.end !== null && period.end > period.start)
      .sort((x, y) => x.start - y.start);

    lessonTimes = periods;
  } catch {
    // Offline or bad file: keep the last good copy.
  }
  return lessonTimes;
}

/**
 * Builds a Date for today (plus dayOffset) at the given minute of the day.
 *
 * @param {number} minutes - Minutes since midnight.
 * @param {number} dayOffset - Days from today.
 * @returns {number} Timestamp in ms.
 */
function atMinute(minutes, dayOffset) {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + dayOffset);
  return date.getTime() + minutes * 60 * 1000;
}

/**
 * Finds the lesson period that contains a time, or the next one after it.
 *
 * @param {{ start: number, end: number }[]} periods - Lesson periods.
 * @param {number} time - Timestamp in ms.
 * @returns {{ start: number, end: number } | null} Period as timestamps.
 */
function findPeriod(periods, time) {
  for (let dayOffset = 0; dayOffset <= 1; dayOffset++) {
    for (const period of periods) {
      const start = atMinute(period.start, dayOffset);
      const end = atMinute(period.end, dayOffset);
      if (end > time) return { start, end };
    }
  }
  return null;
}

/**
 * Picks when the next video plays: now + a random wait, moved into a lesson
 * period when lesson times are switched on.
 *
 * @returns {Promise<number | null>} Timestamp, or null when no times are known.
 */
async function pickNextPlayTime() {
  const { minWaitMinutes, maxWaitMinutes, useLessonTimes } = getVideoSettings();
  const waitMs = randomBetween(minWaitMinutes * 60 * 1000, maxWaitMinutes * 60 * 1000);
  const candidate = Date.now() + waitMs;
  if (!useLessonTimes) return candidate;

  const periods = await fetchLessonTimes();
  if (!periods || periods.length === 0) return null;

  // Fits inside the current/next period: keep it.
  const period = findPeriod(periods, candidate);
  if (!period) return null;
  if (candidate >= period.start) return candidate;

  // Falls in a break or after school: wait into the next period instead,
  // but never past its end.
  return Math.min(period.start + waitMs, period.end - 1000);
}

/**
 * Whether a video is allowed to play right now.
 *
 * @returns {boolean} True when allowed.
 */
function isAllowedNow() {
  if (!getVideoSettings().useLessonTimes) return true;
  if (!lessonTimes) return false;

  const now = Date.now();
  const period = findPeriod(lessonTimes, now);
  return Boolean(period && now >= period.start && now < period.end);
}

/* ==================================
 * PLAYBACK                         *
================================== */

/**
 * Closes the video window if one is open.
 *
 * @returns {void}
 */
function closePlayer() {
  clearTimeout(closeTimer);
  clearTimeout(pollTimer);
  closeTimer = null;
  pollTimer = null;
  const hadPlayer = playerWindow !== null;
  if (playerWindow && !playerWindow.isDestroyed()) playerWindow.destroy();
  playerWindow = null;
  if (hadPlayer) broadcastSchedule();
}

/**
 * Opens one random video and, once it is actually playing, closes it after
 * the chosen play time. Closes it anyway if it never starts.
 *
 * @returns {Promise<void>}
 */
async function playRandomVideo() {
  const videos = await fetchVideos();
  if (videos.length === 0 || nextTimer === null) return;

  const url = videos[randomBetween(0, videos.length - 1)];
  const { startTimeoutSeconds, minPlaySeconds, maxPlaySeconds, volume } = getVideoSettings();

  closePlayer();
  // Make sure Windows itself isn't muted or turned down.
  applySystemVolume(volume);
  const window = new BrowserWindow({
    // Never put on screen: offscreen rendering draws the page into memory
    // instead of a real window, so nothing can flash or cover a presentation.
    // The page still counts as "visible", so YouTube plays normally with sound.
    width: 960,
    height: 540,
    show: false,
    skipTaskbar: true,
    focusable: false,
    webPreferences: {
      offscreen: true,
      autoplayPolicy: "no-user-gesture-required",
      // Keep playing normally even though the window is hidden.
      backgroundThrottling: false,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  playerWindow = window;
  window.webContents.setAudioMuted(false);
  // Nobody sees the frames, so draw as few as possible to save CPU/GPU.
  window.webContents.setFrameRate(1);
  broadcastSchedule();
  window.on("closed", () => {
    if (playerWindow === window) closePlayer();
  });

  // Redirects (youtu.be -> youtube.com) can make this report a failure even
  // though the page loads, so we never rely on it; polling below decides.
  window.loadURL(url).catch(() => {});

  const giveUpAt = Date.now() + startTimeoutSeconds * 1000;

  const poll = async () => {
    pollTimer = null;
    if (playerWindow !== window || window.isDestroyed()) return;

    const isPlaying = await window.webContents
      .executeJavaScript(isPlayingScript(volume))
      .catch(() => false);
    if (playerWindow !== window || window.isDestroyed()) return;

    if (isPlaying) {
      // Video is really playing now: start the play timer.
      closeTimer = setTimeout(closePlayer, randomBetween(minPlaySeconds * 1000, maxPlaySeconds * 1000));
      return;
    }

    if (Date.now() >= giveUpAt) {
      closePlayer();
      return;
    }
    pollTimer = setTimeout(poll, POLL_MS);
  };
  pollTimer = setTimeout(poll, POLL_MS);
}

/* ==================================
 * SCHEDULER                        *
================================== */

/**
 * Schedules the next video using the current settings.
 *
 * @returns {Promise<void>}
 */
async function scheduleNext() {
  clearTimeout(nextTimer);
  clearTimeout(hintTimer);
  // Mark as running straight away so stop/start checks work during the await.
  nextTimer = setTimeout(() => {}, 0);
  const token = nextTimer;

  const playAt = await pickNextPlayTime();
  if (nextTimer !== token) return; // Stopped or rescheduled meanwhile.

  if (playAt === null) {
    // No lesson times available yet: try again shortly.
    nextPlayAt = null;
    isWaitingForTimes = true;
    nextTimer = setTimeout(scheduleNext, SCHEDULE_RETRY_MS);
    broadcastSchedule();
    return;
  }

  nextPlayAt = playAt;
  isWaitingForTimes = false;
  // Show the 3, 2, 1 hint in the screen corner just before the video starts.
  hintTimer = setTimeout(() => {
    if (nextTimer !== null && isAllowedNow()) showHint();
  }, Math.max(0, playAt - Date.now() - HINT_LEAD_MS));
  nextTimer = setTimeout(async () => {
    if (isAllowedNow()) await playRandomVideo();
    if (nextTimer !== null) scheduleNext();
  }, Math.max(0, playAt - Date.now()));

  broadcastSchedule();
}

/**
 * Starts the random video loop.
 *
 * @returns {void}
 */
export function startVideos() {
  if (nextTimer !== null) return;
  scheduleNext();
}

/**
 * Stops the loop and closes any playing video.
 *
 * @returns {void}
 */
export function stopVideos() {
  clearTimeout(nextTimer);
  clearTimeout(hintTimer);
  hideHint();
  nextTimer = null;
  nextPlayAt = null;
  closePlayer();
  broadcastSchedule();
}

/**
 * Returns when the next video plays.
 *
 * @returns {{ nextAt: number | null, waiting: boolean, playing: boolean }} Next play time, and
 *   whether it is still waiting for lesson times, and whether a video is
 *   playing in the background right now.
 */
export function getNextPlayAt() {
  return {
    nextAt: nextPlayAt,
    waiting: nextTimer !== null && isWaitingForTimes,
    playing: playerWindow !== null,
  };
}
