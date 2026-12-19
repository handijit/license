import {
  hashDeviceId,
  licenseKeysFromJwks,
  PRODUCTION_LICENSE_KEYS,
  verifyLicense,
} from "@handijitcom/license/main";
import { describe, expect, it } from "vitest";

import {
  claimsOf,
  DEVICE_HASH,
  DEVICE_ID,
  encode,
  makeKey,
  NOW_S,
  signToken,
} from "../support/license-kit";

const KEY = makeKey("hd-license-test-1");
const OTHER = makeKey("hd-license-test-2");
const keys = [KEY.entry, OTHER.entry];
const options = { keys, product: "oto-servis", deviceHash: DEVICE_HASH };

const reasonOf = (token: string): string | undefined => {
  const result = verifyLicense(token, options);
  return result.ok ? undefined : result.reason;
};

describe("verifyLicense", () => {
  it("accepts a token handijit-api signed for this program and computer", () => {
    const token = signToken(claimsOf(), KEY);
    const result = verifyLicense(token, options);
    expect(result).toEqual({
      ok: true,
      license: {
        token,
        kid: KEY.kid,
        claims: {
          iss: "handijit",
          lid: 42,
          product: "oto-servis",
          device: DEVICE_HASH,
          holder: "Yılmaz Oto",
          status: "active",
          expiresAt: null,
          iat: NOW_S,
          jti: "5b0c7c3e-2a51-4f0e-9d6b-1c8e4a7f2d10",
        },
      },
    });
    expect(verifyLicense(signToken(claimsOf(), OTHER), options).ok).toBe(true);
  });

  it("accepts every status and an end, and ignores unknown claims", () => {
    for (const status of ["active", "revoked", "released"]) {
      expect(
        reasonOf(
          signToken(
            claimsOf({ status, expiresAt: NOW_S + 86_400, extra: true }),
            KEY
          )
        )
      ).toBeUndefined();
    }
  });

  it("refuses a token of another computer, program or issuer", () => {
    expect(
      reasonOf(signToken(claimsOf({ device: hashDeviceId("other-pc") }), KEY))
    ).toBe("wrong-device");
    expect(reasonOf(signToken(claimsOf({ product: "kuafor" }), KEY))).toBe(
      "wrong-product"
    );
    expect(reasonOf(signToken(claimsOf({ iss: "someone" }), KEY))).toBe(
      "wrong-issuer"
    );
  });

  it("refuses a bad signature and a key it does not trust", () => {
    const token = signToken(claimsOf(), KEY);
    const [head, body] = token.split(".");
    const forged = signToken(claimsOf({ holder: "Başkası" }), makeKey(KEY.kid));
    expect(reasonOf(forged)).toBe("invalid-signature");
    const swapped = `${head}.${encode(claimsOf({ status: "active", lid: 7 }))}.${token.split(".")[2]}`;
    expect(reasonOf(swapped)).toBe("invalid-signature");
    expect(reasonOf(`${head}.${body}.${encode("short")}`)).toBe(
      "invalid-signature"
    );
    expect(reasonOf(signToken(claimsOf(), makeKey("hd-license-unknown")))).toBe(
      "unknown-key"
    );
    expect(
      reasonOf(signToken(claimsOf(), KEY, { alg: "EdDSA", typ: "license+jwt" }))
    ).toBe("unknown-key");
  });

  it("refuses another algorithm, type or a critical extension", () => {
    expect(
      reasonOf(
        signToken(claimsOf(), KEY, {
          alg: "none",
          typ: "license+jwt",
          kid: KEY.kid,
        })
      )
    ).toBe("unsupported-algorithm");
    expect(
      reasonOf(
        signToken(claimsOf(), KEY, { alg: "EdDSA", typ: "JWT", kid: KEY.kid })
      )
    ).toBe("unsupported-type");
    expect(
      reasonOf(
        signToken(claimsOf(), KEY, {
          alg: "EdDSA",
          typ: "license+jwt",
          kid: KEY.kid,
          crit: ["exp"],
        })
      )
    ).toBe("malformed");
  });

  it.each([
    ["not a string", 42],
    ["too long", "a".repeat(9000)],
    ["two segments", "a.b"],
    ["a segment outside base64url", "a.b+.c"],
    ["a non-canonical segment", "ab.cd.ef"],
    [
      "a header that is no JSON",
      `${encode("{")}.${encode("{}")}.${encode("x")}`,
    ],
    ["a header that is a list", `${encode([])}.${encode("{}")}.${encode("x")}`],
  ])("refuses a token that is %s", (_name, token) => {
    expect(reasonOf(token as string)).toBe("malformed");
  });

  it.each([
    ["a payload that is no object", "[]"],
    ["a payload that is no JSON", "{"],
    ["no iss", { iss: 1 }],
    ["no lid", { lid: undefined }],
    ["a lid of 0", { lid: 0 }],
    ["a lid as text", { lid: "42" }],
    ["no product", { product: null }],
    ["a device that is no hash", { device: DEVICE_ID }],
    ["a device that is no text", { device: 1 }],
    ["no holder", { holder: undefined }],
    ["an unknown status", { status: "pending" }],
    ["an end as text", { expiresAt: "2026-12-31" }],
    ["a negative end", { expiresAt: -1 }],
    ["no end at all", { expiresAt: undefined }],
    ["an iat with a fraction", { iat: NOW_S + 0.5 }],
    ["no jti", { jti: 7 }],
  ])("refuses claims with %s", (_name, overrides) => {
    const payload =
      typeof overrides === "string" ? overrides : claimsOf(overrides);
    expect(reasonOf(signToken(payload, KEY))).toBe("malformed");
  });

  it("refuses wrong options as programming errors", () => {
    const token = signToken(claimsOf(), KEY);
    expect(() => verifyLicense(token, { ...options, product: "" })).toThrow(
      TypeError
    );
    expect(() =>
      verifyLicense(token, { ...options, deviceHash: DEVICE_ID })
    ).toThrow(TypeError);
    expect(() => verifyLicense(token, { ...options, keys: [] })).toThrow(
      /at least one key/
    );
    expect(() =>
      verifyLicense(token, {
        ...options,
        keys: [{ kid: "a b", x: KEY.entry.x }],
      })
    ).toThrow(/must be \{ kid, x \}/);
    expect(() =>
      verifyLicense(token, { ...options, keys: [{ kid: "a", x: "short" }] })
    ).toThrow(TypeError);
    expect(() =>
      verifyLicense(token, { ...options, keys: [null as never] })
    ).toThrow(TypeError);
    expect(() =>
      verifyLicense(token, {
        ...options,
        keys: [KEY.entry, { kid: KEY.kid, x: OTHER.entry.x }],
      })
    ).toThrow(/given twice/);
    expect(() =>
      verifyLicense(token, { ...options, keys: "x" as never })
    ).toThrow(TypeError);
  });
});

