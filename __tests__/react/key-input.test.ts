import { normalizeLicenseKey } from "@handijitcom/license";
import { describe, expect, it } from "vitest";

import { groupKeySymbols, keySymbolsOf } from "../../lib/react/key-input";

const SYMBOLS = "7K2QFM9XTA4BW8RZP3NC";

describe("the key field's mask", () => {
  it.each([
    ["HD-7K2QF-M9XTA-4BW8R-ZP3NC", "pasted with HD and dashes"],
    ["hd 7k2qf m9xta 4bw8r zp3nc", "pasted in lower case with spaces"],
    ["7K2QFM9XTA4BW8RZP3NC", "pasted without dashes"],
    ["7K2QF-M9XTA-4BW8R-ZP3NC", "the field's own text"],
  ])("keeps the symbols of %j (%s)", (text) => {
    expect(keySymbolsOf(text)).toBe(SYMBOLS);
  });

  it("reads look-alikes as the key does and drops what a key has not", () => {
    expect(keySymbolsOf("oil-u_.")).toBe("011");
    expect(keySymbolsOf("ABCDE-FGHJK-MNPQR-STVWX-YZ123")).toBe(
      "ABCDEFGHJKMNPQRSTVWX"
    );
  });

  it("keeps a key whose own symbols begin with HD", () => {
    expect(keySymbolsOf("HD-HD2QF-M9XTA-4BW8R-ZP3NC")).toBe(
      "HD2QFM9XTA4BW8RZP3NC"
    );
    expect(keySymbolsOf("HD2QF")).toBe("HD2QF");
  });

  it("ends right when HD is typed before the 20 symbols", () => {
    let field = "";
    for (const letter of `HD${SYMBOLS}`) {
      field = groupKeySymbols(keySymbolsOf(`${field}${letter}`));
    }
    expect(field).toBe("7K2QF-M9XTA-4BW8R-ZP3NC");
  });

  it("groups the symbols by five, and sends what the server reads", () => {
    expect(groupKeySymbols("")).toBe("");
    expect(groupKeySymbols("7K2QFM")).toBe("7K2QF-M");
    expect(normalizeLicenseKey(`HD-${groupKeySymbols(SYMBOLS)}`)).toBe(SYMBOLS);
    expect(
      normalizeLicenseKey(`HD-${groupKeySymbols("HD2QFM9XTA4BW8RZP3NC")}`)
    ).toBe("HD2QFM9XTA4BW8RZP3NC");
  });
});
