import { EXPIRY_WARNING_DAYS } from "@handijitcom/license";
import type { LicenseStatus } from "@handijitcom/license";

import type { LicenseClaims } from "./token/verify-license";

const SECOND_MS = 1000;
const DAY_MS = 24 * 60 * 60 * SECOND_MS;

/** The status of a license at a moment, and its whole days left when it has an end. */
type LicenseStanding = {
  readonly status: LicenseStatus;
  readonly daysLeft: number | null;
  /** When the standing changes by time alone (a day passes, the end comes); null never. */
  readonly changesAt: number | null;
};

/**
 * The effective status of a held license at `at` (epoch milliseconds, already the guarded
 * clock: never earlier than the latest moment seen). handijit-api's `revoked` and `released`
 * stand; an active license with an end is `expiring` from its last 14 whole days and `expired`
 * once its last day is over. Without a license: `activation-required`.
 */
const licenseStandingOf = (
  claims: Pick<LicenseClaims, "status" | "expiresAt"> | null,
  at: number
): LicenseStanding => {
  if (claims === null) {
    return { status: "activation-required", daysLeft: null, changesAt: null };
  }
  if (claims.status !== "active") {
    return { status: claims.status, daysLeft: null, changesAt: null };
  }
  if (claims.expiresAt === null) {
    return { status: "active", daysLeft: null, changesAt: null };
  }
  const endsAt = claims.expiresAt * SECOND_MS;
  const left = endsAt - at;
  if (left <= 0) return { status: "expired", daysLeft: 0, changesAt: null };
  const daysLeft = Math.floor(left / DAY_MS);
  return {
    status: daysLeft <= EXPIRY_WARNING_DAYS ? "expiring" : "active",
    daysLeft,
    // The first moment `daysLeft` is one less (on the last day: the end).
    changesAt: endsAt - daysLeft * DAY_MS + 1,
  };
};

export type { LicenseStanding };
export default licenseStandingOf;
