import { openDB, DBSchema, IDBPDatabase } from 'idb';
import { Expense, ExpenseCategory, SyncSettings } from '../types';

interface ExpenseDB extends DBSchema {
  expenses: {
    key: string;
    value: Expense;
    indexes: { 'by-date': string };
  };
  meta: {
    key: string;
    value: { key: string; value: unknown };
  };
}

const DB_NAME = 'spendlog-db';
const DB_VERSION = 1;
const SYNC_SETTINGS_KEY = 'sync-settings';

let dbPromise: Promise<IDBPDatabase<ExpenseDB>> | null = null;

function getDB(): Promise<IDBPDatabase<ExpenseDB>> {
  if (!dbPromise) {
    dbPromise = openDB<ExpenseDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('expenses')) {
          const store = db.createObjectStore('expenses', { keyPath: 'id' });
          store.createIndex('by-date', 'date');
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
      },
    });
  }
  return dbPromise;
}

/** Works both on HTTPS (crypto.randomUUID) and local LAN HTTP testing. */
export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const randomPart = Math.random().toString(36).slice(2, 10);
  const timePart = Date.now().toString(36);
  return `exp_${timePart}_${randomPart}`;
}

export async function getAllExpenses(includeDeleted = false): Promise<Expense[]> {
  const db = await getDB();
  const all = await db.getAll('expenses');
  const filtered = includeDeleted ? all : all.filter((e) => !e.deleted);
  return filtered.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.createdAt - a.createdAt;
  });
}

export async function addExpense(input: {
  date: string;
  title: string;
  amount: number;
  category: ExpenseCategory;
}): Promise<Expense> {
  const now = Date.now();
  const expense: Expense = {
    id: generateId(),
    date: input.date,
    title: input.title.trim(),
    amount: Math.round(input.amount * 100) / 100,
    category: input.category,
    createdAt: now,
    updatedAt: now,
    deleted: false,
  };
  const db = await getDB();
  await db.put('expenses', expense);
  return expense;
}

export async function addExpensesBatch(
  inputs: Array<{
    date: string;
    title: string;
    amount: number;
    category: ExpenseCategory;
  }>
): Promise<Expense[]> {
  const db = await getDB();
  const tx = db.transaction('expenses', 'readwrite');
  const baseNow = Date.now();
  const created: Expense[] = [];

  for (let i = 0; i < inputs.length; i++) {
    const input = inputs[i];
    const expense: Expense = {
      id: generateId(),
      date: input.date,
      title: input.title.trim(),
      amount: Math.round(input.amount * 100) / 100,
      category: input.category,
      createdAt: baseNow + i,
      updatedAt: baseNow + i,
      deleted: false,
    };
    await tx.store.put(expense);
    created.push(expense);
  }
  await tx.done;
  return created;
}

export async function updateExpense(
  id: string,
  patch: Partial<Pick<Expense, 'date' | 'title' | 'amount' | 'category'>>
): Promise<Expense | null> {
  const db = await getDB();
  const existing = await db.get('expenses', id);
  if (!existing) return null;

  const updated: Expense = {
    ...existing,
    ...patch,
    title: patch.title !== undefined ? patch.title.trim() : existing.title,
    amount:
      patch.amount !== undefined
        ? Math.round(patch.amount * 100) / 100
        : existing.amount,
    updatedAt: Date.now(),
  };
  await db.put('expenses', updated);
  return updated;
}

export async function softDeleteExpense(id: string): Promise<void> {
  const db = await getDB();
  const existing = await db.get('expenses', id);
  if (!existing) return;
  await db.put('expenses', {
    ...existing,
    deleted: true,
    updatedAt: Date.now(),
  });
}

export async function restoreExpense(id: string): Promise<void> {
  const db = await getDB();
  const existing = await db.get('expenses', id);
  if (!existing) return;
  await db.put('expenses', {
    ...existing,
    deleted: false,
    updatedAt: Date.now(),
  });
}

export async function replaceAllExpenses(expenses: Expense[]): Promise<void> {
  const db = await getDB();
  const tx = db.transaction('expenses', 'readwrite');
  await tx.store.clear();
  for (const item of expenses) {
    await tx.store.put(item);
  }
  await tx.done;
}

export async function upsertExpenses(expenses: Expense[]): Promise<void> {
  const db = await getDB();
  const tx = db.transaction('expenses', 'readwrite');
  for (const item of expenses) {
    await tx.store.put(item);
  }
  await tx.done;
}

export function mergeExpenseLists(local: Expense[], remote: Expense[]): Expense[] {
  const map = new Map<string, Expense>();

  for (const item of local) {
    map.set(item.id, item);
  }

  for (const remoteItem of remote) {
    const localItem = map.get(remoteItem.id);
    if (!localItem || remoteItem.updatedAt > localItem.updatedAt) {
      map.set(remoteItem.id, remoteItem);
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.createdAt - a.createdAt;
  });
}

const DEFAULT_SYNC_SETTINGS: SyncSettings = {
  githubToken: '',
  gistId: '',
  autoSync: true,
  lastSyncedAt: null,
};

export async function getSyncSettings(): Promise<SyncSettings> {
  const db = await getDB();
  const record = await db.get('meta', SYNC_SETTINGS_KEY);
  if (!record || typeof record.value !== 'object' || record.value === null) {
    return DEFAULT_SYNC_SETTINGS;
  }
  return {
    ...DEFAULT_SYNC_SETTINGS,
    ...(record.value as Partial<SyncSettings>),
  };
}

export async function saveSyncSettings(settings: SyncSettings): Promise<void> {
  const db = await getDB();
  await db.put('meta', { key: SYNC_SETTINGS_KEY, value: settings });
}

const CUSTOM_CATEGORIES_KEY = 'custom-categories';

export async function getCustomCategories(): Promise<string[]> {
  const db = await getDB();
  const record = await db.get('meta', CUSTOM_CATEGORIES_KEY);
  if (!record || !Array.isArray(record.value)) {
    return [];
  }
  return record.value.filter(
    (c): c is string => typeof c === 'string' && c.trim().length > 0
  );
}

export async function saveCustomCategories(categories: string[]): Promise<void> {
  const db = await getDB();
  await db.put('meta', { key: CUSTOM_CATEGORIES_KEY, value: categories });
}

const MONTHLY_BUDGET_KEY = 'monthly-budget';

export async function getMonthlyBudget(): Promise<number | null> {
  const db = await getDB();
  const record = await db.get('meta', MONTHLY_BUDGET_KEY);
  if (!record || typeof record.value !== 'number' || !Number.isFinite(record.value) || record.value <= 0) {
    return null;
  }
  return record.value;
}

export async function saveMonthlyBudget(budget: number | null): Promise<void> {
  const db = await getDB();
  await db.put('meta', { key: MONTHLY_BUDGET_KEY, value: budget });
}
