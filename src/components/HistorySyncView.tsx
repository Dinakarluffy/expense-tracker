import React, { useMemo, useRef, useState } from 'react';
import {
  Cloud,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  RefreshCw,
  Search,
  Smartphone,
  Upload,
} from 'lucide-react';
import { Expense, SyncSettings } from '../types';
import {
  formatINR,
  formatMonthLabel,
  formatShortDate,
  getMonthKey,
  getTodayKey,
} from '../lib/dateUtils';
import {
  buildExpensesCSV,
  downloadBinaryFile,
  downloadTextFile,
  parseImportedJSON,
} from '../lib/exportUtils';
import { buildExpensesXLSX } from '../lib/xlsxExport';

interface HistorySyncViewProps {
  expenses: Expense[];
  allExpensesWithTombstones: Expense[];
  syncSettings: SyncSettings;
  isSyncing: boolean;
  syncMessage: string | null;
  syncError: string | null;
  canInstallPWA: boolean;
  onInstallPWA: () => Promise<void>;
  onSaveSyncSettings: (next: SyncSettings) => Promise<void>;
  onSyncNow: (overrideSettings?: SyncSettings) => Promise<void>;
  onImportExpenses: (imported: Expense[]) => Promise<void>;
  onOpenMonth: (monthKey: string) => void;
  onJumpToDate: (dateKey: string) => void;
}

