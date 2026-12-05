import { useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  Pencil,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { Expense, ExpenseCategory } from '../types';
import {
  formatINR,
  formatMonthLabel,
  formatShortDate,
  getDaysInMonth,
  getFirstWeekdayOfMonth,
  getTodayKey,
  shiftMonthKey,
} from '../lib/dateUtils';
import { getCategoryStyle } from '../lib/categories';

interface MonthlyViewProps {
  selectedMonth: string;
  onSelectMonth: (monthKey: string) => void;
  expenses: Expense[];
  monthlyBudget: number | null;
  onSaveMonthlyBudget: (budget: number | null) => Promise<void>;
  onJumpToDate: (dateKey: string) => void;
}

export function MonthlyView({
  selectedMonth,
  onSelectMonth,
  expenses,
  monthlyBudget,
  onSaveMonthlyBudget,
  onJumpToDate,
}: MonthlyViewProps) {
  const [subTab, setSubTab] = useState<'days' | 'calendar' | 'categories'>('days');
  const [expandedDate, setExpandedDate] = useState<string | null>(null);
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState('');
  const monthInputRef = useRef<HTMLInputElement>(null);

  const monthExpenses = useMemo(
    () => expenses.filter((e) => e.date.startsWith(selectedMonth)),
    [expenses, selectedMonth]
  );

  const monthTotal = useMemo(
    () => monthExpenses.reduce((sum, e) => sum + e.amount, 0),
    [monthExpenses]
  );

  const dailyGroups = useMemo(() => {
    const map = new Map<string, { date: string; total: number; items: Expense[] }>();
    for (const item of monthExpenses) {
      const existing = map.get(item.date);
      if (existing) {
        existing.total += item.amount;
        existing.items.push(item);
      } else {
        map.set(item.date, { date: item.date, total: item.amount, items: [item] });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [monthExpenses]);

  const dailyTotalsByDayNum = useMemo(() => {
    const map = new Map<number, { dateKey: string; total: number }>();
    for (const group of dailyGroups) {
      const dayNum = Number(group.date.slice(8, 10));
      map.set(dayNum, { dateKey: group.date, total: group.total });
    }
    return map;
  }, [dailyGroups]);

  const categoryTotals = useMemo(() => {
    const map = new Map<ExpenseCategory, number>();
    for (const item of monthExpenses) {
      map.set(item.category, (map.get(item.category) ?? 0) + item.amount);
    }
    return Array.from(map.entries())
      .map(([category, total]) => ({
        category,
        total,
        percent: monthTotal > 0 ? Math.round((total / monthTotal) * 100) : 0,
      }))
      .sort((a, b) => b.total - a.total);
  }, [monthExpenses, monthTotal]);

  const highestDay = useMemo(() => {
    if (dailyGroups.length === 0) return null;
    return dailyGroups.reduce((max, g) => (g.total > max.total ? g : max), dailyGroups[0]);
  }, [dailyGroups]);

  const avgPerActiveDay = dailyGroups.length > 0 ? monthTotal / dailyGroups.length : 0;
  const topCategory = categoryTotals[0] ?? null;

  const rentTotal = useMemo(
    () =>
      monthExpenses
        .filter((e) => e.category.toLowerCase() === 'rent')
        .reduce((sum, e) => sum + e.amount, 0),
    [monthExpenses]
  );

  const prevMonthKey = useMemo(() => shiftMonthKey(selectedMonth, -1), [selectedMonth]);
  const prevMonthTotal = useMemo(
    () =>
      expenses
        .filter((e) => e.date.startsWith(prevMonthKey))
        .reduce((sum, e) => sum + e.amount, 0),
    [expenses, prevMonthKey]
  );

  const prevMonthShort = useMemo(() => {
    const [y, m] = prevMonthKey.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'short' });
  }, [prevMonthKey]);

  const monthDiff = monthTotal - prevMonthTotal;
  const budgetPercent =
    monthlyBudget && monthlyBudget > 0
      ? Math.min(100, Math.round((monthTotal / monthlyBudget) * 100))
      : 0;
  const budgetRemaining = monthlyBudget ? monthlyBudget - monthTotal : 0;

  const daysInMonth = getDaysInMonth(selectedMonth);
  const firstWeekday = getFirstWeekdayOfMonth(selectedMonth);
  const todayKey = getTodayKey();

  async function handleSaveBudgetSubmit(e: React.FormEvent) {
    e.preventDefault();
    const numeric = Number(budgetDraft);
    if (!budgetDraft.trim()) {
      await onSaveMonthlyBudget(null);
      setEditingBudget(false);
      return;
    }
    if (!Number.isFinite(numeric) || numeric <= 0) return;
    await onSaveMonthlyBudget(Math.round(numeric));
    setEditingBudget(false);
  }

  function openMonthPicker() {
    const el = monthInputRef.current;
    if (!el) return;
    if (typeof el.showPicker === 'function') {
      try {
        el.showPicker();
        return;
      } catch {
        // fallback below
      }
    }
    el.focus();
    el.click();
  }

  return (
    <div className="space-y-4">
      {/* Month Switcher */}
      <section className="rounded-2xl bg-white p-3 shadow-xs ring-1 ring-slate-200/80">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onSelectMonth(shiftMonthKey(selectedMonth, -1))}
            aria-label="Previous month"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700 active:scale-95"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <div className="relative flex-1">
            <button
              type="button"
              onClick={openMonthPicker}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-sm font-semibold text-slate-800 ring-1 ring-slate-200"
            >
              <CalendarDays className="h-4 w-4 text-teal-600" />
              <span>{formatMonthLabel(selectedMonth)}</span>
            </button>
            <input
              ref={monthInputRef}
              type="month"
              value={selectedMonth}
              onChange={(e) => {
                if (e.target.value) onSelectMonth(e.target.value);
              }}
              aria-label="Pick month"
              className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
            />
          </div>

          <button
            type="button"
            onClick={() => onSelectMonth(shiftMonthKey(selectedMonth, 1))}
            aria-label="Next month"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700 active:scale-95"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </section>

      {/* Month Hero Total */}
      <section className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-teal-900 p-4 text-white shadow-sm">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-300">
              {formatMonthLabel(selectedMonth)} Total
            </p>
            <div className="mt-1 flex flex-wrap items-baseline gap-2">
              <p className="text-3xl font-bold tracking-tight tabular-nums">
                {formatINR(monthTotal)}
              </p>
              {prevMonthTotal > 0 && monthTotal > 0 && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    monthDiff <= 0
                      ? 'bg-emerald-500/20 text-emerald-200'
                      : 'bg-amber-500/20 text-amber-200'
                  }`}
                >
                  {monthDiff <= 0 ? (
                    <TrendingDown className="h-3 w-3" />
                  ) : (
                    <TrendingUp className="h-3 w-3" />
                  )}
                  {monthDiff === 0
                    ? `Same as ${prevMonthShort}`
                    : `${formatINR(Math.abs(monthDiff))} ${
                        monthDiff < 0 ? 'less' : 'more'
                      } vs ${prevMonthShort}`}
                </span>
              )}
            </div>
            {rentTotal > 0 && (
              <p className="mt-1 text-xs text-teal-200">
                Excl. Rent: <span className="font-semibold tabular-nums">{formatINR(monthTotal - rentTotal)}</span>
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setBudgetDraft(monthlyBudget ? String(monthlyBudget) : '');
              setEditingBudget((v) => !v);
            }}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-white/15"
          >
            <Pencil className="h-3 w-3" />
            {monthlyBudget ? 'Budget' : 'Set Budget'}
          </button>
        </div>

        {editingBudget && (
          <form
            onSubmit={handleSaveBudgetSubmit}
            className="mt-3 flex items-center gap-1.5 rounded-xl bg-white/10 p-2"
          >
            <input
              type="number"
              inputMode="decimal"
              min="1"
              value={budgetDraft}
              onChange={(e) => setBudgetDraft(e.target.value)}
              placeholder="Monthly budget (₹), blank to clear"
              className="flex-1 rounded-lg bg-slate-900/60 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-400 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-teal-500 px-2.5 py-1.5 text-xs font-semibold text-white"
            >
              <Check className="h-3.5 w-3.5" />
              Save
            </button>
          </form>
        )}

        {monthlyBudget && monthlyBudget > 0 && !editingBudget && (
          <div className="mt-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300">
                {budgetRemaining >= 0
                  ? `${formatINR(budgetRemaining)} left of ${formatINR(monthlyBudget)}`
                  : `Over budget by ${formatINR(Math.abs(budgetRemaining))}`}
              </span>
              <span className="font-semibold tabular-nums text-slate-200">
                {Math.round((monthTotal / monthlyBudget) * 100)}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
              <div
                className={`h-full rounded-full transition-all ${
                  monthTotal > monthlyBudget
                    ? 'bg-rose-400'
                    : budgetPercent >= 80
                      ? 'bg-amber-400'
                      : 'bg-emerald-400'
                }`}
                style={{ width: `${Math.max(budgetPercent, monthTotal > 0 ? 4 : 0)}%` }}
              />
            </div>
          </div>
        )}

        <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-white/10 p-2.5 text-center">
          <div className="min-w-0">
            <p className="text-[10px] uppercase text-slate-300">Top Spend</p>
            <p className="truncate text-sm font-bold">
              {topCategory ? topCategory.category : '—'}
            </p>
            <p className="text-[10px] text-slate-300 tabular-nums">
              {topCategory ? `${formatINR(topCategory.total)} (${topCategory.percent}%)` : 'No data'}
            </p>
          </div>
          <div>
            <p className="text-[10px] uppercase text-slate-300">Active Avg</p>
            <p className="text-sm font-bold tabular-nums">{formatINR(avgPerActiveDay)}</p>
            <p className="text-[10px] text-slate-300">
              {dailyGroups.length} day{dailyGroups.length === 1 ? '' : 's'}
            </p>
          </div>
          <div>
            <p className="text-[10px] uppercase text-slate-300">Peak Day</p>
            <p className="text-sm font-bold tabular-nums">
              {highestDay ? formatINR(highestDay.total) : '₹0'}
            </p>
            <p className="text-[10px] text-slate-300">
              {highestDay ? formatShortDate(highestDay.date) : '—'}
            </p>
          </div>
        </div>
      </section>

      {/* View Mode Selector */}
      <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-200/70 p-1">
        {(
          [
            ['days', 'Day-by-Day'],
            ['calendar', 'Calendar'],
            ['categories', 'Categories'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              subTab === id ? 'bg-white text-teal-700 shadow-xs' : 'text-slate-600'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Sub-Views */}
      {subTab === 'days' && (
        <section className="space-y-2">
          {dailyGroups.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 p-6 text-center">
              <p className="text-sm font-medium text-slate-600">
                No expenses recorded in {formatMonthLabel(selectedMonth)}.
              </p>
            </div>
          ) : (
            dailyGroups.map((group) => {
              const isExpanded = expandedDate === group.date;
              return (
                <div
                  key={group.date}
                  className="overflow-hidden rounded-2xl bg-white shadow-xs ring-1 ring-slate-200/80"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedDate(isExpanded ? null : group.date)
                    }
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-slate-50"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {formatShortDate(group.date)}
                      </p>
                      <p className="text-xs text-slate-500">
                        {group.items.length} item{group.items.length === 1 ? '' : 's'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-base font-bold text-teal-700 tabular-nums">
                        {formatINR(group.total)}
                      </span>
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4 text-slate-400" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-slate-400" />
                      )}
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-2.5">
                      <ul className="space-y-1.5">
                        {group.items.map((item) => (
                          <li
                            key={item.id}
                            className="flex items-center justify-between text-xs text-slate-700"
                          >
                            <span className="truncate pr-2">{item.title}</span>
                            <span className="shrink-0 font-semibold tabular-nums">
                              {formatINR(item.amount)}
                            </span>
                          </li>
                        ))}
                      </ul>
                      <button
                        type="button"
                        onClick={() => onJumpToDate(group.date)}
                        className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-teal-700"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Open / Edit this day
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </section>
      )}

      {subTab === 'calendar' && (
        <section className="rounded-2xl bg-white p-3.5 shadow-xs ring-1 ring-slate-200/80">
          <div className="mb-2 grid grid-cols-7 text-center text-[11px] font-semibold text-slate-400">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: firstWeekday }).map((_, idx) => (
              <div key={`empty-${idx}`} className="h-14 rounded-lg bg-slate-50/50" />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const dayNum = idx + 1;
              const dateKey = `${selectedMonth}-${String(dayNum).padStart(2, '0')}`;
              const info = dailyTotalsByDayNum.get(dayNum);
              const isToday = dateKey === todayKey;

              return (
                <button
                  key={dateKey}
                  type="button"
                  onClick={() => onJumpToDate(dateKey)}
                  className={`flex h-14 flex-col items-center justify-between rounded-xl border p-1 text-center transition active:scale-95 ${
                    info
                      ? 'border-teal-200 bg-teal-50/70'
                      : 'border-slate-100 bg-white'
                  } ${isToday ? 'ring-2 ring-teal-600' : ''}`}
                >
                  <span
                    className={`text-[11px] font-semibold ${
                      isToday ? 'text-teal-700' : 'text-slate-700'
                    }`}
                  >
                    {dayNum}
                  </span>
                  {info ? (
                    <span className="max-w-full truncate text-[10px] font-bold text-teal-800 tabular-nums">
                      ₹{Math.round(info.total)}
                    </span>
                  ) : (
                    <span className="text-[10px] text-slate-300">-</span>
                  )}
                </button>
              );
            })}
          </div>
          <p className="mt-2.5 text-center text-[11px] text-slate-400">
            Tap any date cell to view or add expenses for that day.
          </p>
        </section>
      )}

      {subTab === 'categories' && (
        <section className="rounded-2xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80">
          {categoryTotals.length === 0 ? (
            <p className="py-4 text-center text-sm text-slate-500">
              No category data for {formatMonthLabel(selectedMonth)}.
            </p>
          ) : (
            <div className="space-y-3">
              {categoryTotals.map(({ category, total, percent }) => {
                const style = getCategoryStyle(category);
                return (
                  <div key={category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="text-slate-700">
                        {category}{' '}
                        <span className="text-slate-400">({percent}%)</span>
                      </span>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {formatINR(total)}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${style.bar}`}
                        style={{ width: `${Math.max(percent, 4)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
