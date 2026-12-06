import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { Expense, ExpenseCategory } from '../types';
import {
  formatINR,
  formatMonthLabel,
  formatReadableDate,
  getMonthKey,
  getTodayKey,
  getYesterdayKey,
  shiftDateKey,
} from '../lib/dateUtils';
import { getCategoryStyle } from '../lib/categories';
import { guessCategory, parseQuickExpenseText } from '../lib/parser';

interface DailyViewProps {
  selectedDate: string;
  onSelectDate: (dateKey: string) => void;
  expenses: Expense[];
  categories: ExpenseCategory[];
  onAddCustomCategory: (name: string) => Promise<string>;
  onAddSingle: (input: {
    date: string;
    title: string;
    amount: number;
    category: ExpenseCategory;
  }) => Promise<void>;
  onAddBatch: (
    inputs: Array<{
      date: string;
      title: string;
      amount: number;
      category: ExpenseCategory;
    }>
  ) => Promise<void>;
  onUpdate: (
    id: string,
    patch: Partial<Pick<Expense, 'date' | 'title' | 'amount' | 'category'>>
  ) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onRestore: (id: string) => Promise<void>;
  onOpenMonthly: (monthKey: string) => void;
}

export function DailyView({
  selectedDate,
  onSelectDate,
  expenses,
  categories,
  onAddCustomCategory,
  onAddSingle,
  onAddBatch,
  onUpdate,
  onDelete,
  onRestore,
  onOpenMonthly,
}: DailyViewProps) {
  const [entryMode, setEntryMode] = useState<'single' | 'quick'>('single');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [manualCategory, setManualCategory] = useState<ExpenseCategory | null>(null);
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [customCategoryDraft, setCustomCategoryDraft] = useState('');
  const [quickText, setQuickText] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [undoItem, setUndoItem] = useState<Pick<Expense, 'id' | 'title' | 'amount'> | null>(
    null
  );

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editCategory, setEditCategory] = useState<ExpenseCategory>('Other');

  const dateInputRef = useRef<HTMLInputElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const undoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) {
        window.clearTimeout(undoTimerRef.current);
      }
    };
  }, []);

  const todayKey = getTodayKey();
  const yesterdayKey = getYesterdayKey();
  const selectedMonthKey = getMonthKey(selectedDate);

  const dayExpenses = useMemo(
    () => expenses.filter((e) => e.date === selectedDate),
    [expenses, selectedDate]
  );

  const dayTotal = useMemo(
    () => dayExpenses.reduce((sum, item) => sum + item.amount, 0),
    [dayExpenses]
  );

  const monthTotal = useMemo(
    () =>
      expenses
        .filter((e) => e.date.startsWith(selectedMonthKey))
        .reduce((sum, item) => sum + item.amount, 0),
    [expenses, selectedMonthKey]
  );

  const activeCategory = manualCategory ?? guessCategory(title);

  const parsedQuick = useMemo(
    () => parseQuickExpenseText(quickText, selectedDate),
    [quickText, selectedDate]
  );

  const quickTotal = useMemo(
    () => parsedQuick.items.reduce((sum, item) => sum + item.amount, 0),
    [parsedQuick.items]
  );

  // Top 4 frequent/recent items for 1-tap form prefill
  const frequentItems = useMemo(() => {
    const groups = new Map<
      string,
      { title: string; amount: number; category: ExpenseCategory; count: number; lastAt: number }
    >();
    for (const item of expenses) {
      const key = `${item.title.trim().toLowerCase()}__${item.amount}`;
      const existing = groups.get(key);
      if (existing) {
        existing.count += 1;
        if (item.createdAt > existing.lastAt) {
          existing.lastAt = item.createdAt;
        }
      } else {
        groups.set(key, {
          title: item.title,
          amount: item.amount,
          category: item.category,
          count: 1,
          lastAt: item.createdAt,
        });
      }
    }
    return Array.from(groups.values())
      .sort((a, b) => b.count - a.count || b.lastAt - a.lastAt)
      .slice(0, 4);
  }, [expenses]);

  function showToast(msg: string) {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 2600);
  }

  async function handleDeleteWithUndo(item: Expense) {
    await onDelete(item.id);
    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
    }
    setUndoItem({ id: item.id, title: item.title, amount: item.amount });
    undoTimerRef.current = window.setTimeout(() => {
      setUndoItem(null);
    }, 5000);
  }

  async function handleUndoDelete() {
    if (!undoItem) return;
    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
    }
    const target = undoItem;
    setUndoItem(null);
    await onRestore(target.id);
    showToast(`Restored "${target.title}"`);
  }

  async function handleSingleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanTitle = title.trim();
    const numericAmount = Number(amount);
    if (!cleanTitle || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      return;
    }

    setIsSaving(true);
    try {
      await onAddSingle({
        date: selectedDate,
        title: cleanTitle,
        amount: numericAmount,
        category: activeCategory,
      });
      setTitle('');
      setAmount('');
      setManualCategory(null);
      showToast(`Added "${cleanTitle}" (${formatINR(numericAmount)})`);
      titleInputRef.current?.focus();
    } finally {
      setIsSaving(false);
    }
  }

  async function handleQuickSubmit() {
    if (parsedQuick.items.length === 0) return;
    setIsSaving(true);
    try {
      const itemsToAdd = parsedQuick.items.map((item) => ({
        date: item.date,
        title: item.title,
        amount: item.amount,
        category: item.category,
      }));
      await onAddBatch(itemsToAdd);
      const firstDate = itemsToAdd[0].date;
      if (firstDate !== selectedDate && itemsToAdd.every((i) => i.date === firstDate)) {
        onSelectDate(firstDate);
      }
      setQuickText('');
      showToast(
        `Added ${itemsToAdd.length} item${itemsToAdd.length > 1 ? 's' : ''} (${formatINR(quickTotal)})`
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function handleSaveCustomCategory() {
    const clean = customCategoryDraft.trim();
    if (!clean) return;
    const canonical = await onAddCustomCategory(clean);
    setManualCategory(canonical);
    setCustomCategoryDraft('');
    setShowCustomInput(false);
  }

  function startEdit(item: Expense) {
    setEditingId(item.id);
    setEditTitle(item.title);
    setEditAmount(String(item.amount));
    setEditDate(item.date);
    setEditCategory(item.category);
  }

  async function saveEdit(id: string) {
    const cleanTitle = editTitle.trim();
    const numericAmount = Number(editAmount);
    if (!cleanTitle || !Number.isFinite(numericAmount) || numericAmount <= 0 || !editDate) {
      return;
    }
    await onUpdate(id, {
      title: cleanTitle,
      amount: numericAmount,
      date: editDate,
      category: editCategory,
    });
    setEditingId(null);
    showToast('Updated expense');
  }

  function openNativeDatePicker() {
    const el = dateInputRef.current;
    if (!el) return;
    if (typeof el.showPicker === 'function') {
      try {
        el.showPicker();
        return;
      } catch {
        // Fallback to focus/click below
      }
    }
    el.focus();
    el.click();
  }

  return (
    <div className="space-y-4">
      {/* Date Navigation & Picker */}
      <section className="rounded-2xl border border-white/10 bg-[#11182A] p-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onSelectDate(shiftDateKey(selectedDate, -1))}
            aria-label="Previous day"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/5 text-slate-300 active:scale-95 active:bg-white/10"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <div className="relative flex-1">
            <button
              type="button"
              onClick={openNativeDatePicker}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#090D18] px-3 py-2.5 text-sm font-semibold text-white active:bg-white/5"
            >
              <Calendar className="h-4 w-4 text-indigo-400" />
              <span>{formatReadableDate(selectedDate)}</span>
            </button>
            <input
              ref={dateInputRef}
              type="date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) onSelectDate(e.target.value);
              }}
              aria-label="Pick expense date"
              className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
            />
          </div>

          <button
            type="button"
            onClick={() => onSelectDate(shiftDateKey(selectedDate, 1))}
            aria-label="Next day"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/5 text-slate-300 active:scale-95 active:bg-white/10"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSelectDate(todayKey)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                selectedDate === todayKey
                  ? 'bg-indigo-500 text-white shadow-[0_2px_10px_rgba(99,102,241,0.35)]'
                  : 'bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => onSelectDate(yesterdayKey)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                selectedDate === yesterdayKey
                  ? 'bg-indigo-500 text-white shadow-[0_2px_10px_rgba(99,102,241,0.35)]'
                  : 'bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              Yesterday
            </button>
          </div>
          <span className="text-xs text-slate-400">Tap date to jump</span>
        </div>
      </section>

      {/* Day & Month Total Hero Strip */}
      <section className="rounded-3xl border border-indigo-400/30 bg-gradient-to-br from-indigo-950 via-[#181B3A] to-[#0E1326] p-4 text-white shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-indigo-200/80">
              Day Total • {dayExpenses.length} item{dayExpenses.length === 1 ? '' : 's'}
            </p>
            <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums text-white">
              {formatINR(dayTotal)}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onOpenMonthly(selectedMonthKey)}
            className="rounded-2xl border border-white/10 bg-white/8 px-3 py-2 text-right backdrop-blur-xs transition active:scale-95"
          >
            <p className="text-[11px] font-medium text-slate-300">
              {formatMonthLabel(selectedMonthKey)}
            </p>
            <p className="text-base font-bold tabular-nums text-indigo-300">
              {formatINR(monthTotal)}
            </p>
          </button>
        </div>
      </section>

      {/* Feedback & Undo Toasts */}
      {undoItem && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-indigo-400/30 bg-[#1B243B] px-3.5 py-2.5 text-xs text-slate-100 shadow-sm">
          <span className="truncate">
            Deleted &ldquo;{undoItem.title}&rdquo; ({formatINR(undoItem.amount)})
          </span>
          <button
            type="button"
            onClick={() => void handleUndoDelete()}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-indigo-500 px-2.5 py-1 font-semibold text-white active:scale-95"
          >
            <RotateCcw className="h-3 w-3" />
            Undo
          </button>
        </div>
      )}

      {feedback && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-950/90 px-3.5 py-2.5 text-xs font-medium text-emerald-100 shadow-sm">
          <span>{feedback}</span>
          <Check className="h-4 w-4 text-emerald-400" />
        </div>
      )}

      {/* Entry Card */}
      <section className="rounded-3xl border border-white/10 bg-[#11182A] p-3.5">
        <div className="mb-3 grid grid-cols-2 gap-1.5 rounded-2xl bg-[#090D18] p-1">
          <button
            type="button"
            onClick={() => setEntryMode('single')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
              entryMode === 'single'
                ? 'bg-[#1C2742] text-indigo-300 shadow-xs'
                : 'text-slate-400'
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            Quick Form
          </button>
          <button
            type="button"
            onClick={() => setEntryMode('quick')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
              entryMode === 'quick'
                ? 'bg-[#1C2742] text-indigo-300 shadow-xs'
                : 'text-slate-400'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            Quick Paste / Notes
          </button>
        </div>

        {entryMode === 'single' ? (
          <form onSubmit={handleSingleSubmit} className="space-y-3">
            {!title.trim() && frequentItems.length > 0 && (
              <div>
                <p className="mb-1 text-[11px] font-medium text-slate-400">
                  Quick Repeat
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {frequentItems.map((f) => (
                    <button
                      key={`${f.title}-${f.amount}`}
                      type="button"
                      onClick={() => {
                        setTitle(f.title);
                        setAmount(String(f.amount));
                        setManualCategory(f.category);
                      }}
                      className="max-w-full truncate rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:bg-white/10 active:scale-95"
                    >
                      {f.title} · {formatINR(f.amount)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-12 gap-2">
              <div className="col-span-7">
                <label className="mb-1 block text-[11px] font-medium text-slate-400">
                  Item / Description
                </label>
                <input
                  ref={titleInputRef}
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. bus ticket chennai"
                  required
                  className="w-full rounded-2xl border border-white/10 bg-[#090D18] px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none"
                />
              </div>

              <div className="col-span-5">
                <label className="mb-1 block text-[11px] font-medium text-slate-400">
                  Amount (₹)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="220"
                  required
                  className="w-full rounded-2xl border border-white/10 bg-[#090D18] px-3 py-2.5 text-sm font-semibold tabular-nums text-slate-100 placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-400">Category</span>
                {!manualCategory && title.trim() && (
                  <span className="flex items-center gap-1 text-[11px] text-indigo-300">
                    <Sparkles className="h-3 w-3" />
                    Auto: {activeCategory}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {categories.map((cat) => {
                  const selected = activeCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() =>
                        setManualCategory(manualCategory === cat ? null : cat)
                      }
                      className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                        selected
                          ? 'border-indigo-400 bg-indigo-500 text-white shadow-[0_2px_8px_rgba(99,102,241,0.35)]'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setShowCustomInput((v) => !v)}
                  className="rounded-full border border-dashed border-indigo-400/50 bg-indigo-500/10 px-2.5 py-1 text-xs font-medium text-indigo-300 hover:bg-indigo-500/20"
                >
                  + Custom
                </button>
              </div>
              {showCustomInput && (
                <div className="mt-2 flex items-center gap-1.5">
                  <input
                    type="text"
                    value={customCategoryDraft}
                    onChange={(e) => setCustomCategoryDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleSaveCustomCategory();
                      }
                    }}
                    placeholder="e.g. Gifts, Gym, Parents"
                    maxLength={24}
                    className="flex-1 rounded-xl border border-white/10 bg-[#090D18] px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveCustomCategory()}
                    disabled={!customCategoryDraft.trim()}
                    className="rounded-xl bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    Add
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowCustomInput(false);
                      setCustomCategoryDraft('');
                    }}
                    className="rounded-xl bg-white/5 px-2.5 py-1.5 text-xs text-slate-300"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={isSaving || !title.trim() || !amount}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-500 to-violet-500 py-3 text-sm font-semibold text-white shadow-[0_4px_16px_rgba(99,102,241,0.35)] transition active:scale-[0.99] disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Add Expense
            </button>
          </form>
        ) : (
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                Type or paste lines (supports date headers like <code>dec1</code> and{' '}
                <code>item - amount</code>)
              </label>
              <textarea
                rows={5}
                value={quickText}
                onChange={(e) => setQuickText(e.target.value)}
                placeholder={
                  'dec1\nbus ticket chennai - 220\nbus ticket kilambakkam - perugudi-40\nbed sheet cost - 449\nclips cost-49\nSnacks cost -20'
                }
                className="w-full rounded-2xl border border-white/10 bg-[#090D18] p-3 text-sm leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none"
              />
            </div>

            {quickText.trim() && (
              <div className="rounded-2xl border border-white/10 bg-[#090D18] p-3">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
                  <span>
                    {parsedQuick.items.length} item
                    {parsedQuick.items.length === 1 ? '' : 's'} detected
                  </span>
                  <span className="text-indigo-300 tabular-nums">
                    Total: {formatINR(quickTotal)}
                  </span>
                </div>

                {parsedQuick.items.length > 0 && (
                  <ul className="mt-2 max-h-36 space-y-1 overflow-y-auto text-xs">
                    {parsedQuick.items.map((item) => (
                      <li
                        key={`${item.lineNumber}-${item.title}`}
                        className="flex items-center justify-between gap-2 text-slate-300"
                      >
                        <span className="truncate">
                          <span className="text-[10px] text-slate-500">
                            [{item.date.slice(5)}]
                          </span>{' '}
                          {item.title}
                        </span>
                        <span className="shrink-0 font-semibold text-white tabular-nums">
                          {formatINR(item.amount)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                {parsedQuick.unparsedLines.length > 0 && (
                  <p className="mt-2 text-[11px] text-amber-300">
                    Skipped {parsedQuick.unparsedLines.length} line(s) without an amount.
                  </p>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={handleQuickSubmit}
              disabled={isSaving || parsedQuick.items.length === 0}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-500 to-violet-500 py-3 text-sm font-semibold text-white shadow-[0_4px_16px_rgba(99,102,241,0.35)] transition active:scale-[0.99] disabled:opacity-50"
            >
              <Check className="h-4 w-4" />
              Add All ({parsedQuick.items.length})
            </button>
          </div>
        )}
      </section>

      {/* Day Expenses List */}
      <section className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Expenses on this day
          </h2>
          {dayExpenses.length > 0 && (
            <span className="text-xs font-semibold text-indigo-300 tabular-nums">
              {formatINR(dayTotal)}
            </span>
          )}
        </div>

        {dayExpenses.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 bg-[#11182A]/60 p-6 text-center">
            <p className="text-sm font-medium text-slate-300">
              No expenses recorded for {formatReadableDate(selectedDate)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Use Quick Form or Quick Paste above to add expenses in seconds.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {dayExpenses.map((item) => {
              const isEditing = editingId === item.id;
              const style = getCategoryStyle(item.category);

              if (isEditing) {
                return (
                  <div
                    key={item.id}
                    className="space-y-2.5 rounded-2xl bg-[#11182A] p-3.5 ring-2 ring-indigo-500"
                  >
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-[#090D18] px-3 py-2 text-sm text-slate-100 focus:border-indigo-400 focus:outline-none"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        value={editAmount}
                        onChange={(e) => setEditAmount(e.target.value)}
                        className="w-full rounded-xl border border-white/10 bg-[#090D18] px-3 py-2 text-sm font-semibold tabular-nums text-slate-100 focus:border-indigo-400 focus:outline-none"
                      />
                      <input
                        type="date"
                        value={editDate}
                        onChange={(e) => setEditDate(e.target.value)}
                        className="w-full rounded-xl border border-white/10 bg-[#090D18] px-2.5 py-2 text-xs text-slate-100 focus:border-indigo-400 focus:outline-none"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {categories.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setEditCategory(cat)}
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                            editCategory === cat
                              ? 'border-indigo-400 bg-indigo-500 text-white'
                              : 'border-white/10 bg-white/5 text-slate-300'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="flex items-center gap-1 rounded-lg bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-300"
                      >
                        <X className="h-3.5 w-3.5" />
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => saveEdit(item.id)}
                        className="flex items-center gap-1 rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Save
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#11182A] px-3.5 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-100">
                      {item.title}
                    </p>
                    <span
                      className={`mt-1 inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold ${style.badge}`}
                    >
                      {item.category}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-base font-bold text-white tabular-nums">
                      {formatINR(item.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      aria-label={`Edit ${item.title}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-slate-100"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteWithUndo(item)}
                      aria-label={`Delete ${item.title}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
