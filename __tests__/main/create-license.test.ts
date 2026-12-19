import { LICENSE_TEXTS, LicenseError } from "@handijitcom/license";
import type { LicenseState } from "@handijitcom/license";
import { createLicense } from "@handijitcom/license/main";
import type { LicenseOptions } from "@handijitcom/license/main";
import { app, net } from "electron";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createFakeApi,
  createMemorySecrets,
  createMemoryStore,
  problem,
} from "../support/fake-api";
import {
  claimsOf,
  DAY,
  DEVICE_ID,
  KEY,
  makeKey,
  NOW,
  NOW_S,
  signToken,
} from "../support/license-kit";

const SIGNER = makeKey("hd-license-test-1");
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

type Setup = Partial<LicenseOptions> & {
  readonly record?: Parameters<typeof createMemoryStore>[0];
  readonly secrets?: Record<string, string>;
};

// Every license a test makes is disposed after it: no timer outlives its test.
const made: { dispose: () => void }[] = [];

const setup = ({ record, secrets, ...options }: Setup = {}) => {
  const clock = { now: NOW };
  const api = createFakeApi(SIGNER, () => clock.now);
  const store = createMemoryStore(record);
  const guard = createMemorySecrets(secrets);
  const logger = { info: vi.fn(), warn: vi.fn() };
  const license = createLicense({
    product: "oto-servis",
    appVersion: "1.0.0",
    keys: [SIGNER.entry],
    fetch: api.fetch,
    store,
    secretStore: guard,
    logger,
    deviceId: DEVICE_ID,
    deviceName: "Kasa",
    platform: "darwin",
    arch: "arm64",
    now: () => clock.now,
    ...options,
  });
  made.push(license);
  // The start and the check it begins in the background.
  const settle = async (): Promise<LicenseState> => {
    await license.start();
    return license.check();
  };
  return { api, clock, store, guard, logger, license, settle };
};

/** A token handijit-api signed earlier, as the record keeps it. */
const stored = (overrides: Record<string, unknown> = {}) =>
  signToken(claimsOf({ iat: NOW_S - 3600, ...overrides }), SIGNER);

const neverLogsSecrets = (logger: {
  info: ReturnType<typeof vi.fn>;
  warn: ReturnType<typeof vi.fn>;
}): void => {
  const logged = JSON.stringify([
    ...logger.info.mock.calls,
    ...logger.warn.mock.calls,
  ]);
  for (const secret of [KEY, "7K2QF", DEVICE_ID, "eyJ"]) {
    expect(logged).not.toContain(secret);
  }
};

afterEach(() => {
  for (const license of made.splice(0)) license.dispose();
  vi.useRealTimers();
  app.removeAllListeners("browser-window-focus");
});

describe("createLicense: settings", () => {
  it("refuses settings that can only be programming errors", () => {
    const base = { product: "oto-servis", appVersion: "1.0.0" };
    expect(() => createLicense({ ...base, product: "Oto Servis" })).toThrow(
      /slug/
    );
    expect(() => createLicense({ ...base, product: 1 as never })).toThrow(
      TypeError
    );
    expect(() => createLicense({ ...base, appVersion: "v1" })).toThrow(
      /version/
    );
    expect(() => createLicense({ ...base, deviceId: "short" })).toThrow(
      /deviceId/
    );
    expect(() => createLicense({ ...base, keys: [] })).toThrow(/key/);
    for (const apiBaseUrl of [
      "http://api.handijit.com/api",
      "https://user:pass@api.handijit.com",
      "https://user@api.handijit.com",
      "https://:pass@api.handijit.com",
      "not a url",
      "ftp://localhost",
    ]) {
      expect(() => createLicense({ ...base, apiBaseUrl })).toThrow(/https/);
    }
  });

  it("takes its defaults from the app and the system", () => {
    vi.mocked(app.getVersion).mockReturnValue("2.3.4");
    const license = createLicense({ product: "oto-servis" });
    expect(license.getState()).toMatchObject({
      status: "activation-required",
      isLocal: false,
    });
    for (const apiBaseUrl of [
      "http://127.0.0.1:8080/api/",
      "http://localhost",
    ]) {
      expect(() =>
        createLicense({ product: "oto-servis", apiBaseUrl })
      ).not.toThrow();
    }
  });

  it("sends through Electron's net.fetch by default", async () => {
    const { api } = setup();
    vi.mocked(net.fetch).mockImplementation(((url: string, init: RequestInit) =>
      api.fetch(url, init)) as never);
    const { license } = setup({
      fetch: undefined as never,
      apiBaseUrl: "https://api.test/api",
    });
    const state = await license.activate(KEY);
    expect(state.status).toBe("active");
    expect(vi.mocked(net.fetch).mock.calls[0]?.[0]).toBe(
      "https://api.test/api/public/licenses/activate"
    );
  });
});

