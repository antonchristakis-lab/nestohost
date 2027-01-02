import http from 'node:http';
import https from 'node:https';
import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebaseAdmin';
import { FieldValue, Timestamp, type DocumentReference } from 'firebase-admin/firestore';
import { verifyAuthenticatedUser } from '@/lib/serverAuth';
import { DEFAULT_LOCALE, LOCALE_ENGLISH_NAMES, isLocale, type Locale } from '@/lib/i18n';
import { checkContentSafety } from '@/lib/moderation';
import {
  MAX_STORED_MESSAGES,
  MEMORY_SUMMARY_INTERVAL,
  MEMORY_WINDOW_MESSAGES,
  SUMMARY_LOCK_MS,
  StoredChatMessage,
  UserChatRole,
  computeExpiresAtMs,
  getEffectiveChatRole,
  getRetentionDaysForRole,
  isChatExpired,
  normalizeStoredMessages,
  toMillis,
} from '@/lib/chatMemory';
import {
  HOTEL_CHAT_TOOLS,
  buildHotelSystemPrompt,
  checkAvailabilityAndPrice,
  createBookingInquiry,
  createGuestRequest,
  getHotelContext,
  getHotelContextById,
} from '@/lib/hotelTools';

export const runtime = 'nodejs';

const MAX_TOOL_CALL_ROUNDS = 4;

const http1Agent = new http.Agent({ keepAlive: false });
const https1Agent = new https.Agent({ keepAlive: false });

// In-memory rate limiting for IP fallback
const rateLimits = new Map<string, { count: number; resetAt: number }>();

function getRateLimit(ip: string) {
  const now = Date.now();
  const limit = rateLimits.get(ip);

  if (!limit || now > limit.resetAt) {
    rateLimits.set(ip, { count: 1, resetAt: now + 60000 });
    return true;
  }

  if (limit.count >= 20) {
    return false;
  }

  limit.count++;
  return true;
}

const LANGUAGE_RULES: Record<Locale, string> = {
  el: `DEFAULT LANGUAGE FALLBACK (GREEK):
- If the guest writes in Greek (or language is ambiguous), reply in natural, polite, modern Greek with accurate grammar and spelling.
- If the guest writes in another language, reply in the guest's language.`,
  en: `DEFAULT LANGUAGE FALLBACK (ENGLISH):
- If the guest writes in English (or language is ambiguous), reply in natural, polite, fluent English.
- If the guest writes in another language, reply in the guest's language.`,
  de: `DEFAULT LANGUAGE FALLBACK (GERMAN):
- If the guest writes in German (or language is ambiguous), reply in natural, polite, idiomatic German.
- If the guest writes in another language, reply in the guest's language.`,
  it: `DEFAULT LANGUAGE FALLBACK (ITALIAN):
- If the guest writes in Italian (or language is ambiguous), reply in natural, polite, idiomatic Italian.
- If the guest writes in another language, reply in the guest's language.`,
  es: `DEFAULT LANGUAGE FALLBACK (SPANISH):
- If the guest writes in Spanish (or language is ambiguous), reply in natural, polite, idiomatic Spanish.
- If the guest writes in another language, reply in the guest's language.`,
  pt: `DEFAULT LANGUAGE FALLBACK (PORTUGUESE):
- If the guest writes in Portuguese (or language is ambiguous), reply in natural, polite, idiomatic Portuguese.
- If the guest writes in another language, reply in the guest's language.`,
  fr: `DEFAULT LANGUAGE FALLBACK (FRENCH):
- If the guest writes in French (or language is ambiguous), reply in natural, polite, idiomatic French.
- If the guest writes in another language, reply in the guest's language.`,
  hr: `DEFAULT LANGUAGE FALLBACK (CROATIAN):
- If the guest writes in Croatian (or language is ambiguous), reply in natural, polite, idiomatic Croatian.
- If the guest writes in another language, reply in the guest's language.`,
  sr: `DEFAULT LANGUAGE FALLBACK (SERBIAN):
- If the guest writes in Serbian (Latin or Cyrillic, or language is ambiguous), reply in natural, polite, idiomatic Serbian matching the guest's script.
- If the guest writes in another language, reply in the guest's language.`,
};

function stripThinkingBlocks(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

function sanitizeForeignCharacters(text: string): string {
  // Preserve Latin, Greek, and Cyrillic (used by Serbian `sr`); strip unrelated scripts.
  return text.replace(
    /[\u0600-\u06FF\u0E00-\u0E7F\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/g,
    ''
  );
}

interface ChatTarget {
  name: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
}

interface OpenAIToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
  extra_content?: Record<string, unknown>;
}

interface OpenAIChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: OpenAIToolCall[];
  tool_call_id?: string;
  name?: string;
}

