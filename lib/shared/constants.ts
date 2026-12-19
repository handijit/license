import type { LicenseErrorCode, LicenseStatus } from "../types";

/** Every status: without a license, the two that write, the three read-only ones. */
const LICENSE_STATUSES = [
  "activation-required",
  "active",
  "expiring",
  "expired",
  "revoked",
  "released",
] as const satisfies readonly LicenseStatus[];

/** Every reason an activation fails. */
const LICENSE_ERROR_CODES = [
  "LICENSE_KEY_MALFORMED",
  "LICENSE_NOT_FOUND",
  "LICENSE_DEVICE_MISMATCH",
  "LICENSE_REVOKED",
  "LICENSE_EXPIRED",
  "TOO_MANY_REQUESTS",
  "OFFLINE",
  "SERVICE_UNAVAILABLE",
  "LICENSE_TOKEN_INVALID",
  "UNSUPPORTED_PLATFORM",
] as const satisfies readonly LicenseErrorCode[];

/** From this many whole days before its end a license is `expiring` (the warning strip). */
const EXPIRY_WARNING_DAYS = 14;

/**
 * The channels of the license without their schemas: what a preload passes to `exposeBridge`,
 * so that its bundle never imports Zod. A test keeps it equal to `licenseContract`.
 */
const LICENSE_CHANNELS = {
  invoke: {
    "license:get-state": true,
    "license:check": true,
    "license:activate": true,
  },
  events: {
    "license:state-changed": true,
  },
} as const;

export {
  EXPIRY_WARNING_DAYS,
  LICENSE_CHANNELS,
  LICENSE_ERROR_CODES,
  LICENSE_STATUSES,
};
