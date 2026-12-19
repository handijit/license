import type { LicenseState } from "@handijitcom/license";
import {
  createLicenseClient,
  DEFAULT_LABELS,
  LicenseBanner,
  licenseClient,
  LicenseGate,
  LicenseSettings,
  useLicense,
} from "@handijitcom/license/react";
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
} from "@testing-library/react";
import axe from "axe-core";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";

import { stateOf } from "../support/states";

/** `window.desktop` as a preload exposes it, with main played by the test. */
const installBridge = (initial: LicenseState | null) => {
  let current = initial;
  const listeners = new Set<(payload: unknown) => void>();
  const answers: Record<string, (input?: unknown) => unknown> = {};
  const calls: [string, unknown][] = [];
  const answer = async (channel: string, input?: unknown) => {
    calls.push([channel, input]);
    return channel in answers ? answers[channel]?.(input) : current;
  };
  const invoke = new Proxy(
    {},
    {
      has: () => true,
      getOwnPropertyDescriptor: () => ({
        configurable: true,
        enumerable: true,
      }),
      get: (_, channel: string) => (input?: unknown) => answer(channel, input),
    }
  );
  (globalThis as Record<string, unknown>).desktop = {
    invoke,
    on: {
      "license:state-changed": (listener: (payload: unknown) => void) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
  };
  return {
    calls,
    answers,
    listeners,
    push: (next: LicenseState) => {
      current = next;
      act(() => {
        for (const listener of listeners) listener(next);
      });
    },
  };
};

afterEach(() => {
  delete (globalThis as Record<string, unknown>).desktop;
});

const scan = async (container: HTMLElement) => {
  const result = await axe.run(container, {
    rules: { region: { enabled: false } },
  });
  expect(result.violations.map((violation) => violation.id)).toEqual([]);
};

const settle = () => act(async () => undefined);

/** An instant given as Europe/Istanbul wall time (UTC+3, no DST): `ui` formats in that zone, so the
 * assertions must not depend on the machine's zone. */
const istanbul = (
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0
) => Date.UTC(year, month, day, hour - 3, minute, second);

const keyField = (): HTMLInputElement =>
  screen.getByLabelText(DEFAULT_LABELS.keyLabel);

describe("the client and the hook", () => {
  it("connects with the first listener, keeps the newest state and disconnects with the last", async () => {
    const bridge = installBridge(stateOf());
    const client = createLicenseClient();
    expect(client.getState()).toBeNull();
    const { result, unmount } = renderHook(() => useLicense(client));
    await settle();
    expect(result.current?.status).toBe("active");
    act(() => {
      for (const listener of bridge.listeners) listener({ status: "nonsense" });
    });
    expect(result.current?.status).toBe("active");
    bridge.push(stateOf({ status: "revoked" }));
    expect(result.current?.status).toBe("revoked");
    unmount();
    expect(bridge.listeners.size).toBe(0);
    const first = client.subscribe(() => undefined);
    const second = client.subscribe(() => undefined);
    first();
    first();
    second();
    expect(bridge.listeners.size).toBe(0);
  });

  it("asks main to activate and to check", async () => {
    const bridge = installBridge(stateOf());
    const client = createLicenseClient();
    expect(await client.activate("HD-1")).toEqual(stateOf());
    expect(await client.check()).toEqual(stateOf());
    expect(bridge.calls).toEqual([
      ["license:activate", { key: "HD-1" }],
      ["license:check", undefined],
    ]);
  });

  it("stays empty without a bridge or an answer", async () => {
    const { result } = renderHook(() => useLicense(createLicenseClient()));
    await settle();
    expect(result.current).toBeNull();
    const bridge = installBridge(null);
    bridge.answers["license:get-state"] = () => {
      throw new Error("refused");
    };
    const failing = renderHook(() => useLicense(createLicenseClient()));
    await settle();
    expect(failing.result.current).toBeNull();
    expect(
      renderToString(<LicenseBanner client={createLicenseClient()} />)
    ).toBe("");
  });

  it("has one client for the page", () => {
    expect(licenseClient.getState()).toBeNull();
  });
});

describe("LicenseGate", () => {
  const gate = (client = createLicenseClient()) => (
    <LicenseGate
      programName="Oto Servis"
      logo={<span>logo</span>}
      client={client}
    >
      <p>Program</p>
    </LicenseGate>
  );

  it("draws an empty surface until main answers, then the program", async () => {
    installBridge(stateOf({ status: "expired" }));
    const { container } = render(gate());
    expect(container.querySelector(".hd-license-gate")).toHaveProperty(
      "ariaBusy",
      "true"
    );
    await settle();
    expect(screen.getByText("Program")).toBeTruthy();
  });

  it("asks for the key while the computer holds no license", async () => {
    installBridge(stateOf({ status: "activation-required", holder: null }));
    const { container } = render(gate());
    await settle();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "Oto Servis"
    );
    expect(screen.getByText("logo")).toBeTruthy();
    expect(screen.getByText(DEFAULT_LABELS.gateIntro)).toBeTruthy();
    expect(screen.queryByText("Program")).toBeNull();
    expect(document.activeElement).toBe(keyField());
    expect(screen.getByText("HD-")).toBeTruthy();
    await scan(container);
  });

  it("draws no logo when none is given", async () => {
    installBridge(stateOf({ status: "activation-required" }));
    const { container } = render(
      <LicenseGate programName="Oto Servis" client={createLicenseClient()}>
        x
      </LicenseGate>
    );
    await settle();
    expect(container.querySelector(".hd-license-gate__logo")).toBeNull();
  });

  it("masks the key, activates it and opens the program", async () => {
    const bridge = installBridge(stateOf({ status: "activation-required" }));
    render(gate());
    await settle();
    fireEvent.change(keyField(), {
      target: { value: "hd-7k2qf-m9xta-4bw8r-zp3nc" },
    });
    expect(keyField().value).toBe("7K2QF-M9XTA-4BW8R-ZP3NC");
    bridge.answers["license:activate"] = () => stateOf();
    fireEvent.click(screen.getByRole("button", { name: "Etkinleştir" }));
    await settle();
    expect(bridge.calls).toContainEqual([
      "license:activate",
      { key: "HD-7K2QF-M9XTA-4BW8R-ZP3NC" },
    ]);
    bridge.push(stateOf());
    expect(screen.getByText("Program")).toBeTruthy();
  });

  it("says a key error under the field until the key changes", async () => {
    const bridge = installBridge(stateOf({ status: "activation-required" }));
    render(gate());
    await settle();
    fireEvent.change(keyField(), { target: { value: "7K2QF" } });
    fireEvent.submit(keyField().closest("form") as HTMLFormElement);
    bridge.push(
      stateOf({
        status: "activation-required",
        activation: { pending: true, error: null },
      })
    );
    expect(
      screen.queryByText(DEFAULT_LABELS.errors.LICENSE_NOT_FOUND)
    ).toBeNull();
    // A second Enter while main works is not a second activation.
    fireEvent.submit(keyField().closest("form") as HTMLFormElement);
    bridge.push(
      stateOf({
        status: "activation-required",
        activation: { pending: false, error: "LICENSE_NOT_FOUND" },
      })
    );
    expect(
      bridge.calls.filter(([channel]) => channel === "license:activate")
    ).toHaveLength(1);
    expect(
      screen.getByText(DEFAULT_LABELS.errors.LICENSE_NOT_FOUND)
    ).toBeTruthy();
    expect(keyField().getAttribute("aria-invalid")).toBe("true");
    fireEvent.change(keyField(), { target: { value: "7K2QFM" } });
    expect(
      screen.queryByText(DEFAULT_LABELS.errors.LICENSE_NOT_FOUND)
    ).toBeNull();
  });

  it("says a connection error above the button", async () => {
    const bridge = installBridge(stateOf({ status: "activation-required" }));
    const { container } = render(gate());
    await settle();
    fireEvent.submit(keyField().closest("form") as HTMLFormElement);
    expect(bridge.calls).toContainEqual(["license:activate", { key: "HD-" }]);
    bridge.push(
      stateOf({
        status: "activation-required",
        activation: { pending: false, error: "OFFLINE" },
      })
    );
    expect(screen.getByRole("alert").textContent).toBe(
      "İnternet bağlantısı yok. İlk etkinleştirme için internet gerekir."
    );
    expect(keyField().getAttribute("aria-invalid")).not.toBe("true");
    await scan(container);
  });

  it("stays on the screen when main refuses the call", async () => {
    const bridge = installBridge(stateOf({ status: "activation-required" }));
    render(gate());
    await settle();
    bridge.answers["license:activate"] = () => {
      throw new Error("refused");
    };
    fireEvent.change(keyField(), { target: { value: "7K2QFM9XTA4BW8RZP3NC" } });
    fireEvent.click(screen.getByRole("button", { name: "Etkinleştir" }));
    await settle();
    expect(keyField().value).toBe("7K2QF-M9XTA-4BW8R-ZP3NC");
  });

  it("takes other labels", async () => {
    installBridge(stateOf({ status: "activation-required" }));
    render(
      <LicenseGate
        programName="Oto Servis"
        labels={{ activate: "Aç" }}
        client={createLicenseClient()}
      >
        x
      </LicenseGate>
    );
    await settle();
    expect(screen.getByRole("button", { name: "Aç" })).toBeTruthy();
  });
});

