/** Crockford's base32: the 32 symbols a key is written in (no I, L, O, U). */
const KEY_PATTERN = /^[0-9A-HJKMNP-TV-Z]{20}$/;
const LOOK_ALIKES: Readonly<Record<string, string>> = {
  O: "0",
  I: "1",
  L: "1",
};

/**
 * A license key as typed or pasted, reduced to its 20 symbols; handijit-api applies the same
 * rule. Upper case; spaces (any white space) and dashes dropped, then a leading `HD` when 22
 * symbols remain (a key's own symbols may start with `HD`); `O` read as
 * `0`, `I` and `L` as `1`. Anything that is not then exactly 20 Crockford symbols is malformed:
 * `null`.
 */
const normalizeLicenseKey = (input: string): string | null => {
  if (typeof input !== "string") return null;
  let symbols = input.toUpperCase().replace(/[\s-]/g, "");
  // The key itself may start with "HD": the prefix is dropped only when it is one.
  if (symbols.length === 22 && symbols.startsWith("HD"))
    symbols = symbols.slice(2);
  symbols = symbols.replace(
    /[OIL]/g,
    (letter) => LOOK_ALIKES[letter] as string
  );
  return KEY_PATTERN.test(symbols) ? symbols : null;
};

/**
 * The 20 symbols of a normalised key as people read it: `HD-XXXXX-XXXXX-XXXXX-XXXXX`. Anything
 * else is a programming error, a `TypeError`.
 */
const formatLicenseKey = (normalized: string): string => {
  if (typeof normalized !== "string" || !KEY_PATTERN.test(normalized)) {
    throw new TypeError(
      "formatLicenseKey: expected the 20 symbols normalizeLicenseKey returns"
    );
  }
  return `HD-${(normalized.match(/.{5}/g) as RegExpMatchArray).join("-")}`;
};

export { formatLicenseKey, normalizeLicenseKey };