describe("createLicense: the first start", () => {
  it("asks for the key and sends nothing", async () => {
    const { api, license, settle } = setup();
    expect(license.getState()).toEqual({
      status: "activation-required",
      holder: null,
      keyLast4: null,
      expiresAt: null,
      daysLeft: null,
      lastCheckedAt: null,
      isLocal: false,
      activation: { pending: false, error: null },
    });
    await settle();
    expect(api.fetch).not.toHaveBeenCalled();
    expect(license.isWritable()).toBe(false);
    expect(() => license.require()).toThrow(LicenseError);
    expect(Object.isFrozen(license.getState())).toBe(true);
  });

  it("starts once", async () => {
    const { license } = setup();
    expect(license.start()).toBe(license.start());
    await license.start();
  });

  it("checks nothing before the start", async () => {
    const { api, license } = setup({ record: { token: stored() } });
    expect((await license.check()).status).toBe("activation-required");
    expect(api.fetch).not.toHaveBeenCalled();
  });
});

describe("createLicense: activation", () => {
  it("activates the key on this computer and holds the license", async () => {
    const { api, guard, license, logger, settle, store } = setup();
    await settle();
    const seen: LicenseState[] = [];
    license.onChange((state) => seen.push(state));
    const state = await license.activate(" hd-7k2qf-m9xta-4bw8r-zp3nc ");
    expect(api.calls).toEqual([
      {
        path: "/api/public/licenses/activate",
        body: {
          key: KEY,
          product: "oto-servis",
          deviceId: DEVICE_ID,
          deviceName: "Kasa",
          os: "darwin",
          arch: "arm64",
          appVersion: "1.0.0",
        },
      },
    ]);
    expect(seen[0]?.activation).toEqual({ pending: true, error: null });
    expect(state).toEqual({
      status: "active",
      holder: "Yılmaz Oto",
      keyLast4: "P3NC",
      expiresAt: null,
      daysLeft: null,
      lastCheckedAt: NOW,
      isLocal: false,
      activation: { pending: false, error: null },
    });
    expect(license.isWritable()).toBe(true);
    expect(() => license.require()).not.toThrow();
    expect(store.get()).toMatchObject({ keyLast4: "P3NC", lastCheckedAt: NOW });
    expect(store.get().token).toMatch(/^eyJ/);
    expect(guard.values.get("license.clock")).toBe(String(NOW));
    expect(JSON.stringify(store.get())).not.toContain("7K2QF");
    expect(logger.info).toHaveBeenCalledWith("license: token held", {
      status: "active",
      kid: SIGNER.kid,
      expiresAt: null,
    });
    neverLogsSecrets(logger);
  });

  it("starts the license when asked before the start", async () => {
    const { license } = setup();
    expect((await license.activate(KEY)).status).toBe("active");
  });

  it("refuses a malformed key before any request", async () => {
    const { api, license } = setup();
    const state = await license.activate("HD-7K2QF-M9XTA");
    expect(state.activation).toEqual({
      pending: false,
      error: "LICENSE_KEY_MALFORMED",
    });
    expect(api.fetch).not.toHaveBeenCalled();
  });

  it("refuses on a system the licenses do not cover", async () => {
    const { api, license } = setup({ platform: "linux" });
    expect((await license.activate(KEY)).activation.error).toBe(
      "UNSUPPORTED_PLATFORM"
    );
    const other = setup({ arch: "ia32" });
    expect((await other.license.activate(KEY)).activation.error).toBe(
      "UNSUPPORTED_PLATFORM"
    );
    expect(api.fetch).not.toHaveBeenCalled();
  });

  it.each([
    [problem(400, "LICENSE_KEY_MALFORMED"), "LICENSE_KEY_MALFORMED"],
    [problem(404, "LICENSE_NOT_FOUND"), "LICENSE_NOT_FOUND"],
    [problem(409, "LICENSE_DEVICE_MISMATCH"), "LICENSE_DEVICE_MISMATCH"],
    [problem(410, "LICENSE_REVOKED"), "LICENSE_REVOKED"],
    [problem(410, "LICENSE_EXPIRED"), "LICENSE_EXPIRED"],
    [problem(429, "TOO_MANY_REQUESTS"), "TOO_MANY_REQUESTS"],
    ["network" as const, "OFFLINE"],
    [problem(500, "INTERNAL_ERROR"), "SERVICE_UNAVAILABLE"],
    [{ status: 200, body: { nothing: true } }, "SERVICE_UNAVAILABLE"],
  ])("says why it failed: %j", async (reply, code) => {
    const { api, license, logger } = setup();
    api.activate.mockReturnValue(reply);
    const state = await license.activate(KEY);
    expect(state.status).toBe("activation-required");
    expect(state.activation).toEqual({ pending: false, error: code });
    expect(logger.warn).toHaveBeenCalledWith(
      "license: the activation failed",
      expect.any(Object)
    );
    neverLogsSecrets(logger);
  });

  it("refuses a token that does not verify", async () => {
    const { api, license } = setup();
    api.activate.mockReturnValue({
      status: 200,
      body: { token: signToken(claimsOf(), makeKey("hd-license-other")) },
    });
    expect((await license.activate(KEY)).activation.error).toBe(
      "LICENSE_TOKEN_INVALID"
    );
    api.activate.mockReturnValue(api.issue({ product: "kuafor" }));
    expect((await license.activate(KEY)).status).toBe("activation-required");
  });

  it("clears the last error when a new activation begins and runs one at a time", async () => {
    const { api, license } = setup();
    await license.activate("x");
    const first = license.activate(KEY);
    expect(license.activate("HD-00000-00000-00000-00000")).toBe(first);
    expect((await first).activation.error).toBeNull();
    expect(api.calls).toHaveLength(1);
  });

  it("replaces a read-only license with a new key", async () => {
    const { api, license, settle } = setup({
      record: { token: stored({ status: "revoked" }), keyLast4: "AAAA" },
    });
    api.check.mockReturnValue("network");
    expect((await settle()).status).toBe("revoked");
    api.activate.mockReturnValue(api.issue({ lid: 43, holder: "Yeni Oto" }));
    const state = await license.activate("HD-11111-22222-33333-44444");
    expect(state).toMatchObject({
      status: "active",
      holder: "Yeni Oto",
      keyLast4: "4444",
    });
  });
});

