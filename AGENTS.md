# DompetKu Agent Handoff

## Project

- Use Bun for installs, scripts, tests, and runtime commands.
- Stack: TanStack Start, React 19, Tailwind CSS v4, Base UI, Hugeicons, Recharts, Better Auth, and SQLite through `bun:sqlite`.
- Preserve the current minimal visual identity: light/dark themes, purple/lavender accent, rounded surfaces, and restrained motion.
- Prefer existing shared components and the smallest root-cause change. Do not add dependencies or redesign screens unless requested.
- Do not change finance behavior, API contracts, authentication, or database structure for UI-only work.
- Communicate with the user in Indonesian.

## UI Standards

- Main content and desktop header use `max-w-[1200px]` with matching horizontal padding in `src/components/app-shell.tsx`.
- The mobile bottom navigation is a labelled dock: a floating frosted tray of 48px-high tiles with an icon and an 11px label, active tile filled with `primary`, hover lift only on `pointer-fine` devices, and `aria-label` + `aria-current` per link.
- Use `PageHeader` from `src/components/page-header.tsx` on app pages.
- Default inputs, selects, and primary buttons are 44px high (`h-11`) with `rounded-xl`.
- Use `Select` from `src/components/ui/select.tsx`; it owns the custom chevron and normalized native appearance.
- Use `SegmentedControl` from `src/components/ui/segmented-control.tsx`; its pill-tray appearance is intentional.
- Use `FormField` for labels and hints. Keep form controls full-width unless a compact grid is explicitly required.
- Use `Switch` from `src/components/ui/switch.tsx` for on/off preferences, paired with a visible label. Settings toggles share this control so they do not mix a checkbox and an icon button.
- Money meaning is fixed: income uses `var(--success)` and expenses use `var(--destructive)` in charts, legends, and KPI icons. `categoryChartColor()` stays reserved for categorical marks (donut slices, per-category progress bars).
- Preserve keyboard focus styles, semantic labels, 44px coarse-pointer targets, and mobile bottom-navigation clearance.

- Nested corners are concentric: inner radius = outer radius − gap. The scale in `src/styles.css` (`lg` 8, `xl` 12, `2xl` 20, `3xl` 28, `4xl` 32) is built for this: a `3xl` card with `p-4` takes `xl` children, a `2xl` dock with `p-2` takes `xl` tiles, an `xl` tray with `p-1` takes `lg` segments. Past 24px of gap, treat the layers as separate surfaces.
- `text-caption` and the other custom `text-*` utilities must not go through `cn()` next to a text color: `twMerge` reads them as colors and drops them.

## Current State

Completed on 2026-12-29 (daftar belanja):

- Rencana has a "Belanja" tab (`src/components/shopping-list.tsx`). Ticking an item opens a panel to confirm price, wallet, and category; buying writes one expense and deducts that wallet. Unticking deletes the expense and refunds it.
- Table `shopping_items` links to its expense through `transaction_id` (`ON DELETE SET NULL`), so deleting the transaction in Transaksi reopens the item, and undo relinks it. Price, wallet, and category of a bought item are read from the transaction. A linked transaction must stay an expense.
- DB logic is in `src/lib/shopping.server.ts`, thin server functions in `shopping.functions.ts`, and balance updates shared with other transactions in `ledger.server.ts`. Backup, restore, and reset include the list; Ringkasan shows a row while items are unbought.
- `bunfig.toml` preloads `src/test-setup.ts`, which points `bun test` at an in-memory database. Before this, tests opened the real `dompetku.sqlite`.
- Verification: `check` ✓, `typecheck` ✓, `bun test` 41 passed ✓, `build` ✓; browser QA at 320/390/768/1440 in both themes on a scratch database, zero horizontal overflow. Not tested: a physical phone, Safari/Firefox, or a screen reader.

Completed on 2026-12-29 (mobile UI audit fixes + concentric radii):

