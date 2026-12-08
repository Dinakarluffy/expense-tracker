# SpendLog — Project Memory

**Last Updated:** 05 December 2026  
**Project Path:** `D:\projects\expense-tracker`  
**Owner:** Dinakaran S (`dinakarans862@gmail.com`)

---

## 🎯 Project Goal
A fast, personal, mobile-first **Expense Tracker PWA** designed primarily for Android (installable directly from Chrome/Edge via "Install app" / "Add to Home screen", without needing Android Studio, Play Store, or an `.apk` build) and usable on laptop as well.

### Core User Requirements
- **Currency:** Indian Rupee (`₹` / INR)
- **Date Picker:** Pick any date (`Today`, `Yesterday`, `<` / `>`, or native date picker)
- **Fast Entry:** Support both a single-item form and a multi-line **Quick Paste / Notes** mode matching natural notes such as:
  ```text
  dec1
  bust ticket chennai- 220
  bus ticket kilambakkam - perugudi-40
  bed sheet cost - 449
  clips cost-49
  Snacks cost -20
  ```
- **Totals:** Instant **day-wise totals** and **month-wise totals** (plus day-by-day expandable list, calendar grid with daily totals, category breakdown, and search).

---

## 🛠️ Tech Stack
| Layer | Choice |
|---|---|
| Framework | React `^19.3.1` + TypeScript (`^7.0.2`) |
| Bundler | Vite `^8.4.1` (`base: './'` for root & GitHub Pages compatibility) |
| Styling | Tailwind CSS `^4.3.5` (`@tailwindcss/vite`) + `lucide-react` (**Midnight Night Mode — Indigo** theme `#070B14` / `#11182A` with Indigo/Violet accents) |
| PWA / Offline | `vite-plugin-pwa` `^2.0.0` (Workbox `generateSW`, `autoUpdate`, `standalone`) |
| Local Storage | `IndexedDB` via `idb` `^8.0.4` (`spendlog-db`) |
| Cloud Sync | Private GitHub Gist (`spendlog-expenses.json`) via GitHub REST API (no Supabase/backend required) |
| Testing | Vitest `^5.1.2` (`@testing-library/react`) |
| Deployment | GitHub Pages via `.github/workflows/deploy.yml` (free HTTPS for Android PWA install) |

---

## 🗄️ Data & Sync Architecture
- **Categories & Smart Auto-Guessing (`src/types.ts`, `src/lib/parser.ts`, `src/lib/categories.ts`):**
  - 11 built-in categories: `Food`, `Snacks`, `Travel`, `Rent`, `Home`, `Personal`, `Entertainment`, `Bills`, `Shopping`, `Health`, `Other`.
  - Plus **`+ Custom`** inline category creation saved to `IndexedDB` (`meta` -> `custom-categories`).
  - Smart auto-guessing rules prioritize specific matches (`movie ticket` → `Entertainment`, `Guest PG rent` → `Rent`, `Snacks`/`tea` → `Snacks`, `2 Body Spray` → `Personal`).
- **Offline-First Local DB (`src/lib/db.ts`):**
  - Store `expenses` (indexed by `date`) + `meta` (stores `sync-settings`).
  - Uses local `YYYY-MM-DD` date keys (`toLocalDateKey` in `src/lib/dateUtils.ts`) to prevent UTC timezone shift bugs.
  - Uses `deleted?: boolean` soft-delete tombstones and `updatedAt` timestamps so deletions sync cleanly across devices without resurrecting deleted items.
- **Two-Way Private GitHub Gist Sync (`src/lib/gistSync.ts` & `src/App.tsx`):**
  - Requires a GitHub Personal Access Token with **only the `gist` scope** (never commit or hardcode tokens in repo files).
  - **App → Gist:** Auto-syncs ~900 ms after any add/edit/delete (when `autoSync` is enabled).
  - **Gist → App:** Auto-syncs on app mount, when returning to the app (`visibilitychange` with 10s cooldown), when reconnecting (`online`), or manually via the header **Synced** button.
  - **Gist Recovery:** Even if local storage is wiped and the token expires/is renewed, pasting a new `gist`-scoped token runs `findExistingGist()` (searches first 50 Gists for `spendlog-expenses.json`) and restores all synced expenses.
  - Skips unnecessary `PATCH` calls when local and remote sorted lists already match.
