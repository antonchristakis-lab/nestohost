export type Locale = 'el' | 'en' | 'sv' | 'de';

export const SUPPORTED_LOCALES: readonly Locale[] = ['el', 'en', 'sv', 'de'];

export const DEFAULT_LOCALE: Locale = 'el';

export const LOCALE_LABELS: Record<Locale, string> = {
  el: 'GR',
  en: 'EN',
  sv: 'SV',
  de: 'DE',
};

export const LOCALE_FLAGS: Record<Locale, string> = {
  el: '🇬🇷',
  en: '🇬🇧',
  sv: '🇸🇪',
  de: '🇩🇪',
};

export const LOCALE_NAMES: Record<Locale, string> = {
  el: '🇬🇷',
  en: '🇬🇧',
  sv: '🇸🇪',
  de: '🇩🇪',
};

export const INTL_LOCALE_MAP: Record<Locale, string> = {
  el: 'el-GR',
  en: 'en-US',
  sv: 'sv-SE',
  de: 'de-DE',
};

export function isLocale(value: unknown): value is Locale {
  return value === 'el' || value === 'en' || value === 'sv' || value === 'de';
}

