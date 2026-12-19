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
- Penyimpanan otomatis di SQLite dengan papan privat untuk tiap profil peramban dan salinan lokal untuk dilihat atau diekspor saat koneksi gagal.
- Mode terang dan gelap, tampilan responsif, fokus papan ketik terlihat, dan menghormati `prefers-reduced-motion`.

## Teknologi

| Bagian | Teknologi |
| --- | --- |
| Runtime dan manajer paket | [Bun](https://bun.sh) 1.x |
| Kerangka kerja | Vue 3 (Composition API, `<script setup>`) |
| Backend dan database | [Bun.serve](https://bun.com/docs/runtime/http/server) dan [SQLite](https://bun.com/docs/runtime/sqlite) |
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
bun run dev          # Vite dan API di http://localhost:5173
```

Perintah lain:

```bash
bun run build        # build produksi ke folder dist/
bun run preview      # pratinjau frontend dan API di http://127.0.0.1:3000
bun run start        # server produksi untuk frontend dan API
bun run test         # jalankan seluruh pengujian otomatis
```

`bun run test` menjalankan Vitest untuk frontend dan pengujian backend dengan runner bawaan Bun.

## Deployment

### Vercel dan Turso

Frontend dan API dapat dijalankan pada satu proyek Vercel Hobby untuk penggunaan pribadi dan nonkomersial. Hubungkan database Turso Free dari [Vercel Marketplace](https://vercel.com/marketplace/tursocloud). Turso menyimpan tugas dan tersedia selama penggunaan berada dalam kuota paket gratis. [Paket Vercel Hobby](https://vercel.com/docs/plans/hobby) · [Paket Turso Free](https://turso.tech/pricing)

File `vercel.json` mengatur npm untuk build frontend dan instalasi dependensi Vercel Functions.

| Pengaturan Vercel | Nilai |
| --- | --- |
| Application Preset | `Vite` |
| Install Command | `npm ci --include=dev` |
| Build Command | `npm exec -- vite build` |
| Output Directory | `dist` |
| Environment Variables | `TURSO_DATABASE_URL` dan `TURSO_AUTH_TOKEN` |

Hubungkan variabel Turso untuk environment Production. Jika database dibuat langsung di Turso, masukkan URL database dan tokennya melalui **Settings → Environment Variables**. Simpan token sebagai rahasia di Vercel.

Deploy commit terbaru, lalu buka `/api/health` pada domain Vercel. Saat responsnya `{"ok":true}`, coba simpan tugas dan muat ulang halaman. API membuat tabel saat koneksi pertama berhasil. Batas ukuran papan di Vercel adalah 4 MB.

### Server Bun dengan volume persisten

Jalankan satu instans layanan Bun dengan volume persisten dan HTTPS yang disediakan oleh hosting atau reverse proxy. Server melayani hasil build Vue dan `/api` melalui domain yang sama.

| Pengaturan | Nilai |
| --- | --- |
| Build | `bun install --frozen-lockfile && bun run build` |
| Start | `bun run start` |
| Port | `PORT` dari hosting, dengan nilai bawaan `3000` |
| Database | `DB_PATH` berupa lokasi file pada volume persisten, misalnya `/var/data/tenggat.sqlite`. Nilai bawaan lokal adalah `data/tenggat.sqlite`. |
| Health check | `GET /api/health` |

`GET /api/tasks` membaca papan dan mulai menyiapkan sesi peramban. `PUT /api/tasks` menyimpan daftar tugas yang sudah divalidasi dengan batas 5 MB pada server Bun. Header `If-Match` dari versi terakhir mencegah tab lama menimpa perubahan yang lebih baru.

Papan diakses tanpa login melalui cookie pada peramban dan domain yang sama. Saat papan server pertama kali diisi, tugas dari `localStorage` pada domain tersebut disalin otomatis. Jika pindah domain atau perangkat, ekspor tugas dari papan lama lalu impor ke papan baru.

## Struktur Proyek

```
tenggat/
├── index.html
├── vite.config.js
├── api/                         # endpoint untuk Vercel Functions
├── server/                      # server Bun, API tugas, dan pengujian SQLite
├── src/
│   ├── main.js                  # titik masuk aplikasi
│   ├── App.vue                  # komposisi halaman, dialog, notifikasi
│   ├── components/              # TaskCard, TaskColumn, TaskForm, FilterBar,
│   │                            # SummaryPanel, ModalShell, ConfirmDialog
│   ├── composables/
│   │   ├── useTasks.js          # state, filter, statistik, CRUD, impor/ekspor
│   │   ├── useTaskSync.js       # penyimpanan server dan pemulihan konflik
│   │   └── useTheme.js          # mode terang/gelap
│   ├── utils/                   # dates, validators, storage, samples
│   └── styles/main.css          # token desain dan gaya global
├── tests/                       # pengujian unit, komponen, dan integrasi
├── scripts/e2e_check.py         # skrip uji E2E opsional (Playwright untuk Python)
└── docs/screenshots/            # tangkapan layar aplikasi yang dihasilkan dari build ini
```

## Pengujian

- `bun run test` menguji tanggal, validasi, operasi tugas, komponen, migrasi data, pemisahan papan antarperamban, dan penanganan konflik.
- `scripts/e2e_check.py` adalah uji E2E opsional di peramban sungguhan. Jalankan `bun run dev`, lalu `python3 scripts/e2e_check.py` (memerlukan `pip install playwright` dan `playwright install chromium`). Skrip ini juga menulis tangkapan layar ke `docs/screenshots/`.

## Catatan dan Keterbatasan

- Akses papan mengikuti cookie peramban. Gunakan fitur ekspor sebagai cadangan dan untuk memindahkan tugas ke peramban lain.
- Seret-dan-lepas memakai HTML5 Drag and Drop sehingga tidak berfungsi pada sebagian peramban sentuh; tombol panah tersedia sebagai alternatif.
- Pengujian belum mencakup peramban Safari dan Firefox.
