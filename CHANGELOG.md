# Changelog

All notable changes to this package are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the package follows
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.1] - 2026-12-22

### Fixed

- No button of the package sends the form it stands in by itself: each says its type, and lint
  (`handijit/button-has-type`, `@handijitcom/config` 1.6) refuses one that does not.

## [1.0.0] - 2026-12-19

### Added

- The license-key model of Han Dijit desktop programs (D43), replacing `@handijitcom/subscription`.
- `createLicense` (`/main`): activation with a key bound to one computer
  (`POST /api/public/licenses/activate`), offline verification of the signed token at every start, a
  background check (`POST /api/public/licenses/check`) at the start, every 6 hours and when a
  window comes to the front after 10 minutes; a token older than the held one is ignored. The
  state is `activation-required`, `active`, `expiring` (the last 14 days), `expired`, `revoked` or
  `released`; `isWritable()` and `require()` (`LicenseError` `READ_ONLY`) decide the writes.
  Activation failures are `state.activation.error`; a check that fails changes nothing.
- Ed25519 token verification with key ids and the built-in `PRODUCTION_LICENSE_KEYS`; tokens carry
  no `exp`. The license's end is judged against a clock guard that never goes back (kept in
  `safeStorage`), so turning the clock back does not reopen an expired license.
- The record in `<userData>/license.json` (the token, the key's last four symbols, the last check);
  the key itself is never kept. The logger never receives a key, a token or the device id.
- `createLocalLicense` for the `test` build target: the whole license against a stand-in of
  handijit-api that signs with a throwaway key; it can start activated or at the activation
  screen, and show any status or end.
- `normalizeLicenseKey` and `formatLicenseKey`: the key rule shared with handijit-api.
- The IPC: `licenseContract`, `registerLicenseIpc`, `createLicenseHandlers`, `LICENSE_CHANNELS`
  and `withLicenseChannels`.
- `/react`: `LicenseGate` (the full-window activation screen with the `HD-` key field),
  `LicenseBanner` (the warning and read-only strip), `LicenseSettings` (Ayarlar > Lisans),
  `useLicense` and the client over the bridge; `readOnlyNoticeOf` for the shell's greyed buttons.

[Unreleased]: https://github.com/handijit/license/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/handijit/license/releases/tag/v1.0.0