interface TargetCallResult {
  ok: boolean;
  status: number;
  content?: string;
  toolCalls?: OpenAIToolCall[];
  error?: string;
  retryAfterSec?: number;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTransient(status: number): boolean {
  return status === 429 || status === 503 || status === 408 || (status >= 500 && status < 600);
}

function isRetryableError(status: number, error?: string): boolean {
  if (isTransient(status)) return true;
  if (status === 0 && error) {
    return /ECONNRESET|ETIMEDOUT|EPIPE|EAI_AGAIN|socket hang up|aborted|closed prematurely|Unexpected end of JSON/i.test(
      error
    );
  }
  return false;
}

function isCapacityExhausted(rawErrorText?: string): boolean {
  if (!rawErrorText) return false;
  try {
    const parsed = JSON.parse(rawErrorText);
    const code = parsed?.error?.code ?? parsed?.code;
    return code === 'capacity_exhausted';
  } catch {
    return rawErrorText.includes('capacity_exhausted');
  }
}

function extractRetryAfterSec(
  rawErrorText?: string,
  retryAfterHeader?: string | string[] | null
): number | undefined {
  const headerVal = Array.isArray(retryAfterHeader) ? retryAfterHeader[0] : retryAfterHeader;
  if (headerVal) {
    const parsedHeader = Number(headerVal);
    if (!Number.isNaN(parsedHeader) && parsedHeader > 0) {
      return parsedHeader;
    }
  }

  if (rawErrorText) {
    try {
      const parsed = JSON.parse(rawErrorText);
      const bodyRetry = parsed?.error?.retry_after ?? parsed?.retry_after;
      if (typeof bodyRetry === 'number' && Number.isFinite(bodyRetry) && bodyRetry > 0) {
        return bodyRetry;
      }
    } catch {
      // Ignore non-JSON error text
    }
  }

  return undefined;
}

function computeRetryDelayMs(retryAfterSec?: number): { shouldRetry: boolean; delayMs: number } {
  if (typeof retryAfterSec === 'number' && retryAfterSec > 5) {
    return { shouldRetry: false, delayMs: 0 };
  }

  if (typeof retryAfterSec === 'number' && retryAfterSec > 0) {
    const delayMs = Math.min(Math.round(retryAfterSec * 1000) + 250, 4500);
    return { shouldRetry: true, delayMs };
  }

  return { shouldRetry: true, delayMs: 1600 };
}

/**
 * Επιλύει τη λίστα των AI targets (primary + fallbacks) από `AI_TARGETS` (JSON array)
 * ή εναλλακτικά από τα `AI_MODEL_NAME` και `AI_FALLBACK_MODELS`.
 */
function getTargets(): ChatTarget[] {
  const defaultBaseUrl = (process.env.AI_API_BASE_URL || 'https://api.featherless.ai/v1').replace(/\/+$/, '');
  const defaultApiKey = process.env.AI_API_KEY || '';
  const parsedTimeout = Number(process.env.AI_REQUEST_TIMEOUT_MS);
  const defaultTimeoutMs = Number.isFinite(parsedTimeout) && parsedTimeout > 0 ? parsedTimeout : 25000;

  if (process.env.AI_TARGETS) {
    try {
      const parsed = JSON.parse(process.env.AI_TARGETS);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const validTargets = parsed
          .filter((item) => item && typeof item.model === 'string' && item.model.trim().length > 0)
          .map((item, idx) => ({
            name: typeof item.name === 'string' && item.name.trim() ? item.name.trim() : `target-${idx + 1}`,
            baseUrl: (typeof item.baseUrl === 'string' && item.baseUrl.trim() ? item.baseUrl.trim() : defaultBaseUrl).replace(/\/+$/, ''),
            apiKey: typeof item.apiKey === 'string' && item.apiKey.trim() ? item.apiKey.trim() : defaultApiKey,
            model: item.model.trim(),
            timeoutMs:
              typeof item.timeoutMs === 'number' && Number.isFinite(item.timeoutMs) && item.timeoutMs > 0
                ? item.timeoutMs
                : defaultTimeoutMs,
          }));
        if (validTargets.length > 0) {
          return validTargets;
        }
      }
    } catch (err) {
      console.error('Invalid AI_TARGETS JSON, falling back to AI_MODEL_NAME / AI_FALLBACK_MODELS:', err);
    }
  }

  const primaryModel =
    process.env.AI_MODEL_NAME ||
    'zetasepic/Qwen2.5-72B-Instruct-abliterated';

  const fallbackModels = (process.env.AI_FALLBACK_MODELS || '')
    .split(',')
    .map((m) => m.trim())
    .filter((m) => m.length > 0);

  return [primaryModel, ...fallbackModels].map((model, idx) => ({
    name: idx === 0 ? 'primary' : `fallback-${idx}`,
    baseUrl: defaultBaseUrl,
    apiKey: defaultApiKey,
    model,
    timeoutMs: defaultTimeoutMs,
  }));
}
interface CallTargetOptions {
  maxTokens?: number;
  temperature?: number;
  topP?: number;
  repetitionPenalty?: number;
  timeoutMs?: number;
  tools?: typeof HOTEL_CHAT_TOOLS;
  toolChoice?: 'auto' | 'none';
}

interface Http1Response {
  req: http.ClientRequest;
  res: http.IncomingMessage;
  status: number;
}

/**
 * Εκτελεί HTTP/1.1 POST αίτημα μέσω `node:https`/`node:http` με `keepAlive: false`
 * και `Connection: close`, αποφεύγοντας σφάλματα HTTP/2 (π.χ. ERR_HTTP2_STREAM_ERROR).
 */
function sendHttp1JsonPost(
  urlStr: string,
  headers: Record<string, string>,
  bodyPayload: Record<string, unknown>,
  timeoutMs: number
): Promise<Http1Response> {
  return new Promise((resolve, reject) => {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(urlStr);
    } catch (err) {
      reject(err);
      return;
    }

    const isHttps = parsedUrl.protocol === 'https:';
    const transport = isHttps ? https : http;
    const agent = isHttps ? https1Agent : http1Agent;
    const payloadBuf = Buffer.from(JSON.stringify(bodyPayload), 'utf8');

    let settled = false;
    const req = transport.request(
      {
        protocol: parsedUrl.protocol,
        hostname: parsedUrl.hostname,
        port: parsedUrl.port ? Number(parsedUrl.port) : isHttps ? 443 : 80,
        path: `${parsedUrl.pathname}${parsedUrl.search}`,
        method: 'POST',
        agent,
        headers: {
          ...headers,
          'Content-Type': 'application/json',
          'Content-Length': String(payloadBuf.byteLength),
          Connection: 'close',
        },
      },
      (res) => {
        if (settled) {
          res.destroy();
          return;
        }
        settled = true;
        clearTimeout(timer);
        resolve({
          req,
          res,
          status: res.statusCode ?? 0,
        });
      }
    );

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      const timeoutErr = new Error(`Timeout after ${timeoutMs}ms`);
      timeoutErr.name = 'AbortError';
      req.destroy(timeoutErr);
      reject(timeoutErr);
    }, timeoutMs);

    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });

    req.write(payloadBuf);
    req.end();
  });
}

function readIncomingMessageText(res: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let settled = false;

    res.on('data', (chunk: Buffer | string) => {
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk);
    });

    res.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks).toString('utf8'));
    });

    res.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });

    res.on('close', () => {
      if (settled) return;
      settled = true;
      if (!res.complete) {
        reject(new Error('Upstream response closed prematurely'));
      } else {
        resolve(Buffer.concat(chunks).toString('utf8'));
      }
    });
  });
}

function isGeminiOrOpenAIEndpoint(baseUrl: string): boolean {
  const lower = baseUrl.toLowerCase();
  return lower.includes('googleapis.com') || lower.includes('api.openai.com');
}

/**
 * Καλεί ένα AI target με απλό JSON αίτημα (`stream: false`) μέσω HTTP/1.1,
 * υποστηρίζοντας OpenAI-compatible Function Calling (`tools` / `tool_calls`).
 */
