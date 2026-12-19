import { LICENSE_TEXTS } from "@handijitcom/license";
import type {
  LicenseErrorCode,
  LicenseStatus,
  ReadOnlyStatus,
} from "@handijitcom/license";

/** Every text the components show; each can be replaced through a component's `labels`. */
type LicenseLabels = {
  /** Under the program's name on the activation screen. */
  readonly gateIntro: string;
  readonly gateNote: string;
  readonly keyLabel: string;
  readonly keyPlaceholder: string;
  readonly activate: string;
  /** Why an activation failed. */
  readonly errors: Readonly<Record<LicenseErrorCode, string>>;
  /** The warning strip of the last 14 days, with the formatted last day. */
  readonly expiring: (daysLeft: number, date: string) => string;
  /** The read-only strip, per status. */
  readonly readOnly: Readonly<Record<ReadOnlyStatus, string>>;
  readonly settingsTitle: string;
  readonly holder: string;
  readonly key: string;
  readonly status: string;
  readonly expiresOn: string;
  readonly lastChecked: string;
  readonly statusName: Readonly<Record<LicenseStatus, string>>;
  readonly noExpiry: string;
  readonly neverChecked: string;
  readonly checkNow: string;
  readonly checked: string;
  readonly checkFailed: string;
  /** A read-only license: a new key from Han Dijit is entered here. */
  readonly newKeyTitle: string;
  readonly newKeyNote: string;
  readonly localBadge: string;
  readonly localNote: string;
};

/** The Turkish defaults. */
const DEFAULT_LABELS: LicenseLabels = {
  gateIntro:
    "Programı bu bilgisayarda kullanmak için Han Dijit'in verdiği lisans anahtarını girin.",
  gateNote:
    "İlk etkinleştirme için internet gerekir; sonra program internetsiz de çalışır.",
  keyLabel: "Lisans anahtarı",
  keyPlaceholder: "XXXXX-XXXXX-XXXXX-XXXXX",
  activate: "Etkinleştir",
  errors: LICENSE_TEXTS.errors,
  expiring: LICENSE_TEXTS.expiring,
  readOnly: LICENSE_TEXTS.readOnly,
  settingsTitle: "Lisans",
  holder: "Lisans sahibi",
  key: "Anahtar",
  status: "Durum",
  expiresOn: "Bitiş",
  lastChecked: "Son denetim",
  statusName: {
    "activation-required": "Etkinleştirilmedi",
    active: "Etkin",
    expiring: "Süresi yaklaşıyor",
    expired: "Süresi doldu",
    revoked: "İptal edildi",
    released: "Bu bilgisayardan kaldırıldı",
  },
  noExpiry: "Süresiz",
  neverChecked: "Henüz denetlenmedi",
  checkNow: "Şimdi denetle",
  checked: "Lisans denetlendi.",
  checkFailed:
    "Lisans sunucusuna ulaşılamadı. Program çalışmaya devam eder; bağlantı gelince lisans kendiliğinden denetlenir.",
  newKeyTitle: "Yeni anahtar",
  newKeyNote: "Han Dijit size yeni bir anahtar verdiyse buraya girin.",
  localBadge: "Yerel kopya",
  localNote:
    "Bu, deneme için derlenmiş yerel bir kopyadır: lisans bu bilgisayarda üretildi ve Han Dijit ile denetlenmez.",
};

/** The defaults with a component's replacements. */
const labelsWith = (
  labels: Partial<LicenseLabels> | undefined
): LicenseLabels =>
  labels === undefined ? DEFAULT_LABELS : { ...DEFAULT_LABELS, ...labels };

export type { LicenseLabels };
export { DEFAULT_LABELS, labelsWith };
