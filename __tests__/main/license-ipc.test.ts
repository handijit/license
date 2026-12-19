import { LICENSE_CHANNELS, LICENSE_STATUSES } from "@handijitcom/license";
import {
  createLicenseHandlers,
  licenseContract,
  licenseStateSchema,
  registerLicenseIpc,
} from "@handijitcom/license/main";
import type { License } from "@handijitcom/license/main";
import { registerHandlers } from "@handijitcom/electron/main";
import { describe, expect, it, vi } from "vitest";

import { stateOf } from "../support/states";

const ipc = vi.hoisted(() => ({
  removeHandlers: vi.fn(),
  broadcast: vi.fn(),
}));
vi.mock("@handijitcom/electron/main", async (original) => ({
  ...(await original<object>()),
  registerHandlers: vi.fn(() => ipc.removeHandlers),
  createEmitter: vi.fn(() => ({ broadcast: ipc.broadcast })),
}));

const state = stateOf();

const fakeLicense = () => {
  const listeners = new Set<(next: typeof state) => void>();
  return {
    getState: vi.fn(() => state),
    start: vi.fn(async () => state),
    check: vi.fn(async () => state),
    activate: vi.fn(async () => state),
    onChange: (listener: (next: typeof state) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    emit: () => {
      for (const listener of listeners) listener(state);
    },
  };
};

describe("licenseContract", () => {
  it("has exactly the channels a preload lists", () => {
    expect(Object.keys(licenseContract.invoke).sort()).toEqual(
      Object.keys(LICENSE_CHANNELS.invoke).sort()
    );
    expect(Object.keys(licenseContract.events)).toEqual(
      Object.keys(LICENSE_CHANNELS.events)
    );
  });

  it("validates every state strictly and never lets a token through", () => {
    for (const status of LICENSE_STATUSES) {
      expect(licenseStateSchema.safeParse(stateOf({ status })).success).toBe(
        true
      );
    }
    expect(
      licenseStateSchema.safeParse({ ...state, token: "eyJ…" }).success
    ).toBe(false);
    expect(
      licenseStateSchema.safeParse({
        ...state,
        activation: { pending: false, error: "NOPE" },
      }).success
    ).toBe(false);
    const input = licenseContract.invoke["license:activate"].input;
    expect(input.safeParse({ key: "HD-7K2QF" }).success).toBe(true);
    expect(input.safeParse({ key: "x".repeat(201) }).success).toBe(false);
  });
});

describe("the IPC of the license", () => {
  it("answers every channel; the first state waits for the start", async () => {
    const license = fakeLicense();
    const handlers = createLicenseHandlers(license as unknown as License);
    const call = (channel: keyof typeof handlers, input?: unknown) =>
      (handlers[channel] as (value: unknown) => unknown)(input);
    expect(await call("license:get-state")).toBe(state);
    expect(license.start).toHaveBeenCalled();
    expect(await call("license:check")).toBe(state);
    expect(await call("license:activate", { key: "HD-1" })).toBe(state);
    expect(license.activate).toHaveBeenCalledWith("HD-1");
  });

  it("registers the handlers, broadcasts the changes and undoes both", () => {
    const license = fakeLicense();
    const policy = {} as never;
    const onError = vi.fn();
    const stop = registerLicenseIpc({
      license: license as unknown as License,
      policy,
      onError,
    });
    expect(vi.mocked(registerHandlers).mock.calls[0]?.[2]).toEqual({
      policy,
      onError,
    });
    license.emit();
    expect(ipc.broadcast).toHaveBeenCalledWith("license:state-changed", state);
    stop();
    expect(ipc.removeHandlers).toHaveBeenCalled();
    license.emit();
    expect(ipc.broadcast).toHaveBeenCalledTimes(1);
    registerLicenseIpc({ license: license as unknown as License, policy });
    expect(vi.mocked(registerHandlers).mock.calls[1]?.[2]).toEqual({ policy });
  });
});