async function callTarget(
  target: ChatTarget,
  apiMessages: OpenAIChatMessage[],
  options?: CallTargetOptions
): Promise<TargetCallResult> {
  const effectiveTimeoutMs = options?.timeoutMs ?? target.timeoutMs;
  const startedAt = Date.now();

  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
    };
    if (target.apiKey) {
      headers.Authorization = `Bearer ${target.apiKey}`;
    }

    const bodyPayload: Record<string, unknown> = {
      model: target.model,
      messages: apiMessages,
      temperature: options?.temperature ?? 0.1,
      max_tokens: options?.maxTokens ?? 700,
      stream: false,
    };

    if (!isGeminiOrOpenAIEndpoint(target.baseUrl)) {
      bodyPayload.chat_template_kwargs = { enable_thinking: false };
      if (options?.repetitionPenalty !== undefined) {
        bodyPayload.repetition_penalty = options.repetitionPenalty;
      }
    }

    if (options?.topP !== undefined) {
      bodyPayload.top_p = options.topP;
    }

    if (options?.tools && options.tools.length > 0) {
      bodyPayload.tools = options.tools;
      bodyPayload.tool_choice = options.toolChoice ?? 'auto';
    }

    const { req, res, status } = await sendHttp1JsonPost(
      `${target.baseUrl}/chat/completions`,
      headers,
      bodyPayload,
      effectiveTimeoutMs
    );
    req.on('error', () => {
      // Handled via response stream events after headers arrive
    });

    const remainingTimeoutMs = Math.max(1000, effectiveTimeoutMs - (Date.now() - startedAt));
    const bodyTimer = setTimeout(() => {
      const timeoutErr = new Error(`Timeout after ${effectiveTimeoutMs}ms`);
      timeoutErr.name = 'AbortError';
      res.destroy(timeoutErr);
      req.destroy(timeoutErr);
    }, remainingTimeoutMs);

    let responseText: string;
    try {
      responseText = await readIncomingMessageText(res);
    } finally {
      clearTimeout(bodyTimer);
    }

    if (status < 200 || status >= 300) {
      console.error(
        `[callTarget] Target [${target.name}] (${target.model}) HTTP ${status} response body:`,
        responseText
      );
      const retryAfterSec = extractRetryAfterSec(responseText, res.headers['retry-after']);
      return { ok: false, status, error: responseText, retryAfterSec };
    }

    const data = JSON.parse(responseText);
    const message = data?.choices?.[0]?.message;
    const rawToolCalls = Array.isArray(message?.tool_calls) ? message.tool_calls : [];

    const toolCalls: OpenAIToolCall[] = rawToolCalls
      .filter(
        (tc: any) =>
          tc &&
          tc.type === 'function' &&
          tc.function &&
          typeof tc.function.name === 'string' &&
          tc.function.name.trim().length > 0
      )
      .map((tc: any, idx: number) => ({
        id: typeof tc.id === 'string' && tc.id.trim() ? tc.id.trim() : `call_${Date.now()}_${idx}`,
        type: 'function' as const,
        function: {
          name: tc.function.name.trim(),
          arguments:
            typeof tc.function.arguments === 'string'
              ? tc.function.arguments
              : JSON.stringify(tc.function.arguments ?? {}),
        },
        ...(tc.extra_content && typeof tc.extra_content === 'object'
          ? { extra_content: tc.extra_content as Record<string, unknown> }
          : {}),
      }));

    if (toolCalls.length > 0) {
      const assistantText =
        typeof message?.content === 'string' ? stripThinkingBlocks(message.content).trim() : '';
      return { ok: true, status, content: assistantText || undefined, toolCalls };
    }

    const rawContent = message?.content ?? '';
    const content =
      typeof rawContent === 'string'
        ? sanitizeForeignCharacters(stripThinkingBlocks(rawContent)).trim()
        : '';

    if (content.length === 0) {
      console.error(
        `[callTarget] Target [${target.name}] (${target.model}) HTTP ${status} returned empty content:`,
        responseText
      );
      return { ok: false, status: 502, error: 'Empty model response content' };
    }

    return { ok: true, status, content };
  } catch (error: any) {
    const isTimeout = error?.name === 'AbortError';
    return {
      ok: false,
      status: isTimeout ? 408 : 0,
      error: isTimeout ? `Timeout after ${effectiveTimeoutMs}ms` : String(error),
    };
  }
}

async function callTargetWithRetry(
  target: ChatTarget,
  apiMessages: OpenAIChatMessage[],
  options?: CallTargetOptions
): Promise<TargetCallResult> {
  let result = await callTarget(target, apiMessages, options);

  if (!result.ok && isRetryableError(result.status, result.error)) {
    if (isCapacityExhausted(result.error)) {
      console.log(
        `Capacity exhausted on [${target.name}] (retry_after=${result.retryAfterSec ?? 'unknown'}), switching immediately to next target.`
      );
    } else {
      const { shouldRetry, delayMs } = computeRetryDelayMs(result.retryAfterSec);
      if (shouldRetry) {
        console.log(
          `Transient error (${result.status}) on [${target.name}] (retry_after=${result.retryAfterSec ?? 'default'}), retrying after ${delayMs}ms...`
        );
        await sleep(delayMs);
        result = await callTarget(target, apiMessages, options);
      } else {
        console.log(
          `Transient error (${result.status}) on [${target.name}] with long retry_after=${result.retryAfterSec}s, skipping retry to next target.`
        );
      }
    }
  }

  return result;
}

/**
 * Εκτελεί ένα tool call που ζήτησε το LLM, κλειδώνοντας το `hotelId` server-side
 * στο ενεργό ξενοδοχείο της συνεδρίας.
 */
async function executeHotelToolCall(
  hotelId: string,
  toolCall: OpenAIToolCall
): Promise<string> {
  let args: Record<string, any> = {};
  try {
    const parsed = JSON.parse(toolCall.function.arguments || '{}');
    if (parsed && typeof parsed === 'object') {
      args = parsed as Record<string, any>;
    }
  } catch {
    return JSON.stringify({ ok: false, error: 'Invalid JSON arguments for tool call.' });
  }

  try {
    if (toolCall.function.name === 'check_availability') {
      const result = await checkAvailabilityAndPrice(
        hotelId,
        String(args.checkinDate ?? ''),
        String(args.checkoutDate ?? ''),
        Number(args.guests ?? 0)
      );
      return JSON.stringify(result);
    }

    if (toolCall.function.name === 'create_booking_inquiry') {
      const result = await createBookingInquiry(
        hotelId,
        String(args.guestName ?? ''),
        String(args.guestEmail ?? ''),
        String(args.guestPhone ?? ''),
        String(args.checkinDate ?? ''),
        String(args.checkoutDate ?? ''),
        Number(args.guestsCount ?? 0),
        Number(args.estimatedTotal ?? NaN),
        typeof args.sourceChannel === 'string' && args.sourceChannel.trim()
          ? args.sourceChannel.trim()
          : 'AI_CHAT'
      );
      return JSON.stringify(result);
    }

    if (toolCall.function.name === 'create_guest_request') {
      const result = await createGuestRequest(
        hotelId,
        typeof args.category === 'string' ? args.category : 'OTHER',
        String(args.message ?? ''),
        typeof args.unit === 'string' ? args.unit : undefined
      );
      return JSON.stringify(result);
    }

    return JSON.stringify({ ok: false, error: `Unknown tool: ${toolCall.function.name}` });
  } catch (err) {
    console.error(`Tool execution error [${toolCall.function.name}]:`, err);
    return JSON.stringify({ ok: false, error: 'Database error while executing tool.' });
  }
}

