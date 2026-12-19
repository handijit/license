import * as react from "@handijitcom/license/react";
import { describe, expect, it } from "vitest";

describe("public surface of /react", () => {
  it("exports exactly the documented names", () => {
    expect(Object.keys(react).sort()).toEqual(
      [
        "DEFAULT_LABELS",
        "LicenseBanner",
        "LicenseGate",
        "LicenseSettings",
        "createLicenseClient",
        "licenseClient",
        "useLicense",
      ].sort()
    );
  });
});
