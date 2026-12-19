import type { FetchLike } from "@handijitcom/api-client";
import type { SecretStore } from "@handijitcom/electron/main";
import type { LicenseState, Unsubscribe } from "@handijitcom/license";

import type { RunFile } from "./device-id";
import type { LicenseStore } from "./license-store";
import type { LicenseKey } from "./token/license-keys";

/** Receives what happened: never a key, a token or the device id. */
type LicenseLogger = {
  readonly info: (message: string, data?: Record<string, unknown>) => void;
  readonly warn: (message: string, data?: Record<string, unknown>) => void;
};

/** Where the clock guard lives: `@handijitcom/electron`'s secret store (`safeStorage`). */
type GuardStore = Pick<SecretStore, "get" | "set">;

type LicenseOptions = {
  /** The program's slug (`oto-servis`). */
  readonly product: string;
  /** Default `app.getVersion()`. */
  readonly appVersion?: string;
  /** The trusted keys. Default `PRODUCTION_LICENSE_KEYS`. */
  readonly keys?: readonly LicenseKey[];
  /** handijit-api's base, `/api` included. Default `https://api.handijit.com/api`. */
  readonly apiBaseUrl?: string;
  /** Default Electron's `net.fetch`. */
  readonly fetch?: FetchLike;
  /** Where the record lives. Default `<userData>/license.json`. */
  readonly store?: LicenseStore;
  /** Where the clock guard lives. Default `createSecretStore()` (`safeStorage`). */
  readonly secretStore?: GuardStore;
  readonly logger?: LicenseLogger;
  /** The device id (tests). Default: stored, else derived from the machine id. */
  readonly deviceId?: string;
  /** The name the panel shows. Default the host name. */
  readonly deviceName?: string;
  /** How often the license is checked in the background. Default 6 hours (1 minute – 7 days). */
  readonly checkIntervalMs?: number;
  /** A local build's license (`createLocalLicense` sets it): the state says `isLocal`. */
  readonly isLocal?: boolean;
  /** For tests. */
  readonly platform?: string;
  readonly arch?: string;
  readonly now?: () => number;
  readonly runFile?: RunFile;
};

/** The license of a program: main's decision over the token handijit-api signs. */
type License = {
  readonly getState: () => LicenseState;
  readonly onChange: (listener: (state: LicenseState) => void) => Unsubscribe;
  /**
   * Reads the record, applies the stored token and checks it in the background. Called once;
   * later calls return the same promise.
   */
  readonly start: () => Promise<LicenseState>;
  /**
   * Activates a key on this computer (online). A malformed key is refused before any request;
   * every failure is `state.activation.error`. Never rejects.
   */
  readonly activate: (key: string) => Promise<LicenseState>;
  /** Asks handijit-api for a fresh token. Never rejects; offline nothing changes. */
  readonly check: () => Promise<LicenseState>;
  /** Whether writes are allowed: the status is `active` or `expiring`. */
  readonly isWritable: () => boolean;
  /** `isWritable`, throwing `LicenseError` `READ_ONLY`. */
  readonly require: () => void;
  /** Stops the timers and the listeners on the app. */
  readonly dispose: () => void;
};

export type { GuardStore, License, LicenseLogger, LicenseOptions };