async function runTargetWithToolLoop(
  target: ChatTarget,
  initialMessages: OpenAIChatMessage[],
  hotelId: string
): Promise<{
  ok: boolean;
  status: number;
  content?: string;
  error?: string;
  toolCallsUsed: string[];
}> {
  const conversation: OpenAIChatMessage[] = [...initialMessages];
  const toolCallsUsed: string[] = [];

  for (let round = 0; round < MAX_TOOL_CALL_ROUNDS; round++) {
    const isLastRound = round === MAX_TOOL_CALL_ROUNDS - 1;
    const result = await callTargetWithRetry(target, conversation, {
      temperature: 0.1,
      maxTokens: 700,
      tools: HOTEL_CHAT_TOOLS,
      toolChoice: isLastRound ? 'none' : 'auto',
    });

    if (!result.ok) {
      return { ok: false, status: result.status, error: result.error, toolCallsUsed };
    }

    if (result.toolCalls && result.toolCalls.length > 0 && !isLastRound) {
      conversation.push({
        role: 'assistant',
        content: result.content ?? null,
        tool_calls: result.toolCalls,
      });

      for (const tc of result.toolCalls) {
        toolCallsUsed.push(tc.function.name);
        console.log(`Executing hotel tool [${tc.function.name}] for hotel=${hotelId}`);
        const toolOutput = await executeHotelToolCall(hotelId, tc);
        conversation.push({
          role: 'tool',
          tool_call_id: tc.id,
          name: tc.function.name,
          content: toolOutput,
        });
      }
      continue;
    }

    if (result.content) {
      return { ok: true, status: result.status, content: result.content, toolCallsUsed };
    }

    return { ok: false, status: 502, error: 'Empty model response content', toolCallsUsed };
  }

  return { ok: false, status: 502, error: 'Exceeded max tool call rounds', toolCallsUsed };
}

function getChatDocRef(userId: string, characterId: string) {
  return adminDb.collection('users').doc(userId).collection('chats').doc(characterId);
}

/**
 * Αυξάνει τον μετρητή μηνυμάτων του χρήστη στο Firestore μετά από επιτυχημένη απάντηση AI
 * (`totalMessages` για ανώνυμους / `dailyMessagesCount` για εγγεγραμμένους).
 */
async function incrementUserQuota(params: {
  userId: string;
  userDocRef: DocumentReference;
  authEmail: string | null;
  defaultIsAnonymous: boolean;
  todayDateStr: string;
}): Promise<{ updatedRemaining: number; finalLimit: number; finalIsAnonymous: boolean }> {
  const { userId, userDocRef, authEmail, defaultIsAnonymous, todayDateStr } = params;
  let updatedRemaining = 0;
  let finalLimit = defaultIsAnonymous ? 10 : 30;
  let finalIsAnonymous = defaultIsAnonymous;

  if (userId && userDocRef) {
    try {
      const userDocSnap = await userDocRef.get();
      const userData = userDocSnap.exists ? userDocSnap.data() || {} : {};
      finalIsAnonymous = userData.isAnonymous === true || authEmail === null;

      if (finalIsAnonymous) {
        await userDocRef.set({ totalMessages: FieldValue.increment(1) }, { merge: true });
        const freshSnap = await userDocRef.get();
        const freshData = freshSnap.data() || {};
        const newTotal = typeof freshData.totalMessages === 'number' ? freshData.totalMessages : 1;
        finalLimit = 10;
        updatedRemaining = Math.max(0, 10 - newTotal);
      } else {
        const lastMsgDate = userData.lastMessageDate || '';
        const customDailyLimit =
          typeof userData.customDailyLimit === 'number' ? userData.customDailyLimit : 30;
        finalLimit = customDailyLimit;

        if (lastMsgDate !== todayDateStr) {
          await userDocRef.set(
            { dailyMessagesCount: 1, lastMessageDate: todayDateStr },
            { merge: true }
          );
          updatedRemaining = Math.max(0, customDailyLimit - 1);
        } else {
          await userDocRef.set(
            { dailyMessagesCount: FieldValue.increment(1), lastMessageDate: todayDateStr },
            { merge: true }
          );
          const freshSnap = await userDocRef.get();
          const freshData = freshSnap.data() || {};
          const newDaily =
            typeof freshData.dailyMessagesCount === 'number' ? freshData.dailyMessagesCount : 1;
          updatedRemaining = Math.max(0, customDailyLimit - newDaily);
        }
      }
    } catch (incrErr) {
      console.error('Failed to increment message counter in Firestore:', incrErr);
    }
  }

  return { updatedRemaining, finalLimit, finalIsAnonymous };
}

/**
 * Αποθηκεύει τα νέα μηνύματα στο `users/{uid}/chats/{characterId}`, ανανεώνει το `expiresAt`
 * και ενεργοποιεί στο παρασκήνιο τη σύνοψη μνήμης ανά `MEMORY_SUMMARY_INTERVAL` μηνύματα.
 */
