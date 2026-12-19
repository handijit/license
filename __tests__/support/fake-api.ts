import type { GuardStore, LicenseStore } from "@handijitcom/license/main";
import { vi } from "vitest";

import { claimsOf, signToken } from "./license-kit";
import type { Claims, TestKey } from "./license-kit";

/** What a fake endpoint answers: a JSON body with a status, or no answer at all. */
type Reply =
  | {
      readonly status: number;
      readonly body?: unknown;
      readonly headers?: Record<string, string>;
    }
  | "network";

type Call = { readonly path: string; readonly body: Record<string, unknown> };

const problem = (
  status: number,
  code: string,
  headers: Record<string, string> = {}
): Reply => ({
  status,
  body: { type: "about:blank", title: code, status, code },
  headers,
});

/**
 * handijit-api's two public license endpoints, signing real Ed25519 tokens. Each answer is the
 * test's to set (`activate`, `check`); by default both issue an active lifetime token now.
 */
const createFakeApi = (key: TestKey, now: () => number) => {
  const calls: Call[] = [];
  const token = (overrides: Claims = {}): string =>
    signToken(claimsOf({ iat: Math.floor(now() / 1000), ...overrides }), key);
  const issue = (overrides: Claims = {}): Reply => ({
    status: 200,
    body: { token: token(overrides) },
  });
  const api = {
    calls,
    token,
    issue,
    activate: vi.fn<(body: Record<string, unknown>) => Reply>(() => issue()),
    check: vi.fn<(body: Record<string, unknown>) => Reply>(() => issue()),
    /** Holds the check's answer while set: a check on its way. */
    gate: null as Promise<void> | null,
    fetch: vi.fn(async (url: string, init: RequestInit): Promise<Response> => {
      const path = new URL(url).pathname;
      const body = JSON.parse(init.body as string) as Record<string, unknown>;
      calls.push({ path, body });
      const isActivation = path.endsWith("/activate");
      if (!isActivation) await api.gate;
      const reply = isActivation ? api.activate(body) : api.check(body);
      if (reply === "network") throw new TypeError("fetch failed");
      return new Response(JSON.stringify(reply.body), {
        status: reply.status,
        headers: {
          "content-type":
            reply.status >= 400
              ? "application/problem+json"
              : "application/json",
          ...reply.headers,
        },
      });
    }),
  };
  return api;
};

type MemoryRecord = ReturnType<LicenseStore["get"]>;

const createMemoryStore = (initial: Partial<MemoryRecord> = {}) => {
  let record: MemoryRecord = {
    deviceId: null,
    token: null,
    keyLast4: null,
    lastCheckedAt: null,
    latestSeenAt: 0,
    ...initial,
  };
  const store = {
    get: () => record,
    set: vi.fn(async (patch: Partial<MemoryRecord>) => {
      if (store.isBroken) throw new Error("disk full");
      record = { ...record, ...patch };
      return record;
    }),
    isBroken: false,
  };
  return store satisfies LicenseStore;
};

const createMemorySecrets = (initial: Record<string, string> = {}) => {
  const values = new Map<string, string>(Object.entries(initial));
  const secrets = {
    values,
    isAvailable: true,
    get: vi.fn(async (name: string) => values.get(name) ?? null),
    set: vi.fn(async (name: string, value: string) => {
      if (!secrets.isAvailable) throw new Error("SECRET_STORE_UNAVAILABLE");
      values.set(name, value);
    }),
  };
  return secrets satisfies GuardStore;
};

export { createFakeApi, createMemorySecrets, createMemoryStore, problem };
