import { createHash, verify } from "node:crypto";

import { readLicenseKeys } from "./license-keys";
import type { LicenseKey, TrustedKey } from "./license-keys";

/** What handijit-api says of the license in a token. */
type TokenStatus = "active" | "revoked" | "released";

/** The claims of a license token (handijit-api `LicenseSigner`). Tokens carry no `exp`. */
type LicenseClaims = {
  readonly iss: string;
  /** The license's id. */
  readonly lid: number;
  readonly product: string;
  /** SHA-256 of the installation's device id, lower-case hex. */
  readonly device: string;
  /** The account (cari) the license belongs to. */
  readonly holder: string;
  readonly status: TokenStatus;
  /** Epoch seconds of the end of the license's last day (Europe/Istanbul); null for life. */
  readonly expiresAt: number | null;
  /** Epoch seconds the token was issued at: a newer token replaces an older one, never back. */
  readonly iat: number;
  readonly jti: string;
};

/** A token that passed every check: only `verifyLicense` makes one. */
type VerifiedLicense = {
  readonly token: string;
  readonly kid: string;
  readonly claims: LicenseClaims;
};

/** Why a document is not a token of this backend at all. */
type UntrustedReason =
  | "malformed"
  | "unsupported-algorithm"
  | "unsupported-type"
  | "unknown-key"
  | "invalid-signature";

/** Why an authentic token does not belong here. */
type InapplicableReason = "wrong-issuer" | "wrong-product" | "wrong-device";

type LicenseVerification =
  | { readonly ok: true; readonly license: VerifiedLicense }
  | {
      readonly ok: false;
      readonly reason: UntrustedReason | InapplicableReason;
      readonly detail: string;
    };

type VerifyLicenseOptions = {
  /** The trusted keys (`PRODUCTION_LICENSE_KEYS`); never a list fetched from the network. */
  readonly keys: readonly LicenseKey[];
  /** The program's slug. */
  readonly product: string;
  /** The installation's device id hash (`hashDeviceId`). */
  readonly deviceHash: string;
};

const ISSUER = "handijit";
const ALGORITHM = "EdDSA";
const TYPE = "license+jwt";
const TOKEN_STATUSES: readonly string[] = ["active", "revoked", "released"];
/** A token is about 600 characters; nothing near this size is one. */
const MAX_TOKEN_LENGTH = 8192;
const SIGNATURE_BYTES = 64;
const SEGMENT_PATTERN = /^[A-Za-z0-9_-]*$/;
const DEVICE_HASH_PATTERN = /^[0-9a-f]{64}$/;

// Canonical unpadded base64url only: a segment with stray bits is not one the backend wrote.
const isSegment = (segment: string): boolean =>
  SEGMENT_PATTERN.test(segment) &&
  Buffer.from(segment, "base64url").toString("base64url") === segment;

// The keys are parsed once per list: a program verifies with the same list all its life.
const keyCache = new WeakMap<readonly LicenseKey[], TrustedKey[]>();

/** The form a device id takes in a token: SHA-256 of its UTF-8 bytes, lower-case hex. */
const hashDeviceId = (deviceId: string): string => {
  if (typeof deviceId !== "string" || deviceId === "") {
    throw new TypeError("hashDeviceId: expected a non-empty device id");
  }
  return createHash("sha256").update(deviceId, "utf8").digest("hex");
};

const decodeJson = (segment: string): unknown => {
  try {
    return JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(
        Buffer.from(segment, "base64url")
      )
    ) as unknown;
  } catch {
    return undefined;
  }
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isEpochSeconds = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) >= 0;

// Every claim the backend writes must be there with its type: a document that lacks one was not
// written by this backend's signer, whatever its signature says.
const readClaims = (value: unknown): LicenseClaims | string => {
  if (!isRecord(value)) return "the payload is not a JSON object";
  const { iss, lid, product, device, holder, status, expiresAt, iat, jti } =
    value;
  if (typeof iss !== "string") return "iss is not a string";
  if (!Number.isSafeInteger(lid) || (lid as number) < 1) {
    return "lid is not a license id";
  }
  if (typeof product !== "string") return "product is not a string";
  if (typeof device !== "string" || !DEVICE_HASH_PATTERN.test(device)) {
    return "device is not a SHA-256 in lower-case hex";
  }
  if (typeof holder !== "string") return "holder is not a string";
  if (!TOKEN_STATUSES.includes(status as string)) {
    return "status is not a known status";
  }
  if (expiresAt !== null && !isEpochSeconds(expiresAt)) {
    return "expiresAt is neither null nor a whole number of seconds";
  }
  if (!isEpochSeconds(iat)) return "iat is not a whole number of seconds";
  if (typeof jti !== "string") return "jti is not a string";
  return Object.freeze({
    iss,
    lid: lid as number,
    product,
    device,
    holder,
    status: status as TokenStatus,
    expiresAt,
    iat,
    jti,
  });
};