async function saveChatAndMaybeSummarize(params: {
  chatDocRef: DocumentReference | null;
  shouldSaveHistory: boolean;
  storedMessages: StoredChatMessage[];
  charGreeting: unknown;
  lastUserText: string;
  finalAssistantContent: string;
  prevTotalCount: number;
  chatDocExistedAndFresh: boolean;
  nextExpiresAtMs: number;
  summaryInProgressAt: number | null;
  lastSummarizedCount: number;
  memorySummary: string;
  locale: Locale;
  targets: ChatTarget[];
}): Promise<void> {
  const {
    chatDocRef,
    shouldSaveHistory,
    storedMessages,
    charGreeting,
    lastUserText,
    finalAssistantContent,
    prevTotalCount,
    chatDocExistedAndFresh,
    nextExpiresAtMs,
    summaryInProgressAt,
    lastSummarizedCount,
    memorySummary,
    locale,
    targets,
  } = params;

  if (!chatDocRef || !shouldSaveHistory) return;

  try {
    const nowMs = Date.now();
    const messagesToAppend: StoredChatMessage[] = [];

    if (storedMessages.length === 0 && typeof charGreeting === 'string' && charGreeting.trim()) {
      messagesToAppend.push({
        role: 'assistant',
        content: charGreeting.trim(),
        timestamp: nowMs - 1,
      });
    }

    if (lastUserText) {
      const lastStored = storedMessages[storedMessages.length - 1];
      const isDuplicateUser =
        lastStored && lastStored.role === 'user' && lastStored.content.trim() === lastUserText;
      if (!isDuplicateUser) {
        messagesToAppend.push({
          role: 'user',
          content: lastUserText,
          timestamp: nowMs,
        });
      }
    }

    messagesToAppend.push({
      role: 'assistant',
      content: finalAssistantContent,
      timestamp: nowMs + 1,
    });

    const updatedStoredMessages = [...storedMessages, ...messagesToAppend].slice(
      -MAX_STORED_MESSAGES
    );
    const newTotalCount = prevTotalCount + messagesToAppend.length;

    await chatDocRef.set(
      {
        messages: updatedStoredMessages,
        ...(chatDocExistedAndFresh ? {} : { memorySummary: '', lastSummarizedCount: 0 }),
        updatedAt: FieldValue.serverTimestamp(),
        expiresAt: Timestamp.fromMillis(nextExpiresAtMs),
        totalMessageCount: newTotalCount,
      },
      { merge: true }
    );

    const hasRecentLock =
      summaryInProgressAt !== null && nowMs - summaryInProgressAt < SUMMARY_LOCK_MS;

    if (newTotalCount - lastSummarizedCount >= MEMORY_SUMMARY_INTERVAL && !hasRecentLock) {
      void updateMemorySummaryInBackground({
        chatDocRef,
        oldSummary: memorySummary,
        recentMessages: updatedStoredMessages.slice(-MEMORY_WINDOW_MESSAGES),
        summarizedAtTotal: newTotalCount,
        locale,
        targets,
      }).catch((err) => {
        console.error('Background memory summarization failed:', err);
      });
    }
  } catch (saveErr) {
    console.error('Failed to save chat history to Firestore:', saveErr);
  }
}

function buildClearedChatPayload(role: UserChatRole, nowMs: number = Date.now()) {
  const expiresAtMs = computeExpiresAtMs(role, nowMs);
  return {
    messages: [] as StoredChatMessage[],
    memorySummary: '',
    totalMessageCount: 0,
    lastSummarizedCount: 0,
    summaryInProgressAt: null,
    updatedAt: FieldValue.serverTimestamp(),
    expiresAt: Timestamp.fromMillis(expiresAtMs),
  };
}

function buildSummaryMessages(
  oldSummary: string,
  recentMessages: StoredChatMessage[],
  locale: Locale
): OpenAIChatMessage[] {
  const transcript = recentMessages
    .map((m) => `${m.role === 'user' ? 'Επισκέπτης' : 'Βοηθός'}: ${m.content}`)
    .join('\n');

  if (locale === 'el') {
    return [
      {
        role: 'system',
        content:
          'Είσαι βοηθός μνήμης για ένα AI concierge ξενοδοχείου. Συνδύασε την παλιά σύνοψη με τα βασικά νέα στοιχεία από τα πρόσφατα μηνύματα (ημερομηνίες διαμονής, αριθμό ατόμων, προτιμήσεις δωματίου, όνομα/email/τηλέφωνο, κωδικούς αιτημάτων κράτησης, ειδικά αιτήματα). Γράψε ΜΟΝΟ την ενημερωμένη σύνοψη σε φυσικά ελληνικά, σε το πολύ 5 σύντομες προτάσεις, χωρίς πρόλογο ή σχόλια.',
      },
      {
        role: 'user',
        content: `Παλιά σύνοψη μνήμης:\n${oldSummary.trim() || '(καμία)'}\n\nΠρόσφατα μηνύματα:\n${transcript}`,
      },
    ];
  }

  return [
    {
      role: 'system',
      content: `You are a conversation memory updater for a hotel AI concierge. Combine the previous summary with the key new booking facts from the recent messages (stay dates, guest count, room preferences, guest name/email/phone, inquiry reference codes, special requests). Output ONLY the updated summary in natural ${LOCALE_ENGLISH_NAMES[locale]}, in at most 5 short sentences, with no preamble or extra commentary.`,
    },
    {
      role: 'user',
      content: `Previous memory summary:\n${oldSummary.trim() || '(none)'}\n\nRecent messages:\n${transcript}`,
    },
  ];
}

/**
 * Ενημερώνει ασύγχρονα το `memorySummary` του χαρακτήρα στο Firestore συνδυάζοντας
 * την προηγούμενη σύνοψη με τα πιο πρόσφατα μηνύματα (με lock διάρκειας `SUMMARY_LOCK_MS`).
 */
async function updateMemorySummaryInBackground(params: {
  chatDocRef: DocumentReference;
  oldSummary: string;
  recentMessages: StoredChatMessage[];
  summarizedAtTotal: number;
  locale: Locale;
  targets: ChatTarget[];
}): Promise<void> {
  const { chatDocRef, oldSummary, recentMessages, summarizedAtTotal, locale, targets } = params;

  try {
    await chatDocRef.set({ summaryInProgressAt: Date.now() }, { merge: true });

    const summaryMessages = buildSummaryMessages(oldSummary, recentMessages, locale);

    for (const target of targets) {
      const result = await callTarget(target, summaryMessages, {
        maxTokens: 200,
        temperature: 0.3,
        timeoutMs: Math.min(target.timeoutMs, 15000),
      });

      if (result.ok && result.content) {
        const cleanedSummary = stripThinkingBlocks(result.content).trim();
        if (cleanedSummary.length > 0) {
          await chatDocRef.set(
            {
              memorySummary: cleanedSummary,
              lastSummarizedCount: summarizedAtTotal,
              summaryInProgressAt: null,
              updatedAt: FieldValue.serverTimestamp(),
            },
            { merge: true }
          );
          return;
        }
      }
      console.warn(
        `Summary target [${target.name}] failed (status ${result.status}):`,
        result.error
      );
    }

    await chatDocRef.set({ summaryInProgressAt: null }, { merge: true });
  } catch (err) {
    console.error('Error in updateMemorySummaryInBackground:', err);
    await chatDocRef.set({ summaryInProgressAt: null }, { merge: true }).catch(() => {});
  }
}