describe("createLicense: the stored license", () => {
  it("holds a stored token offline and checks it in the background", async () => {
    const { api, license, settle } = setup({
      record: { token: stored(), keyLast4: "P3NC", lastCheckedAt: NOW - DAY },
    });
    api.check.mockReturnValue("network");
    const started = await license.start();
    expect(started).toMatchObject({
      status: "active",
      holder: "Yılmaz Oto",
      keyLast4: "P3NC",
      lastCheckedAt: NOW - DAY,
    });
    const checked = await settle();
    expect(checked).toBe(started);
    expect(api.calls).toEqual([
      {
        path: "/api/public/licenses/check",
        body: {
          token: stored(),
          deviceId: DEVICE_ID,
          deviceName: "Kasa",
          os: "darwin",
          arch: "arm64",
          appVersion: "1.0.0",
        },
      },
    ]);
  });

  it("takes the fresh token of a check", async () => {
    const { api, license, settle, store } = setup({
      record: { token: stored(), keyLast4: "P3NC" },
    });
    api.check.mockReturnValue(
      api.issue({ holder: "Yılmaz Oto Ltd.", expiresAt: NOW_S + 100 * 86_400 })
    );
    const state = await settle();
    expect(state).toMatchObject({
      status: "active",
      holder: "Yılmaz Oto Ltd.",
      expiresAt: NOW + 100 * DAY,
      daysLeft: 100,
      lastCheckedAt: NOW,
    });
    expect(store.get().token).not.toBe(stored());
    expect(license.getState()).toBe(state);
  });

  it.each(["revoked", "released"] as const)(
    "turns read-only when handijit-api says %s",
    async (status) => {
      const { api, license, settle } = setup({ record: { token: stored() } });
      api.check.mockReturnValue(api.issue({ status }));
      expect((await settle()).status).toBe(status);
      expect(license.isWritable()).toBe(false);
      let refusal: unknown;
      try {
        license.require();
      } catch (error) {
        refusal = error;
      }
      expect(refusal).toBeInstanceOf(LicenseError);
      expect((refusal as LicenseError).toJSON()).toEqual({
        name: "LicenseError",
        code: "READ_ONLY",
        message: LICENSE_TEXTS.refusal,
        fields: [],
        details: { reason: status },
      });
    }
  );

  it("ignores a token older than the held one", async () => {
    const { api, logger, settle } = setup({ record: { token: stored() } });
    api.check.mockReturnValue(
      api.issue({ status: "revoked", iat: NOW_S - 7200 })
    );
    expect((await settle()).status).toBe("active");
    expect(logger.warn).toHaveBeenCalledWith(
      "license: a token older than the held one was ignored"
    );
  });

  it("keeps the held token when the check is refused or not answered", async () => {
    for (const reply of [
      problem(404, "LICENSE_NOT_FOUND"),
      problem(400, "LICENSE_TOKEN_INVALID"),
      "network" as const,
      { status: 200, body: { token: "not.a.token" } },
    ]) {
      const { api, logger, settle } = setup({ record: { token: stored() } });
      api.check.mockReturnValue(reply);
      const state = await settle();
      expect(state.status).toBe("active");
      expect(state.lastCheckedAt).toBeNull();
      expect(logger.warn).toHaveBeenCalled();
      neverLogsSecrets(logger);
    }
  });

  it("pauses after too many requests", async () => {
    const { api, clock, license, settle } = setup({
      record: { token: stored() },
    });
    api.check.mockReturnValue(
      problem(429, "TOO_MANY_REQUESTS", { "retry-after": "120" })
    );
    await settle();
    clock.now += MINUTE;
    await license.check();
    expect(api.calls).toHaveLength(1);
    clock.now += MINUTE;
    api.check.mockReturnValue(problem(429, "TOO_MANY_REQUESTS"));
    await license.check();
    expect(api.calls).toHaveLength(2);
    clock.now += 9 * MINUTE;
    await license.check();
    expect(api.calls).toHaveLength(2);
    clock.now += MINUTE;
    await license.check();
    expect(api.calls).toHaveLength(3);
  });

  it("asks again for the key when the stored token does not belong here", async () => {
    const { api, license, logger } = setup({
      record: {
        token: signToken(claimsOf({ device: "0".repeat(64) }), SIGNER),
      },
    });
    expect((await license.start()).status).toBe("activation-required");
    expect(logger.warn).toHaveBeenCalledWith(
      "license: the stored token was not accepted",
      { reason: "wrong-device" }
    );
    await license.check();
    expect(api.fetch).not.toHaveBeenCalled();
  });

  it("drops a check's answer when a key was activated meanwhile", async () => {
    const { api, license } = setup({
      record: { token: stored({ status: "released" }) },
    });
    let release = (): void => undefined;
    api.gate = new Promise((resolve) => {
      release = resolve;
    });
    await license.start();
    const checking = license.check();
    await vi.waitFor(() => expect(api.calls).toHaveLength(1));
    api.check.mockReturnValue(
      api.issue({ status: "released", iat: NOW_S + 60 })
    );
    expect((await license.activate(KEY)).status).toBe("active");
    release();
    expect((await checking).status).toBe("active");
  });
});

