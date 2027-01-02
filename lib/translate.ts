import { LOCALE_ENGLISH_NAMES, normalizeLocale, type Locale } from '@/lib/i18n';

const TRANSLATION_TIMEOUT_MS = 6500;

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