const EMAIL_NOT_VERIFIED_MESSAGES: Record<Locale, string> = {
  el: 'Παρακαλούμε επιβεβαιώστε πρώτα το email σας (ελέγξτε και τα Spam/Ανεπιθύμητα) για να ξεκλειδώσετε τα 30 μηνύματα/ημέρα.',
  en: 'Please verify your email first (also check Spam/Junk) to unlock 30 messages/day.',
  de: 'Bitte bestätige zuerst deine E-Mail-Adresse (prüfe auch den Spam-Ordner), um 30 Nachrichten/Tag freizuschalten.',
  it: 'Verifica prima la tua email (controlla anche Spam) per sbloccare 30 messaggi/giorno.',
  es: 'Verifica primero tu correo electrónico (revisa también Spam) para desbloquear 30 mensajes/día.',
  pt: 'Verifique primeiro o seu email (verifique também o Spam) para desbloquear 30 mensagens/dia.',
  fr: 'Veuillez vérifier votre e-mail (vérifiez aussi les spams) pour débloquer 30 messages/jour.',
  hr: 'Prvo potvrdite svoju e-mail adresu (provjerite i Spam) kako biste otključali 30 poruka/dan.',
  sr: 'Prvo potvrdite svoju e-mail adresu (proverite i Spam) kako biste otključali 30 poruka/dan.',
};

/**
 * `GET /api/chat`: Επιστρέφει το τρέχον υπόλοιπο μηνυμάτων, όριο, ρόλο και retentionDays.
 * Αν δοθεί `characterId`, φορτώνει και το ιστορικό/μνήμη (ή το καθαρίζει αν έχει λήξει).
 */