- Radius scale rebuilt so nested surfaces are concentric, then applied across cards, dock, segmented controls, dialogs, auth, landing, and help.
- Ringkasan: the wallet deck comes first (`CARD_H 96`, `PEEK 36`, `POCKET_H 112`, max four cards, ink picked for ≥4.5:1 contrast and covered by a test); overdue items sit in one "Perlu perhatian" card that opens the right Rencana tab through `?tab=`; the FAB hides on scroll down (`src/hooks/use-hide-on-scroll.ts`) and stays visible on focus.
- Daftar dompet: deleting moved into the edit dialog with confirmation and undo; bank logos sit on a white tile in both themes (`WalletLogo onWhite`).
- Transaksi: cycle-specific empty state with "Lihat semua periode", sticky date headers, two-column tabs below 390px. Dialog footers are one row on mobile.
- Verification: `check` ✓, `typecheck` ✓, `bun test` 28 passed ✓, `build` ✓; browser QA at 320/390 (light and dark) and 768/1440 (light) on a scratch database, zero horizontal overflow. Not tested: a physical phone, Safari/Firefox, or a screen reader.

Completed on 2026-10-28 (home restructure + a11y polish):

- Hero card menggabungkan Total saldo + Pemasukan + Pengeluaran siklus ini dalam satu kartu; judul redundan "Ringkasan keuanganmu." diganti rentang siklus.
- Kartu risiko jadi banner ringkas (maks 2 baris) dengan CTA dan tombol tutup (session), detail 4 indikator dibuka via "Lihat detail".
- "Transaksi terbaru" dipindah ke atas (setelah banner), pakai ikon kategori, tanggal relatif, nominal berwarna, metadata satu baris.
- "Kewajiban aktif" menampilkan net worth sebagai angka utama, ikon Handshake, indikator non-warna "Utang melebihi saldo" bila utang > saldo.
- Dompet jadi horizontal scroll (snap) dengan chip "Tambah dompet" di akhir; hapus tumpukan kartu hitam.
- Arus kas jadi grouped bar chart dengan sumbu Y ringkas; perbandingan siklus disembunyikan saat siklus berjalan belum punya data.
- Verifikasi: `check` ✓, `typecheck` ✓, `bun test` 27 lulus / 91 asersi ✓, `build` ✓.

Completed on 2026-10-27 (financial health scoring):
- Replaced the binary `cashFlowMessage` strip (`income >= expense`) with a scored health card on Ringkasan. New `src/lib/health.ts` (pure, no `db`) returns one of `sehat` / `perlu_perhatian` / `berisiko` / `data_belum_cukup` from four metrics: cash-flow surplus, savings rate, debt-installment ratio, and liquid buffer in months.
- Status is the worst assessed metric, never an average, so one severe indicator cannot be hidden by healthy ones. `sehat` requires at least two assessed metrics plus at least one wallet; a fresh user with no complete cycle gets `data_belum_cukup` with no metric chips. When income is irregular (CV > 20%) or the current cycle has no income, all ratios use the last three complete cycles and the card says so.
- Thresholds live in `HEALTH_THRESHOLDS` with sources in comments: OJK "Periksa Dompet" (installments < 35% of income, savings > 10%, assets >= 4 months of spending) and OJK "Periksa Anggaran" (installments 30% of the budget). The 10% cash-flow and 20% CV limits are product recommendations, marked as such. A test asserts the numbers so they cannot drift silently.
- Root-cause fix: a new debt disbursed into a wallet used to be booked as income under "Piutang Dibayar", so borrowing made the old strip say "Arus kasmu positif". `applyDebtMoneyMovement` now files it under a "Pinjaman Masuk" category (created on demand, no schema change), and `health.ts` also excludes legacy `Tambahan hutang:` rows from income.
- Landing mockup badge "Keuangan sehat" (hardcoded, `src/routes/index.tsx`) removed so the marketing preview no longer claims a status nothing computes.
- Not done: the "Pemasukan siklus ini" KPI and Laporan still count a loan disbursement as income (only the health card excludes it); making that consistent means touching every report aggregation.
- Verification: `check` ✓, `typecheck` ✓, `bun test` 27 passed / 91 assertions (9 new health tests) ✓, `build` ✓; visual QA at 1440×1000 and 390×844 in light/dark on a scratch database for the sehat, boros, and high-installment states, plus the `data_belum_cukup` state, zero horizontal overflow.

Completed on 2026-10-21 (QA polish + consistency pass):

