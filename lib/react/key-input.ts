const LOOK_ALIKES: Readonly<Record<string, string>> = {
  O: "0",
  I: "1",
  L: "1",
};
const KEY_LENGTH = 20;
const PREFIX = "HD";

/**
 * What the key field keeps of a typed or pasted text: the key's symbols, at most 20. Upper case,
 * `O` read as `0`, `I` and `L` as `1` (the key's own rule), every other character that is not
 * a key symbol dropped (dashes, spaces, `U`). A pasted key with its `HD` in front (22 symbols)
 * loses the `HD`: the field shows it before the input.
 */
const keySymbolsOf = (text: string): string => {
  const symbols = text
    .toUpperCase()
    .replace(/[OIL]/g, (letter) => LOOK_ALIKES[letter] as string)
    .replace(/[^0-9A-HJKMNP-TV-Z]/g, "");
  const withoutPrefix =
    symbols.length > KEY_LENGTH && symbols.startsWith(PREFIX)
      ? symbols.slice(PREFIX.length)
      : symbols;
  return withoutPrefix.slice(0, KEY_LENGTH);
};

/** The symbols as the field shows them: groups of five joined by dashes. */
const groupKeySymbols = (symbols: string): string =>
  (symbols.match(/.{1,5}/g) ?? []).join("-");

export { groupKeySymbols, keySymbolsOf, PREFIX };
