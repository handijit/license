import type {
  FieldIssue,
  JsonValue,
  LicenseFailure,
  LicenseRefusalCode,
} from "../types";

type LicenseErrorOptions = {
  readonly fields?: readonly FieldIssue[];
  /** Facts of the refusal; `reason` names it (the license's status). */
  readonly details?: Readonly<Record<string, JsonValue>>;
};

/**
 * A write refused for want of a license (`license.require()`). Its shape is `@handijitcom/data`'s
 * `ServiceError` (`code`, `fields`, `details`, `toJSON`), so engine-kit's `refusalOf` and every
 * bridge carry it as one. The message is a sentence for the user.
 */
class LicenseError extends Error {
  readonly code: LicenseRefusalCode;
  readonly fields: readonly FieldIssue[];
  readonly details: Readonly<Record<string, JsonValue>>;

  constructor(
    code: LicenseRefusalCode,
    message: string,
    options: LicenseErrorOptions = {}
  ) {
    super(message);
    this.name = "LicenseError";
    this.code = code;
    this.fields = options.fields ?? [];
    this.details = options.details ?? {};
  }

  /** The refusal as plain data (`JSON.stringify` calls it too). */
  toJSON(): LicenseFailure {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
      fields: this.fields.map(({ field, message }) => ({ field, message })),
      details: this.details,
    };
  }
}

/** Whether a value is a `LicenseError` (also one rebuilt on the other side of a bridge). */
const isLicenseError = (value: unknown): value is LicenseError =>
  value instanceof LicenseError ||
  (value instanceof Error &&
    value.name === "LicenseError" &&
    typeof (value as { code?: unknown }).code === "string" &&
    Array.isArray((value as { fields?: unknown }).fields));

export type { LicenseErrorOptions };
export { isLicenseError };
export default LicenseError;
