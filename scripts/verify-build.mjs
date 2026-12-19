// Checks the built entries against section 21: each imports only what its process can load (the
// pure entry nothing, main Node, Electron, Zod and the platform packages, the react entry React, ui,
// the renderer bridge and the pure entry), ES modules and CommonJS export the same names, the
// stylesheet uses only @handijitcom/ui's design tokens and no colour of its own, and every path
// package.json promises exists.
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const ALLOWED_IMPORTS = {
  // The pure entry loads in every process, a sandboxed preload included: it imports nothing.
  index: [],
  main: [
    /^node:(crypto|child_process|os|path)$/,
    /^electron$/,
    /^zod$/,
    /^@handijitcom\/api-client(\/errors|\/version)?$/,
    /^@handijitcom\/electron(\/main)?$/,
    /^@handijitcom\/license$/,
  ],
  react: [
    /^react$/,
    /^react\/jsx-runtime$/,
    /^@handijitcom\/ui$/,
    /^@handijitcom\/electron\/renderer$/,
    /^@handijitcom\/license$/,
  ],
};

const failures = [];
const fail = (message) => failures.push(message);

const IMPORT_PATTERN = /^import\s[\s\S]*?from\s+["']([^"']+)["'];?$/gm;
const REQUIRE_PATTERN = /require\(["']([^"']+)["']\)/g;

for (const [entry, allowed] of Object.entries(ALLOWED_IMPORTS)) {
  const esm = readFileSync(`build/${entry}.mjs`, "utf8");
  const cjs = readFileSync(`build/${entry}.cjs`, "utf8");
  const specifiers = [
    ...[...esm.matchAll(IMPORT_PATTERN)].map((match) => match[1]),
    ...[...cjs.matchAll(REQUIRE_PATTERN)].map((match) => match[1]),
  ];
  for (const specifier of new Set(specifiers)) {
    if (!allowed.some((pattern) => pattern.test(specifier))) {
      fail(
        `build/${entry}: imports "${specifier}", which its consumers may not have`
      );
    }
  }
}

// Same names from both formats. The pure and react entries load in plain Node (they import each
// other by the package's own name, which resolves to this build through "exports"); main needs
// Electron's runtime, so its two declaration files are compared instead.
const require = createRequire(import.meta.url);
for (const entry of ["index", "react"]) {
  const esmNames = Object.keys(
    await import(pathToFileURL(`build/${entry}.mjs`).href)
  ).sort();
  const cjsNames = Object.keys(require(`../build/${entry}.cjs`)).sort();
  if (JSON.stringify(esmNames) !== JSON.stringify(cjsNames)) {
    fail(
      `build/${entry}: ES module exports [${esmNames}] but CommonJS exports [${cjsNames}]`
    );
  }
}
const exportsOf = (file) =>
  [...readFileSync(file, "utf8").matchAll(/^export (?:type )?\{([^}]*)\}/gm)]
    .flatMap((match) => match[1].split(","))
    .map((name) => name.trim())
    .filter(Boolean)
    .sort()
    .join(",");
if (exportsOf("build/main.d.mts") !== exportsOf("build/main.d.ts")) {
  fail("build/main: the ESM and CommonJS declarations differ");
}

// The corporate identity (ORTAK §15): every colour, space and type size is a token of
// @handijitcom/ui/design. A --hd-* token the design does not have is a typo or a token ui 3
// removed (success, warning, band, slate); a raw colour is a palette of the kit's own.
const tokens = new Set(
  readFileSync(require.resolve("@handijitcom/ui/tokens.css"), "utf8").match(
    /--hd-[a-z0-9-]+(?=\s*:)/g
  )
);
for (const sheet of ["build/styles.css"]) {
  const css = readFileSync(sheet, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  for (const token of new Set(css.match(/--hd-[a-z0-9-]+/g) ?? []))
    if (!tokens.has(token))
      fail(`${sheet}: ${token} is not a token of @handijitcom/ui/design`);
  const colours = css.match(/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|lab)\(/gi);
  if (colours !== null)
    fail(`${sheet}: a colour of its own (${[...new Set(colours)].join(", ")})`);
}

const manifest = JSON.parse(readFileSync("package.json", "utf8"));
const promised = new Set([manifest.main, manifest.module, manifest.types]);
const collect = (target) => {
  if (typeof target === "string") promised.add(target);
  else if (target !== null && typeof target === "object") {
    Object.values(target).forEach(collect);
  }
};
collect(manifest.exports);
collect(manifest.typesVersions);
for (const path of promised) {
  if (!existsSync(path))
    fail(`package.json promises ${path}, which the build lacks`);
}

if (failures.length > 0) {
  for (const message of failures) console.error(`verify-build: ${message}`);
  process.exit(1);
}
console.log(
  `verify-build: ${Object.keys(ALLOWED_IMPORTS).length} entries, 1 stylesheet on ${tokens.size} design tokens, ${promised.size} promised paths OK`
);
