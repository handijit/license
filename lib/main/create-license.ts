import { hostname } from "node:os";

import {
  hasErrorCode,
  isApiError,
  isRateLimited,
} from "@handijitcom/api-client/errors";
import { isVersion } from "@handijitcom/api-client/version";
import { createSecretStore } from "@handijitcom/electron/main";
import {
  formatLicenseKey,
  isWritableStatus,
  LICENSE_TEXTS,
  LicenseError,
  normalizeLicenseKey,
} from "@handijitcom/license";
import type { LicenseErrorCode, LicenseState } from "@handijitcom/license";
import { app, net } from "electron";

import createBackend from "./backend";
import type { DeviceFacts } from "./backend";
import { DEVICE_ID_PATTERN, deviceIdOf, readMachineId } from "./device-id";
import licenseStandingOf from "./license-status";
import createLicenseStore, { createMemoryLicenseStore } from "./license-store";
import type { LicenseRecord, LicenseStore } from "./license-store";
import { PRODUCTION_LICENSE_KEYS } from "./token/license-keys";
import verifyLicense, { hashDeviceId } from "./token/verify-license";
import type { VerifiedLicense } from "./token/verify-license";
import type {
  GuardStore,
  License,
  LicenseLogger,
  LicenseOptions,
} from "./types";

const SECOND_MS = 1000;
const MINUTE_MS = 60 * SECOND_MS;
const HOUR_MS = 60 * MINUTE_MS;

const DEFAULT_CHECK_INTERVAL_MS = 6 * HOUR_MS;
const MAX_SETTING_MS = 7 * 24 * HOUR_MS;
// A window coming to the front checks again, at most this often.
const FOCUS_GAP_MS = 10 * MINUTE_MS;
// A timer cannot wait longer than 2^31 - 1 ms; a longer wait is cut and decided again.
const MAX_TIMER_MS = 2 ** 31 - 1;
const SEEN_SAVE_GAP_MS = 10 * MINUTE_MS;
const DEFAULT_RATE_LIMIT_PAUSE_SECONDS = 600;
/** The secret the clock guard is kept under. */
const GUARD_SECRET = "license.clock";

