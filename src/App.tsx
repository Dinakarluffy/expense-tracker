import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarCheck,
  CalendarDays,
  Cloud,
  CloudOff,
  History,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  Expense,
  ExpenseCategory,
  SyncSettings,
} from './types';
import {
  addExpense,
  addExpensesBatch,
  getAllExpenses,
  getCustomCategories,
  getMonthlyBudget,
  getSyncSettings,
  mergeExpenseLists,
  replaceAllExpenses,
  restoreExpense,
  saveCustomCategories,
  saveMonthlyBudget,
  saveSyncSettings,
  softDeleteExpense,
  updateExpense,
} from './lib/db';
import { syncWithGitHubGist } from './lib/gistSync';
import { getCurrentMonthKey, getMonthKey, getTodayKey } from './lib/dateUtils';
import { DailyView } from './components/DailyView';
import { MonthlyView } from './components/MonthlyView';
import { HistorySyncView } from './components/HistorySyncView';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type ActiveTab = 'daily' | 'monthly' | 'history';

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('daily');
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayKey());
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    getCurrentMonthKey()
  );
  const [allExpenses, setAllExpenses] = useState<Expense[]>([]);
  const [customCategories, setCustomCategories] = useState<string[]>([]);
  const [monthlyBudget, setMonthlyBudget] = useState<number | null>(null);
  const [syncSettings, setSyncSettings] = useState<SyncSettings>({
    githubToken: '',
    gistId: '',
    autoSync: true,
    lastSyncedAt: null,
  });
  const [isLoaded, setIsLoaded] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const autoSyncTimerRef = useRef<number | null>(null);
  const isSyncingRef = useRef(false);
  const lastAutoPullRef = useRef(0);

  const visibleExpenses = useMemo(
    () => allExpenses.filter((e) => !e.deleted),
    [allExpenses]
  );

  const availableCategories = useMemo(() => {
    const seen = new Set<string>(EXPENSE_CATEGORIES);
    for (const c of customCategories) seen.add(c);
    for (const e of visibleExpenses) {
      if (e.category.trim()) seen.add(e.category.trim());
    }
    return Array.from(seen);
  }, [customCategories, visibleExpenses]);

  const refreshLocal = useCallback(async () => {
    const items = await getAllExpenses(true);
    setAllExpenses(items);
    return items;
  }, []);

  const runSync = useCallback(
    async (overrideSettings?: SyncSettings, latestExpenses?: Expense[]) => {
      const settings = overrideSettings ?? syncSettings;
      if (!settings.githubToken.trim() || isSyncingRef.current) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncError('Offline right now — saved locally and will sync when online.');
        return;
      }

      isSyncingRef.current = true;
      setIsSyncing(true);
      setSyncError(null);
      try {
        const local = latestExpenses ?? (await getAllExpenses(true));
        const result = await syncWithGitHubGist(settings, local);
        await replaceAllExpenses(result.mergedExpenses);
        setAllExpenses(result.mergedExpenses);

        const nextSettings: SyncSettings = {
          ...settings,
          gistId: result.gistId,
          lastSyncedAt: result.syncedAt,
        };
        await saveSyncSettings(nextSettings);
        setSyncSettings(nextSettings);
        lastAutoPullRef.current = Date.now();
        setSyncMessage(
          `Synced (${result.mergedExpenses.filter((e) => !e.deleted).length} total expenses)`
        );
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : 'GitHub Gist sync failed.');
      } finally {
        isSyncingRef.current = false;
        setIsSyncing(false);
      }
    },
    [syncSettings]
  );

  const scheduleAutoSync = useCallback(
    (latestExpenses: Expense[]) => {
      if (!syncSettings.githubToken.trim() || !syncSettings.autoSync) return;
      if (autoSyncTimerRef.current) {
        window.clearTimeout(autoSyncTimerRef.current);
      }
      autoSyncTimerRef.current = window.setTimeout(() => {
        void runSync(syncSettings, latestExpenses);
      }, 900);
    },
    [runSync, syncSettings]
  );

  useEffect(() => {
    let active = true;
    (async () => {
      const [items, settings, savedCustomCats, savedBudget] = await Promise.all([
        getAllExpenses(true),
        getSyncSettings(),
        getCustomCategories(),
        getMonthlyBudget(),
      ]);
      if (!active) return;
      setAllExpenses(items);
      setSyncSettings(settings);
      setCustomCategories(savedCustomCats);
      setMonthlyBudget(savedBudget);
      setIsLoaded(true);

      if (settings.githubToken.trim() && settings.autoSync && navigator.onLine) {
        void runSync(settings, items);
      }
    })();
    return () => {
      active = false;
    };
    // Initial mount load only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const triggerBackgroundSync = () => {
      if (!syncSettings.githubToken.trim() || !syncSettings.autoSync) return;
      if (Date.now() - lastAutoPullRef.current < 10_000) return;
      void runSync();
    };
    const onOnline = () => {
      setIsOnline(true);
      triggerBackgroundSync();
    };
    const onOffline = () => setIsOnline(false);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        triggerBackgroundSync();
      }
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [runSync, syncSettings.autoSync, syncSettings.githubToken]);

  async function handleInstallPWA() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === 'accepted') {
      setInstallPrompt(null);
    }
  }

  async function handleAddSingle(input: {
    date: string;
    title: string;
    amount: number;
    category: ExpenseCategory;
  }) {
    await addExpense(input);
    const latest = await refreshLocal();
    scheduleAutoSync(latest);
  }

  async function handleAddBatch(
    inputs: Array<{
      date: string;
      title: string;
      amount: number;
      category: ExpenseCategory;
    }>
  ) {
    await addExpensesBatch(inputs);
    const latest = await refreshLocal();
    scheduleAutoSync(latest);
  }

  async function handleUpdate(
    id: string,
    patch: Partial<Pick<Expense, 'date' | 'title' | 'amount' | 'category'>>
  ) {
    await updateExpense(id, patch);
    const latest = await refreshLocal();
    scheduleAutoSync(latest);
  }

  async function handleDelete(id: string) {
    await softDeleteExpense(id);
    const latest = await refreshLocal();
    scheduleAutoSync(latest);
  }

  async function handleRestore(id: string) {
    await restoreExpense(id);
    const latest = await refreshLocal();
    scheduleAutoSync(latest);
  }

  async function handleSaveMonthlyBudget(budget: number | null) {
    setMonthlyBudget(budget);
    await saveMonthlyBudget(budget);
  }

  async function handleSaveSyncSettings(next: SyncSettings) {
    await saveSyncSettings(next);
    setSyncSettings(next);
  }

  async function handleImportExpenses(imported: Expense[]) {
    const merged = mergeExpenseLists(allExpenses, imported);
    await replaceAllExpenses(merged);
    setAllExpenses(merged);
    scheduleAutoSync(merged);
  }

  async function handleAddCustomCategory(name: string): Promise<string> {
    const clean = name.trim();
    if (!clean) return 'Other';
    const existing = availableCategories.find(
      (c) => c.toLowerCase() === clean.toLowerCase()
    );
    if (existing) return existing;
    const next = [...customCategories, clean];
    setCustomCategories(next);
    await saveCustomCategories(next);
    return clean;
  }

  function handleSelectDate(dateKey: string) {
    setSelectedDate(dateKey);
    setSelectedMonth(getMonthKey(dateKey));
  }

  function handleJumpToDate(dateKey: string) {
    handleSelectDate(dateKey);
    setActiveTab('daily');
  }

  function handleOpenMonth(monthKey: string) {
    setSelectedMonth(monthKey);
    setActiveTab('monthly');
  }

  return (
    <div className="min-h-screen bg-[#070B14] pb-24 text-slate-100">
      {/* Compact Sticky App Bar */}
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#0D1322]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-md items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-[0_0_16px_rgba(99,102,241,0.4)]">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold leading-tight text-white">
                SpendLog
              </h1>
              <p className="text-[11px] text-slate-400">Personal Expense Tracker</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {syncSettings.githubToken.trim() ? (
              <button
                type="button"
                onClick={() => void runSync()}
                disabled={isSyncing}
                aria-label="Sync with GitHub Gist"
                className="flex items-center gap-1.5 rounded-full border border-indigo-400/30 bg-indigo-500/15 px-3 py-1.5 text-xs font-medium text-indigo-200 active:scale-95"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 text-indigo-300 ${
                    isSyncing ? 'animate-spin' : ''
                  }`}
                />
                <span>{isSyncing ? 'Syncing' : 'Synced'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab('history')}
                className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-medium text-slate-300"
              >
                {isOnline ? (
                  <Cloud className="h-3.5 w-3.5 text-indigo-400" />
                ) : (
                  <CloudOff className="h-3.5 w-3.5 text-amber-400" />
                )}
                <span>{isOnline ? 'Local' : 'Offline'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-md px-3.5 pt-4">
        {!isLoaded ? (
          <div className="rounded-3xl border border-white/10 bg-[#11182A] p-8 text-center text-sm text-slate-400">
            Loading your expenses...
          </div>
        ) : (
          <>
            {activeTab === 'daily' && (
              <DailyView
                selectedDate={selectedDate}
                onSelectDate={handleSelectDate}
                expenses={visibleExpenses}
                categories={availableCategories}
                onAddCustomCategory={handleAddCustomCategory}
                onAddSingle={handleAddSingle}
                onAddBatch={handleAddBatch}
                onUpdate={handleUpdate}
                onDelete={handleDelete}
                onRestore={handleRestore}
                onOpenMonthly={handleOpenMonth}
              />
            )}

            {activeTab === 'monthly' && (
              <MonthlyView
                selectedMonth={selectedMonth}
                onSelectMonth={setSelectedMonth}
                expenses={visibleExpenses}
                monthlyBudget={monthlyBudget}
                onSaveMonthlyBudget={handleSaveMonthlyBudget}
                onJumpToDate={handleJumpToDate}
              />
            )}

            {activeTab === 'history' && (
              <HistorySyncView
                expenses={visibleExpenses}
                allExpensesWithTombstones={allExpenses}
                syncSettings={syncSettings}
                isSyncing={isSyncing}
                syncMessage={syncMessage}
                syncError={syncError}
                canInstallPWA={Boolean(installPrompt)}
                onInstallPWA={handleInstallPWA}
                onSaveSyncSettings={handleSaveSyncSettings}
                onSyncNow={(override) => runSync(override)}
                onImportExpenses={handleImportExpenses}
                onOpenMonth={handleOpenMonth}
                onJumpToDate={handleJumpToDate}
              />
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[#0D1322]/95 backdrop-blur-md">
        <div className="mx-auto grid max-w-md grid-cols-3">
          <button
            type="button"
            onClick={() => setActiveTab('daily')}
            className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold transition ${
              activeTab === 'daily' ? 'text-indigo-400' : 'text-slate-400'
            }`}
          >
            <CalendarCheck className="h-5 w-5" />
            <span>Daily</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('monthly')}
            className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold transition ${
              activeTab === 'monthly' ? 'text-indigo-400' : 'text-slate-400'
            }`}
          >
            <CalendarDays className="h-5 w-5" />
            <span>Monthly</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold transition ${
              activeTab === 'history' ? 'text-indigo-400' : 'text-slate-400'
            }`}
          >
            <History className="h-5 w-5" />
            <span>Backup & Sync</span>
          </button>
        </div>
      </nav>
    </div>
  );
}

export default App;