describe("LicenseBanner", () => {
  it("draws nothing while the license writes freely", async () => {
    for (const status of ["active", "activation-required"] as const) {
      installBridge(stateOf({ status }));
      const { container, unmount } = render(
        <LicenseBanner client={createLicenseClient()} />
      );
      await settle();
      expect(container.textContent).toBe("");
      unmount();
    }
  });

  it("warns in the last 14 days", async () => {
    const expiresAt = istanbul(2026, 11, 31, 23, 59, 59);
    installBridge(stateOf({ status: "expiring", expiresAt, daysLeft: 3 }));
    const { container } = render(
      <LicenseBanner client={createLicenseClient()} />
    );
    await settle();
    expect(container.textContent).toBe(
      "Lisansın süresi 3 gün sonra, 31.12.2026 tarihinde doluyor. Uzatmak için Han Dijit ile görüşün."
    );
    await scan(container);
  });

  it.each(["expired", "revoked", "released"] as const)(
    "says the program is read-only when %s",
    async (status) => {
      installBridge(
        stateOf({ status, daysLeft: status === "expired" ? 0 : null })
      );
      render(<LicenseBanner client={createLicenseClient()} />);
      await settle();
      expect(screen.getByRole("alert").textContent).toBe(
        DEFAULT_LABELS.readOnly[status]
      );
    }
  );
});

