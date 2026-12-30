import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const DATA_DIR = path.join(process.cwd(), 'data');
const STORE_FILE = path.join(DATA_DIR, 'chats-store.json');

export interface StoredAccount {
  id: string;
  username: string;
  pinHash: string | null;
  createdAt: number;
}

export interface StoredSession {
  id: string;
  accountId: string;
  title: string;
  messages: Array<{ id?: string; role: string; content: string; createdAt?: number }>;
  updatedAt: number;
}

interface StoreData {
  accounts: StoredAccount[];
  sessions: StoredSession[];
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readStore(): StoreData {
  ensureDataDir();
  if (!fs.existsSync(STORE_FILE)) {
    const initial: StoreData = { accounts: [], sessions: [] };
    fs.writeFileSync(STORE_FILE, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
  const raw = fs.readFileSync(STORE_FILE, 'utf-8');
  return JSON.parse(raw) as StoreData;
}

function writeStore(data: StoreData): void {
  ensureDataDir();
  const tmpFile = path.join(DATA_DIR, `.chats-store.tmp.${process.pid}.json`);
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpFile, STORE_FILE);
}

export function hashPin(pin: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pin, salt, 64).toString('hex');
  return { salt, hash };
}

export function verifyPin(pin: string, saltHash: string): boolean {
  const [salt, hash] = saltHash.split(':');
  const testHash = crypto.scryptSync(pin, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(testHash, 'hex'));
}

export function validateUsername(username: string): { valid: boolean; normalized?: string; error?: string } {
  const normalized = username.trim().toLowerCase();
  if (normalized.length < 3 || normalized.length > 24) {
    return { valid: false, error: 'Username must be 3-24 characters' };
  }
  if (!/^[a-z0-9_-]+$/.test(normalized)) {
    return { valid: false, error: 'Username can only contain lowercase letters, numbers, underscores, and hyphens' };
  }
  return { valid: true, normalized };
}

export function findAccount(username: string): StoredAccount | null {
  const store = readStore();
  return store.accounts.find(a => a.username === username) || null;
}

export function createAccount(username: string, pin?: string): StoredAccount {
  const store = readStore();
  if (store.accounts.find(a => a.username === username)) {
    throw new Error('Username already exists');
  }
  const account: StoredAccount = {
    id: crypto.randomUUID(),
    username,
    pinHash: null,
    createdAt: Date.now(),
  };
  if (pin) {
    const { salt, hash } = hashPin(pin);
    account.pinHash = `${salt}:${hash}`;
  }
  store.accounts.push(account);
  writeStore(store);
  return account;
}

export function authenticateAccount(username: string, pin?: string): StoredAccount | null {
  const store = readStore();
  const account = store.accounts.find(a => a.username === username);
  if (!account) return null;
  if (account.pinHash) {
    if (!pin) return null;
    if (!verifyPin(pin, account.pinHash)) return null;
  } else if (pin) {
    return null;
  }
  return account;
}

export function getAccountSessions(accountId: string): StoredSession[] {
  const store = readStore();
  return store.sessions
    .filter(s => s.accountId === accountId)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export function upsertSession(session: StoredSession): void {
  const store = readStore();
  const existingIndex = store.sessions.findIndex(s => s.id === session.id);
  if (existingIndex >= 0) {
    store.sessions[existingIndex] = session;
  } else {
    store.sessions.push(session);
  }
  writeStore(store);
}

export function deleteSession(sessionId: string): void {
  const store = readStore();
  store.sessions = store.sessions.filter(s => s.id !== sessionId);
  writeStore(store);
}

export function deleteAccount(accountId: string): void {
  const store = readStore();
  store.accounts = store.accounts.filter(a => a.id !== accountId);
  store.sessions = store.sessions.filter(s => s.accountId !== accountId);
  writeStore(store);
}