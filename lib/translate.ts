import {
  LOCALE_ENGLISH_NAMES,
  SUPPORTED_LOCALES,
  normalizeLocale,
  type Locale,
} from '@/lib/i18n';

const TRANSLATION_TIMEOUT_MS = 6500;
const MULTI_TRANSLATION_TIMEOUT_MS = 25000;

export function formatWithOriginal(
  translated: string,
  original: string
): string {
  const cleanOrig = original.trim();
  const cleanTrans = translated.trim();
  if (!cleanTrans) return cleanOrig;
  if (cleanTrans.toLowerCase() === cleanOrig.toLowerCase()) {
    return cleanOrig;
  }
  return `${cleanTrans} (${cleanOrig})`;
}

/**
 * Μεταφράζει αυτόματα ένα μήνυμα επισκέπτη στη `targetLanguage` του ξενοδοχείου
 * χρησιμοποιώντας το υπάρχον OpenAI-compatible AI endpoint (`AI_API_BASE_URL`, `AI_API_KEY`, `AI_MODEL_NAME`).
 * Αν η γλώσσα διαφέρει, επιστρέφει `"<μετάφραση> (<πρωτότυπο>)"`.
 * Αν λείπει key ή αποτύχει η κλήση, επιστρέφει το πρωτότυπο κείμενο χωρίς crash.
 */
export async function translateTextToHotelLanguage(
  text: string,
  targetLanguage: Locale | string | null | undefined
): Promise<string> {
  const original = typeof text === 'string' ? text.trim() : '';
  if (!original) return '';

  const targetLocale = normalizeLocale(targetLanguage, 'en');
  const apiKey = process.env.AI_API_KEY?.trim();
  if (!apiKey) {
    return original;
  }

  const baseUrl = (process.env.AI_API_BASE_URL || 'https://api.featherless.ai/v1').replace(
    /\/+$/,
    ''
  );
  const model =
    process.env.AI_MODEL_NAME?.trim() || 'zetasepic/Qwen2.5-72B-Instruct-abliterated';
  const targetLangName = LOCALE_ENGLISH_NAMES[targetLocale];

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TRANSLATION_TIMEOUT_MS);

  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        temperature: 0.1,
        max_tokens: 400,
        messages: [
          {
            role: 'system',
            content: [
              `You are a precise hotel operations translator. Target language: ${targetLangName} (${targetLocale}).`,
              'Detect the language of the user message.',
              `Return ONLY a valid JSON object with no markdown or extra text: {"sameLanguage": boolean, "translated": string}.`,
              `If the message is already written in ${targetLangName}, set "sameLanguage": true and "translated" to the exact original message.`,
              `Otherwise, set "sameLanguage": false and "translated" to a natural, concise translation in ${targetLangName}.`,
            ].join(' '),
          },
          {
            role: 'user',
            content: original,
          },
        ],
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      return original;
    }

    const data = await response.json().catch(() => null);
    const rawContent: unknown = data?.choices?.[0]?.message?.content;
    if (typeof rawContent !== 'string' || !rawContent.trim()) {
      return original;
    }

    const stripped = rawContent
      .replace(/<think>[\s\S]*?<\/think>/gi, '')
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    const jsonMatch = stripped.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return original;
    }

    const parsed = JSON.parse(jsonMatch[0]) as {
      sameLanguage?: boolean;
      translated?: string;
    };

    if (parsed.sameLanguage === true) {
      return original;
    }
    if (typeof parsed.translated === 'string' && parsed.translated.trim()) {
      return formatWithOriginal(parsed.translated, original);
    }

    return original;
  } catch (error) {
    console.warn('Smart translation skipped/failed:', error);
    return original;
  } finally {
    clearTimeout(timeout);
  }
}

function sanitizeTranslatedEntry<T extends Record<string, string | string[]>>(
  rawEntry: unknown,
  sourceFields: T
): Partial<T> | null {
  if (!rawEntry || typeof rawEntry !== 'object' || Array.isArray(rawEntry)) {
    return null;
  }
  const obj = rawEntry as Record<string, unknown>;
  const cleaned: Record<string, string | string[]> = {};

  for (const [key, sourceVal] of Object.entries(sourceFields)) {
    const candidate = obj[key];
    if (Array.isArray(sourceVal)) {
      if (sourceVal.length === 0) {
        cleaned[key] = [];
      } else if (Array.isArray(candidate)) {
        const mapped = candidate
          .filter((item): item is string => typeof item === 'string')
          .map((item) => item.trim())
          .filter(Boolean);
        if (mapped.length > 0) {
          cleaned[key] = mapped;
        }
      }
    } else if (typeof candidate === 'string' && candidate.trim()) {
      cleaned[key] = candidate.trim();
    }
  }

  return Object.keys(cleaned).length > 0 ? (cleaned as Partial<T>) : null;
}

