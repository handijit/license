import type { LicenseErrorCode } from "../types";

/** The statuses that keep the records but refuse new ones. */
type ReadOnlyStatus = "expired" | "revoked" | "released";

/** Every sentence the license says; main, the shell and the screens share them. */
type LicenseTexts = {
  /** Why an activation failed (handijit-api's own Turkish messages for its codes). */
  readonly errors: Readonly<Record<LicenseErrorCode, string>>;
  /** The warning strip of the last 14 days, with the formatted last day. */
  readonly expiring: (daysLeft: number, date: string) => string;
  /** The read-only strip, per status. */
  readonly readOnly: Readonly<Record<ReadOnlyStatus, string>>;
  /** The tooltip of a greyed write button. */
  readonly readOnlyTooltip: string;
  /** The message of a write main refuses (`LicenseError` `READ_ONLY`). */
  readonly refusal: string;
};

/** The Turkish defaults. */
const LICENSE_TEXTS: LicenseTexts = {
  errors: {
    LICENSE_KEY_MALFORMED: "Anahtar 20 karakterden oluşur.",
    LICENSE_NOT_FOUND: "Bu anahtar bulunamadı. Doğru yazıldığını kontrol edin.",
    LICENSE_DEVICE_MISMATCH: "Bu anahtar başka bir bilgisayarda kullanılıyor.",
    LICENSE_REVOKED: "Bu anahtar iptal edilmiş.",
    LICENSE_EXPIRED: "Bu anahtarın süresi dolmuş.",
    TOO_MANY_REQUESTS:
      "Kısa sürede çok deneme yapıldı. Birkaç dakika sonra yeniden deneyin.",
    OFFLINE:
      "İnternet bağlantısı yok. İlk etkinleştirme için internet gerekir.",
    SERVICE_UNAVAILABLE:
      "Lisans sunucusuna ulaşılamadı. Biraz sonra yeniden deneyin.",
    LICENSE_TOKEN_INVALID:
      "Lisans doğrulanamadı. Programı güncelleyip yeniden deneyin.",
    UNSUPPORTED_PLATFORM:
      "Bu işletim sisteminde lisans etkinleştirilemez. Program Windows ve macOS'ta çalışır.",
  },
  expiring: (daysLeft, date) =>
    daysLeft <= 0
      ? "Lisansın süresi bugün doluyor. Uzatmak için Han Dijit ile görüşün."
      : `Lisansın süresi ${daysLeft} gün sonra, ${date} tarihinde doluyor. Uzatmak için Han Dijit ile görüşün.`,
  readOnly: {
    expired:
      "Lisansın süresi doldu. Kayıtlarınız duruyor ama yeni kayıt yapılamaz; uzatmak için Han Dijit ile görüşün.",
    revoked:
      "Lisans iptal edildi. Kayıtlarınız duruyor ama yeni kayıt yapılamaz; Han Dijit ile görüşün.",
    released:
      "Lisans bu bilgisayardan kaldırıldı. Kayıtlarınız duruyor ama yeni kayıt yapılamaz; Han Dijit ile görüşün.",
  },
  readOnlyTooltip:
    "Program şu an yalnız okunur; nedeni üstteki şeritte yazıyor.",
  refusal:
    "Geçerli bir lisans olmadan yeni kayıt yapılamaz. Kayıtlarınız duruyor.",
};

export type { LicenseTexts, ReadOnlyStatus };
export { LICENSE_TEXTS };
