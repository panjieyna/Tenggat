# Tenggat - Pengelola Tugas Kuliah

Tenggat adalah aplikasi web satu halaman untuk membantu mahasiswa mencatat tugas kuliah, memantau tenggat, dan melihat progres penyelesaian. Tugas ditampilkan pada papan tiga kolom (Akan dikerjakan, Sedang dikerjakan, Selesai) dengan penanda visual untuk tugas yang mendesak atau terlambat.

Proyek ini dibuat untuk Tugas I mata kuliah 11S3133 Pengembangan Aplikasi Berbasis Web (PABWE).

## Fitur

- Tambah, ubah, dan hapus tugas (judul, mata kuliah, tenggat, prioritas, catatan).
- Papan status tiga kolom; kartu dipindahkan dengan seret-dan-lepas atau tombol panah (dapat dipakai lewat papan ketik).
- Penanda tenggat otomatis: "Terlambat n hari", "Hari ini", "Besok", "n hari lagi".
- Ringkasan progres: persentase selesai, tugas aktif, mendesak (3 hari atau kurang), dan terlambat.
- Pencarian, filter mata kuliah dan prioritas, serta pengurutan.
- Validasi input dengan pesan galat yang jelas dan dibersihkan otomatis saat diperbaiki.
- Ekspor dan impor data JSON (impor memeriksa struktur, ukuran maksimal 1 MB, dan melewati data tidak valid atau duplikat).
- Penyimpanan otomatis di `localStorage` dengan cadangan memori bila penyimpanan tidak tersedia.
- Mode terang dan gelap, tampilan responsif, fokus papan ketik terlihat, dan menghormati `prefers-reduced-motion`.

## Teknologi

| Bagian | Teknologi |
| --- | --- |
| Runtime dan manajer paket | [Bun](https://bun.sh) 1.x |
| Kerangka kerja | Vue 3 (Composition API, `<script setup>`) |
| Build tool | Vite |
| Pengujian | Vitest, Vue Test Utils, happy-dom |
| Font | Bricolage Grotesque dan IBM Plex Sans (paket Fontsource, bekerja luring) |

## Prasyarat

Pasang Bun: <https://bun.sh/docs/installation>

```bash
# macOS / Linux
curl -fsSL https://bun.sh/install | bash
# Windows (PowerShell)
powershell -c "irm bun.sh/install.ps1 | iex"
```

## Instalasi dan Menjalankan

```bash
bun install          # pasang dependensi
bun run dev          # server pengembangan di http://localhost:5173
```

Perintah lain:

```bash
bun run build        # build produksi ke folder dist/
bun run preview      # pratinjau hasil build
bun run test         # jalankan seluruh pengujian otomatis
```

> Gunakan `bun run test`, bukan `bun test`. Perintah kedua memakai test runner bawaan Bun yang berbeda dengan Vitest.

## Struktur Proyek

```
tenggat/
├── index.html
├── vite.config.js
├── src/
│   ├── main.js                  # titik masuk aplikasi
│   ├── App.vue                  # komposisi halaman, dialog, notifikasi
│   ├── components/              # TaskCard, TaskColumn, TaskForm, FilterBar,
│   │                            # SummaryPanel, ModalShell, ConfirmDialog
│   ├── composables/
│   │   ├── useTasks.js          # state, filter, statistik, CRUD, impor/ekspor
│   │   └── useTheme.js          # mode terang/gelap
│   ├── utils/                   # dates, validators, storage, samples
│   └── styles/main.css          # token desain dan gaya global
├── tests/                       # pengujian unit, komponen, dan integrasi
├── scripts/e2e_check.py         # skrip uji E2E opsional (Playwright untuk Python)
└── docs/screenshots/            # tangkapan layar aplikasi yang dihasilkan dari build ini
```

## Pengujian

- `bun run test` menjalankan 34 pengujian otomatis: tanggal, validasi, store (CRUD, filter, statistik, impor/ekspor), komponen, dan alur terpadu `App.vue`.
- `scripts/e2e_check.py` adalah uji E2E opsional di peramban sungguhan. Jalankan `bun run dev`, lalu `python3 scripts/e2e_check.py` (memerlukan `pip install playwright` dan `playwright install chromium`). Skrip ini juga menulis tangkapan layar ke `docs/screenshots/`.

## Catatan dan Keterbatasan

- Data tersimpan hanya di peramban pengguna; belum ada akun atau sinkronisasi antarperangkat. Gunakan fitur ekspor untuk pencadangan.
- Seret-dan-lepas memakai HTML5 Drag and Drop sehingga tidak berfungsi pada sebagian peramban sentuh; tombol panah tersedia sebagai alternatif.
- Pengujian belum mencakup peramban Safari dan Firefox.
