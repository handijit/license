import { execFile } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { join } from "node:path";

/** What `deviceId` may be: 32–128 characters of A-Z a-z 0-9 _ -. */
const DEVICE_ID_PATTERN = /^[A-Za-z0-9_-]{32,128}$/;

const MACHINE_ID_TIMEOUT_MS = 5000;
const IOREG = "/usr/sbin/ioreg";
const MAC_UUID_PATTERN = /"IOPlatformUUID"\s*=\s*"([0-9A-Fa-f-]{36})"/;
const WINDOWS_GUID_PATTERN = /MachineGuid\s+REG_SZ\s+([0-9A-Fa-f-]{36})/;

/** Runs a program by absolute path, without a shell, and resolves with its output. */
type RunFile = (file: string, args: readonly string[]) => Promise<string>;

const runFile: RunFile = (file, args) =>
  new Promise((resolve, reject) => {
    execFile(
      file,
      [...args],
      { timeout: MACHINE_ID_TIMEOUT_MS, windowsHide: true },
      (error, stdout) => {
        if (error === null) resolve(stdout);
        else reject(error);
      }
    );
  });

/**
 * The operating system's own id of this machine: the IOPlatformUUID on macOS, the MachineGuid on
 * Windows. Both survive reinstalling the program. `null` when it cannot be read.
 */
const readMachineId = async (
  platform: string,
  run: RunFile = runFile
): Promise<string | null> => {
  try {
    if (platform === "darwin") {
      const output = await run(IOREG, ["-rd1", "-c", "IOPlatformExpertDevice"]);
      return MAC_UUID_PATTERN.exec(output)?.[1]?.toLowerCase() ?? null;
    }
    if (platform === "win32") {
      const windows = process.env.SystemRoot ?? "C:\\Windows";
      const output = await run(join(windows, "System32", "reg.exe"), [
        "query",
        "HKLM\\SOFTWARE\\Microsoft\\Cryptography",
        "/v",
        "MachineGuid",
      ]);
      return WINDOWS_GUID_PATTERN.exec(output)?.[1]?.toLowerCase() ?? null;
    }
  } catch {
    // No machine id: the caller falls back to a random one.
  }
  return null;
};

/**
 * A device id for this program on this machine: derived from the machine id (a reinstall finds
 * the same id, so the key activates again on the same computer; two programs see two ids; the
 * backend never sees the machine id), random only when the machine has no readable id.
 */
const deviceIdOf = (machineId: string | null, product: string): string =>
  machineId === null
    ? randomBytes(32).toString("base64url")
    : createHash("sha256")
        .update(`handijit-device:${product}:${machineId}`)
        .digest("base64url");

export type { RunFile };
export { DEVICE_ID_PATTERN, deviceIdOf, readMachineId, runFile };