- Browser QA with the taste inspector (1440/768/390) found one real bug: deleting a custom category always failed because `deleteCategory` put `LIMIT` inside a `UNION ALL` branch, which SQLite rejects. It now runs three `EXISTS` checks before deleting; verified through the UI.
- Empty and misleading states: the Ringkasan cash-flow card no longer stretches to the wallet deck's height (`items-start`) and its X axis is padded so edge labels are not clipped; Laporan renders compact empty messages instead of empty axes, hides "Kenaikan terbesar" when the previous cycle has no expenses, pads the net-worth Y domain, and the 6-cycle comparison no longer draws an empty plot. Rencana empty sections use a compact icon+label row instead of a 200px card.
- Mobile Ringkasan: the header "Catat transaksi" CTA is hidden below `lg` because the FAB already offers it (the empty-state CTA stays), and the FAB now clears the dock by 32px with extra page bottom padding so scrolled content can pass it.
- Pengaturan: both preferences use the new `Switch` (44px track, expanded coarse-pointer hit area, `data-checked`/`data-unchecked` from Base UI). The hidden input still submits `hideBalance=on`, so the server contract is unchanged.
- Dark mode destructive buttons failed WCAG AA (white on `oklch(0.7 0.18 24)` was 2.9:1). New `--destructive-foreground` token is near-black in dark mode and near-white in light mode; the button now measures 6.72:1 dark and 5.40:1 light.
- Public pages (landing, `/help`) read the session: signed-in visitors see "Buka aplikasi" instead of "Masuk"/"Mulai gratis", and the help guide's final step returns to the app. `/login` and `/register` gained a show-password toggle.
- Chart meaning is consistent with the KPI icons: cash-flow areas, the 6-cycle bars, and their legends use `--success`/`--destructive` instead of the categorical purple/green pair, and category rows on Laporan use their category color instead of `primary`.
- Not done: "Lupa password" needs an email provider (`sendResetPassword`) before it can be offered honestly; only the show-password toggle shipped.
- Verification: `check` ✓, `typecheck` ✓, `bun test` 18 passed ✓, `build` ✓; visual QA at 1440×1000 and 390×844 in light/dark on a scratch copy of the database (charts with income/expense data), plus the login, help, and settings screens.

Completed on 2026-10-20 (Kinetik UI adoptions):

- Expense Card (Laporan > "Pengeluaran terbesar"): added a period selector (Siklus ini / 3 siklus / 6 siklus) backed by `recentCycles`; the donut, total, and category rows now honor the selected range instead of summing every transaction. Default is the current cycle. Read-only, no schema change.
- Skeleton Sweep: new `src/components/app-skeleton.tsx` mirrors the app frame (sidebar, header, stat cards, chart, list) with `animate-pulse` and `role="status"`/sr-only "Memuat halaman…", disabled by reduced motion. Wired as `defaultPendingComponent` with `defaultPendingMs: 200` in `src/router.tsx` and as `pendingComponent` on the `_app` layout, so app navigations swap in the skeleton instead of leaving stale page content.
- Count Badge: new `getDueCount` server function counts active debts + subscriptions due within 7 days (including overdue, matching the Ringkasan reminder), loaded once in `_app` `beforeLoad`. AppShell shows it on Rencana in the desktop sidebar (with sr-only "jatuh tempo") and as a dot on the mobile dock tile, whose `aria-label` appends the count. Capped at "9+".
- Verification: `check` ✓, `typecheck` ✓, `bun test` 18 passed ✓, `build` ✓; visual QA at 1440×1000 and 390×844 in light/dark with 3 due items, plus a temporary skeleton preview route (since deleted) checked at both sizes.

Completed on 2026-10-19 (wallet deck):

- Replaced the Ringkasan wallet list with a web-native wallet deck inspired by Kinetik UI's Wallet Stack. The faithful React Native port was spiked and rejected: the production build rendered, but Vite dev could not resolve RN CJS/Flow internals without permanent adapter shims, so all RN dependencies and vendored files were removed. Geometry and motion constants are preserved (`CARD_H 150`, `PEEK 30`, `SPREAD 64`, `POCKET_H 190`, `LIFT 34`), with CSS cubic-bezier transitions, `prefers-reduced-motion` support, a 190px pocket button with `aria-expanded`, and cards as non-interactive decoration.
- Card faces follow bank brand colors through `walletCardFace(icon, color)` in `finance-options.ts` (institution map, wallet-color fallback, luminance-based ink); the bank logo sits on each face. Money uses the app's Rupiah formatting (no cents) and honors `hide_balance`.
- Every wallet stays in an editable list below the deck, so wallets beyond the four-card stack remain reachable and `WalletDialog` still works. No schema, API, or dependency changes.
- Verification: `check` ✓, `typecheck` ✓, `bun test` 18 passed (new `walletCardFace` test) ✓, `build` ✓; visual QA at 1259×983 and 390×844 in light/dark, open/closed, zero horizontal overflow, with 5 wallets across 5 institutions.

