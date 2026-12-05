export const EXPENSE_CATEGORIES = [
  'Food',
  'Snacks',
  'Travel',
  'Rent',
  'Home',
  'Personal',
  'Entertainment',
  'Bills',
  'Shopping',
  'Health',
  'Other',
] as const;

export type DefaultExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
export type ExpenseCategory = DefaultExpenseCategory | (string & {});

export interface Expense {
  id: string;
  /** Local ISO date string: YYYY-MM-DD */
  date: string;
  title: string;
  amount: number;
  category: ExpenseCategory;
  createdAt: number;
  updatedAt: number;
  deleted?: boolean;
}

export interface SyncSettings {
  githubToken: string;
  gistId: string;
  autoSync: boolean;
  lastSyncedAt: number | null;
}

export interface ParsedExpenseLine {
  lineNumber: number;
  raw: string;
  date: string;
  title: string;
  amount: number;
  category: ExpenseCategory;
}