/**
 * Μεταφράζει ένα σύνολο πεδίων (`string` ή `string[]`) στις υπόλοιπες 8 υποστηριζόμενες
 * γλώσσες σε ένα μόνο JSON AI call (`AI_API_BASE_URL`, `AI_API_KEY`, `AI_MODEL_NAME`).
 * Περιλαμβάνει πάντα και το `sourceLocale` με τα πρωτότυπα πεδία.
 * Σε αποτυχία ή έλλειψη key δεν πετάει εξαίρεση, ώστε να μη μπλοκάρεται η αποθήκευση.
 */
export async function generateMultiLanguageTranslations<
  T extends Record<string, string | string[]>
>(
  fields: T,
  sourceLocale: Locale | string | null | undefined
): Promise<Partial<Record<Locale, T>>> {
  const srcLocale = normalizeLocale(sourceLocale, 'en');
  const result: Partial<Record<Locale, T>> = {
    [srcLocale]: { ...fields },
  };

  const hasTranslatableContent = Object.values(fields).some((val) =>
    Array.isArray(val) ? val.some((item) => item.trim().length > 0) : val.trim().length > 0
  );
  if (!hasTranslatableContent) {
    return result;
  }

  const apiKey = process.env.AI_API_KEY?.trim();
  if (!apiKey) {
    return result;
  }

  const targetLocales = SUPPORTED_LOCALES.filter((loc) => loc !== srcLocale);
  const targetLangList = targetLocales
    .map((loc) => `${loc} (${LOCALE_ENGLISH_NAMES[loc]})`)
    .join(', ');
  const sourceLangName = LOCALE_ENGLISH_NAMES[srcLocale];

  const baseUrl = (process.env.AI_API_BASE_URL || 'https://api.featherless.ai/v1').replace(
    /\/+$/,
    ''
  );
  const model =
    process.env.AI_MODEL_NAME?.trim() || 'zetasepic/Qwen2.5-72B-Instruct-abliterated';

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), MULTI_TRANSLATION_TIMEOUT_MS);

  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        temperature: 0.1,
        max_tokens: 2400,
        messages: [
          {
            role: 'system',
            content: [
              'You are a professional hospitality translator.',
              `Translate the provided hotel JSON fields from ${sourceLangName} (${srcLocale}) into these target languages: ${targetLangList}.`,
              'Preserve exact JSON keys and value types (strings remain strings; string arrays remain string arrays with the same number of items and order).',
              'Do NOT translate proper nouns, numbers, times, URLs, or brand names unnecessarily.',
              `Return ONLY a valid JSON object (no markdown, no explanations) mapping each target locale code (${targetLocales.join(', ')}) to the translated fields object.`,
            ].join(' '),
          },
          {
            role: 'user',
            content: JSON.stringify(fields),
          },
        ],
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      console.warn(`Multi-language translation skipped (HTTP ${response.status}).`);
      return result;
    }

    const data = await response.json().catch(() => null);
    const rawContent: unknown = data?.choices?.[0]?.message?.content;
    if (typeof rawContent !== 'string' || !rawContent.trim()) {
      return result;
    }

    const stripped = rawContent
      .replace(/<think>[\s\S]*?<\/think>/gi, '')
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    const jsonMatch = stripped.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return result;
    }

    const parsed = JSON.parse(jsonMatch[0]) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return result;
    }

    for (const loc of targetLocales) {
      const cleaned = sanitizeTranslatedEntry(parsed[loc], fields);
      if (cleaned) {
        result[loc] = {
          ...fields,
          ...cleaned,
        };
      }
    }

    return result;
  } catch (error) {
    console.warn('Multi-language translation failed/skipped:', error);
    return result;
  } finally {
    clearTimeout(timeout);
  }
}