Completed on 2026-10-09 (antislop audit-001, all 7 fixed):

- Mode-2 audit (`anti-slop/audit-001-2026-10-09.md`, antislop-ui + ui-ux-pro-max) found 7 issues, all fixed: 8 em dashes replaced (R-02); light `--warning` darkened to `oklch(0.53 0.15 80)` for 5.34:1/4.82:1 contrast (R-25); root `pendingComponent` + `errorComponent` with retry/re-login added (R-27); `surface-grid` texture removed from 4 spots plus its CSS (R-07); decorative strip dots removed (R-31); cash + projection strips merged (C-3); `title` on all 8 truncated names (C-4). Hero blur orbs spotted but left untouched (outside approved numbers).
- Verification: `check` ✓, `typecheck` ✓, `bun test` 17 passed ✓, `build` ✓, em-dash grep 0.

Completed on 2026-10-09 (density pass, better-layout):

- Tightened one spacing step per level after /app gap feedback: page-section gap 24→20 (`gap-6`→`gap-5` on the Ringkasan root and chart grid) and card padding 20→16 (`p-5`→`p-4` in shared `CardHeader`/`CardContent`, so all pages densify uniformly). Within-card gaps untouched.
- Verification: `check` ✓, `typecheck` ✓, `bun test` 17 passed ✓, `build` ✓.

Completed on 2026-10-09 (batch 2):

- Skip-a-period for subscriptions: new `skipSubscription` server function advances `next_due_date` by `interval_months` without posting a ledger entry, plus a "Lewati periode ini" ghost button under the pay action on Rutin cards. Reversible via the existing edit dialog (no confirm needed).
- Cycle-end expense projection on Ringkasan (read-only, no schema change): a strip under the cash-flow message shows daily pace and projected cycle total, hidden when there is no expense or no days left. Honors `hide_balance` via the shared `money()` helper.
- Cycle comparison on Ringkasan (read-only): `CycleCompare` plus the `percentChange`/`average` helpers moved from `reports.tsx` into shared `src/components/cycle-compare.tsx`; Ringkasan shows a "Dibanding siklus lalu" card (income/expense vs previous cycle, 4-cycle basis independent of the chart range toggle) linking to Laporan.
- Verification: `check` ✓, `typecheck` ✓, `bun test` 17 passed ✓, `build` ✓.

Completed on 2026-10-09:

- Security audit follow-up (quick-profile audit run-1: 0 confirmed, 1 needs_validation lead, artifacts in `~/security-audit-skill/mywallet/run-1/`): `currentSession()` in `auth.server.ts` now throws when `NODE_ENV=production` and `BETTER_AUTH_URL` is unset, so the dev-host fallback can no longer silently serve production traffic (per-request check, not module-level, so `vite build`/CI stays green). `.env.example` documents the production checklist (https origin, 32+ char secret, TLS-only). `.gitignore` now also excludes `.env.*` (with `!.env.example`), `*.pem`, `*.key`, and `credentials.json`. Frame headers deliberately left to the operator's reverse proxy: no in-repo response-header layer exists (no server entry/middleware wiring), and the audit classified it as hardening.
- Verification: `check` ✓, `typecheck` ✓, `bun test` 17 passed ✓, `build` ✓.

Completed on 2026-10-08:

- Subscription due reminders (read-only, no schema change): Rutin cards show "Terlambat / N hari lagi / Jatuh tempo hari ini" badges mirroring the debt badges, and Ringkasan shows a "pembayaran rutin mendekati jatuh tempo" card for subscriptions due within 7 days (including overdue). Pay behavior unchanged.
- Custom categories are now editable and deletable: new `updateCategory`/`deleteCategory` server functions plus an `ownedCategory` helper; seed categories are locked by (name, type) match against `SEED_CATEGORIES` (now shared from `finance-options.ts`, also used by `db.ts` seeding — no migration needed). Delete is refused when the category is still referenced by transactions, budgets, or subscriptions. `CategoryDialog` handles create/edit/delete (mirroring `WalletDialog`), with per-category edit buttons on Pengaturan; delete offers "Urungkan".
- Small read-only UX fixes: transaction search also matches nominal; the Laporan donut notes "+n kategori lainnya" beyond the top 6; the Ringkasan budget card links to Rencana when more than 3 budgets are near-full.
- Verification: `check` ✓, `typecheck` ✓, `bun test` 17 passed (new `isSeedCategory` test) ✓, `build` ✓.