describe("LicenseSettings", () => {
  it("shows the license on its card", async () => {
    const expiresAt = istanbul(2027, 0, 31, 23, 59, 59);
    const lastCheckedAt = istanbul(2026, 11, 13, 9, 30);
    installBridge(stateOf({ expiresAt, daysLeft: 49, lastCheckedAt }));
    const { container } = render(
      <LicenseSettings client={createLicenseClient()} />
    );
    await settle();
    const text = container.textContent as string;
    expect(screen.getByRole("heading", { name: "Lisans" })).toBeTruthy();
    for (const part of [
      "Yılmaz Oto",
      "HD-•••••-•••••-•••••-•P3NC",
      "Etkin",
      "31.01.2027",
      "13.12.2026 09:30",
    ]) {
      expect(text).toContain(part);
    }
    expect(screen.queryByLabelText(DEFAULT_LABELS.keyLabel)).toBeNull();
    expect(container.querySelector(".hd-license-settings--card")).toBeTruthy();
    await scan(container);
  });

  it("says a lifetime license, a missing check and a local copy", async () => {
    installBridge(
      stateOf({ lastCheckedAt: null, isLocal: true, keyLast4: null })
    );
    const { container } = render(
      <LicenseSettings client={createLicenseClient()} isEmbedded />
    );
    await settle();
    const text = container.textContent as string;
    expect(text).toContain("Süresiz");
    expect(text).toContain("Henüz denetlenmedi");
    expect(text).toContain("Yerel kopya");
    expect(screen.queryByRole("heading")).toBeNull();
    expect(container.querySelector(".hd-license-settings--card")).toBeNull();
  });

  it("checks now and says what came of it", async () => {
    const bridge = installBridge(stateOf({ lastCheckedAt: 1 }));
    render(<LicenseSettings client={createLicenseClient()} />);
    await settle();
    const button = screen.getByRole("button", { name: "Şimdi denetle" });
    bridge.answers["license:check"] = () => stateOf({ lastCheckedAt: 2 });
    fireEvent.click(button);
    await settle();
    expect(screen.getByRole("status").textContent).toBe("Lisans denetlendi.");
    bridge.answers["license:check"] = () => stateOf({ lastCheckedAt: 2 });
    fireEvent.click(button);
    await settle();
    expect(screen.getByRole("alert").textContent).toBe(
      DEFAULT_LABELS.checkFailed
    );
    bridge.answers["license:check"] = () => null;
    fireEvent.click(button);
    await settle();
    expect(screen.getByRole("alert").textContent).toBe(
      DEFAULT_LABELS.checkFailed
    );
    bridge.answers["license:check"] = () => {
      throw new Error("no bridge");
    };
    fireEvent.click(button);
    await settle();
    expect(screen.getByRole("alert").textContent).toBe(
      DEFAULT_LABELS.checkFailed
    );
  });

  it.each(["expired", "revoked", "released"] as const)(
    "takes a new key when %s",
    async (status) => {
      const bridge = installBridge(stateOf({ status }));
      const { container } = render(
        <LicenseSettings client={createLicenseClient()} />
      );
      await settle();
      expect(container.textContent).toContain(
        DEFAULT_LABELS.statusName[status]
      );
      expect(screen.getByText(DEFAULT_LABELS.newKeyNote)).toBeTruthy();
      expect(document.activeElement).not.toBe(keyField());
      fireEvent.change(keyField(), {
        target: { value: "7K2QFM9XTA4BW8RZP3NC" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Etkinleştir" }));
      await settle();
      expect(bridge.calls).toContainEqual([
        "license:activate",
        { key: "HD-7K2QF-M9XTA-4BW8R-ZP3NC" },
      ]);
      await scan(container);
    }
  );

  it("shows the status and the key field before an activation", async () => {
    installBridge(stateOf({ status: "activation-required", holder: null }));
    const { container } = render(
      <LicenseSettings client={createLicenseClient()} />
    );
    await settle();
    expect(container.textContent).toContain("Etkinleştirilmedi");
    expect(screen.queryByRole("button", { name: "Şimdi denetle" })).toBeNull();
    expect(keyField()).toBeTruthy();
  });

  it("draws nothing until main answers", () => {
    installBridge(null);
    const { container } = render(
      <LicenseSettings client={createLicenseClient()} labels={{}} />
    );
    expect(container.textContent).toBe("");
  });
});
