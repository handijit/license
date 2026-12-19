import type { LicenseState } from "@handijitcom/license";
import { useSyncExternalStore } from "react";

import { licenseClient } from "./license-client";
import type { LicenseClient } from "./license-client";

const getServerState = (): null => null;

/**
 * The license's state for a component; null until main has answered (and outside Electron).
 * Every component that uses it shares one connection to main. The actions are the client's own
 * (`client.activate`, `client.check`).
 */
const useLicense = (
  client: LicenseClient = licenseClient
): LicenseState | null =>
  useSyncExternalStore(client.subscribe, client.getState, getServerState);

export default useLicense;