Completed on 2026-10-05:

- E2E smoke test run in a real browser (scratch DB): wallet, quick-add, budget, debt installment, subscription payment, reports (donut/trend/calendar), and settings all work with zero console errors; the earlier hydration bug is confirmed fixed.
- Added per-wallet budgets (new additive `wallet_budgets` table + `createWalletBudget`/`deleteWalletBudget`) shown under Rencana > Anggaran, and a spending calendar (daily expense heat grid) on Laporan.
- Added `.github/workflows/ci.yml` running check/typecheck/test/build, and removed the unused legacy root `index.html`.
- Mobile quick-add and recurring income (batch 2): a floating "+" action on Ringkasan opens the transaction dialog (`TransactionDialog` gained a `fab` prop); Ringkasan shows an active-debt summary; and Rutin supports recurring **income** via a new additive `subscriptions.direction` column (`'expense'` default), with `paySubscription` direction-aware. Migration verified on a copy of the real database (identical row counts).
- Reports/insights batch: added a category donut to "Pengeluaran terbesar", a "Perbandingan siklus ini" card (income/expense delta vs the previous cycle and vs the 3-cycle average, plus the top expense increases), and an "Anggaran hampir penuh" card on Ringkasan (budgets at 80%+). All read-only, no schema change. Category chart colors come from `categoryChartColor()` in `finance-options.ts`.

Completed on 2026-10-04:

