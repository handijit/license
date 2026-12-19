import { createClient } from "@handijitcom/electron/renderer";
import { isLicenseState } from "@handijitcom/license";
import type {
  LicenseContract,
  LicenseState,
  Unsubscribe,
} from "@handijitcom/license";

/** The page's view of the license: the newest state and the actions main offers. */
type LicenseClient = {
  /** The newest state received from main; null until the first one arrives. */
  readonly getState: () => LicenseState | null;
  /**
   * Listens to state changes. The first listener connects to main and asks for the state; the
   * last one to leave disconnects. Returns the function that stops listening.
   */
  readonly subscribe: (listener: (state: LicenseState) => void) => Unsubscribe;
  /** Activates a key on this computer; the outcome is in the state (`activation`). */
  readonly activate: (key: string) => Promise<LicenseState | null>;
  /** Asks handijit-api for a fresh token now. */
  readonly check: () => Promise<LicenseState | null>;
};

/**
 * A client over the bridge (`window.desktop`). The actions resolve with the newest state and
 * reject only when the bridge is missing or main refuses the call. A page needs one client:
 * `licenseClient`.
 */
const createLicenseClient = (): LicenseClient => {
  const ipc = createClient<LicenseContract>();
  const listeners = new Set<(state: LicenseState) => void>();
  let state: LicenseState | null = null;
  let disconnect: Unsubscribe | undefined;

  // Main sends the states in order over one channel: the last one received is the newest.
  // Anything that is not a state is ignored.
  const accept = (value: unknown): LicenseState | null => {
    if (!isLicenseState(value)) return state;
    state = value;
    for (const listener of [...listeners]) listener(value);
    return state;
  };

  const connect = (): void => {
    try {
      disconnect = ipc.on("license:state-changed", accept);
    } catch {
      return;
    }
    ipc.invoke("license:get-state").then(accept, () => undefined);
  };

  return {
    getState: () => state,
    subscribe: (listener) => {
      const entry = (next: LicenseState): void => {
        listener(next);
      };
      listeners.add(entry);
      if (listeners.size === 1) connect();
      return () => {
        if (!listeners.delete(entry) || listeners.size > 0) return;
        disconnect?.();
        disconnect = undefined;
      };
    },
    activate: async (key) =>
      accept(await ipc.invoke("license:activate", { key })),
    check: async () => accept(await ipc.invoke("license:check")),
  };
};

/** The page's client. The hook and the components use it unless they are given another. */
const licenseClient: LicenseClient = /* @__PURE__ */ createLicenseClient();

export type { LicenseClient };
export { licenseClient };
export default createLicenseClient;
