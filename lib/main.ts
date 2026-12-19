// The main-process entry: the license (activation, background check, read-only decision), the
// local build's license, token verification and the IPC of the license. The key's normalisation
// and the channel list are the pure entry's, repeated here for main's convenience.
import {
  formatLicenseKey,
  LICENSE_CHANNELS,
  normalizeLicenseKey,
  withLicenseChannels,
} from "@handijitcom/license";

import createLicense from "./main/create-license";
import licenseContract, { licenseStateSchema } from "./main/license-contract";
import registerLicenseIpc, { createLicenseHandlers } from "./main/license-ipc";
import type { RegisterLicenseIpcOptions } from "./main/license-ipc";
import type { LicenseRecord, LicenseStore } from "./main/license-store";
import createLocalLicense from "./main/local-license";
import type { LocalLicenseOptions } from "./main/local-license";
import {
  licenseKeysFromJwks,
  PRODUCTION_LICENSE_KEYS,
} from "./main/token/license-keys";
import type { LicenseKey } from "./main/token/license-keys";
import verifyLicense, { hashDeviceId } from "./main/token/verify-license";
import type {
  InapplicableReason,
  LicenseClaims,
  LicenseVerification,
  TokenStatus,
  UntrustedReason,
  VerifiedLicense,
  VerifyLicenseOptions,
} from "./main/token/verify-license";
import type {
  GuardStore,
  License,
  LicenseLogger,
  LicenseOptions,
} from "./main/types";

export {
  createLicense,
  createLicenseHandlers,
  createLocalLicense,
  formatLicenseKey,
  hashDeviceId,
  LICENSE_CHANNELS,
  licenseContract,
  licenseKeysFromJwks,
  licenseStateSchema,
  normalizeLicenseKey,
  PRODUCTION_LICENSE_KEYS,
  registerLicenseIpc,
  verifyLicense,
  withLicenseChannels,
};
export type {
  GuardStore,
  InapplicableReason,
  License,
  LicenseClaims,
  LicenseKey,
  LicenseLogger,
  LicenseOptions,
  LicenseRecord,
  LicenseStore,
  LicenseVerification,
  LocalLicenseOptions,
  RegisterLicenseIpcOptions,
  TokenStatus,
  UntrustedReason,
  VerifiedLicense,
  VerifyLicenseOptions,
};