- Backup restore now reports results: `importFinanceData` refactored into `parseBackupJson` + `restoreFinanceData` (both unit-testable) and returns imported/skipped counts per table; the Pengaturan card shows a "Hasil pemulihan terakhir" summary. Subscription `interval_months` now survives import. Round-trip verified against a copy of the real database (all row counts and balances identical).
- Redesigned the mobile bottom navigation as an icon-only dock inspired by opensourceui's App Dock: a floating frosted tray with 44px tiles, active tile filled with `primary`, hover lift/scale only on `pointer-fine` devices, no text labels, and `aria-label` + `aria-current` for accessibility.
- Rewrote user-facing copy in plain Indonesian (better-writing) on the landing page, app headers, auth, help, and meta; aligned the term "Budget" → "Anggaran", and used an en dash for cycle ranges (better-typography).
- Added a custom pull-to-refresh for the app pages (`src/components/pull-to-refresh.tsx`, mounted in `AppShell`): pulling down at the top of a page shows a progress spinner with a "release to reload" cue and re-runs the route loader via `router.invalidate()`. Skips gestures inside dialogs and scrollable widgets, honours reduced motion, and sets `overscroll-behavior-y: contain` while mounted. Built for the standalone PWA where the native gesture is unreliable.
- P2-P7 shipped. P2: Langganan can be paid from a wallet (`paySubscription` posts a linked expense, advances `next_due_date` by `interval_months`, and the interval is editable). P3: debt due-soon badges plus an overdue-reminder card on Ringkasan. P4: "Urungkan" in the delete toasts for transactions, wallets, debts, budgets, and subscriptions. P5: net-worth trend chart on Laporan. P6: debt details (contact/due date/note) are editable via `updateDebt`. P7: search across Rencana.
- Schema changes are additive only: `subscriptions.interval_months INTEGER NOT NULL DEFAULT 1` via a guarded `ALTER TABLE ADD COLUMN`. Verified on a copy of the real database: identical row counts before/after.
- Closed the planning CRUD gap: Budget, Tabungan, and Langganan can now be edited and deleted (new `updateSaving`/`deleteSaving`, `deleteBudget`, `updateSubscription`/`deleteSubscription`), with edit dialogs and delete confirmations on the Rencana page. Tabungan/langganan deletions keep already-posted transactions.
- UI/UX pass (better-interface review, findings #1-#9): visible keyboard focus on `SegmentedControl`; `aria-current="page"` on both navs; success/warning tokens darkened to clear WCAG AA (success 5.43:1, warning 3.47:1 as icon); transaction type badges show Indonesian labels; debt delete label follows the debt type; all money inputs now use the shared `MoneyInput` (thousands formatting + `inputMode="numeric"`); Reports chart no longer uses a negative left margin; planning card headings step down from section headings.
- Fixed shared progress bars rendering smaller than the stated percentage by removing the manual indicator transform and relying on Base UI width. Also hardened the mobile Ringkasan layout against horizontal overflow around the cash-flow chart and long currency values.
- Fixed persistent mobile horizontal overflow app-wide (verified at 390px with adversarial data: zero overflowing elements on all five pages). Root causes: auto grid tracks sized by `truncate`/nowrap max-content, and `CategoryLabel`/`WalletLabel` whose outer `min-w-0` alone could not shrink them. Fix: `grid-cols-1` on page roots and single-column grids, `min-w-0` on cards/rows/items (including shared `Card` base), and `max-w-full` + inner `min-w-0` on the shared labels.
- Connected debt payments to wallets: cicil/lunas creates linked income/expense transactions in seeded "Bayar Hutang"/"Piutang Dibayar" categories via new `recordDebtPayment`/`settleDebt`/`reopenDebt` server functions plus a `debt_id` transaction column; tambah supports an optional wallet instead of a popup gate.

Completed on 2026-10-04:

- Debt cards on Rencana > Hutang & piutang are now clickable and open a management dialog with four actions: Tandai lunas, Tambah hutang, Cicil hutang, and Hapus hutang. Cards show the remaining amount (plus a progress bar when partially paid) instead of a single toggle button. New server functions: `addDebtAmount`, `payDebtInstallment`, `deleteDebt`, and a tested `nextDebtState` helper. Cicil auto-marks a debt paid when installments reach the full amount; Tambah re-activates a settled debt when the amount grows.

Completed on 2026-09-02:

- Unified dropdown appearance app-wide in `src/components/ui/select.tsx` with `appearance-none`, consistent padding, and `ChevronDownIcon`.
- Stacked Mata uang, Tanggal mulai siklus, and Rentang laporan as equal full-width fields in `src/routes/_app/settings.tsx`.
- Kept the Transaksi type filter as a segmented pill-tray by user decision.
- Previously consolidated page headers, selects, segmented controls, and the 1200px application grid across Ringkasan, Transaksi, Rencana, Laporan, and Pengaturan.
- Visual QA passed at 1440x1000 and 390x844 in light/dark themes. Inputs, selects, and segmented controls measured 44px high with matching `rounded-xl`; no horizontal overflow was found.
- Minor contextual differences in avatar sizes, empty-state detail, and semantic badge colors were reviewed and intentionally left unchanged.

## Verification

Run after relevant changes:

```bash
bun run check
bun run typecheck
bun test
bun run build
```

Latest result: all commands passed; tests reported 41 passed, 0 failed, and 195 assertions.

For UI changes, also inspect desktop and mobile layouts in both themes, including dialogs and the fixed mobile navigation.

Dev seed data: `bun run seed:dev [email]` (fills 6 cycles of transactions, 1 debt, 1 receivable). Dev-only, never in production build.

## Editing Rules

Exact-match edits (`oldString`) fail whenever the text is not copied verbatim from the file's current bytes. Root causes seen here: prior `bun run fix` reformatting, re-indentation by an earlier edit, memory-constructed text, and repeated lines that make a short `oldString` non-unique (`finance.functions.ts` has e.g. `.handler(async ({ data }) => {` 26 times).

- `read` the exact region immediately before each `edit`, and copy `oldString` verbatim (strip the line-number prefix).
- Treat every earlier read as stale after `bun run fix`, a formatter, or any edit touching nearby lines.
- Keep `oldString` short but unique by including one distinctive adjacent line; never target a bare repeated line.
- For whitespace-sensitive regions, run `scripts/peek.sh <file> <start> <end>` to print exact lines and flag trailing whitespace.
- Run `bun run fix` once at the end of an edit batch, not between edits you still need to match.

## Server-only Code

Files ending in `.server.ts` are import-protected by TanStack Start, so the client gets a stub instead of the module. Keep anything that touches `bun:sqlite` there.

- Do not add a plain (non-`createServerFn`) export that uses `db` to a module that client routes import (e.g. `finance.functions.ts`). Vite dev does not tree-shake, so `bun:sqlite` leaks into the client, hydration breaks, and every client interaction (dialogs, forms, pull-to-refresh) silently stops working. Put such helpers in a `.server.ts` module and load them with `await import()` inside the server-function handler.
- The Better Auth instance lives in `auth.server.ts` for this reason; route `src/routes/api/auth/$.ts` imports it from there.

## Repository Note

- The repository has commits and a GitHub remote (`origin`). Inspect files directly for the working state; avoid destructive git commands.
- Never commit credentials, local databases, exported session transcripts, or backup JSON files.
