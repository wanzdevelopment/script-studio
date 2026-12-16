export const BRAND_CONFIG = {
  /**
   * Centralized product branding.
   * Change `productName` or `shortMark` here to rebrand the entire platform.
   */
  productName: "Script Studio",
  shortMark: "SS",
  version: "1.0.0",
  defaultLocale: "vi" as const,
  supportedLocales: ["vi", "en"] as const,
  maxAttachmentBytes: 10 * 1024 * 1024, // 10 MB
  allowedAttachmentMimeTypes: [
    "image/png",
    "image/jpeg",
    "image/webp",
    "image/gif",
    "application/pdf",
    "text/plain",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ] as const,
  sessionCookieName: "script_studio_session",
  localeCookieName: "script_studio_locale",
  themeCookieName: "script_studio_theme",
} as const;
