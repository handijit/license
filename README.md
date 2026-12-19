# @handijitcom/license

[![npm version](https://img.shields.io/npm/v/@handijitcom/license.svg)](https://www.npmjs.com/package/@handijitcom/license)
[![license](https://img.shields.io/npm/l/@handijitcom/license.svg)](./LICENSE)

The license key of Han Dijit desktop programs on Electron (decision D43). Han Dijit generates a
key for one account and one program; the key is entered once on the computer it binds to, and the
program works offline from then on. Main decides what the program may do from a token handijit-api
signs; the page shows it.

- **Activation** with `HD-XXXXX-XXXXX-XXXXX-XXXXX` (20 Crockford base32 symbols), online, once.
  The key is normalised exactly as handijit-api does (`normalizeLicenseKey`); a malformed key is
  refused before any request. The key itself is never stored.
- **Token verification** in main: compact JWS, Ed25519 (`EdDSA`) over `header.payload`, the key
  chosen by `kid` from keys built into the program (never from the header or the network), then
  `iss`, `product` and `device`. Tokens carry no `exp`; a token older than the held one (`iat`) is
  ignored, so an old answer can never undo a revocation.
- **Background check** when online: at the start, every 6 hours, and when a window comes to the
  front after 10 minutes. Offline, or refused, nothing changes.
- **Clock-rollback guard** (kept in `safeStorage`): the latest moment seen never goes back, and the
  license's end is judged against it. Turning the clock back does not reopen an expired license.
- **Read-only mode**: `revoked`, `released` and `expired` keep the records visible (and backups
  working) and refuse writes: `isWritable()` / `require()` in main; `readOnlyNoticeOf` gives
  app-kit's greyed buttons their tooltip.
- **React** on `@handijitcom/ui`: the full-window activation screen, the warning strip and the
  settings section. Nothing about sign-in, plans, purchases, trials or add-ons.

## Entries

| Entry                        | Runs in       | Peers                                                                 | What                                                                                |
| ---------------------------- | ------------- | --------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `@handijitcom/license`       | any, preload  | —                                                                     | types, key normalisation, `LICENSE_CHANNELS`, `withLicenseChannels`, `LicenseError` |
| `@handijitcom/license/main`  | Electron main | `electron`, `zod`, `@handijitcom/electron`, `@handijitcom/api-client` | `createLicense`, `createLocalLicense`, `verifyLicense`, IPC                         |
| `@handijitcom/license/react` | page          | `react`, `@handijitcom/ui`, `@handijitcom/electron`                   | client, `useLicense`, components (+ `@handijitcom/license/styles.css`)              |

Peer ranges: `electron >=43.0.0 <46.0.0`, `zod ^4`, `@handijitcom/electron ^2`,
`@handijitcom/api-client ^1.2`, `@handijitcom/ui ^4.11`, `react ^19`.

```sh
npm install @handijitcom/license @handijitcom/electron @handijitcom/api-client zod
npm install react react-dom @handijitcom/ui   # for /react
npm install --save-dev electron
```

## Quick start

```ts
// main
import { createLicense, registerLicenseIpc } from "@handijitcom/license/main";

const license = createLicense({ product: "oto-servis" });
await license.start(); // reads <userData>/license.json, checks in the background
registerLicenseIpc({ license, policy }); // policy: the program's UrlPolicy

// Every write handler refuses while the license does not write:
license.require(); // throws LicenseError "READ_ONLY"
```

```ts
// preload
import { withLicenseChannels } from "@handijitcom/license";
import { exposeBridge } from "@handijitcom/electron/preload";

exposeBridge(withLicenseChannels(APP_CHANNELS));
```

```tsx
// page (import "@handijitcom/license/styles.css" after ui's)
import {
  LicenseBanner,
  LicenseGate,
  LicenseSettings,
} from "@handijitcom/license/react";

<LicenseGate programName="Oto Servis" logo={<ProgramLogo glyph={glyph} />}>
  <LicenseBanner />
  <Program />
</LicenseGate>;

// Ayarlar > Lisans
<LicenseSettings isEmbedded />;
```

## API

### `createLicense(options): License` (`/main`)

| Option            | Type                    | Default                        | What                                                  |
| ----------------- | ----------------------- | ------------------------------ | ----------------------------------------------------- |
| `product`         | `string`                | —                              | the program's slug (`oto-servis`)                     |
| `appVersion`      | `string`                | `app.getVersion()`             | sent with each request                                |
| `keys`            | `readonly LicenseKey[]` | `PRODUCTION_LICENSE_KEYS`      | the trusted public keys                               |
| `apiBaseUrl`      | `string`                | `https://api.handijit.com/api` | https only (plain http only to 127.0.0.1 / localhost) |
| `fetch`           | `FetchLike`             | `net.fetch`                    |                                                       |
| `store`           | `LicenseStore`          | `<userData>/license.json`      |                                                       |
| `secretStore`     | `GuardStore`            | `createSecretStore()`          | where the clock guard lives                           |
| `logger`          | `LicenseLogger`         | silent                         | never receives a key, a token or the device id        |
| `deviceId`        | `string`                | derived from the machine id    | 32–128 characters of `A-Z a-z 0-9 _ -`                |
| `deviceName`      | `string`                | the host name                  | what the panel shows                                  |
| `checkIntervalMs` | `number`                | 6 hours                        | 1 minute – 7 days                                     |

| Member          | What                                                                                   |
| --------------- | -------------------------------------------------------------------------------------- |
| `getState()`    | the current `LicenseState`                                                             |
| `onChange(l)`   | listens to state changes; returns the unsubscribe                                      |
| `start()`       | reads the record, holds the stored token, checks in the background; once               |
| `activate(key)` | activates a key on this computer; failures are `state.activation.error`; never rejects |
| `check()`       | asks for a fresh token; never rejects; offline nothing changes                         |
| `isWritable()`  | `true` while the status is `active` or `expiring`                                      |
| `require()`     | throws `LicenseError` `READ_ONLY` unless writable                                      |
| `dispose()`     | stops the timers and the focus listener                                                |

### `LicenseState`

| Field           | What                                                                                           |
| --------------- | ---------------------------------------------------------------------------------------------- |
| `status`        | `activation-required`, `active`, `expiring` (≤ 14 days left), `expired`, `revoked`, `released` |
| `holder`        | the account the license belongs to                                                             |
| `keyLast4`      | the key's last four symbols                                                                    |
| `expiresAt`     | the end of the last day (epoch ms); `null` for life                                            |
| `daysLeft`      | whole days to the end; 0 on the last day                                                       |
| `lastCheckedAt` | when handijit-api last answered with a token                                                   |
| `isLocal`       | a local build's license                                                                        |
| `activation`    | `{ pending, error }`; `error` is one of `LICENSE_ERROR_CODES`                                  |

Activation errors and their texts (`LICENSE_TEXTS.errors`): `LICENSE_KEY_MALFORMED`,
`LICENSE_NOT_FOUND`, `LICENSE_DEVICE_MISMATCH`, `LICENSE_REVOKED`, `LICENSE_EXPIRED`,
`TOO_MANY_REQUESTS` (handijit-api's codes), `OFFLINE` ("İnternet bağlantısı yok. İlk
etkinleştirme için internet gerekir."), `SERVICE_UNAVAILABLE`, `LICENSE_TOKEN_INVALID`,
`UNSUPPORTED_PLATFORM`.

### `createLocalLicense(options): License` (`/main`)

For the `test` build target only. The whole license runs against a stand-in of handijit-api on
this computer that signs with a key made at start-up and never written anywhere; the record lives
in memory. Options: `product`, `appVersion`, `isActivated` (default `true`; `false` starts at the
activation screen, where any well-formed key activates), `holder`, `status`
(`active` / `revoked` / `released`), `expiresAt` (epoch ms or `null`), `logger`, `now`. A
production build never trusts its tokens: they are signed by a key outside
`PRODUCTION_LICENSE_KEYS`.

### Keys and tokens

- `normalizeLicenseKey(input): string | null` — upper case; white space, `-` and one leading `HD`
  dropped; `O`→`0`, `I`/`L`→`1`; exactly 20 Crockford symbols, else `null`.
- `formatLicenseKey(normalized): string` — `HD-XXXXX-XXXXX-XXXXX-XXXXX`.
- `verifyLicense(token, { keys, product, deviceHash })` — `{ ok: true, license }` or
  `{ ok: false, reason, detail }`; `hashDeviceId(deviceId)`; `licenseKeysFromJwks(jwks)`.

### IPC

`licenseContract` (`license:get-state`, `license:check`, `license:activate`, event
`license:state-changed`), `registerLicenseIpc({ license, policy, onError? })`,
`createLicenseHandlers(license)`, `LICENSE_CHANNELS`, `withLicenseChannels(channels)`. The first
`license:get-state` waits for `start()`. The token and the device id never cross to the page.

### React (`/react`)

- `<LicenseGate programName logo? labels? client?>` — the full-window activation screen while
  the computer holds no license: the logo and the name, the key field (`HD-` before the input,
  groups of five, pasted keys with or without dashes), "Etkinleştir" with a waiting state, the
  key's error under the field and any other (no connection) above the button.
- `<LicenseBanner labels? client?>` — the warning strip in the last 14 days, the read-only line
  while expired, revoked or released.
- `<LicenseSettings labels? client? isEmbedded?>` — Lisans sahibi, Anahtar (`HD-•••••-…-XXXX`),
  Durum, Bitiş ("Süresiz"), Son denetim and "Şimdi denetle"; a read-only license also offers the
  key field for a new key.
- `useLicense(client?)`, `createLicenseClient()`, `licenseClient`, `DEFAULT_LABELS`.

## Development

```sh
npm install
npm run verify   # lint, architecture, typecheck, tests (100 % coverage), build, size, publint, attw, smoke
```

## Releasing

Update `CHANGELOG.md`, bump the version, push to `master`: `publish.yml` verifies, publishes to npm
with provenance, tags `v<version>` and creates the GitHub Release.

## License

MIT