export function HistorySyncView({
  expenses,
  allExpensesWithTombstones,
  syncSettings,
  isSyncing,
  syncMessage,
  syncError,
  canInstallPWA,
  onInstallPWA,
  onSaveSyncSettings,
  onSyncNow,
  onImportExpenses,
  onOpenMonth,
  onJumpToDate,
}: HistorySyncViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [tokenInput, setTokenInput] = useState(syncSettings.githubToken);
  const [showToken, setShowToken] = useState(false);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const monthSummaries = useMemo(() => {
    const map = new Map<string, { monthKey: string; total: number; count: number }>();
    for (const item of expenses) {
      const mKey = getMonthKey(item.date);
      const existing = map.get(mKey);
      if (existing) {
        existing.total += item.amount;
        existing.count += 1;
      } else {
        map.set(mKey, { monthKey: mKey, total: item.amount, count: 1 });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      b.monthKey.localeCompare(a.monthKey)
    );
  }, [expenses]);

  const allTimeTotal = useMemo(
    () => expenses.reduce((sum, e) => sum + e.amount, 0),
    [expenses]
  );

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return expenses.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        e.date.includes(q)
    );
  }, [expenses, searchQuery]);

  const searchTotal = useMemo(
    () => searchResults.reduce((sum, e) => sum + e.amount, 0),
    [searchResults]
  );

  function handleExportExcel() {
    const bytes = buildExpensesXLSX(expenses);
    downloadBinaryFile(
      `spendlog-expenses-${getTodayKey()}.xlsx`,
      bytes,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
  }

  function handleExportCSV() {
    const csv = buildExpensesCSV(expenses);
    downloadTextFile(
      `spendlog-expenses-${getTodayKey()}.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
  }

  function handleExportJSON() {
    const payload = JSON.stringify(
      {
        version: 1,
        exportedAt: new Date().toISOString(),
        expenses: allExpensesWithTombstones,
      },
      null,
      2
    );
    downloadTextFile(
      `spendlog-backup-${getTodayKey()}.json`,
      payload,
      'application/json'
    );
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseImportedJSON(text);
      await onImportExpenses(parsed);
      setImportStatus(`Imported & merged ${parsed.length} items successfully.`);
    } catch (err) {
      setImportStatus(err instanceof Error ? err.message : 'Failed to import JSON.');
    } finally {
      e.target.value = '';
    }
  }

  async function handleConnectAndSync(e: React.FormEvent) {
    e.preventDefault();
    const updated: SyncSettings = {
      ...syncSettings,
      githubToken: tokenInput.trim(),
    };
    await onSaveSyncSettings(updated);
    if (updated.githubToken) {
      await onSyncNow(updated);
    }
  }

  return (
    <div className="space-y-4">
      {/* Install App Card */}
      <section className="rounded-2xl border border-indigo-400/30 bg-indigo-950/60 p-3.5">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-indigo-500 p-2 text-white shadow-[0_0_12px_rgba(99,102,241,0.4)]">
            <Smartphone className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <h2 className="text-sm font-bold text-white">Install on Android / PC</h2>
            <p className="mt-0.5 text-xs text-indigo-200/80">
              {canInstallPWA
                ? 'Ready to install right onto your home screen like a native app.'
                : 'In Chrome menu (⋮), tap "Add to Home screen → Install" for full-screen offline access.'}
            </p>
            {canInstallPWA && (
              <button
                type="button"
                onClick={onInstallPWA}
                className="mt-2 rounded-xl bg-indigo-500 px-3.5 py-2 text-xs font-semibold text-white active:scale-95"
              >
                Install SpendLog App
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Search Expenses */}
      <section className="rounded-2xl border border-white/10 bg-[#11182A] p-3.5">
        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
          Search Expenses
        </label>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search e.g. bus, snacks, bed sheet..."
            className="w-full rounded-xl border border-white/10 bg-[#090D18] py-2.5 pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none"
          />
        </div>

        {searchQuery.trim() && (
          <div className="mt-3 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
              <span>{searchResults.length} matching item(s)</span>
              <span className="text-indigo-300 tabular-nums">
                Total: {formatINR(searchTotal)}
              </span>
            </div>
            <div className="max-h-52 space-y-1.5 overflow-y-auto">
              {searchResults.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onJumpToDate(item.date)}
                  className="flex w-full items-center justify-between rounded-xl border border-white/5 bg-[#090D18]/80 px-3 py-2 text-left text-xs hover:bg-white/5"
                >
                  <div className="min-w-0 pr-2">
                    <p className="truncate font-medium text-slate-100">{item.title}</p>
                    <p className="text-[11px] text-slate-400">
                      {formatShortDate(item.date)} • {item.category}
                    </p>
                  </div>
                  <span className="shrink-0 font-bold text-indigo-300 tabular-nums">
                    {formatINR(item.amount)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* All Months Totals */}
      <section className="rounded-2xl border border-white/10 bg-[#11182A] p-3.5">
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            All Months Summary
          </h2>
          <span className="text-xs font-bold text-slate-200 tabular-nums">
            All-time: {formatINR(allTimeTotal)}
          </span>
        </div>

        {monthSummaries.length === 0 ? (
          <p className="py-2 text-xs text-slate-500">No expenses recorded yet.</p>
        ) : (
          <div className="space-y-1.5">
            {monthSummaries.map((m) => (
              <button
                key={m.monthKey}
                type="button"
                onClick={() => onOpenMonth(m.monthKey)}
                className="flex w-full items-center justify-between rounded-xl border border-white/5 bg-[#090D18]/80 px-3 py-2.5 text-left transition hover:bg-white/5"
              >
                <div>
                  <p className="text-sm font-semibold text-white">
                    {formatMonthLabel(m.monthKey)}
                  </p>
                  <p className="text-[11px] text-slate-400">{m.count} entries</p>
                </div>
                <span className="text-sm font-bold text-indigo-400 tabular-nums">
                  {formatINR(m.total)}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Private GitHub Gist Sync */}
      <section className="rounded-2xl border border-white/10 bg-[#11182A] p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cloud className="h-4 w-4 text-indigo-400" />
            <h2 className="text-sm font-bold text-white">
              Private GitHub Gist Sync
            </h2>
          </div>
          {syncSettings.lastSyncedAt && (
            <span className="text-[11px] text-slate-400">
              Synced{' '}
              {new Date(syncSettings.lastSyncedAt).toLocaleTimeString('en-IN', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          )}
        </div>

        <p className="mt-1 text-xs leading-relaxed text-slate-400">
          Sync across your Android phone and laptop using your GitHub account (no
          Supabase needed). Creates one private Gist named{' '}
          <code className="text-indigo-300">spendlog-expenses.json</code>.
        </p>

        <a
          href="https://github.com/settings/tokens/new?scopes=gist&description=SpendLog+Expense+Sync"
          target="_blank"
          rel="noreferrer"
          className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-indigo-300 underline"
        >
          1. Generate a GitHub token (only "gist" scope)
          <ExternalLink className="h-3 w-3" />
        </a>

        <form onSubmit={handleConnectAndSync} className="mt-3 space-y-2.5">
          <div className="relative">
            <input
              type={showToken ? 'text' : 'password'}
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="Paste GitHub token (ghp_... or github_pat_...)"
              className="w-full rounded-xl border border-white/10 bg-[#090D18] py-2.5 pl-3 pr-10 text-xs text-slate-100 placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowToken((v) => !v)}
              aria-label="Toggle token visibility"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
            >
              {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          <label className="flex items-center justify-between rounded-xl border border-white/5 bg-[#090D18] px-3 py-2 text-xs text-slate-300">
            <span>Auto-sync when adding or opening</span>
            <input
              type="checkbox"
              checked={syncSettings.autoSync}
              onChange={(e) =>
                onSaveSyncSettings({
                  ...syncSettings,
                  githubToken: tokenInput.trim(),
                  autoSync: e.target.checked,
                })
              }
              className="h-4 w-4 accent-indigo-500"
            />
          </label>

          <button
            type="submit"
            disabled={isSyncing || !tokenInput.trim()}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 py-2.5 text-xs font-semibold text-white shadow-[0_4px_14px_rgba(99,102,241,0.3)] transition active:scale-[0.99] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            {isSyncing ? 'Syncing with GitHub...' : 'Save Token & Sync Now'}
          </button>
        </form>

        {syncSettings.gistId && (
          <p className="mt-2 text-[11px] text-slate-400">
            Linked Gist ID: <code className="text-slate-300">{syncSettings.gistId}</code>
          </p>
        )}
        {syncMessage && (
          <p className="mt-2 text-xs font-medium text-emerald-300">{syncMessage}</p>
        )}
        {syncError && (
          <p className="mt-2 text-xs font-medium text-rose-400">{syncError}</p>
        )}
      </section>

      {/* Export / Import Backup */}
      <section className="rounded-2xl border border-white/10 bg-[#11182A] p-3.5">
        <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
          Backup & Export
        </h2>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={expenses.length === 0}
            className="flex items-center justify-center gap-2 rounded-xl border border-indigo-400/30 bg-indigo-500/15 py-2.5 text-xs font-semibold text-indigo-200 active:bg-indigo-500/25 disabled:opacity-50"
          >
            <FileSpreadsheet className="h-4 w-4 text-indigo-300" />
            Excel (.xlsx)
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            disabled={expenses.length === 0}
            className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 py-2.5 text-xs font-semibold text-slate-200 active:bg-white/10 disabled:opacity-50"
          >
            <Download className="h-4 w-4 text-slate-300" />
            CSV
          </button>

          <button
            type="button"
            onClick={handleExportJSON}
            disabled={allExpensesWithTombstones.length === 0}
            className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 py-2.5 text-xs font-semibold text-slate-200 active:bg-white/10 disabled:opacity-50"
          >
            <Download className="h-4 w-4 text-slate-300" />
            JSON Backup
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 py-2.5 text-xs font-semibold text-slate-200 active:bg-white/10"
          >
            <Upload className="h-4 w-4 text-slate-300" />
            Restore JSON
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleFileChange}
          className="hidden"
        />

        {importStatus && (
          <p className="mt-2 text-xs font-medium text-indigo-300">{importStatus}</p>
        )}
      </section>
    </div>
  );
}