describe("createLicense: the end of a license and the clock", () => {
  it("is expiring in its last 14 days and expired after its last day", async () => {
    const expiresAt = NOW_S + 10 * 86_400;
    const { api, clock, license, settle } = setup({
      record: { token: stored({ expiresAt }) },
    });
    api.check.mockReturnValue("network");
    expect(await settle()).toMatchObject({
      status: "expiring",
      daysLeft: 10,
      expiresAt: expiresAt * 1000,
    });
    expect(license.isWritable()).toBe(true);
    clock.now = expiresAt * 1000;
    expect(license.isWritable()).toBe(false);
    expect(license.getState()).toMatchObject({
      status: "expired",
      daysLeft: 0,
    });
  });

  it("does not reopen an expired license when the clock is turned back", async () => {
    const expiresAt = NOW_S + 86_400;
    const { api, guard, license, settle } = setup({
      record: { token: stored({ expiresAt }) },
      secrets: { "license.clock": String(NOW + 2 * DAY) },
    });
    api.check.mockReturnValue("network");
    expect((await settle()).status).toBe("expired");
    expect(license.isWritable()).toBe(false);
    expect(Number(guard.values.get("license.clock"))).toBe(NOW + 2 * DAY);
  });

  it("takes the later of the record's and the secret's guard, and the token's iat", async () => {
    const expiresAt = NOW_S + 86_400;
    const plain = setup({
      record: { token: stored({ expiresAt }), latestSeenAt: NOW + 2 * DAY },
      secrets: { "license.clock": "not a moment" },
    });
    plain.api.check.mockReturnValue("network");
    expect((await plain.settle()).status).toBe("expired");
    const unreadable = setup({ record: { token: stored({ expiresAt }) } });
    unreadable.guard.get.mockRejectedValue(new Error("locked"));
    unreadable.api.check.mockReturnValue("network");
    expect((await unreadable.settle()).status).toBe("expiring");
    // A clock far behind the token's issue: the signed iat is the floor.
    const behind = setup({
      record: {
        token: signToken(
          claimsOf({ iat: NOW_S + 3 * 86_400, expiresAt: NOW_S + 2 * 86_400 }),
          SIGNER
        ),
      },
    });
    behind.api.check.mockReturnValue("network");
    expect((await behind.settle()).status).toBe("expired");
  });

  it("lets a newer token correct a clock that was set ahead", async () => {
    const expiresAt = NOW_S + 10 * 86_400;
    const { api, license, settle } = setup({
      record: { token: stored({ expiresAt }) },
      secrets: { "license.clock": String(NOW + 30 * DAY) },
    });
    api.check.mockReturnValue(api.issue({ expiresAt, iat: NOW_S - 3600 }));
    // The same token again only raises the guard.
    expect((await settle()).status).toBe("expired");
    api.check.mockReturnValue(api.issue({ expiresAt }));
    expect((await license.check()).status).toBe("expiring");
  });

  it("keeps the guard in the plain record without a secret store", async () => {
    const { guard, logger, license, settle, store } = setup();
    guard.isAvailable = false;
    await settle();
    await license.activate(KEY);
    await vi.waitFor(() => expect(store.get().latestSeenAt).toBe(NOW));
    expect(logger.warn).toHaveBeenCalledWith(
      "license: no secret store; the clock guard is kept in the plain record"
    );
    await license.activate(KEY);
    expect(guard.set).toHaveBeenCalledTimes(1);
  });

  it("writes the guard every 10 minutes it moves", async () => {
    const { clock, guard, license, settle } = setup();
    await settle();
    expect(guard.set).toHaveBeenCalledWith("license.clock", String(NOW));
    guard.set.mockClear();
    clock.now += 5 * MINUTE;
    license.isWritable();
    expect(guard.set).not.toHaveBeenCalled();
    clock.now += 5 * MINUTE;
    license.isWritable();
    expect(guard.set).toHaveBeenCalledWith(
      "license.clock",
      String(NOW + 10 * MINUTE)
    );
  });

  it("publishes the days left and the end as time passes", async () => {
    vi.useFakeTimers({
      now: NOW,
      toFake: ["setTimeout", "clearTimeout", "Date"],
    });
    const expiresAt = NOW_S + 86_400 + 3600;
    const { api, license, settle } = setup({
      now: Date.now,
      record: { token: stored({ expiresAt }) },
    });
    api.check.mockReturnValue("network");
    expect(await settle()).toMatchObject({ status: "expiring", daysLeft: 1 });
    const seen: string[] = [];
    license.onChange((state) => seen.push(`${state.status}:${state.daysLeft}`));
    await vi.advanceTimersByTimeAsync(HOUR + 1);
    expect(seen).toEqual(["expiring:0"]);
    await vi.advanceTimersByTimeAsync(DAY);
    expect(seen).toEqual(["expiring:0", "expired:0"]);
    license.dispose();
  });
});

