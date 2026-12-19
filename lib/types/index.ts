import type { ZodType } from "zod";

/**
 * What the program may do on this computer. `active` and `expiring` write; the others are
 * read-only (the records stay visible, backups still work). `activation-required` is a computer
 * that holds no license yet: the program asks for the key.
 */
type LicenseStatus =
  | "activation-required"
  | "active"
  | "expiring"
  | "expired"
  | "revoked"
  | "released";

/**
 * Why an activation did not succeed: handijit-api's codes (`LICENSE_*`, `TOO_MANY_REQUESTS`) and
 * the program's own (no connection, no answer, a token that does not verify, a system the
 * licenses do not cover).
 */
type LicenseErrorCode =
  | "LICENSE_KEY_MALFORMED"
  | "LICENSE_NOT_FOUND"
  | "LICENSE_DEVICE_MISMATCH"
  | "LICENSE_REVOKED"
  | "LICENSE_EXPIRED"
  | "TOO_MANY_REQUESTS"
  | "OFFLINE"
  | "SERVICE_UNAVAILABLE"
  | "LICENSE_TOKEN_INVALID"
  | "UNSUPPORTED_PLATFORM";

/** The activation in progress, and why the last one failed. */
type LicenseActivation = {
  readonly pending: boolean;
  readonly error: LicenseErrorCode | null;
};

/** The license as main publishes it and a page receives it. Every moment is epoch milliseconds. */
type LicenseState = {
  readonly status: LicenseStatus;
  /** The account (cari) the license belongs to; null without a license. */
  readonly holder: string | null;
  /** The key's last four symbols; the key itself is never kept or shown. */
  readonly keyLast4: string | null;
  /** The end of the license's last day; null for a lifetime license or without one. */
  readonly expiresAt: number | null;
  /** Whole days until `expiresAt` (0 on the last day and after it); null without an end. */
  readonly daysLeft: number | null;
  /** When handijit-api last answered with a license for this computer. */
  readonly lastCheckedAt: number | null;
  /** A local build's license (`createLocalLicense`): made on this computer, never checked. */
  readonly isLocal: boolean;
  readonly activation: LicenseActivation;
};

/** The code a write refused for want of a license carries. */
type LicenseRefusalCode = "READ_ONLY";

/** A field to correct, with its sentence. */
type FieldIssue = { readonly field: string; readonly message: string };

/** A JSON value that crosses IPC unchanged. */
type JsonValue =
  | null
  | boolean
  | number
  | string
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };

/** A refusal as plain data (`LicenseError#toJSON`), the shape of `@handijitcom/data`'s. */
type LicenseFailure = {
  readonly name: string;
  readonly code: LicenseRefusalCode;
  readonly message: string;
  readonly fields: readonly FieldIssue[];
  readonly details: Readonly<Record<string, JsonValue>>;
};

/** What the shell says while the program is read-only (`@handijitcom/app-kit`'s `ReadOnlyNotice`). */
type ReadOnlyNotice = {
  /** One line: what happened, that the records are safe, and the way on. */
  readonly message: string;
  /** The tooltip of a greyed write button. */
  readonly tooltip: string;
};

/** Undoes a subscription to events. */
type Unsubscribe = () => void;

/** A channel whose answer is the state. */
type StateChannel = {
  readonly output: ZodType<LicenseState, LicenseState>;
};

/** The IPC surface of the license as types; `licenseContract` of `/main` is the value. */
type LicenseContract = {
  readonly invoke: {
    readonly "license:get-state": StateChannel;
    readonly "license:check": StateChannel;
    readonly "license:activate": {
      readonly input: ZodType<{ key: string }>;
      readonly output: ZodType<LicenseState, LicenseState>;
    };
  };
  readonly events: {
    readonly "license:state-changed": ZodType<LicenseState, LicenseState>;
  };
};

export type {
  FieldIssue,
  JsonValue,
  LicenseActivation,
  LicenseContract,
  LicenseErrorCode,
  LicenseFailure,
  LicenseRefusalCode,
  LicenseState,
  LicenseStatus,
  ReadOnlyNotice,
  Unsubscribe,
};
