# Daftar belanja Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Daftar barang yang, saat dicentang, membuat transaksi pengeluaran dan memotong dompet sumber.

**Architecture:** Tabel `shopping_items` menautkan barang ke transaksi lewat `transaction_id`. Logika database ada di `shopping.server.ts` (teruji langsung), dibungkus server function tipis di `shopping.functions.ts`. Tampilan ada di `shopping-list.tsx`.

**Tech Stack:** Bun, bun:sqlite, TanStack Start, React 19, Tailwind v4, Base UI.

**Spec:** `docs/superpowers/specs/2026-12-29-daftar-belanja-design.md`

## Global Constraints

- Tanpa dependensi baru, tabel lama tidak berubah, teks bahasa Indonesia tanpa em dash, kontrol sentuh 44px.
- Tidak ada commit atau push sampai pengguna memintanya.

## Review Focus

- Ketukan ganda "Beli": hanya satu transaksi dan satu potongan.
- "Urungkan" setelah transaksi dihapus: barang kembali tertaut, tidak bisa terbeli dua kali.
- Dompet sumber sudah dihapus: panel meminta dompet lain, tidak gagal diam-diam.
- Backup lama tanpa `shoppingItems`: tetap dipulihkan.
- Tautan transaksi di backup menunjuk ke transaksi yang bukan pengeluaran: tautan diabaikan.

## Task 1: Data dan logika

**Files:** Create `src/lib/shopping.server.ts`, `src/lib/shopping.functions.ts`, `src/lib/shopping.test.ts`. Modify `src/lib/db.ts`, `src/lib/finance-types.ts`, `src/lib/finance.functions.ts`, `src/lib/finance.server.ts`.

**Produces:** `ShoppingItem { id, name, planned_amount, wallet_id, category_id, transaction_id, amount }`; server functions `createShoppingItem`, `updateShoppingItem`, `deleteShoppingItem`, `clearBoughtItems`, `buyShoppingItem`, `unbuyShoppingItem`; `FinanceData.shoppingItems`; `TransactionInput.shoppingItemId`.

- [x] Tes gagal dulu di `shopping.test.ts` pada database sementara: beli memotong saldo; saldo kurang ditolak tanpa sisa data; beli dua kali ditolak; batal mengembalikan saldo; edit setelah dibeli menghitung ulang saldo; menghapus transaksi melepas tautan; menghapus barang mempertahankan transaksi; barang pengguna lain ditolak; backup bolak-balik dan backup lama.
- [x] Implementasi sampai `bun test` lulus.

## Task 2: Tab Belanja

**Files:** Create `src/components/shopping-list.tsx`. Modify `src/routes/_app/app/planning.tsx`.

- [x] Tab `shopping`, dua kelompok dengan total, dialog tambah/edit, panel beli, batal, hapus, dan bersihkan.

## Task 3: Halaman lain

**Files:** Modify `src/routes/_app/app/index.tsx`, `transactions.tsx`, `settings.tsx`, `AGENTS.md`.

- [x] Pintasan Beranda, "Urungkan" memulihkan tautan, jenis transaksi tertaut terkunci, ringkasan restore, dan teks reset.
- [x] `bun run check`, `typecheck`, `bun test`, `build`, lalu uji klik di 320/390/1440 pada dua tema dengan database uji.
