import { fileURLToPath } from "node:url";

import { library } from "@handijitcom/config/vitest";
import { mergeConfig } from "vitest/config";

const lib = fileURLToPath(new URL("./lib/", import.meta.url));
// Electron's main API is a stand-in in every test: no binary, no real process.
const electronStub = fileURLToPath(
  new URL("./__tests__/support/electron-stub.ts", import.meta.url)
);

// Testing Library's cleanup and act environment; browser projects only.
const DOM_SETUP = "./vitest.setup.dom.ts";

// Node and jsdom projects, 100 % coverage. The logic-free entry barrels and the type-only files
// are measured by the surface tests.
const preset = library({
  barrels: ["lib/index.ts", "lib/react.ts", "lib/main.ts", "lib/types/**"],
});

const projects = preset.test?.projects?.map((project) =>
  typeof project === "object" &&
  "test" in project &&
  project.test?.name === "jsdom"
    ? mergeConfig(project, { test: { setupFiles: [DOM_SETUP] } })
    : project
);

// @handijitcom/electron is inlined so that its `import "electron"` meets the stand-in too.
export default mergeConfig(
  { ...preset, test: { ...preset.test, projects } },
  {
    resolve: {
      // The published names of this package's entries point at their barrels, as in
      // tsconfig.json: the entries import each other by those names, as consumers do.
      alias: [
        { find: /^electron$/, replacement: electronStub },
        {
          find: /^@handijitcom\/license$/,
          replacement: `${lib}index.ts`,
        },
        {
          find: /^@handijitcom\/license\/(react|main)$/,
          replacement: `${lib}$1.ts`,
        },
      ],
    },
    test: { server: { deps: { inline: [/@handijitcom\/electron/] } } },
  }
);
