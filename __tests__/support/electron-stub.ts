// What the tests see as `electron` (vitest.config.mts aliases it): the main-process API the
// license and @handijitcom/electron/main touch, as quiet stand-ins the tests drive.
import { EventEmitter } from "node:events";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { vi } from "vitest";

const appEvents = new EventEmitter();
const userData = mkdtempSync(join(tmpdir(), "hd-license-"));

const app = Object.assign(appEvents, {
  getVersion: vi.fn(() => "1.4.0"),
  getPath: vi.fn(() => userData),
  isReady: vi.fn(() => true),
  whenReady: vi.fn(() => Promise.resolve()),
  commandLine: {
    hasSwitch: vi.fn((): boolean => false),
    getSwitchValue: vi.fn((): string => ""),
  },
});
const powerMonitor = new EventEmitter();
const net = { fetch: vi.fn() };
const shell = { openExternal: vi.fn(() => Promise.resolve()) };
const safeStorage = {};
const ipcMain = { handle: vi.fn(), removeHandler: vi.fn() };
const webContents = { getAllWebContents: vi.fn(() => []) };
const BrowserWindow = { getAllWindows: vi.fn(() => []) };
const protocol = {};
const nativeTheme = {};
const screen = {};
const session = {};

export {
  app,
  BrowserWindow,
  ipcMain,
  nativeTheme,
  net,
  powerMonitor,
  protocol,
  safeStorage,
  screen,
  session,
  shell,
  webContents,
};
export default {
  app,
  BrowserWindow,
  ipcMain,
  nativeTheme,
  net,
  powerMonitor,
  protocol,
  safeStorage,
  screen,
  session,
  shell,
  webContents,
};
