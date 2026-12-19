// The renderer entry: the client over the bridge, the hook and the components on
// @handijitcom/ui (the activation screen, the warning strip and the settings section).
import { DEFAULT_LABELS } from "./react/labels";
import type { LicenseLabels } from "./react/labels";
import LicenseBanner from "./react/license-banner";
import type { LicenseBannerProps } from "./react/license-banner";
import createLicenseClient, { licenseClient } from "./react/license-client";
import type { LicenseClient } from "./react/license-client";
import LicenseGate from "./react/license-gate";
import type { LicenseGateProps } from "./react/license-gate";
import LicenseSettings from "./react/license-settings";
import type { LicenseSettingsProps } from "./react/license-settings";
import useLicense from "./react/use-license";

export {
  createLicenseClient,
  DEFAULT_LABELS,
  LicenseBanner,
  licenseClient,
  LicenseGate,
  LicenseSettings,
  useLicense,
};
export type {
  LicenseBannerProps,
  LicenseClient,
  LicenseGateProps,
  LicenseLabels,
  LicenseSettingsProps,
};
