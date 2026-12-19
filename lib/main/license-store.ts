import { createSettingsStore } from "@handijitcom/electron/main";
import { z } from "zod";

/**
 * What is kept between starts, in plain JSON (the token is signed, so editing it only breaks
 * it). The key itself is never kept. The clock guard is in the secret store, unless that is
 * unavailable. Never shown to the renderer.
 */
type LicenseRecord = {
  /** The installation's device id, once made; it never changes afterwards. */
  readonly deviceId: string | null;
  /** The last token that verified; null before the activation. */
  readonly token: string | null;
  /** The activated key's last four symbols, for the settings page. */
  readonly keyLast4: string | null;
  /** When handijit-api last answered with a token, epoch milliseconds. */
  readonly lastCheckedAt: number | null;
  /**
   * The clock guard, epoch milliseconds: only when the secret store is unavailable. Otherwise it
   * lives in `safeStorage` as the secret `license.clock`.
   */
  readonly latestSeenAt: number;
};

/** Where the record lives: `@handijitcom/electron`'s settings store has this shape. */
type LicenseStore = {
  readonly get: () => Readonly<LicenseRecord>;
  readonly set: (patch: Partial<LicenseRecord>) => Promise<unknown>;
};

const moment = z.number().finite().nonnegative();

const licenseRecordSchema = z.object({
  deviceId: z.string().nullable().default(null),
  token: z.string().nullable().default(null),
  keyLast4: z.string().nullable().default(null),
  lastCheckedAt: moment.nullable().default(null),
  latestSeenAt: moment.default(0),
});

/** A record that lives in memory only: until the start, and when no file can be made. */
const createMemoryLicenseStore = (
  initial: Partial<LicenseRecord> = {}
): LicenseStore => {
  let record: LicenseRecord = licenseRecordSchema.parse(initial);
  return {
    get: () => record,
    set: async (patch) => {
      record = { ...record, ...patch };
      return record;
    },
  };
};

/** The record in `<userData>/license.json`, written atomically. */
const createLicenseStore = (): Promise<LicenseStore> =>
  createSettingsStore({
    schema: licenseRecordSchema,
    fileName: "license.json",
  });

export type { LicenseRecord, LicenseStore };
export { createMemoryLicenseStore, licenseRecordSchema };
export default createLicenseStore;