export async function GET(request: NextRequest) {
  try {
    const authResult = await verifyAuthenticatedUser(request);
    if (authResult.status === 'blocked') {
      return NextResponse.json(
        { error: 'Account is blocked', code: 'USER_BLOCKED' },
        { status: 403 }
      );
    }
    if (authResult.status === 'invalid' || authResult.status === 'anonymous') {
      return NextResponse.json(
        { error: 'Unauthorized: Missing or invalid token' },
        { status: 401 }
      );
    }

    const userId = authResult.uid;
    const isAnonymousAuth = authResult.email === null;
    const todayDateStr = new Date().toISOString().split('T')[0];
    const userDocRef = adminDb.collection('users').doc(userId);
    const userDocSnap = await userDocRef.get();

    if (!userDocSnap.exists) {
      await userDocRef.set({
        createdAt: FieldValue.serverTimestamp(),
        totalMessages: 0,
        dailyMessagesCount: 0,
        lastMessageDate: todayDateStr,
        isAnonymous: isAnonymousAuth,
        email: authResult.email,
      });
    }

    const userData = (await userDocRef.get()).data() || {};
    const isAnonymousUser = userData.isAnonymous === true || isAnonymousAuth;
    const isUnverifiedPasswordUser =
      authResult.signInProvider === 'password' && authResult.emailVerified !== true;
    const effectiveRole = getEffectiveChatRole(isAnonymousUser, userData.role);
    const retentionDays = getRetentionDaysForRole(effectiveRole);

    let limit = 10;
    let remainingMessages = 10;

    if (isAnonymousUser) {
      const totalMessages = typeof userData.totalMessages === 'number' ? userData.totalMessages : 0;
      limit = 10;
      remainingMessages = Math.max(0, 10 - totalMessages);
    } else if (isUnverifiedPasswordUser) {
      limit = typeof userData.customDailyLimit === 'number' ? userData.customDailyLimit : 30;
      remainingMessages = 0;
    } else {
      const lastMsgDate = userData.lastMessageDate || '';
      let dailyCount = typeof userData.dailyMessagesCount === 'number' ? userData.dailyMessagesCount : 0;
      limit = typeof userData.customDailyLimit === 'number' ? userData.customDailyLimit : 30;

      if (lastMsgDate !== todayDateStr) {
        dailyCount = 0;
        await userDocRef.set(
          { dailyMessagesCount: 0, lastMessageDate: todayDateStr },
          { merge: true }
        );
      }
      remainingMessages = Math.max(0, limit - dailyCount);
    }

    const rawCharacterId =
      request.nextUrl.searchParams.get('hotelId')?.trim() ||
      request.nextUrl.searchParams.get('hotelSlug')?.trim() ||
      request.nextUrl.searchParams.get('characterId')?.trim() ||
      '';
    let chatPayload: {
      messages: StoredChatMessage[];
      memorySummary: string;
      expiresAt: number | null;
      expired: boolean;
    } | null = null;

    if (rawCharacterId) {
      const chatDocRef = getChatDocRef(userId, rawCharacterId);
      const chatSnap = await chatDocRef.get();

      if (chatSnap.exists) {
        const chatData = chatSnap.data() || {};
        if (isChatExpired(chatData.expiresAt)) {
          const cleared = buildClearedChatPayload(effectiveRole);
          await chatDocRef.set(cleared, { merge: true });
          chatPayload = {
            messages: [],
            memorySummary: '',
            expiresAt: cleared.expiresAt.toMillis(),
            expired: true,
          };
        } else {
          chatPayload = {
            messages: normalizeStoredMessages(chatData.messages),
            memorySummary:
              typeof chatData.memorySummary === 'string' ? chatData.memorySummary : '',
            expiresAt: toMillis(chatData.expiresAt),
            expired: false,
          };
        }
      } else {
        chatPayload = {
          messages: [],
          memorySummary: '',
          expiresAt: null,
          expired: false,
        };
      }
    }

    return NextResponse.json({
      remainingMessages,
      limit,
      isAnonymous: isAnonymousUser,
      emailVerified: isUnverifiedPasswordUser ? false : true,
      role: effectiveRole,
      retentionDays,
      ...(chatPayload !== null ? { chat: chatPayload } : {}),
    });
  } catch (error) {
    console.error('Chat GET quota error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

/**
 * `DELETE /api/chat`: Διαγράφει είτε όλες τις συνομιλίες χρήστη (`?all=true`)
 * είτε καθαρίζει το ιστορικό και τη μνήμη για συγκεκριμένο `characterId`.
 */
export async function DELETE(request: NextRequest) {
  try {
    const authResult = await verifyAuthenticatedUser(request);
    if (authResult.status === 'blocked') {
      return NextResponse.json(
        { error: 'Account is blocked', code: 'USER_BLOCKED' },
        { status: 403 }
      );
    }
    if (authResult.status === 'invalid' || authResult.status === 'anonymous') {
      return NextResponse.json(
        { error: 'Unauthorized: Missing or invalid token' },
        { status: 401 }
      );
    }

    const userId = authResult.uid;
    const isAnonymousAuth = authResult.email === null;
    const userDocSnap = await adminDb.collection('users').doc(userId).get();
    const userData = userDocSnap.exists ? userDocSnap.data() || {} : {};
    const isAnonymousUser = userData.isAnonymous === true || isAnonymousAuth;
    const effectiveRole = getEffectiveChatRole(isAnonymousUser, userData.role);

    const deleteAll = request.nextUrl.searchParams.get('all') === 'true';
    const rawCharacterId =
      request.nextUrl.searchParams.get('hotelId')?.trim() ||
      request.nextUrl.searchParams.get('hotelSlug')?.trim() ||
      request.nextUrl.searchParams.get('characterId')?.trim() ||
      '';

    if (deleteAll) {
      const chatsSnap = await adminDb.collection('users').doc(userId).collection('chats').get();
      if (!chatsSnap.empty) {
        const batch = adminDb.batch();
        for (const docSnap of chatsSnap.docs) {
          batch.delete(docSnap.ref);
        }
        await batch.commit();
      }
      return NextResponse.json({ ok: true, clearedAll: true });
    }

    if (!rawCharacterId) {
      return NextResponse.json({ error: 'Missing characterId' }, { status: 400 });
    }

    const chatDocRef = getChatDocRef(userId, rawCharacterId);
    const cleared = buildClearedChatPayload(effectiveRole);
    await chatDocRef.set(cleared, { merge: true });

    return NextResponse.json({
      ok: true,
      cleared: true,
      characterId: rawCharacterId,
      expiresAt: cleared.expiresAt.toMillis(),
    });
  } catch (error) {
    console.error('Chat DELETE error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

/**
 * `POST /api/chat`: Ελέγχει auth, αποκλεισμούς, όριο μηνυμάτων και moderation,
 * φορτώνει μνήμη χαρακτήρα, καλεί το AI API με απλό JSON αίτημα (`stream: false`,
 * με retry και fallback), καθαρίζει την απάντηση, ενημερώνει το Firestore και
 * επιστρέφει JSON `{ reply, remainingMessages, limit, isAnonymous }`.
 */
export async function POST(request: NextRequest) {
  try {
    const clientIp =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-real-ip')?.trim() ||
      'unknown';
    if (!getRateLimit(clientIp)) {
      return NextResponse.json(
        { error: 'Too many requests. Please slow down and try again shortly.', code: 'RATE_LIMITED' },
        { status: 429 }
      );
    }

    const authResult = await verifyAuthenticatedUser(request);
    if (authResult.status === 'blocked') {
      return NextResponse.json(
        {
          error: 'Account is blocked',
          code: 'USER_BLOCKED',
          reason: authResult.reason,
        },
        { status: 403 }
      );
    }
    if (authResult.status === 'invalid' || authResult.status === 'anonymous') {
      return NextResponse.json(
        { error: 'Unauthorized: Missing or invalid token' },
        { status: 401 }
      );
    }

    if (authResult.signInProvider === 'password' && authResult.emailVerified !== true) {
      const peekBody = await request.clone().json().catch(() => ({}));
      const unverifiedLocale: Locale = isLocale(peekBody?.locale)
        ? peekBody.locale
        : DEFAULT_LOCALE;
      return NextResponse.json(
        {
          error: EMAIL_NOT_VERIFIED_MESSAGES[unverifiedLocale],
          code: 'EMAIL_NOT_VERIFIED',
        },
        { status: 403 }
      );
    }

    const userId = authResult.uid;
    const isAnonymousAuth = authResult.email === null;

    const todayDateStr = new Date().toISOString().split('T')[0];
    const userDocRef = adminDb.collection('users').doc(userId);
    const userDocSnap = await userDocRef.get();

    if (!userDocSnap.exists) {
      await userDocRef.set({
        createdAt: FieldValue.serverTimestamp(),
        totalMessages: 0,
        dailyMessagesCount: 0,
        lastMessageDate: todayDateStr,
        isAnonymous: isAnonymousAuth,
        email: authResult.email,
      });
    }

    const userData = (await userDocRef.get()).data() || {};
    const isAnonymousUser = userData.isAnonymous === true || isAnonymousAuth;

    if (isAnonymousUser) {
      const totalMessages = typeof userData.totalMessages === 'number' ? userData.totalMessages : 0;
      if (totalMessages >= 10) {
        return NextResponse.json(
          {
            error: 'Έφτασες το όριο των 10 δωρεάν μηνυμάτων. Κάνε δωρεάν εγγραφή για να συνεχίσεις!',
            code: 'LIMIT_EXCEEDED',
          },
          { status: 429 }
        );
      }
    } else {
      const lastMsgDate = userData.lastMessageDate || '';
      let dailyCount = typeof userData.dailyMessagesCount === 'number' ? userData.dailyMessagesCount : 0;
      const customDailyLimit = typeof userData.customDailyLimit === 'number' ? userData.customDailyLimit : 30;

      if (lastMsgDate !== todayDateStr) {
        dailyCount = 0;
        await userDocRef.set(
          { dailyMessagesCount: 0, lastMessageDate: todayDateStr },
          { merge: true }
        );
      }

      if (dailyCount >= customDailyLimit) {
        return NextResponse.json(
          {
            error: `Το ημερήσιο όριο ${customDailyLimit} μηνυμάτων εξαντλήθηκε. Δοκίμασε ξανά αύριο!`,
            code: 'LIMIT_EXCEEDED',
          },
          { status: 429 }
        );
      }
    }

    const effectiveRole = getEffectiveChatRole(isAnonymousUser, userData.role);

    const body = await request.json();

    const rawHotelSlug =
      typeof body?.hotelSlug === 'string' && body.hotelSlug.trim()
        ? body.hotelSlug.trim()
        : '';
    const rawHotelId =
      typeof body?.hotelId === 'string' && body.hotelId.trim()
        ? body.hotelId.trim()
        : '';

    if (!rawHotelSlug && !rawHotelId) {
      return NextResponse.json(
        { error: 'Missing hotelSlug or hotelId', code: 'MISSING_HOTEL' },
        { status: 400 }
      );
    }

    const hotelContext = rawHotelId
      ? await getHotelContextById(rawHotelId)
      : await getHotelContext(rawHotelSlug);

    if (!hotelContext) {
      return NextResponse.json(
        { error: 'Hotel not found or inactive', code: 'HOTEL_NOT_FOUND' },
        { status: 404 }
      );
    }

    const characterId = hotelContext.id;

    if (userId && characterId) {
      const blockedSnap = await adminDb
        .collection('users')
        .doc(userId)
        .collection('blocked')
        .doc(characterId)
        .get();
      if (blockedSnap.exists) {
        return NextResponse.json(
          { error: 'Hotel chat is blocked', code: 'TARGET_BLOCKED' },
          { status: 403 }
        );
      }
    }
    const rawLocale = body?.locale;
    const safeLocale: Locale = isLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;
    const userMessages = body.messages || [];
    const shouldSaveHistory = body?.saveHistory !== false;

    if (!Array.isArray(userMessages) || userMessages.length === 0) {
      return NextResponse.json(
        { error: 'Invalid messages' },
        { status: 400 }
      );
    }

    const lastUserMsg = [...userMessages].reverse().find((m: any) => m && m.role === 'user');
    if (lastUserMsg && typeof lastUserMsg.content === 'string') {
      const safetyCheck = checkContentSafety(lastUserMsg.content);
      if (!safetyCheck.allowed) {
        return NextResponse.json(
          { error: safetyCheck.reason },
          { status: 400 }
        );
      }
    }

    // Load long-term memory summary & last 15 messages from Firestore users/{uid}/chats/{characterId}
    let chatDocRef: DocumentReference | null = null;
    let chatDocExistedAndFresh = false;
    let storedMessages: StoredChatMessage[] = [];
    let memorySummary = '';
    let prevTotalCount = 0;
    let lastSummarizedCount = 0;
    let summaryInProgressAt: number | null = null;
    const nextExpiresAtMs = computeExpiresAtMs(effectiveRole);

    if (userId && characterId) {
      try {
        chatDocRef = getChatDocRef(userId, characterId);
        const chatSnap = await chatDocRef.get();

        if (chatSnap.exists) {
          const chatData = chatSnap.data() || {};
          if (isChatExpired(chatData.expiresAt)) {
            await chatDocRef.set(buildClearedChatPayload(effectiveRole), { merge: true });
          } else {
            chatDocExistedAndFresh = true;
            storedMessages = normalizeStoredMessages(chatData.messages);
            memorySummary =
              typeof chatData.memorySummary === 'string' ? chatData.memorySummary : '';
            prevTotalCount =
              typeof chatData.totalMessageCount === 'number' && Number.isFinite(chatData.totalMessageCount)
                ? chatData.totalMessageCount
                : storedMessages.length;
            lastSummarizedCount =
              typeof chatData.lastSummarizedCount === 'number' && Number.isFinite(chatData.lastSummarizedCount)
                ? chatData.lastSummarizedCount
                : 0;
            summaryInProgressAt = toMillis(chatData.summaryInProgressAt);
          }
        }
      } catch (memErr) {
        console.error('Error loading chat memory from Firestore:', memErr);
      }
    }

    const lastUserText =
      lastUserMsg && typeof lastUserMsg.content === 'string' ? lastUserMsg.content.trim() : '';

    let limitedMessages: Array<{ role: string; content: string }>;
    if (storedMessages.length > 0 && lastUserText) {
      const recentFromDb = storedMessages.slice(-MEMORY_WINDOW_MESSAGES).map((m) => ({
        role: m.role,
        content: m.content,
      }));
      const lastStored = recentFromDb[recentFromDb.length - 1];
      const alreadyAppended =
        lastStored && lastStored.role === 'user' && lastStored.content.trim() === lastUserText;
      limitedMessages = alreadyAppended
        ? recentFromDb
        : [...recentFromDb, { role: 'user', content: lastUserText }].slice(-MEMORY_WINDOW_MESSAGES);
    } else {
      limitedMessages = userMessages.slice(-MEMORY_WINDOW_MESSAGES).map((m: any) => ({
        role: m.role,
        content: m.content,
      }));
    }

    const languageRule = LANGUAGE_RULES[safeLocale];
    const charGreeting = body?.greeting;

    const promptParts: string[] = [
      buildHotelSystemPrompt(hotelContext, todayDateStr, safeLocale),
      languageRule,
    ];

    if (memorySummary.trim().length > 0) {
      promptParts.push(
        `Conversation memory from earlier turns (verify live availability/prices via tools before quoting): ${memorySummary.trim()}`
      );
    }

    const customSystemPrompt = promptParts.join('\n\n');

    const hasAssistantOpening =
      limitedMessages.some((m) => m.role === 'assistant') ||
      storedMessages.some((m) => m.role === 'assistant');
    const openingMessages: OpenAIChatMessage[] =
      !hasAssistantOpening && typeof charGreeting === 'string' && charGreeting.trim()
        ? [{ role: 'assistant', content: charGreeting.trim() }]
        : [];

    const normalizedLimitedMessages: OpenAIChatMessage[] = limitedMessages
      .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .map((m) => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      }));

    const apiMessages: OpenAIChatMessage[] = [
      { role: 'system', content: customSystemPrompt },
      ...openingMessages,
      ...normalizedLimitedMessages,
    ];

    const targets = getTargets();

    for (const target of targets) {
      console.log(`Trying target [${target.name}] model=${target.model} (${target.baseUrl}) [hotel=${hotelContext.slug}]`);

      const result = await runTargetWithToolLoop(target, apiMessages, hotelContext.id);

      if (result.ok && result.content) {
        const cleanReply = sanitizeForeignCharacters(
          stripThinkingBlocks(result.content)
        ).trim();

        if (cleanReply.length === 0) {
          console.error(
            `Target [${target.name}] (${target.model}) returned empty content after sanitization, falling back.`
          );
          continue;
        }

        const {
          updatedRemaining: remainingMessages,
          finalLimit: limit,
          finalIsAnonymous: isAnonymous,
        } = await incrementUserQuota({
          userId,
          userDocRef,
          authEmail: authResult.email,
          defaultIsAnonymous: isAnonymousUser,
          todayDateStr,
        });

        await saveChatAndMaybeSummarize({
          chatDocRef,
          shouldSaveHistory,
          storedMessages,
          charGreeting,
          lastUserText,
          finalAssistantContent: cleanReply,
          prevTotalCount,
          chatDocExistedAndFresh,
          nextExpiresAtMs,
          summaryInProgressAt,
          lastSummarizedCount,
          memorySummary,
          locale: safeLocale,
          targets,
        });

        return NextResponse.json({
          reply: cleanReply,
          remainingMessages,
          limit,
          isAnonymous,
          hotelId: hotelContext.id,
          hotelSlug: hotelContext.slug,
          toolCallsUsed: result.toolCallsUsed,
        });
      }

      console.error(`Target [${target.name}] (${target.model}) failed (status ${result.status}):`, result.error);
    }

    console.error('All targets failed. Returning busy message.');
    return NextResponse.json(
      {
        error: 'All AI models are temporarily busy. Please try again in a moment.',
      },
      { status: 503 }
    );
  } catch (error) {
    console.error('Chat route error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
