import { Expense } from '../types';
import { formatMonthLabel, formatWeekday } from './dateUtils';
import { guessCategory } from './parser';
import { generateId } from './db';

function csvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function roundINR(value: number): number {
  return Math.round(value * 100) / 100;
}

export function buildExpensesCSV(expenses: Expense[]): string {
  const active = expenses
    .filter((e) => !e.deleted)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);

  const dayTotals = new Map<string, number>();
  const monthTotals = new Map<string, number>();

  for (const item of active) {
    const monthKey = item.date.slice(0, 7);
    dayTotals.set(item.date, (dayTotals.get(item.date) ?? 0) + item.amount);
    monthTotals.set(monthKey, (monthTotals.get(monthKey) ?? 0) + item.amount);
  }

  const seenDays = new Set<string>();
  const seenMonths = new Set<string>();

  const header = [
    'Month',
    'Date',
    'Day',
    'Item',
    'Category',
    'Amount (INR)',
    'Day Total (INR)',
    'Month Total (INR)',
  ].join(',');

  const rows = active.map((e) => {
    const monthKey = e.date.slice(0, 7);
    const isFirstOfMonth = !seenMonths.has(monthKey);
    const isFirstOfDay = !seenDays.has(e.date);
    const monthLabelCell = isFirstOfMonth ? csvCell(formatMonthLabel(monthKey)) : '';
    const dateCell = isFirstOfDay ? csvCell(e.date) : '';
    const dayNameCell = isFirstOfDay ? csvCell(formatWeekday(e.date)) : '';
    const dayCell = isFirstOfDay
      ? csvCell(roundINR(dayTotals.get(e.date) ?? 0))
      : '';
    const monthTotalCell = isFirstOfMonth
      ? csvCell(roundINR(monthTotals.get(monthKey) ?? 0))
      : '';

    seenDays.add(e.date);
    seenMonths.add(monthKey);

    return [
      monthLabelCell,
      dateCell,
      dayNameCell,
      csvCell(e.title),
      csvCell(e.category),
      csvCell(e.amount),
      dayCell,
      monthTotalCell,
    ].join(',');
  });

  return [header, ...rows].join('\n');
}

export function downloadBinaryFile(
  filename: string,
  bytes: Uint8Array,
  mimeType: string
): void {
  const copy = new Uint8Array(bytes);
  const blob = new Blob([copy], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function parseImportedJSON(rawJson: string): Expense[] {
  const data = JSON.parse(rawJson) as unknown;
  const list = Array.isArray(data)
    ? data
    : typeof data === 'object' && data !== null && Array.isArray((data as { expenses?: unknown }).expenses)
      ? (data as { expenses: unknown[] }).expenses
      : null;

  if (!list) {
    throw new Error('Invalid JSON backup file. Expected an expenses array.');
  }

  const now = Date.now();
  return list
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((item): Expense | null => {
      const title = String(item.title ?? '').trim();
      const date = String(item.date ?? '').trim();
      const amount = Number(item.amount);
      if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(amount) || amount <= 0) {
        return null;
      }
      const rawCat = typeof item.category === 'string' ? item.category.trim() : '';
      const category = rawCat || guessCategory(title);
      return {
        id: typeof item.id === 'string' && item.id ? item.id : generateId(),
        date,
        title,
        amount: Math.round(amount * 100) / 100,
        category,
        createdAt: typeof item.createdAt === 'number' ? item.createdAt : now,
        updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : now,
        deleted: Boolean(item.deleted),
      };
    })
    .filter((item): item is Expense => item !== null);
}
