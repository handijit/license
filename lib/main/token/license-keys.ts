import { createPublicKey } from "node:crypto";
import type { KeyObject } from "node:crypto";

/** A trusted public key: its id (`kid`) and the base64url of its 32 raw Ed25519 bytes (`x`). */
type LicenseKey = { readonly kid: string; readonly x: string };

/** A key ready to verify with. */
type TrustedKey = { readonly kid: string; readonly key: KeyObject };

/**
 * The public keys of the production backend (`GET /api/public/licenses/keys`, read 13 December
 * 2026). They are the trust root: a key is trusted because it is in this list, never because the
 * network served it. Rotation adds the next key here, in a release, before the
 * backend signs with it; a leaked key is removed at once.
 */
const PRODUCTION_LICENSE_KEYS: readonly LicenseKey[] = Object.freeze([
  Object.freeze({
    kid: "hd-license-2026-11-r2",
    x: "WEKo-4o2TtfkVqP0gjKhW3hGTV8jqIkgxTFO249eswc",
  }),
]);

const KID_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;
const X_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/**
 * The keys as verification needs them. A malformed entry or a key id given twice is a
 * programming error of the build, a `TypeError` at start-up.
 */
const readLicenseKeys = (keys: readonly LicenseKey[]): TrustedKey[] => {
  if (!Array.isArray(keys) || keys.length === 0) {
    throw new TypeError("license keys: at least one key is needed");
  }
  const seen = new Set<string>();
  return keys.map((entry: unknown, index) => {
    const { kid, x } = (entry ?? {}) as Partial<LicenseKey>;
    if (
      typeof kid !== "string" ||
      !KID_PATTERN.test(kid) ||
      typeof x !== "string" ||
      !X_PATTERN.test(x) ||
      Buffer.from(x, "base64url").length !== 32
    ) {
      throw new TypeError(
        `license keys[${index}] must be { kid, x }: kid 1-64 characters of A-Z a-z 0-9 . _ -, x the base64url of a 32-byte Ed25519 public key`
      );
    }
    if (seen.has(kid)) {
      throw new TypeError(`license keys: kid "${kid}" is given twice`);
    }
    seen.add(kid);
    return {
      kid,
      key: createPublicKey({
        key: { kty: "OKP", crv: "Ed25519", x },
        format: "jwk",
      }),
    };
  });
};

/**
 * The keys of a JSON Web Key Set as the backend publishes it, for a build step that embeds them:
 * only `OKP` / `Ed25519` signature keys are taken.
 */
const licenseKeysFromJwks = (jwks: unknown): LicenseKey[] => {
  const keys = (jwks as { keys?: unknown } | null)?.keys;
  if (!Array.isArray(keys)) {
    throw new TypeError("licenseKeysFromJwks: expected { keys: [...] }");
  }
  return keys
    .filter(
      (key: Record<string, unknown> | null) =>
        key?.kty === "OKP" &&
        key.crv === "Ed25519" &&
        (key.use === undefined || key.use === "sig")
    )
    .map((key: Record<string, unknown>) => ({
      kid: String(key.kid),
      x: String(key.x),
    }));
};

export type { LicenseKey, TrustedKey };
export { licenseKeysFromJwks, PRODUCTION_LICENSE_KEYS, readLicenseKeys };
