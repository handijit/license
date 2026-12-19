import {
  EXPIRY_WARNING_DAYS,
  formatLicenseKey,
  isLicenseError,
  isLicenseState,
  isWritableStatus,
  LICENSE_CHANNELS,
  LICENSE_ERROR_CODES,
  LICENSE_STATUSES,
  LICENSE_TEXTS,
  LicenseError,
  normalizeLicenseKey,
  readOnlyNoticeOf,
  withLicenseChannels,
} from "@handijitcom/license";
import { describe, expect, it } from "vitest";

import { stateOf } from "../support/states";

const SYMBOLS = "7K2QFM9XTA4BW8RZP3NC";

describe("normalizeLicenseKey", () => {
  it.each([
    ["HD-7K2QF-M9XTA-4BW8R-ZP3NC", "the key as shown"],
    ["hd-7k2qf-m9xta-4bw8r-zp3nc", "lower case"],
    ["7K2QFM9XTA4BW8RZP3NC", "the bare symbols"],
    ["7K2QF-M9XTA-4BW8R-ZP3NC", "without HD"],
    ["  HD 7K2QF M9XTA\t4BW8R ZP3NC \n", "spaces, a tab and a new line"],
    ["HD7K2QFM9XTA4BW8RZP3NC", "HD without its dash"],
    ["HD--7K2QF--M9XTA-4BW8R-ZP3NC-", "doubled and trailing dashes"],
  ])("reads %j (%s)", (input) => {
    expect(normalizeLicenseKey(input)).toBe(SYMBOLS);
  });

  it("reads O as 0 and I and L as 1", () => {
    expect(normalizeLicenseKey("HD-OOOOO-IIIII-LLLLL-oil01")).toBe(
      "00000111111111101101"
    );
  });

  it("drops one leading HD only", () => {
    expect(normalizeLicenseKey(`HDHD${SYMBOLS.slice(2)}`)).toBe(
      `HD${SYMBOLS.slice(2)}`
    );
  });

  it("keeps a key whose own symbols start with HD", () => {
    const key = `HD${SYMBOLS.slice(2)}`;
    expect(normalizeLicenseKey(key)).toBe(key);
    expect(normalizeLicenseKey(formatLicenseKey(key))).toBe(key);
    expect(normalizeLicenseKey(`HD-HD${SYMBOLS.slice(2)}`)).toBe(key);
  });

  it.each([
    ["", "empty"],
    ["HD-", "the prefix alone"],
    ["7K2QFM9XTA4BW8RZP3N", "19 symbols"],
    ["7K2QFM9XTA4BW8RZP3NCX", "21 symbols"],
    ["7K2QFM9XTA4BW8RZP3NU", "U, not Crockford"],
    ["7K2QFM9XTA4BW8RZP3N_", "an underscore"],
    ["7K2QFM9XTA4BW8RZP3Nİ", "a dotted capital İ"],
  ])("refuses %j (%s)", (input) => {
    expect(normalizeLicenseKey(input)).toBeNull();
  });

  it("refuses what is not a string", () => {
    expect(normalizeLicenseKey(42 as unknown as string)).toBeNull();
  });
});

describe("formatLicenseKey", () => {
  it("writes the symbols as people read them, and back", () => {
    expect(formatLicenseKey(SYMBOLS)).toBe("HD-7K2QF-M9XTA-4BW8R-ZP3NC");
    expect(normalizeLicenseKey(formatLicenseKey(SYMBOLS))).toBe(SYMBOLS);
  });

  it("takes normalised symbols only", () => {
    expect(() => formatLicenseKey("HD-7K2QF-M9XTA-4BW8R-ZP3NC")).toThrow(
      TypeError
    );
    expect(() => formatLicenseKey(SYMBOLS.toLowerCase())).toThrow(TypeError);
    expect(() => formatLicenseKey(null as unknown as string)).toThrow(
      TypeError
    );
  });
});

describe("constants and texts", () => {
  it("lists every status and code once", () => {
    expect(new Set(LICENSE_STATUSES).size).toBe(6);
    expect(new Set(LICENSE_ERROR_CODES).size).toBe(10);
    expect(Object.keys(LICENSE_TEXTS.errors).sort()).toEqual(
      [...LICENSE_ERROR_CODES].sort()
    );
    expect(EXPIRY_WARNING_DAYS).toBe(14);
  });

  it("says handijit-api's sentences", () => {
    expect(LICENSE_TEXTS.errors.LICENSE_KEY_MALFORMED).toBe(
      "Anahtar 20 karakterden oluşur."
    );
    expect(LICENSE_TEXTS.errors.OFFLINE).toBe(
      "İnternet bağlantısı yok. İlk etkinleştirme için internet gerekir."
    );
  });

  it("counts the last days", () => {
    expect(LICENSE_TEXTS.expiring(0, "31.12.2026")).toBe(
      "Lisansın süresi bugün doluyor. Uzatmak için Han Dijit ile görüşün."
    );
    expect(LICENSE_TEXTS.expiring(3, "31.12.2026")).toBe(
      "Lisansın süresi 3 gün sonra, 31.12.2026 tarihinde doluyor. Uzatmak için Han Dijit ile görüşün."
    );
  });
});

