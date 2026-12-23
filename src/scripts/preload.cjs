/* ==================================
 * IMPORTS                          *
================================== */

const { contextBridge, ipcRenderer } = require("electron");

/* ==================================
 * BRIDGE                           *
================================== */

// Exposes a tiny, safe API to the frontend as window.electroBoard.
contextBridge.exposeInMainWorld("electroBoard", {
  getState: () => ipcRenderer.invoke("toggle:get"),
  setState: (action) => ipcRenderer.invoke("toggle:set", action),
  windowAction: (action) => ipcRenderer.send("window:action", action),
  verifyPin: (pin) => ipcRenderer.invoke("pin:verify", pin),
  onLock: (callback) => ipcRenderer.on("app:lock", () => callback()),
  getNextVideo: () => ipcRenderer.invoke("videos:next"),
  onVideoSchedule: (callback) => ipcRenderer.on("videos:schedule", (event, nextAt) => callback(nextAt)),
  getVideoSettings: () => ipcRenderer.invoke("videos:getSettings"),
  setVideoSettings: (input) => ipcRenderer.invoke("videos:setSettings", input),
  getDefaultVideoSettings: () => ipcRenderer.invoke("videos:defaultSettings"),
  isOverwriteActive: () => ipcRenderer.invoke("remote:get"),
  onRemoteApplied: (callback) => ipcRenderer.on("remote:applied", (event, data) => callback(data)),
  getVersion: () => ipcRenderer.invoke("app:version"),
  quit: () => ipcRenderer.send("app:quit"),
});
