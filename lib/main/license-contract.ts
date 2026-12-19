import { defineContract } from "@handijitcom/electron";
import { LICENSE_ERROR_CODES, LICENSE_STATUSES } from "@handijitcom/license";
import type { LicenseContract, LicenseState } from "@handijitcom/license";
import type { ZodType } from "zod";
import { z } from "zod";

const moment = z.number().nonnegative();

/** The state as it crosses IPC. Strict: an unknown field (a token, a key) is a bug in main. */
const licenseStateSchema: ZodType<LicenseState, LicenseState> = z.strictObject({
  status: z.enum(LICENSE_STATUSES),
  holder: z.string().nullable(),
  keyLast4: z.string().nullable(),
  expiresAt: moment.nullable(),
  daysLeft: z.number().int().nonnegative().nullable(),
  lastCheckedAt: moment.nullable(),
  isLocal: z.boolean(),
  activation: z.strictObject({
    pending: z.boolean(),
    error: z.enum(LICENSE_ERROR_CODES).nullable(),
  }),
});

/**
 * The IPC contract of the license for `@handijitcom/electron`. Main validates what the page sends
 * and every state it sends back. The key travels only towards main and never comes back; the
 * token and the device id never cross.
 */
const licenseContract: LicenseContract = defineContract({
  invoke: {
    "license:get-state": { output: licenseStateSchema },
    "license:check": { output: licenseStateSchema },
    "license:activate": {
      input: z.strictObject({ key: z.string().max(200) }),
      output: licenseStateSchema,
    },
  },
  events: {
    "license:state-changed": licenseStateSchema,
  },
});

export { licenseStateSchema };
export default licenseContract;
