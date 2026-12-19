import { Alert, formatDate } from "@handijitcom/ui";
import type { ReactElement } from "react";

import { labelsWith } from "./labels";
import type { LicenseLabels } from "./labels";
import { licenseClient } from "./license-client";
import type { LicenseClient } from "./license-client";
import useLicense from "./use-license";

type LicenseBannerProps = {
  readonly labels?: Partial<LicenseLabels>;
  readonly client?: LicenseClient;
};

/**
 * The strip over the program: a warning in the license's last 14 days (the days left and the
 * last day), and while it is expired, revoked or released the read-only line (the records stay,
 * no new ones). Nothing otherwise. It never covers the work; main refuses the writes.
 */
const LicenseBanner = ({
  labels: given,
  client = licenseClient,
}: LicenseBannerProps): ReactElement | null => {
  const state = useLicense(client);
  const labels = labelsWith(given);
  switch (state?.status) {
    case "expiring":
      return (
        <Alert tone="warning" className="hd-license-banner">
          {labels.expiring(
            state.daysLeft as number,
            formatDate(state.expiresAt as number)
          )}
        </Alert>
      );
    case "expired":
    case "revoked":
    case "released":
      return (
        <Alert tone="danger" className="hd-license-banner">
          {labels.readOnly[state.status]}
        </Alert>
      );
    default:
      return null;
  }
};

export type { LicenseBannerProps };
export default LicenseBanner;
