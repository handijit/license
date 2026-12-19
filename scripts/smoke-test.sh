#!/bin/sh
# The gate measures the source; this measures the tarball a consumer installs. It packs the built
# package, installs the tarball into an empty project with its peers, and loads the pure and react
# entries by their published names as ES modules and as CommonJS. The main entry needs Electron's
# runtime; its files and declarations are checked here, its behaviour by the unit tests. Run it
# after `npm run build`. Network access is needed for the peers.
set -e

ROOT="$(pwd)"
TARBALL="$ROOT/$(npm pack --silent | tail -n 1)"

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"; rm -f "$TARBALL"' EXIT
cd "$WORK"
npm init -y >/dev/null
npm install --ignore-scripts --no-audit --no-fund --loglevel=error \
  "$TARBALL" @handijitcom/api-client@^1.2.0 @handijitcom/electron@^2.0.0 \
  @handijitcom/ui@^4.11.0 react@^19.0.0 react-dom@^19.0.0 zod@^4.0.0

PKG=node_modules/@handijitcom/license/build
for file in styles.css main.mjs main.cjs main.d.ts main.d.mts; do test -f "$PKG/$file"; done

cat > esm.mjs <<'JS'
import { normalizeLicenseKey, withLicenseChannels } from "@handijitcom/license";
import { createLicenseClient, LicenseGate } from "@handijitcom/license/react";

if (normalizeLicenseKey("hd-7k2qf-m9xta-4bw8r-zp3nc") !== "7K2QFM9XTA4BW8RZP3NC") {
  throw new Error("ESM: the pure entry is broken");
}
if (!("license:state-changed" in withLicenseChannels({ invoke: {}, events: {} }).events)) {
  throw new Error("ESM: the channel list is broken");
}
if (typeof LicenseGate !== "function" || createLicenseClient().getState() !== null) {
  throw new Error("ESM: the react entry is broken");
}
console.log("@handijitcom/license, /react: ESM OK");
JS

cat > cjs.cjs <<'JS'
const { formatLicenseKey, LicenseError, readOnlyNoticeOf } = require("@handijitcom/license");
const { DEFAULT_LABELS, LicenseSettings } = require("@handijitcom/license/react");

if (formatLicenseKey("7K2QFM9XTA4BW8RZP3NC") !== "HD-7K2QF-M9XTA-4BW8R-ZP3NC") {
  throw new Error("CJS: the pure entry is broken");
}
if (!readOnlyNoticeOf({ status: "revoked" })?.message.startsWith("Lisans iptal edildi")) {
  throw new Error("CJS: the read-only notice is broken");
}
if (new LicenseError("READ_ONLY", "x").toJSON().code !== "READ_ONLY") {
  throw new Error("CJS: the error is broken");
}
if (DEFAULT_LABELS.activate !== "Etkinleştir" || typeof LicenseSettings !== "function") {
  throw new Error("CJS: the react entry is broken");
}
console.log("@handijitcom/license, /react: CJS OK");
JS

node esm.mjs
node cjs.cjs
