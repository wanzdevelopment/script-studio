import { BRAND_CONFIG } from "@shared/config/brand";
import { en } from "./en";
import type { Dictionary, Locale } from "./types";
import { vi } from "./vi";

export type { Dictionary, Locale };

const dictionaries: Record<Locale, Dictionary> = {
  vi,
  en,
};

export function normalizeLocale(input?: string | null): Locale {
  if (input === "en") return "en";
  if (input === "vi") return "vi";
  return BRAND_CONFIG.defaultLocale;
}

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale] ?? dictionaries.vi;
}
