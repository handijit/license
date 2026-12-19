import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { createLicense, createLocalLicense } from "@handijitcom/license/main";
import { app } from "electron";
import { describe, expect, it, vi } from "vitest";

import {
  DEVICE_ID_PATTERN,
  deviceIdOf,
  readMachineId,
  runFile,
} from "../../lib/main/device-id";
import createLicenseStore, {
  createMemoryLicenseStore,
  licenseRecordSchema,
} from "../../lib/main/license-store";
import { NOW } from "../support/license-kit";

const DAY = 86_400_000;

describe("the device id", () => {
  it("reads the machine id of macOS and Windows, by absolute path", async () => {
    const run = vi.fn(async (file: string) =>
      file === "/usr/sbin/ioreg"
        ? '"IOPlatformUUID" = "0A1B2C3D-4E5F-6071-8293-A4B5C6D7E8F9"'
        : "    MachineGuid    REG_SZ    1A2B3C4D-5E6F-7081-9203-A4B5C6D7E8F9\n"
    );
    expect(await readMachineId("darwin", run)).toBe(
      "0a1b2c3d-4e5f-6071-8293-a4b5c6d7e8f9"
    );
    vi.stubEnv("SystemRoot", "D:\\Windows");
    expect(await readMachineId("win32", run)).toBe(
      "1a2b3c4d-5e6f-7081-9203-a4b5c6d7e8f9"
    );
    expect(run.mock.calls[1]?.[0]).toMatch(/^D:\\Windows/);
    vi.stubEnv("SystemRoot", undefined as never);
    delete process.env.SystemRoot;
    await readMachineId("win32", run);
    expect(run.mock.calls[2]?.[0]).toMatch(/^C:\\Windows/);
  });

  it("has none on another system, unreadable output or a failure", async () => {
    expect(await readMachineId("linux", vi.fn())).toBeNull();
    expect(await readMachineId("darwin", async () => "nothing")).toBeNull();
    expect(await readMachineId("win32", async () => "nothing")).toBeNull();
    expect(
      await readMachineId("darwin", async () => {
        throw new Error("denied");
      })
    ).toBeNull();
  });

  it("derives one id per program and machine, never the machine id itself", () => {
    const a = deviceIdOf("machine", "oto-servis");
    expect(a).toMatch(DEVICE_ID_PATTERN);
    expect(a).toBe(deviceIdOf("machine", "oto-servis"));
    expect(a).not.toBe(deviceIdOf("machine", "kuafor"));
    expect(a).not.toContain("machine");
    expect(deviceIdOf(null, "oto-servis")).not.toBe(
      deviceIdOf(null, "oto-servis")
    );
  });

  it("runs a program without a shell and gives its output", async () => {
    expect(
      await runFile(process.execPath, ["-e", "process.stdout.write('ok')"])
    ).toBe("ok");
    await expect(runFile("/nonexistent/program", [])).rejects.toThrow();
  });
});

describe("the license record", () => {
  it("fills what an old or empty record lacks", () => {
    expect(licenseRecordSchema.parse({})).toEqual({
      deviceId: null,
      token: null,
      keyLast4: null,
      lastCheckedAt: null,
      latestSeenAt: 0,
    });
  });

  it("lives in memory until the start", async () => {
    const store = createMemoryLicenseStore({ keyLast4: "AAAA" });
    await store.set({ token: "t" });
    expect(store.get()).toMatchObject({ keyLast4: "AAAA", token: "t" });
  });

  it("is written to <userData>/license.json", async () => {
    const store = await createLicenseStore();
    await store.set({ keyLast4: "P3NC" });
    const file = join(app.getPath("userData"), "license.json");
    await vi.waitFor(async () =>
      expect(JSON.parse(await readFile(file, "utf8"))).toMatchObject({
        keyLast4: "P3NC",
      })
    );
  });

  it("is the license's default, in memory when the file cannot be opened", async () => {
    const quiet = createLicense({
      product: "oto-servis",
      appVersion: "1.0.0",
      fetch: vi.fn(),
    });
    expect((await quiet.start()).status).toBe("activation-required");
    quiet.dispose();
    const logger = { info: vi.fn(), warn: vi.fn() };
    vi.mocked(app.getPath).mockImplementationOnce(() => {
      throw new Error("no userData");
    });
    const license = createLicense({
      product: "oto-servis",
      appVersion: "1.0.0",
      fetch: vi.fn(),
      logger,
    });
    expect((await license.start()).status).toBe("activation-required");
    expect(logger.warn).toHaveBeenCalledWith(
      "license: the record file could not be opened; the record is kept in memory",
      expect.any(Object)
    );
    license.dispose();
  });
});

describe("createLocalLicense", () => {
  it("runs a local build with its license in place and no network", async () => {
    const license = createLocalLicense({
      product: "oto-servis",
      appVersion: "1.0.0",
    });
    const state = await license.start();
    expect(state).toMatchObject({
      status: "active",
      holder: "Yerel deneme",
      expiresAt: null,
      isLocal: true,
    });
    expect(state.keyLast4).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}$/);
    expect((await license.check()).status).toBe("active");
    expect(license.isWritable()).toBe(true);
    license.dispose();
  });

  it("starts at the activation screen when asked, where any well-formed key activates", async () => {
    const license = createLocalLicense({
      product: "oto-servis",
      appVersion: "1.0.0",
      isActivated: false,
    });
    expect((await license.start()).status).toBe("activation-required");
    expect((await license.activate("abc")).activation.error).toBe(
      "LICENSE_KEY_MALFORMED"
    );
    expect((await license.activate("HD-00000-00000-00000-0000A")).status).toBe(
      "active"
    );
    expect(license.getState().keyLast4).toBe("000A");
    license.dispose();
  });

  it("shows any strip on request", async () => {
    const logger = { info: vi.fn(), warn: vi.fn() };
    const expiring = createLocalLicense({
      product: "oto-servis",
      appVersion: "1.0.0",
      holder: "Deneme Oto",
      expiresAt: NOW + 3 * DAY,
      now: () => NOW,
      logger,
    });
    expect(await expiring.start()).toMatchObject({
      status: "expiring",
      daysLeft: 3,
      holder: "Deneme Oto",
    });
    expiring.dispose();
    const released = createLocalLicense({
      product: "oto-servis",
      status: "released",
    });
    expect((await released.start()).status).toBe("released");
    released.dispose();
  });
});
