export type Locale =
  | 'el'
  | 'en'
  | 'de'
  | 'it'
  | 'es'
  | 'pt'
  | 'fr'
  | 'hr'
  | 'sr';

export const SUPPORTED_LOCALES: readonly Locale[] = [
  'el',
  'en',
  'de',
  'it',
  'es',
  'pt',
  'fr',
  'hr',
  'sr',
];

export const DEFAULT_LOCALE: Locale = 'en';

export const LOCALE_LABELS: Record<Locale, string> = {
  el: 'EL',
  en: 'EN',
  de: 'DE',
  it: 'IT',
  es: 'ES',
  pt: 'PT',
  fr: 'FR',
  hr: 'HR',
  sr: 'SR',
};

export const LOCALE_FLAGS: Record<Locale, string> = {
  el: '🇬🇷',
  en: '🇬🇧',
  de: '🇩🇪',
  it: '🇮🇹',
  es: '🇪🇸',
  pt: '🇵🇹',
  fr: '🇫🇷',
  hr: '🇭🇷',
  sr: '🇷🇸',
};

export const LOCALE_NAMES: Record<Locale, string> = {
  el: 'Ελληνικά',
  en: 'English',
  de: 'Deutsch',
  it: 'Italiano',
  es: 'Español',
  pt: 'Português',
  fr: 'Français',
  hr: 'Hrvatski',
  sr: 'Srpski',
};

export const LOCALE_ENGLISH_NAMES: Record<Locale, string> = {
  el: 'Greek',
  en: 'English',
  de: 'German',
  it: 'Italian',
  es: 'Spanish',
  pt: 'Portuguese',
  fr: 'French',
  hr: 'Croatian',
  sr: 'Serbian',
};

export const INTL_LOCALE_MAP: Record<Locale, string> = {
  el: 'el-GR',
  en: 'en-GB',
  de: 'de-DE',
  it: 'it-IT',
  es: 'es-ES',
  pt: 'pt-PT',
  fr: 'fr-FR',
  hr: 'hr-HR',
  sr: 'sr-RS',
};

export function isLocale(value: unknown): value is Locale {
  return (
    typeof value === 'string' &&
    (SUPPORTED_LOCALES as readonly string[]).includes(value.trim().toLowerCase())
  );
}

export function normalizeLocale(
  value: unknown,
  fallback: Locale = DEFAULT_LOCALE
): Locale {
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase();
    if ((SUPPORTED_LOCALES as readonly string[]).includes(lower)) {
      return lower as Locale;
    }
  }
  return fallback;
}