- **Manual Export / Restore (`src/lib/xlsxExport.ts`, `src/lib/exportUtils.ts`):**
  - **Excel Export (`.xlsx`):** Native OOXML workbook (`fflate`) with columns `Month`, `Date`, `Day`, `Item`, `Category`, `Amount (INR)`, `Day Total (INR)`, `Month Total (INR)`. Vertically merges & centers `Month` and `Month Total (INR)` per month, and `Date`, `Day`, and `Day Total (INR)` per day, using clean `#,##0` / `#,##0.00` formatting, borders, and auto-fitted column widths.
  - **CSV Export** (`spendlog-expenses-YYYY-MM-DD.csv`) excluding soft-deleted items, with `Month`, `Date`, `Day`, `Day Total (INR)`, and `Month Total (INR)` shown once per day/month.
  - **JSON Backup & Restore** (merges imported entries safely via `mergeExpenseLists`).

---

## 📁 Project File Map
| Path | Purpose |
|---|---|
| `index.html` | Mobile viewport, theme color, Apple/Android PWA meta tags, icon links |
| `vite.config.ts` | Vite + Tailwind + `VitePWA` manifest (`./` relative paths) and Workbox precache |
| `src/types.ts` | `Expense`, `ExpenseCategory`, `SyncSettings`, `ParsedExpenseLine` types |
| `src/lib/dateUtils.ts` | Local date/month math, calendar helpers, INR currency formatter |
| `src/lib/parser.ts` | Multi-line quick-note parser (`dec1`, multiple hyphens, trailing amounts) & `guessCategory` |
| `src/lib/parser.test.ts` | Vitest suite (7 tests covering parser, category inference, tombstone merge, CSV export, and XLSX merged-cell workbook export) |
| `src/lib/categories.ts` | Tailwind badge/bar/dot colors per category |
| `src/lib/db.ts` | `IndexedDB` CRUD, `generateId()` LAN HTTP fallback, `mergeExpenseLists`, sync settings |
| `src/lib/gistSync.ts` | Private GitHub Gist discovery, read, merge, create, and conditional update |
| `src/lib/exportUtils.ts` | CSV builder, text/binary file download helpers, JSON backup parser |
| `src/lib/xlsxExport.ts` | Native `.xlsx` workbook builder (`fflate`) with vertically merged Day/Month total cells |
| `src/components/DailyView.tsx` | Date picker, Day/Month hero strip, Quick Repeat chips, Quick Form + Quick Paste mode, inline edit/delete with 5s Undo |
| `src/components/MonthlyView.tsx` | Month switcher, Top Spend / Active Avg / Peak Day (with date), Excl. Rent, prev-month comparison, optional budget bar, Day-by-Day, Calendar, Categories |
| `src/components/HistorySyncView.tsx` | PWA install prompt card, expense search, All Months summary, GitHub Gist Sync & CSV/JSON |
| `src/App.tsx` | App shell, bottom navigation (`Daily`, `Monthly`, `Backup & Sync`), auto-sync lifecycle |
| `public/icons/*` | `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` |
| `.github/workflows/deploy.yml` | GitHub Actions workflow building `dist/` and deploying to GitHub Pages on `main` push |

---

## ✅ Current Status & Verification (05 Dec 2026)
- [x] Project scaffolded and dependencies installed in `D:\projects\expense-tracker`.
- [x] Unit tests passing: `npm test` → `7/7` passed (`src/lib/parser.test.ts`).
- [x] Production build passing: `npm run build` (`tsc --noEmit && vite build`) → generated `dist/manifest.webmanifest` and `dist/sw.js` (`11` precache entries).
- [x] Live browser UI verified at `http://localhost:4173` (390×844 mobile viewport, 0 console errors): tested Quick Paste with the 5-item `dec1` sample (`₹778`), `IndexedDB` persistence across reload, Monthly `Day-by-Day` / `Calendar` / `Categories` views, and `Backup & Sync` screen.

---

## ⏭️ Next Steps (User Setup / Deployment)
- [ ] Initialize Git & push `D:\projects\expense-tracker` to a GitHub repository (`main` branch).
- [ ] In GitHub repo **Settings → Pages → Build and deployment → Source**, choose **GitHub Actions**.
- [ ] Open the live `github.io` HTTPS URL on Android Chrome → tap **⋮ → Install app**.
- [ ] Paste the `gist`-scoped GitHub Personal Access Token into **Backup & Sync → Save Token & Sync Now** on Android and laptop.