describe("createLicense: the schedule", () => {
  it("checks every interval and when a window comes to the front", async () => {
    vi.useFakeTimers({
      now: NOW,
      toFake: ["setTimeout", "clearTimeout", "Date"],
    });
    const { api, license, settle } = setup({
      now: Date.now,
      checkIntervalMs: HOUR,
      record: { token: stored() },
    });
    await settle();
    expect(api.calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(HOUR);
    expect(api.calls).toHaveLength(2);
    app.emit("browser-window-focus");
    await vi.advanceTimersByTimeAsync(0);
    expect(api.calls).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(10 * MINUTE);
    app.emit("browser-window-focus");
    await vi.advanceTimersByTimeAsync(0);
    expect(api.calls).toHaveLength(3);
    license.dispose();
    await vi.advanceTimersByTimeAsync(10 * HOUR);
    app.emit("browser-window-focus");
    expect(api.calls).toHaveLength(3);
    expect(app.listenerCount("browser-window-focus")).toBe(0);
  });

  it("falls back to 6 hours for an interval out of range", async () => {
    vi.useFakeTimers({
      now: NOW,
      toFake: ["setTimeout", "clearTimeout", "Date"],
    });
    const { api, license, settle } = setup({
      now: Date.now,
      checkIntervalMs: 1000,
      record: { token: stored() },
    });
    await settle();
    await vi.advanceTimersByTimeAsync(5 * HOUR);
    expect(api.calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(HOUR);
    expect(api.calls).toHaveLength(2);
    license.dispose();
  });

  it("does nothing once disposed", async () => {
    vi.useFakeTimers({
      now: NOW,
      toFake: ["setTimeout", "clearTimeout", "Date"],
    });
    const { api, license } = setup({
      now: Date.now,
      record: { token: stored({ expiresAt: NOW_S + 3 * 86_400 }) },
    });
    api.check.mockReturnValue("network");
    license.dispose();
    await license.start();
    await license.check();
    expect(api.calls).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(0);
    expect(app.listenerCount("browser-window-focus")).toBe(0);
    expect(license.isWritable()).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("createLicense: listeners and the record", () => {
  it("tells every listener once per change and survives a throwing one", async () => {
    const { license, logger } = setup();
    const listener = vi.fn();
    const stop = license.onChange(listener);
    license.onChange(listener);
    license.onChange(() => {
      throw new Error("boom");
    });
    await license.activate(KEY);
    expect(listener).toHaveBeenCalledTimes(4);
    expect(logger.warn).toHaveBeenCalledWith(
      "license: a state listener threw",
      { error: "Error: boom" }
    );
    stop();
    await license.activate("x");
    expect(listener).toHaveBeenCalledTimes(5);
  });

  it("goes on in memory when the record cannot be written", async () => {
    const { license, logger, store } = setup();
    store.isBroken = true;
    await license.activate(KEY);
    await license.activate(KEY);
    await vi.waitFor(() =>
      expect(logger.warn).toHaveBeenCalledWith(
        "license: the license record could not be written; it is kept in memory"
      )
    );
    expect(
      logger.warn.mock.calls.filter(([message]) =>
        String(message).includes("record could not be written")
      )
    ).toHaveLength(1);
    expect(license.getState().status).toBe("active");
  });

  it("derives the device id from the machine and keeps it", async () => {
    const runFile = vi.fn(
      async () =>
        '  "IOPlatformUUID" = "0A1B2C3D-4E5F-6071-8293-A4B5C6D7E8F9"\n'
    );
    const { license, store } = setup({ deviceId: undefined, runFile });
    await license.activate(KEY);
    const id = store.get().deviceId as string;
    expect(id).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const again = setup({
      deviceId: undefined,
      runFile,
      record: { deviceId: id },
    });
    await again.license.activate(KEY);
    expect(again.api.calls[0]?.body.deviceId).toBe(id);
    expect(again.store.set).not.toHaveBeenCalledWith({ deviceId: id });
  });

  it("makes a random device id when the machine has none", async () => {
    const { api, license, logger } = setup({
      deviceId: undefined,
      record: { deviceId: "not valid" },
      runFile: async () => "",
    });
    await license.activate(KEY);
    expect(api.calls[0]?.body.deviceId).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(logger.warn).toHaveBeenCalledWith(
      "license: the machine id could not be read; the device id is random"
    );
  });

  it("names the computer by its host name, cut to 100 characters", async () => {
    const named = setup({ deviceName: undefined });
    await named.license.activate(KEY);
    expect(named.api.calls[0]?.body.deviceName).toEqual(expect.any(String));
    const long = setup({ deviceName: `  ${"a".repeat(150)}  ` });
    await long.license.activate(KEY);
    expect(long.api.calls[0]?.body.deviceName).toBe("a".repeat(100));
    const blank = setup({ deviceName: "   " });
    await blank.license.activate(KEY);
    expect(blank.api.calls[0]?.body.deviceName).toBe("Bilgisayar");
  });
});
