# Rancangan: Daftar belanja

Status: disetujui. Tanggal: 2026-12-29.

## Tujuan

Pengguna menulis barang yang akan dibeli beserta dompet sumbernya. Saat barang dicentang, teksnya dicoret dan saldo dompet itu terpotong otomatis, sehingga belanja tidak perlu dicatat dua kali.

## Keputusan pengguna

- Saldo dipotong per barang, bukan sekali untuk total.
- Harga bisa diedit ketika membeli.
- Menekan centang selalu membuka panel konfirmasi harga (pendekatan A).
- Usulan pendukung di bawah disetujui: batal centang, sinkron dengan Transaksi, tolak saldo kurang, kategori Belanja, tab di Rencana, pintasan Beranda, serta backup dan reset.

## Bukan tujuan

- Beberapa daftar bernama, berbagi daftar, jumlah/satuan terpisah, foto struk, pengingat, dan barang berulang.
- Pembayaran gabungan satu struk.

Yang dianggap gagal: saldo berubah tanpa transaksi yang bisa dilihat, atau satu barang terpotong dua kali.

## Pendekatan

- **A. Konfirmasi harga setiap kali mencentang (dipilih).** Dua ketukan, tetapi saldo benar sejak awal.
- **B. Langsung potong sesuai perkiraan.** Satu ketukan, tetapi saldo salah diam-diam bila lupa dikoreksi.

## Data

Satu tabel baru, `shopping_items`; tabel lama tidak berubah.

| Kolom | Isi |
|---|---|
| `id`, `user_id`, `created_at` | sama seperti tabel lain; `user_id` ON DELETE CASCADE |
| `name` | wajib, maksimal 80 karakter |
| `planned_amount` | perkiraan harga, boleh kosong |
| `wallet_id` | dompet sumber, ON DELETE SET NULL |
| `category_id` | kategori pengeluaran, ON DELETE SET NULL |
| `transaction_id` | UNIQUE, ON DELETE SET NULL |

Barang disebut sudah dibeli jika `transaction_id` terisi. Harga, dompet, dan kategori barang yang sudah dibeli dibaca dari transaksinya. Karena angkanya hanya disimpan di satu tempat, daftar dan halaman Transaksi tidak bisa berbeda, dan menghapus transaksi otomatis membuat barang kembali belum dibeli.

## Perilaku

- **Tambah / edit barang:** nama wajib. Harga dan dompet opsional. Dompet terisi dari barang yang terakhir ditambahkan. Kategori bawaan "Belanja".
- **Centang:** panel berisi harga (terisi dari perkiraan), dompet, dan kategori. Tombol "Beli" membuat transaksi pengeluaran bertanggal hari ini dengan catatan nama barang, memotong saldo, dan menautkannya dalam satu transaksi database. Barang yang sudah tertaut ditolak agar ketukan ganda tidak memotong dua kali.
- **Saldo kurang:** ditolak oleh aturan saldo yang sudah ada. Panel tetap terbuka dengan pesan kesalahan.
- **Batal centang:** menghapus transaksi dan mengembalikan saldo, lalu toast "Urungkan".
- **Edit barang yang sudah dibeli:** mengubah nominal, dompet, atau kategori transaksinya, dan saldo dihitung ulang.
- **Edit dari Transaksi:** boleh, kecuali mengubah jenisnya dari Pengeluaran.
- **Hapus transaksi lalu "Urungkan":** tautan ke barang ikut dipulihkan.
- **Hapus barang yang belum dibeli:** langsung hilang, dengan "Urungkan".
- **Hapus barang yang sudah dibeli:** hanya hilang dari daftar; transaksi dan saldo tetap karena uangnya memang sudah keluar. Dialog mengatakannya.
- **Bersihkan yang sudah dibeli:** satu tombol dengan aturan yang sama dan konfirmasi.
- **Belum punya dompet:** daftar tetap bisa ditulis; panel beli mengarahkan untuk membuat dompet.

## Tampilan

- Tab kelima "Belanja" di Rencana (`?tab=shopping`). Lima tab tidak muat sebaris di ponsel, jadi tab dua kolom dan "Belanja" selebar baris; sebaris lagi bila muat.
- Dua kelompok: "Belum dibeli" dengan total perkiraan, lalu "Sudah dibeli" dengan total nyata. Barang tanpa harga tidak dihitung, dan jumlahnya disebut.
- Centang minimal 44px, bisa dipakai lewat keyboard, dan punya nama aksesibel. Status dibeli ditandai centang dan coretan, bukan warna saja.
- Beranda: satu baris "N barang belum dibeli" yang membuka tab Belanja, hanya muncul bila ada. Tidak ditambahkan ke angka merah di menu, karena angka itu khusus jatuh tempo.
- Nominal mengikuti pengaturan "Sembunyikan saldo". Radius mengikuti rumus luar − gap.

## Backup, restore, reset

- Ekspor JSON memuat daftar belanja. Restore memetakan ulang ID dompet, kategori, dan transaksi, dan mengabaikan tautan yang tidak valid. File backup lama tanpa daftar belanja tetap bisa dipulihkan.
- Reset menghapus daftar belanja.
- Kategori yang dipakai barang belanja tidak bisa dihapus, sama seperti data lain.

## Pengujian

- Uji unit: beli, saldo kurang, beli dua kali, batal, edit harga, transaksi dihapus, hapus barang tanpa menghapus transaksi, data milik pengguna lain, dan backup bolak-balik termasuk file lama.
- Browser pada database uji: 320, 390, dan 1440px di kedua tema, plus keyboard.
- `check`, `typecheck`, `test`, dan `build`.

## Diserahkan ke pembuat

- `planning.tsx` sudah 1.880 baris, jadi tampilan masuk ke `src/components/shopping-list.tsx`.
- Logika database ditempatkan di modul `.server.ts` agar bisa diuji dan tidak bocor ke browser.
- Teks akhir, animasi coretan, dan penanganan reduced motion.
