// The pure entry: types, constants, the key's normalisation, the channel list for a preload,
// the refusal and the read-only notice a page and main share. No Node, Electron, Zod or React:
// it loads in every process.
import {
  EXPIRY_WARNING_DAYS,
  LICENSE_CHANNELS,
  LICENSE_ERROR_CODES,
  LICENSE_STATUSES,
} from "./shared/constants";
import isLicenseState from "./shared/is-license-state";
import LicenseError, { isLicenseError } from "./shared/license-error";
import type { LicenseErrorOptions } from "./shared/license-error";
import { formatLicenseKey, normalizeLicenseKey } from "./shared/license-key";
import readOnlyNoticeOf, { isWritableStatus } from "./shared/read-only-notice";
import { LICENSE_TEXTS } from "./shared/texts";
import type { LicenseTexts, ReadOnlyStatus } from "./shared/texts";
import withLicenseChannels from "./shared/with-license-channels";
import type {
  ChannelList,
  WithLicenseChannels,
} from "./shared/with-license-channels";

export {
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
};
export type {
  ChannelList,
  LicenseErrorOptions,
  LicenseTexts,
  ReadOnlyStatus,
  WithLicenseChannels,
};
export type * from "./types";
