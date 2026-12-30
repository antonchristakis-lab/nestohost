export type UserChatRole = 'anonymous' | 'free' | 'vip' | 'unlimited';

export interface StoredChatMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

export const MEMORY_WINDOW_MESSAGES = 15;
export const MEMORY_SUMMARY_INTERVAL = 12;
export const MAX_STORED_MESSAGES = 300;
export const SUMMARY_LOCK_MS = 60_000;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const RETENTION_DAYS_BY_ROLE: Record<UserChatRole, number> = {
  anonymous: 1,
  free: 30,
  vip: 90,
  unlimited: 90,
};

export function getEffectiveChatRole(
  isAnonymous: boolean,
  rawRole: unknown
): UserChatRole {
  if (isAnonymous) {
    return 'anonymous';
  }
  if (rawRole === 'vip' || rawRole === 'unlimited' || rawRole === 'free') {
    return rawRole;
  }
  return 'free';
}

export function getRetentionDaysForRole(role: UserChatRole): number {
  return RETENTION_DAYS_BY_ROLE[role];
}

export function computeExpiresAtMs(role: UserChatRole, nowMs: number = Date.now()): number {
  return nowMs + getRetentionDaysForRole(role) * MS_PER_DAY;
}

export function toMillis(value: unknown): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof value === 'string') {
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof value === 'object') {
    const maybeTs = value as { toMillis?: unknown; seconds?: unknown; _seconds?: unknown };
    if (typeof maybeTs.toMillis === 'function') {
      const ms = (maybeTs.toMillis as () => number)();
      return Number.isFinite(ms) ? ms : null;
    }
    if (typeof maybeTs.seconds === 'number' && Number.isFinite(maybeTs.seconds)) {
      return maybeTs.seconds * 1000;
    }
    if (typeof maybeTs._seconds === 'number' && Number.isFinite(maybeTs._seconds)) {
      return maybeTs._seconds * 1000;
    }
  }
  return null;
}

export function isChatExpired(expiresAt: unknown, nowMs: number = Date.now()): boolean {
  const expiresAtMs = toMillis(expiresAt);
  if (expiresAtMs === null) {
    return false;
  }
  return nowMs > expiresAtMs;
}

export function normalizeStoredMessages(raw: unknown): StoredChatMessage[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const result: StoredChatMessage[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const candidate = item as { role?: unknown; content?: unknown; timestamp?: unknown };
    if (candidate.role !== 'user' && candidate.role !== 'assistant') continue;
    if (typeof candidate.content !== 'string') continue;
    const content = candidate.content.trim();
    if (!content) continue;
    const ts = toMillis(candidate.timestamp) ?? Date.now();
    result.push({
      role: candidate.role,
      content,
      timestamp: ts,
    });
  }
  return result;
}
