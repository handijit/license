import * as pure from "@handijitcom/license";
import * as main from "@handijitcom/license/main";
import { describe, expect, it } from "vitest";

// The public surface of each entry: a name that disappears is a breaking change.
const EXPECTED = {
  pure: [
    "EXPIRY_WARNING_DAYS",
    "LICENSE_CHANNELS",
    "LICENSE_ERROR_CODES",
    "LICENSE_STATUSES",
    "LICENSE_TEXTS",
    "LicenseError",
    "formatLicenseKey",
    "isLicenseError",
    "isLicenseState",
    "isWritableStatus",
    "normalizeLicenseKey",
    "readOnlyNoticeOf",
    "withLicenseChannels",
  ],
  main: [
    "LICENSE_CHANNELS",
    "PRODUCTION_LICENSE_KEYS",
    "createLicense",
    "createLicenseHandlers",
    "createLocalLicense",
    "formatLicenseKey",
    "hashDeviceId",
    "licenseContract",
    "licenseKeysFromJwks",
    "licenseStateSchema",
    "normalizeLicenseKey",
    "registerLicenseIpc",
    "verifyLicense",
    "withLicenseChannels",
  ],
};

describe("public surface", () => {
  it("exports exactly the documented names", () => {
    expect(Object.keys(pure).sort()).toEqual([...EXPECTED.pure].sort());
    expect(Object.keys(main).sort()).toEqual([...EXPECTED.main].sort());
  });

  it("repeats the shared helpers in main as the same functions", () => {
    expect(main.normalizeLicenseKey).toBe(pure.normalizeLicenseKey);
    expect(main.formatLicenseKey).toBe(pure.formatLicenseKey);
    expect(main.withLicenseChannels).toBe(pure.withLicenseChannels);
    expect(main.LICENSE_CHANNELS).toBe(pure.LICENSE_CHANNELS);
  });
});
