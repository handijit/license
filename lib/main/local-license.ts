import {
  createHash,
  generateKeyPairSync,
  randomBytes,
  randomUUID,
  sign,
} from "node:crypto";

import type { FetchLike } from "@handijitcom/api-client";

import createLicense from "./create-license";
import { createMemoryLicenseStore } from "./license-store";
import type { License, LicenseLogger } from "./types";

/** What `createLocalLicense` takes: the program and the license its tokens carry. */
type LocalLicenseOptions = {
  /** The program's slug, the token's `product`. */
  readonly product: string;
  /** Default `app.getVersion()`. */
  readonly appVersion?: string;
  /**
   * Starts with the license in place, as on a customer's computer after the installation.
   * `false` starts at the activation screen, where any well-formed key activates. Default true.
   */
  readonly isActivated?: boolean;
  /** The license's holder. Default "Yerel derleme". */
  readonly holder?: string;
  /** What the tokens say of the license, to see each strip. Default `active`. */
  readonly status?: "active" | "revoked" | "released";
  /** The end of the license, epoch milliseconds; null for life. Default null. */
  readonly expiresAt?: number | null;
  readonly logger?: LicenseLogger;
  /** The clock in milliseconds; default `Date.now`. */
  readonly now?: () => number;
};

const LOCAL_DEVICE = "handijit-local-device-0000000000000000";
const LOCAL_KID = "local";
const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

const segment = (value: unknown): string =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

/**
 * The license of a local build (build target `test`) and of an engine's host: the whole license
 * runs, activation and check included, against a stand-in of handijit-api on this computer that
 * signs with a key made here and never written anywhere. Nothing reaches the network; the record
 * lives in memory for the session. The state says `isLocal`. Never used by a production build:
 * the build target decides, and production tokens are verified only with `PRODUCTION_LICENSE_KEYS`.
 */
const createLocalLicense = ({
  product,
  appVersion,
  isActivated = true,
  holder = "Yerel derleme",
  status = "active",
  expiresAt = null,
  logger,
  now = Date.now,
}: LocalLicenseOptions): License => {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const x = publicKey.export({ format: "jwk" }).x as string;
  const issue = (): string => {
    const head = segment({ alg: "EdDSA", typ: "license+jwt", kid: LOCAL_KID });
    const body = segment({
      iss: "handijit",
      lid: 1,
      product,
      device: createHash("sha256").update(LOCAL_DEVICE, "utf8").digest("hex"),
      holder,
      status,
      expiresAt: expiresAt === null ? null : Math.floor(expiresAt / 1000),
      iat: Math.floor(now() / 1000),
      jti: randomUUID(),
    });
    const signature = sign(
      null,
      Buffer.from(`${head}.${body}`),
      privateKey
    ).toString("base64url");
    return `${head}.${body}.${signature}`;
  };
  // handijit-api's activate and check, answered here: every request gets a fresh token.
  const fetch: FetchLike = async () =>
    new Response(JSON.stringify({ token: issue() }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  const keyLast4 = Array.from(
    randomBytes(4),
    (byte) => CROCKFORD[byte % 32] as string
  ).join("");
  return createLicense({
    product,
    ...(appVersion === undefined ? {} : { appVersion }),
    keys: [{ kid: LOCAL_KID, x }],
    fetch,
    store: createMemoryLicenseStore(
      isActivated
        ? {
            deviceId: LOCAL_DEVICE,
            token: issue(),
            keyLast4,
            lastCheckedAt: now(),
          }
        : { deviceId: LOCAL_DEVICE }
    ),
    secretStore: {
      get: async () => null,
      set: async () => undefined,
    },
    deviceId: LOCAL_DEVICE,
    deviceName: "Yerel bilgisayar",
    isLocal: true,
    // A local build runs on any system the developer has: the stand-in reads no system, so the
    // requests name a supported one.
    platform: "darwin",
    arch: "x64",
    ...(logger === undefined ? {} : { logger }),
    now,
  });
};

export type { LocalLicenseOptions };
export default createLocalLicense;