describe("the trusted keys", () => {
  it("embeds the production key", () => {
    expect(PRODUCTION_LICENSE_KEYS).toEqual([
      {
        kid: "hd-license-2026-11-r2",
        x: "WEKo-4o2TtfkVqP0gjKhW3hGTV8jqIkgxTFO249eswc",
      },
    ]);
    expect(Object.isFrozen(PRODUCTION_LICENSE_KEYS)).toBe(true);
    // A production token is verified with them; a test key is not among them.
    expect(
      verifyLicense(signToken(claimsOf(), KEY), {
        ...options,
        keys: PRODUCTION_LICENSE_KEYS,
      })
    ).toMatchObject({ ok: false, reason: "unknown-key" });
  });

  it("reads the Ed25519 signature keys of a key set", () => {
    expect(
      licenseKeysFromJwks({
        keys: [
          { kty: "OKP", crv: "Ed25519", kid: "a", x: "xa", use: "sig" },
          { kty: "OKP", crv: "Ed25519", kid: "b", x: "xb" },
          { kty: "OKP", crv: "Ed25519", kid: "c", x: "xc", use: "enc" },
          { kty: "OKP", crv: "X25519", kid: "d", x: "xd" },
          { kty: "RSA", kid: "e" },
          null,
        ],
      })
    ).toEqual([
      { kid: "a", x: "xa" },
      { kid: "b", x: "xb" },
    ]);
    expect(() => licenseKeysFromJwks({})).toThrow(TypeError);
    expect(() => licenseKeysFromJwks(null)).toThrow(TypeError);
  });
});

describe("hashDeviceId", () => {
  it("is the SHA-256 of the id in lower-case hex", () => {
    expect(hashDeviceId("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
    expect(() => hashDeviceId("")).toThrow(TypeError);
    expect(() => hashDeviceId(1 as never)).toThrow(TypeError);
  });
});
