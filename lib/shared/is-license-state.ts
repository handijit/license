import type { LicenseState } from "../types";
import { LICENSE_ERROR_CODES, LICENSE_STATUSES } from "./constants";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isMomentOrNull = (value: unknown): boolean =>
  value === null ||
  (typeof value === "number" && Number.isFinite(value) && value >= 0);

const isTextOrNull = (value: unknown): boolean =>
  value === null || typeof value === "string";

/**
 * Whether a value is a license state as main sends it. The page ignores anything else instead
 * of drawing it.
 */
const isLicenseState = (value: unknown): value is LicenseState =>
  isRecord(value) &&
  LICENSE_STATUSES.includes(value.status as never) &&
  isTextOrNull(value.holder) &&
  isTextOrNull(value.keyLast4) &&
  isMomentOrNull(value.expiresAt) &&
  isMomentOrNull(value.daysLeft) &&
  isMomentOrNull(value.lastCheckedAt) &&
  typeof value.isLocal === "boolean" &&
  isRecord(value.activation) &&
  typeof value.activation.pending === "boolean" &&
  (value.activation.error === null ||
    LICENSE_ERROR_CODES.includes(value.activation.error as never));

export default isLicenseState;
