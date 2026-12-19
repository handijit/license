import { copyFileSync, mkdirSync } from "node:fs";

import typescript from "@rollup/plugin-typescript";
import { dts } from "rollup-plugin-dts";

// One build per entry and no chunks shared between them (section 21). The main and react entries
// import the pure one by the package's own name, so a program holds one copy of it.
const ENTRIES = [
  { name: "index", input: "./lib/index.ts", isClient: false },
  { name: "main", input: "./lib/main.ts", isClient: false },
  // Components and hooks: client modules for React Server Components bundlers.
  { name: "react", input: "./lib/react.ts", isClient: true },
];

// The peers, node:* and the package's own entry names are never bundled.
const external = [
  /^react($|\/)/,
  /^react-dom($|\/)/,
  /^@handijitcom\//,
  /^electron$/,
  /^zod($|\/)/,
  /^node:/,
];

// TypeScript alone downlevels to the tsconfig target; no Babel anywhere.
const ts = () =>
  typescript({ tsconfig: "./tsconfig.json", noEmitOnError: true });

// The stylesheet ships as written; the consumer imports it after ui's.
const copyStylesheet = () => ({
  name: "copy-stylesheet",
  writeBundle() {
    mkdirSync("./build", { recursive: true });
    copyFileSync("./lib/react/styles.css", "./build/styles.css");
  },
});

export default ENTRIES.flatMap(({ name, input, isClient }, index) => {
  // Rollup drops module-level directives, so the boundary is written on the output files.
  const banner = isClient ? '"use client";' : undefined;
  return [
    {
      input,
      external,
      output: [
        { file: `./build/${name}.mjs`, format: "es", sourcemap: true, banner },
        {
          file: `./build/${name}.cjs`,
          format: "cjs",
          exports: "named",
          sourcemap: true,
          banner,
        },
      ],
      plugins: index === 0 ? [ts(), copyStylesheet()] : [ts()],
    },
    {
      // One bundled declaration per entry, written twice: TypeScript reads the format of a
      // declaration file from its extension, so the ESM entry needs a .d.mts next to the .d.ts.
      input,
      external,
      output: [
        { file: `./build/${name}.d.ts`, format: "es" },
        { file: `./build/${name}.d.mts`, format: "es" },
      ],
      plugins: [dts({ tsconfig: "./tsconfig.json" })],
    },
  ];
});
