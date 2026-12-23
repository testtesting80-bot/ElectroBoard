/* ==================================
 * IMPORTS                          *
================================== */

import { spawn } from "node:child_process";

/* ==================================
 * CONSTANTS                        *
================================== */

// Talks to the Windows Core Audio API (default speakers) from PowerShell,
// so no extra packages are needed. {LEVEL} is replaced with 0.0 - 1.0.
const SCRIPT = `
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume {
  int f(); int g(); int h(); int i();
  int SetMasterVolumeLevelScalar(float level, Guid context);
  int j();
  int GetMasterVolumeLevelScalar(out float level);
  int k(); int l(); int m(); int n();
  int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, Guid context);
  int GetMute(out bool mute);
}
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice {
  int Activate(ref Guid id, int clsCtx, IntPtr activationParams, out IAudioEndpointVolume endpoint);
}
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator {
  int f();
  int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice device);
}
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumerator { }
public static class ElectroBoardAudio {
  public static void Set(float level) {
    var enumerator = (IMMDeviceEnumerator)new MMDeviceEnumerator();
    IMMDevice device;
    Marshal.ThrowExceptionForHR(enumerator.GetDefaultAudioEndpoint(0, 1, out device));
    var id = typeof(IAudioEndpointVolume).GUID;
    IAudioEndpointVolume volume;
    Marshal.ThrowExceptionForHR(device.Activate(ref id, 23, IntPtr.Zero, out volume));
    Marshal.ThrowExceptionForHR(volume.SetMute(false, Guid.Empty));
    Marshal.ThrowExceptionForHR(volume.SetMasterVolumeLevelScalar(level, Guid.Empty));
  }
}
'@
[ElectroBoardAudio]::Set({LEVEL})
`;

/* ==================================
 * SYSTEM VOLUME                    *
================================== */

/**
 * Unmutes Windows and sets its master volume, so a video is never silent
 * because the PC itself was turned down. Anything above 100% is capped at
 * 100%, since the extra boost already happens inside the video player.
 *
 * @param {number} percent - Video volume setting (0 - 500).
 * @returns {Promise<void>} Resolves when done (also on failure).
 */
export function applySystemVolume(percent) {
  if (process.platform !== "win32" || !(percent > 0)) return Promise.resolve();

  const level = (Math.min(100, percent) / 100).toFixed(2);
  const encoded = Buffer.from(SCRIPT.replace("{LEVEL}", level), "utf16le").toString("base64");

  return new Promise((resolve) => {
    const child = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded], {
      windowsHide: true,
      stdio: "ignore",
    });
    child.on("error", () => resolve());
    child.on("exit", () => resolve());
  });
}
