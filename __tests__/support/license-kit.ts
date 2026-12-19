import { generateKeyPairSync, sign } from "node:crypto";
import type { KeyObject } from "node:crypto";

import { hashDeviceId } from "@handijitcom/license/main";

/** A signing key made for the test run, with its public half as the program embeds it. */
type TestKey = {
  readonly kid: string;
  readonly privateKey: KeyObject;
  readonly entry: { readonly kid: string; readonly x: string };
};

const makeKey = (kid: string): TestKey => {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const { x } = publicKey.export({ format: "jwk" }) as { x: string };
  return { kid, privateKey, entry: { kid, x } };
};

const encode = (value: unknown): string =>
  Buffer.from(
    typeof value === "string" ? value : JSON.stringify(value),
    "utf8"
  ).toString("base64url");

/** Signs like handijit-api's `LicenseSigner`: compact JWS, EdDSA over `header.payload` (ASCII). */
const signToken = (
  payload: unknown,
  key: TestKey,
  header: Record<string, unknown> = {
    alg: "EdDSA",
    typ: "license+jwt",
    kid: key.kid,
  }
): string => {
  const input = `${encode(header)}.${encode(payload)}`;
  const signature = sign(null, Buffer.from(input, "ascii"), key.privateKey);
  return `${input}.${signature.toString("base64url")}`;
};

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 13, 9, 0, 0);
const NOW_S = NOW / 1000;
const DEVICE_ID = "device-id-of-the-test-installation-0001";
const DEVICE_HASH = hashDeviceId(DEVICE_ID);
const KEY = "HD-7K2QF-M9XTA-4BW8R-ZP3NC";

type Claims = Record<string, unknown>;

/** A token's claims as handijit-api writes them: an active lifetime license issued now. */
const claimsOf = (overrides: Claims = {}): Claims => ({
  iss: "handijit",
  lid: 42,
  product: "oto-servis",
  device: DEVICE_HASH,
  holder: "Yılmaz Oto",
  status: "active",
  expiresAt: null,
  iat: NOW_S,
  jti: "5b0c7c3e-2a51-4f0e-9d6b-1c8e4a7f2d10",
  ...overrides,
});

export type { Claims, TestKey };
export {
  claimsOf,
  DAY,
  DEVICE_HASH,
  DEVICE_ID,
  encode,
  KEY,
  makeKey,
  NOW,
  NOW_S,
  signToken,
};