describe("the read-only decision", () => {
  it("writes while active or expiring only", () => {
    expect(LICENSE_STATUSES.filter(isWritableStatus)).toEqual([
      "active",
      "expiring",
    ]);
  });

  it("has no notice while writing, undecided or before the activation", () => {
    expect(readOnlyNoticeOf(null)).toBeNull();
    for (const status of [
      "activation-required",
      "active",
      "expiring",
    ] as const) {
      expect(readOnlyNoticeOf(stateOf({ status }))).toBeNull();
    }
  });

  it("says why for each read-only status", () => {
    for (const status of ["expired", "revoked", "released"] as const) {
      expect(readOnlyNoticeOf(stateOf({ status }))).toEqual({
        message: LICENSE_TEXTS.readOnly[status],
        tooltip: LICENSE_TEXTS.readOnlyTooltip,
      });
    }
    const texts = {
      ...LICENSE_TEXTS,
      readOnly: { ...LICENSE_TEXTS.readOnly, revoked: "x" },
    };
    expect(
      readOnlyNoticeOf(stateOf({ status: "revoked" }), texts)?.message
    ).toBe("x");
  });
});

describe("isLicenseState", () => {
  it("accepts a state of every status", () => {
    for (const status of LICENSE_STATUSES) {
      expect(isLicenseState(stateOf({ status }))).toBe(true);
    }
    expect(
      isLicenseState(
        stateOf({
          holder: null,
          keyLast4: null,
          expiresAt: 1,
          daysLeft: 0,
          lastCheckedAt: null,
          activation: { pending: true, error: "OFFLINE" },
        })
      )
    ).toBe(true);
  });

  it.each([
    ["null", null],
    ["a list", []],
    ["an unknown status", { ...stateOf(), status: "pending" }],
    ["a holder of the wrong type", { ...stateOf(), holder: 1 }],
    ["a key of the wrong type", { ...stateOf(), keyLast4: 1 }],
    ["a negative moment", { ...stateOf(), expiresAt: -1 }],
    ["an endless moment", { ...stateOf(), daysLeft: Number.POSITIVE_INFINITY }],
    ["a moment as text", { ...stateOf(), lastCheckedAt: "now" }],
    ["no isLocal", { ...stateOf(), isLocal: undefined }],
    ["no activation", { ...stateOf(), activation: null }],
    [
      "a pending flag of the wrong type",
      { ...stateOf(), activation: { pending: 1, error: null } },
    ],
    [
      "an unknown error",
      { ...stateOf(), activation: { pending: false, error: "NOPE" } },
    ],
  ])("refuses %s", (_name, value) => {
    expect(isLicenseState(value)).toBe(false);
  });
});

describe("withLicenseChannels", () => {
  it("adds the license's channels to a program's", () => {
    const channels = withLicenseChannels({
      invoke: { "app:ping": true },
      events: { "app:tick": true },
    });
    expect(channels.invoke).toEqual({
      "app:ping": true,
      ...LICENSE_CHANNELS.invoke,
    });
    expect(channels.events).toEqual({
      "app:tick": true,
      ...LICENSE_CHANNELS.events,
    });
  });

  it("refuses a channel the program already uses", () => {
    expect(() =>
      withLicenseChannels({ invoke: { "license:check": true }, events: {} })
    ).toThrow(/license:check/);
    expect(() =>
      withLicenseChannels({
        invoke: {},
        events: { "license:state-changed": true },
      })
    ).toThrow(TypeError);
  });
});

describe("LicenseError", () => {
  it("carries its code, fields and details as data", () => {
    const error = new LicenseError("READ_ONLY", "Yazılamaz.", {
      fields: [{ field: "key", message: "x" }],
      details: { reason: "expired" },
    });
    expect(error.toJSON()).toEqual({
      name: "LicenseError",
      code: "READ_ONLY",
      message: "Yazılamaz.",
      fields: [{ field: "key", message: "x" }],
      details: { reason: "expired" },
    });
    expect(new LicenseError("READ_ONLY", "x").toJSON()).toMatchObject({
      fields: [],
      details: {},
    });
  });

  it("is recognised, also when rebuilt across a bridge", () => {
    expect(isLicenseError(new LicenseError("READ_ONLY", "x"))).toBe(true);
    const rebuilt = Object.assign(new Error("x"), {
      name: "LicenseError",
      code: "READ_ONLY",
      fields: [],
    });
    expect(isLicenseError(rebuilt)).toBe(true);
    expect(
      isLicenseError(Object.assign(new Error("x"), { name: "LicenseError" }))
    ).toBe(false);
    expect(
      isLicenseError(
        Object.assign(new Error("x"), {
          name: "LicenseError",
          code: "READ_ONLY",
        })
      )
    ).toBe(false);
    expect(isLicenseError(new Error("x"))).toBe(false);
    expect(
      isLicenseError({ name: "LicenseError", code: "READ_ONLY", fields: [] })
    ).toBe(false);
  });
});
