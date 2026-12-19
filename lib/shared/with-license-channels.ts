import { LICENSE_CHANNELS } from "./constants";

/** A program's channel list, as `exposeBridge` of `@handijitcom/electron/preload` takes it. */
type ChannelList = {
  readonly invoke: Readonly<Record<string, true>>;
  readonly events: Readonly<Record<string, true>>;
};

/** The channel list of a program with the license's channels added. */
type WithLicenseChannels<C extends ChannelList> = {
  readonly invoke: C["invoke"] & typeof LICENSE_CHANNELS.invoke;
  readonly events: C["events"] & typeof LICENSE_CHANNELS.events;
};

/**
 * Adds the license's channels to a program's channel list, for its preload:
 * `exposeBridge(withLicenseChannels(withUpdateChannels(APP_CHANNELS)))`. A channel the program
 * already uses is a `TypeError` at start-up: two handlers for one channel is a bug.
 */
const withLicenseChannels = <const C extends ChannelList>(
  channels: C
): WithLicenseChannels<C> => {
  const taken = [
    ...Object.keys(LICENSE_CHANNELS.invoke),
    ...Object.keys(LICENSE_CHANNELS.events),
  ].find(
    (name) =>
      Object.hasOwn(channels.invoke, name) ||
      Object.hasOwn(channels.events, name)
  );
  if (taken !== undefined) {
    throw new TypeError(
      `withLicenseChannels: channel "${taken}" is already in the list; the "license:" area belongs to @handijitcom/license`
    );
  }
  return {
    invoke: { ...channels.invoke, ...LICENSE_CHANNELS.invoke },
    events: { ...channels.events, ...LICENSE_CHANNELS.events },
  };
};

export type { ChannelList, WithLicenseChannels };
export default withLicenseChannels;
