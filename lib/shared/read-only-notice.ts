import type { LicenseState, LicenseStatus, ReadOnlyNotice } from "../types";
import { LICENSE_TEXTS } from "./texts";
import type { LicenseTexts } from "./texts";

/** Whether a status writes: a license in force, its last 14 days included. */
const isWritableStatus = (
  status: LicenseStatus
): status is "active" | "expiring" =>
  status === "active" || status === "expiring";

/**
 * What the shell says while the program is read-only (app-kit's `ReadOnlyNotice`): the strip's
 * line and the tooltip of a greyed write button for an expired, revoked or released license;
 * null while writing is allowed, while nothing is decided yet, and before the activation (the
 * activation screen covers the program then).
 */
const readOnlyNoticeOf = (
  state: LicenseState | null,
  texts: LicenseTexts = LICENSE_TEXTS
): ReadOnlyNotice | null => {
  if (
    state === null ||
    state.status === "activation-required" ||
    isWritableStatus(state.status)
  ) {
    return null;
  }
  return {
    message: texts.readOnly[state.status],
    tooltip: texts.readOnlyTooltip,
  };
};

export { isWritableStatus };
export default readOnlyNoticeOf;
