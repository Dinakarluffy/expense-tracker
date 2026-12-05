# SpendLog — Personal Expense Tracker (PWA)

A fast, offline-first personal expense tracker built as an installable Progressive Web App (PWA) for Android and Desktop.

## Features
- **Date Picker & Day-Wise Totals:** Pick any date (`Today`, `Yesterday`, `<`/`>`, or native calendar picker) and view all items and the exact day total.
- **Quick Form & Quick Paste Mode:** Add single expenses or paste multiple note-style lines like:
  ```text
  dec1
  bus ticket chennai - 220
  bus ticket kilambakkam - perugudi-40
  bed sheet cost - 449
  clips cost-49
  Snacks cost -20
  ```
- **Month-Wise Totals & Calendar Grid:** View monthly totals, day-by-day breakdowns, interactive monthly calendar with daily totals, and category spending bars.
- **Offline-First Storage (`IndexedDB`):** Works instantly without internet.
- **Private GitHub Gist Sync (No Supabase needed):** Syncs across Android and Laptop into a private GitHub Gist (`spendlog-expenses.json`) using a GitHub token (`gist` scope).
- **Backup & Export:** Export expenses to CSV (Excel / Google Sheets) or JSON backup anytime.

## Local Development
```bash
npm install
npm run dev
```

## Production Build
```bash
npm run build
npm run preview
```

## Deploy to GitHub Pages (Free HTTPS for Android Install)
1. Push this folder to a GitHub repository on branch `main`.
2. In your GitHub repo, go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
3. Open the published HTTPS URL on Android Chrome and tap **Install app** (or **Add to Home screen**).