const DEFAULT_API_BASE_URL = "https://api.handijit.com/api";
const PRODUCT_PATTERN = /^(?=.{1,64}$)[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_DEVICE_NAME_LENGTH = 100;
const FALLBACK_DEVICE_NAME = "Bilgisayar";

const OPERATING_SYSTEMS: Readonly<Record<string, DeviceFacts["os"]>> = {
  darwin: "darwin",
  win32: "win32",
};
const ARCHITECTURES: Readonly<Record<string, DeviceFacts["arch"]>> = {
  arm64: "arm64",
  x64: "x64",
};
/** handijit-api's refusals of a key, passed to the screen as they are. */
const KEY_REFUSALS: readonly LicenseErrorCode[] = [
  "LICENSE_KEY_MALFORMED",
  "LICENSE_NOT_FOUND",
  "LICENSE_DEVICE_MISMATCH",
  "LICENSE_REVOKED",
  "LICENSE_EXPIRED",
];

/** The failures that never reached handijit-api: no connection, no answer in time. */
const UNANSWERED: ReadonlySet<string> = new Set([
  "network",
  "timeout",
  "aborted",
]);

const SILENT_LOGGER: LicenseLogger = {
  info: () => undefined,
  warn: () => undefined,
};

// A duration out of range is a wrong setting, not a reason to crash: the default applies.
const durationOr = (value: number | undefined, fallback: number): number =>
  value !== undefined &&
  Number.isFinite(value) &&
  value >= MINUTE_MS &&
  value <= MAX_SETTING_MS
    ? value
    : fallback;

// https everywhere; plain http only towards this computer (a test server).
const requireWebUrl = (value: string): string => {
  const url = URL.canParse(value) ? new URL(value) : undefined;
  const isLoopback =
    url?.hostname === "127.0.0.1" || url?.hostname === "localhost";
  if (
    url === undefined ||
    url.username !== "" ||
    url.password !== "" ||
    (url.protocol !== "https:" && !(url.protocol === "http:" && isLoopback))
  ) {
    throw new TypeError(
      `createLicense: options.apiBaseUrl must be an https URL, received ${JSON.stringify(value)}`
    );
  }
  return url.href.replace(/\/$/, "");
};

const later = (run: () => void, delayMs: number): NodeJS.Timeout => {
  const timer = setTimeout(run, Math.max(0, Math.min(delayMs, MAX_TIMER_MS)));
  // The schedule never keeps a quitting program alive.
  timer.unref();
  return timer;
};

// Every failure comes through @handijitcom/api-client, so it is an ApiError. Only what helps a
// developer is logged: never the key, a token or the device id.
const describeFailure = (error: unknown): Readonly<Record<string, unknown>> => {
  const { kind, status, code } = error as Partial<
    Record<"kind" | "status" | "code", unknown>
  >;
  return { kind, status, code };
};

const activationErrorOf = (error: unknown): LicenseErrorCode => {
  if (isApiError(error) && UNANSWERED.has(error.kind)) return "OFFLINE";
  if (isRateLimited(error)) return "TOO_MANY_REQUESTS";
  return (
    KEY_REFUSALS.find((code) => hasErrorCode(error, code)) ??
    "SERVICE_UNAVAILABLE"
  );
};

/**
 * Creates the license of a program: main's decision over the token handijit-api signs for this
 * computer. The key is entered once, online; the token it brings is verified offline at every
 * start, and the program works without the internet from then on. When online, a fresh token is
 * asked for in the background (at the start, every `checkIntervalMs`, and when a window comes to
 * the front after 10 minutes); it carries the license's status (`revoked`, `released`) and its
 * end. A token older than the held one is ignored. The end is judged against a guarded clock
 * that never goes back, so turning the computer's clock back does not reopen an expired license.
 *
 * Nothing happens until `start()`. No method rejects because of the network, the backend or the
 * store: failures are part of the state. A setting that can only be a programming error is a
 * `TypeError`.
 */
const createLicense = (options: LicenseOptions): License => {
  const { product } = options;
  if (typeof product !== "string" || !PRODUCT_PATTERN.test(product)) {
    throw new TypeError(
      `createLicense: options.product must be the program's slug, like "oto-servis", received ${JSON.stringify(product)}`
    );
  }
  const appVersion = options.appVersion ?? app.getVersion();
  if (!isVersion(appVersion)) {
    throw new TypeError(
      `createLicense: options.appVersion must be a version like "1.4.0", received ${JSON.stringify(appVersion)}`
    );
  }
  if (
    options.deviceId !== undefined &&
    !DEVICE_ID_PATTERN.test(options.deviceId)
  ) {
    throw new TypeError(
      "createLicense: options.deviceId must be 32-128 characters of A-Z, a-z, 0-9, _ or -"
    );
  }
  const keys = options.keys ?? PRODUCTION_LICENSE_KEYS;
  // A wrong key list fails here, at start-up, not at the first token.
  verifyLicense("", { keys, product, deviceHash: "0".repeat(64) });
  const backend = createBackend({
    baseUrl: requireWebUrl(options.apiBaseUrl ?? DEFAULT_API_BASE_URL),
    fetch: options.fetch ?? ((url, init) => net.fetch(url, init)),
  });
  const logger = options.logger ?? SILENT_LOGGER;
  const isLocal = options.isLocal === true;
  const now = options.now ?? Date.now;
  const checkIntervalMs = durationOr(
    options.checkIntervalMs,
    DEFAULT_CHECK_INTERVAL_MS
  );
  const platform = options.platform ?? process.platform;
  const os = OPERATING_SYSTEMS[platform];
  const arch = ARCHITECTURES[options.arch ?? process.arch];
  const isSupported = os !== undefined && arch !== undefined;
  const deviceName =
    (options.deviceName ?? hostname().replace(/\.local$/i, ""))
      .trim()
      .slice(0, MAX_DEVICE_NAME_LENGTH) || FALLBACK_DEVICE_NAME;

  const listeners = new Set<(state: LicenseState) => void>();
  let store: LicenseStore = createMemoryLicenseStore();
  let guard: GuardStore | undefined;
  let deviceId = "";
  let deviceHash = "";
  let held: VerifiedLicense | null = null;
  let keyLast4: string | null = null;
  let lastCheckedAt: number | null = null;
  let latestSeenAt = 0;
  let savedSeenAt = 0;
  let isGuardPlain = false;
  let hasWarnedStore = false;
  let isStarted = false;
  let isDisposed = false;
  let isPending = false;
  let activationError: LicenseErrorCode | null = null;
  let lastCheckAt = Number.NEGATIVE_INFINITY;
  let pausedUntil = Number.NEGATIVE_INFINITY;
  let startRun: Promise<LicenseState> | undefined;
  let checkRun: Promise<LicenseState> | null = null;
  let activationRun: Promise<LicenseState> | null = null;
  let checkTimer: NodeJS.Timeout | undefined;
  let tickTimer: NodeJS.Timeout | undefined;
  let tickAt: number | null = null;
  let detachSystem: (() => void) | undefined;
  let state: LicenseState;
  let fingerprint = "";

  // --- the record and the clock guard ------------------------------------------------------

  // A record that cannot be written is kept in memory; the program goes on.
  const persist = (patch: Partial<LicenseRecord>): void => {
    store.set(patch).catch(() => {
      if (hasWarnedStore) return;
      hasWarnedStore = true;
      logger.warn(
        "license: the license record could not be written; it is kept in memory"
      );
    });
  };

  // The guard lives in the secret store (safeStorage): an edited guard would let a turned-back
  // clock reopen an expired license. Without operating-system encryption (Linux without a
  // keyring) it falls back to the plain record.
  const writeGuard = (): void => {
    savedSeenAt = latestSeenAt;
    const moment = latestSeenAt;
    if (isGuardPlain) {
      persist({ latestSeenAt: moment });
      return;
    }
    (guard as GuardStore).set(GUARD_SECRET, String(moment)).catch(() => {
      isGuardPlain = true;
      logger.warn(
        "license: no secret store; the clock guard is kept in the plain record"
      );
      persist({ latestSeenAt: moment });
    });
  };

  // The latest moment seen only moves forward: the license's end is judged against it.
  const observe = (moment: number): void => {
    latestSeenAt = Math.max(latestSeenAt, moment);
    if (isStarted && latestSeenAt - savedSeenAt >= SEEN_SAVE_GAP_MS) {
      writeGuard();
    }
  };

  // --- the state ---------------------------------------------------------------------------

  const scheduleTick = (changesAt: number | null): void => {
    if (changesAt === tickAt) return;
    clearTimeout(tickTimer);
    tickAt = changesAt;
    if (changesAt === null || isDisposed) return;
    // The days left and the end change by time alone: the state is published again then. A
    // clock behind the guard does not move it, so a wait that changed nothing is at least a
    // minute long, never a busy loop.
    tickTimer = later(
      () => {
        tickAt = null;
        publish();
      },
      Math.max(changesAt - latestSeenAt, MINUTE_MS)
    );
  };

  const publish = (): LicenseState => {
    observe(now());
    const claims = held?.claims ?? null;
    const standing = licenseStandingOf(claims, latestSeenAt);
    scheduleTick(standing.changesAt);
    const next: LicenseState = {
      status: standing.status,
      holder: claims === null ? null : claims.holder,
      keyLast4: claims === null ? null : keyLast4,
      expiresAt:
        claims === null || claims.expiresAt === null
          ? null
          : claims.expiresAt * SECOND_MS,
      daysLeft: standing.daysLeft,
      lastCheckedAt,
      isLocal,
      activation: { pending: isPending, error: activationError },
    };
    const print = JSON.stringify(next);
    if (print === fingerprint) return state;
    fingerprint = print;
    state = Object.freeze(next);
    for (const listener of [...listeners]) {
      try {
        listener(state);
      } catch (error) {
        logger.warn("license: a state listener threw", {
          error: String(error),
        });
      }
    }
    return state;
  };

  // --- tokens ------------------------------------------------------------------------------

  // Every token is checked here, in main, before anything in it counts.
  const acceptable = (token: string): VerifiedLicense | null => {
    const verification = verifyLicense(token, { keys, product, deviceHash });
    if (!verification.ok) {
      logger.warn("license: a token from handijit-api was not accepted", {
        reason: verification.reason,
      });
      return null;
    }
    const { license } = verification;
    if (held !== null && license.claims.iat < held.claims.iat) {
      logger.warn("license: a token older than the held one was ignored");
      return null;
    }
    return license;
  };

  const hold = (license: VerifiedLicense): void => {
    const at = now();
    // A newer token proves the time: the guard restarts from its issue time or the clock,
    // whichever is later (a clock that was set ahead and corrected recovers). The same token
    // again only raises the guard.
    latestSeenAt =
      held === null || license.claims.iat > held.claims.iat
        ? Math.max(license.claims.iat * SECOND_MS, at)
        : Math.max(latestSeenAt, license.claims.iat * SECOND_MS);
    held = license;
    lastCheckedAt = at;
    persist({ token: license.token, keyLast4, lastCheckedAt });
    writeGuard();
    logger.info("license: token held", {
      status: license.claims.status,
      kid: license.kid,
      expiresAt:
        license.claims.expiresAt === null
          ? null
          : new Date(license.claims.expiresAt * SECOND_MS).toISOString(),
    });
  };

  const deviceFacts = (): DeviceFacts => ({
    deviceId,
    deviceName,
    // `isSupported` was checked before any request is built.
    os: os as DeviceFacts["os"],
    arch: arch as DeviceFacts["arch"],
    appVersion,
  });

  // --- the background check ----------------------------------------------------------------

  const scheduleCheck = (): void => {
    clearTimeout(checkTimer);
    checkTimer = later(() => void check(), checkIntervalMs);
  };

  const runCheck = async (): Promise<LicenseState> => {
    if (startRun === undefined) return publish();
    await startRun;
    const current = held;
    if (current === null || isDisposed || !isSupported || now() < pausedUntil) {
      return publish();
    }
    lastCheckAt = now();
    scheduleCheck();
    try {
      const token = await backend.check({
        token: current.token,
        ...deviceFacts(),
      });
      // An activation while the check was on its way holds the newer license.
      const fresh = held === current ? acceptable(token) : null;
      if (fresh !== null) hold(fresh);
    } catch (failure) {
      if (isRateLimited(failure)) {
        pausedUntil =
          now() +
          (failure.retryAfterSeconds ?? DEFAULT_RATE_LIMIT_PAUSE_SECONDS) *
            SECOND_MS;
      }
      // Offline, refused or unknown to the backend: the held token stays as it is.
      logger.warn(
        "license: the check failed; the held license stays",
        describeFailure(failure)
      );
    }
    return publish();
  };

  const check = (): Promise<LicenseState> => {
    checkRun ??= runCheck().finally(() => {
      checkRun = null;
    });
    return checkRun;
  };

  // --- activation --------------------------------------------------------------------------

  const runActivation = async (key: string): Promise<LicenseState> => {
    await start();
    const normalized = normalizeLicenseKey(key);
    if (normalized === null || !isSupported) {
      activationError =
        normalized === null ? "LICENSE_KEY_MALFORMED" : "UNSUPPORTED_PLATFORM";
      return publish();
    }
    isPending = true;
    activationError = null;
    publish();
    try {
      const token = await backend.activate({
        key: formatLicenseKey(normalized),
        product,
        ...deviceFacts(),
      });
      const fresh = acceptable(token);
      if (fresh === null) {
        activationError = "LICENSE_TOKEN_INVALID";
      } else {
        keyLast4 = normalized.slice(-4);
        hold(fresh);
        scheduleCheck();
      }
    } catch (failure) {
      activationError = activationErrorOf(failure);
      logger.warn("license: the activation failed", describeFailure(failure));
    }
    isPending = false;
    return publish();
  };

  const activate = (key: string): Promise<LicenseState> => {
    activationRun ??= runActivation(key).finally(() => {
      activationRun = null;
    });
    return activationRun;
  };

  // --- the start ---------------------------------------------------------------------------

  const restore = async (): Promise<void> => {
    const record = store.get();
    const guarded = Number(
      await (guard as GuardStore).get(GUARD_SECRET).catch(() => null)
    );
    // Either place may hold the guard (the plain record after a fallback); the later one wins.
    latestSeenAt = Math.max(
      record.latestSeenAt,
      Number.isFinite(guarded) ? guarded : 0
    );
    savedSeenAt = latestSeenAt;
    keyLast4 = record.keyLast4;
    lastCheckedAt = record.lastCheckedAt;
    let id = options.deviceId ?? record.deviceId;
    if (id === null || !DEVICE_ID_PATTERN.test(id)) {
      const machineId = await readMachineId(platform, options.runFile);
      if (machineId === null) {
        logger.warn(
          "license: the machine id could not be read; the device id is random"
        );
      }
      id = deviceIdOf(machineId, product);
    }
    if (id !== record.deviceId) persist({ deviceId: id });
    deviceId = id;
    deviceHash = hashDeviceId(id);
    if (record.token === null) return;
    const verification = verifyLicense(record.token, {
      keys,
      product,
      deviceHash,
    });
    if (!verification.ok) {
      logger.warn("license: the stored token was not accepted", {
        reason: verification.reason,
      });
      return;
    }
    held = verification.license;
    // The stored token's signed `iat` is a floor no edit of the guard can lower.
    latestSeenAt = Math.max(latestSeenAt, held.claims.iat * SECOND_MS);
  };

  const onFocus = (): void => {
    if (now() - lastCheckAt >= FOCUS_GAP_MS) void check();
  };

  const start = (): Promise<LicenseState> => {
    startRun ??= (async () => {
      store =
        options.store ??
        (await createLicenseStore().catch((failure: unknown) => {
          logger.warn(
            "license: the record file could not be opened; the record is kept in memory",
            { error: String(failure) }
          );
          return store;
        }));
      guard = options.secretStore ?? createSecretStore();
      await restore();
      isStarted = true;
      void app.whenReady().then(() => {
        if (isDisposed) return;
        app.on("browser-window-focus", onFocus);
        detachSystem = () =>
          app.removeListener("browser-window-focus", onFocus);
      });
      const decided = publish();
      void check();
      return decided;
    })();
    return startRun;
  };

  // --- access ------------------------------------------------------------------------------

  const isWritable = (): boolean => isWritableStatus(publish().status);

  state = publish();

  return {
    getState: () => state,
    onChange: (listener) => {
      // Each subscription is its own entry, so the same function may subscribe twice.
      const entry = (next: LicenseState): void => {
        listener(next);
      };
      listeners.add(entry);
      return () => {
        listeners.delete(entry);
      };
    },
    start,
    activate,
    check,
    isWritable,
    require: () => {
      if (isWritable()) return;
      throw new LicenseError("READ_ONLY", LICENSE_TEXTS.refusal, {
        details: { reason: state.status },
      });
    },
    dispose: () => {
      isDisposed = true;
      clearTimeout(checkTimer);
      clearTimeout(tickTimer);
      tickAt = null;
      detachSystem?.();
      detachSystem = undefined;
    },
  };
};

export default createLicense;
