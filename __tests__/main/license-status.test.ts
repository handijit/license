import { describe, expect, it } from "vitest";

import licenseStandingOf from "../../lib/main/license-status";
import { DAY, NOW, NOW_S } from "../support/license-kit";

const endingIn = (ms: number) => ({
  status: "active" as const,
  expiresAt: (NOW + ms) / 1000,
});

describe("licenseStandingOf", () => {
  it("asks for the activation without a license", () => {
    expect(licenseStandingOf(null, NOW)).toEqual({
      status: "activation-required",
      daysLeft: null,
      changesAt: null,
    });
  });

  it("keeps a lifetime license active", () => {
    expect(
      licenseStandingOf({ status: "active", expiresAt: null }, NOW)
    ).toEqual({
      status: "active",
      daysLeft: null,
      changesAt: null,
    });
  });

  it("takes revoked and released as handijit-api says, whatever the end", () => {
    for (const status of ["revoked", "released"] as const) {
      expect(
        licenseStandingOf({ status, expiresAt: NOW_S + 100 * 86_400 }, NOW)
      ).toEqual({ status, daysLeft: null, changesAt: null });
    }
  });

  it("is active until its last 14 whole days, then expiring", () => {
    expect(licenseStandingOf(endingIn(30 * DAY), NOW)).toEqual({
      status: "active",
      daysLeft: 30,
      changesAt: NOW + 1,
    });
    expect(licenseStandingOf(endingIn(15 * DAY - 1), NOW)).toEqual({
      status: "expiring",
      daysLeft: 14,
      changesAt: NOW + DAY - 1 + 1,
    });
    expect(licenseStandingOf(endingIn(15 * DAY), NOW).status).toBe("active");
  });

  it("says 0 days on the last day and expires once it is over", () => {
    expect(licenseStandingOf(endingIn(DAY / 2), NOW)).toEqual({
      status: "expiring",
      daysLeft: 0,
      changesAt: NOW + DAY / 2 + 1,
    });
    expect(licenseStandingOf(endingIn(0), NOW)).toEqual({
      status: "expired",
      daysLeft: 0,
      changesAt: null,
    });
    expect(licenseStandingOf(endingIn(-DAY), NOW).status).toBe("expired");
  });

  it("changes exactly when the days left go down", () => {
    const claims = endingIn(14.5 * DAY);
    const first = licenseStandingOf(claims, NOW);
    expect(first.daysLeft).toBe(14);
    const next = first.changesAt as number;
    expect(licenseStandingOf(claims, next - 1).daysLeft).toBe(14);
    expect(licenseStandingOf(claims, next).daysLeft).toBe(13);
  });
});
