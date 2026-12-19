import { library } from "@handijitcom/config/eslint";

// One layer per entry (section 21). The pure entry loads in main, in a preload and in a page, so
// it stays off Node, Electron, Zod, React and the DOM; the main entry runs in Electron's main
// process; the react entry runs in the renderer. An entry reaches another only by its published
// name, so a page holds one copy of the pure entry.
const otherEntries = (own) => ({
  group: [
    ...["shared", "react", "main", "types"]
      .filter((entry) => entry !== own)
      .flatMap((entry) => [
        `../${entry}/*`,
        `../../${entry}/*`,
        `../../../${entry}/*`,
      ]),
    "../index",
    "../../index",
    `@handijitcom/license/${own}`,
  ],
  message:
    "Import another entry by its published name: @handijitcom/license or @handijitcom/license/<entry>.",
});

export default [
  ...library({
    rootDir: import.meta.dirname,
    react: ["lib/react/**/*.{ts,tsx}"],
    layers: {
      index: {
        environment: "shared",
        files: ["lib/index.ts", "lib/shared/**/*.ts", "lib/types/**/*.ts"],
        zod: "types",
        restrict: [
          {
            group: ["@handijitcom/license", "@handijitcom/license/*"],
            message:
              "The pure entry stands alone; it depends on no other entry.",
          },
          {
            regex: "^react(-dom)?(/.*)?$",
            message: "The pure entry carries no React.",
          },
          {
            group: ["@handijitcom/ui", "@handijitcom/ui/*"],
            message: "The pure entry carries no components.",
          },
        ],
      },
      main: {
        environment: "main",
        restrict: [
          otherEntries("main"),
          {
            regex: "^react(-dom)?(/.*)?$",
            message: "The main entry carries no React.",
          },
          {
            group: ["@handijitcom/ui", "@handijitcom/ui/*"],
            message: "The main entry carries no components.",
          },
        ],
      },
      react: {
        environment: "renderer",
        restrict: [otherEntries("react")],
      },
    },
  }),
  {
    files: ["scripts/**/*.mjs"],
    rules: { "no-console": "off" },
  },
  {
    // Test harnesses capture what a hook returned from inside components; the React Compiler
    // rules guard library code, not that.
    files: ["__tests__/**"],
    rules: {
      "react-hooks/globals": "off",
      "react-hooks/immutability": "off",
      "react-hooks/refs": "off",
      "react-hooks/purity": "off",
    },
  },
];
