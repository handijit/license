import { createEmitter, registerHandlers } from "@handijitcom/electron/main";
import type {
  Handlers,
  RegisterHandlersOptions,
  UrlPolicy,
} from "@handijitcom/electron/main";
import type { LicenseContract, Unsubscribe } from "@handijitcom/license";

import licenseContract from "./license-contract";
import type { License } from "./types";

/**
 * The handlers of the license's channels. Spread them into the program's handlers when the
 * program spread `licenseContract` into its contract. The first state a page asks for waits for
 * `start()` (started here if the program has not yet), so a page never draws an undecided one.
 */
const createLicenseHandlers = (
  license: License
): Handlers<LicenseContract> => ({
  "license:get-state": async () => {
    await license.start();
    return license.getState();
  },
  "license:check": () => license.check(),
  "license:activate": ({ key }) => license.activate(key),
});

type RegisterLicenseIpcOptions = {
  readonly license: License;
  /** The program's URL policy: which pages may call the handlers and receive the state. */
  readonly policy: UrlPolicy;
  /** Receives every refused or failed call, like `registerHandlers`. */
  readonly onError?: RegisterHandlersOptions["onError"];
};

/**
 * Wires the license to the renderer in one call: registers the handlers of `licenseContract`
 * and broadcasts every state change. Returns the function that undoes both.
 */
const registerLicenseIpc = ({
  license,
  policy,
  onError,
}: RegisterLicenseIpcOptions): Unsubscribe => {
  const removeHandlers = registerHandlers(
    licenseContract,
    createLicenseHandlers(license),
    { policy, ...(onError === undefined ? {} : { onError }) }
  );
  const emitter = createEmitter(licenseContract, { policy });
  const stopBroadcasting = license.onChange((state) => {
    emitter.broadcast("license:state-changed", state);
  });
  return () => {
    stopBroadcasting();
    removeHandlers();
  };
};

export type { RegisterLicenseIpcOptions };
export { createLicenseHandlers };
export default registerLicenseIpc;
