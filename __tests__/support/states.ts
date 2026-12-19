import type { LicenseState } from "@handijitcom/license";

/** A state of the given status with quiet defaults: an active lifetime license. */
const stateOf = (overrides: Partial<LicenseState> = {}): LicenseState => ({
  status: "active",
  holder: "Yılmaz Oto",
  keyLast4: "P3NC",
  expiresAt: null,
  daysLeft: null,
  lastCheckedAt: Date.UTC(2026, 11, 13, 9, 30),
  isLocal: false,
  activation: { pending: false, error: null },
  ...overrides,
});

export { stateOf };