const fail = (
  reason: UntrustedReason | InapplicableReason,
  detail: string
): LicenseVerification => ({ ok: false, reason, detail });

/**
 * Verifies a license token against the trusted keys and this installation, in this order: the
 * header (`alg` exactly `EdDSA`, `typ` exactly `license+jwt`, `kid` one of the given keys; a key
 * the document carries or points at is never read), the Ed25519 signature over the segments as
 * sent, the claims' shape, `iss`, `product`, `device`. Time plays no part: a token has no `exp`,
 * the license's end is judged by the caller against the guarded clock. The outcome is a value: a
 * bad document is an expected input. A wrong option is a `TypeError`.
 */
const verifyLicense = (
  token: string,
  options: VerifyLicenseOptions
): LicenseVerification => {
  const keys =
    keyCache.get(options.keys) ??
    (() => {
      const read = readLicenseKeys(options.keys);
      keyCache.set(options.keys, read);
      return read;
    })();
  if (typeof options.product !== "string" || options.product === "") {
    throw new TypeError("verifyLicense: options.product must be a slug");
  }
  if (!DEVICE_HASH_PATTERN.test(String(options.deviceHash))) {
    throw new TypeError(
      "verifyLicense: options.deviceHash must be hashDeviceId's lower-case hex"
    );
  }
  if (typeof token !== "string" || token.length > MAX_TOKEN_LENGTH) {
    return fail("malformed", "the token is not a string of token size");
  }
  const segments = token.split(".");
  if (segments.length !== 3 || !segments.every(isSegment)) {
    return fail("malformed", "the token is not three base64url segments");
  }
  const [headerSegment, payloadSegment, signatureSegment] = segments as [
    string,
    string,
    string,
  ];
  const header = decodeJson(headerSegment);
  if (!isRecord(header)) {
    return fail("malformed", "the header is not a JSON object");
  }
  if (header.alg !== ALGORITHM) {
    return fail("unsupported-algorithm", `alg is not ${ALGORITHM}`);
  }
  if (header.typ !== TYPE) {
    return fail("unsupported-type", `typ is not ${TYPE}`);
  }
  // RFC 7515 §4.1.11: an extension the reader does not implement must not be ignored.
  if ("crit" in header) {
    return fail("malformed", "the header demands an extension (crit)");
  }
  const trusted = keys.find((candidate) => candidate.kid === header.kid);
  if (trusted === undefined) {
    return fail("unknown-key", "kid is not a trusted key");
  }
  const signature = Buffer.from(signatureSegment, "base64url");
  if (
    signature.length !== SIGNATURE_BYTES ||
    !verify(
      null,
      Buffer.from(`${headerSegment}.${payloadSegment}`, "ascii"),
      trusted.key,
      signature
    )
  ) {
    return fail("invalid-signature", "the signature does not match");
  }

  // The payload is read only now: nothing of an unauthenticated document is interpreted.
  const claims = readClaims(decodeJson(payloadSegment));
  if (typeof claims === "string") return fail("malformed", claims);
  if (claims.iss !== ISSUER) {
    return fail("wrong-issuer", `iss is not ${ISSUER}`);
  }
  if (claims.product !== options.product) {
    return fail("wrong-product", "the token is for another program");
  }
  if (claims.device !== options.deviceHash) {
    return fail("wrong-device", "the token is for another computer");
  }
  return {
    ok: true,
    license: Object.freeze({ token, kid: trusted.kid, claims }),
  };
};

export type {
  InapplicableReason,
  LicenseClaims,
  LicenseVerification,
  TokenStatus,
  UntrustedReason,
  VerifiedLicense,
  VerifyLicenseOptions,
};
export { hashDeviceId };
export default verifyLicense;
