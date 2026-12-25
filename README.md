# Tenggat - Pengelola Tugas Kuliah

Tenggat adalah aplikasi web satu halaman untuk membantu mahasiswa mencatat tugas kuliah, memantau tenggat, dan melihat progres penyelesaian. Tugas ditampilkan pada papan tiga kolom (Akan dikerjakan, Sedang dikerjakan, Selesai) dengan penanda visual untuk tugas yang mendesak atau terlambat.

**[Buka aplikasi Tenggat](https://tenggat-manage.vercel.app/)**

## Fitur

- Tambah, ubah, dan hapus tugas (judul, mata kuliah, tenggat, prioritas, catatan).
- Papan status tiga kolom; kartu dipindahkan dengan seret-dan-lepas atau tombol panah (dapat dipakai lewat papan ketik).
- Penanda tenggat otomatis: "Terlambat n hari", "Hari ini", "Besok", "n hari lagi".
- Ringkasan progres: persentase selesai, tugas aktif, mendesak (3 hari atau kurang), dan terlambat.
- Pencarian, filter mata kuliah dan prioritas, serta pengurutan.
- Validasi input dengan pesan galat yang jelas dan dibersihkan otomatis saat diperbaiki.
- Ekspor dan impor data JSON (impor memeriksa struktur, ukuran maksimal 1 MB, dan melewati data tidak valid atau duplikat).
- Penyimpanan otomatis di SQLite dengan papan privat untuk tiap profil peramban dan salinan lokal untuk dilihat atau diekspor saat koneksi gagal.
- Masuk dengan Google untuk memakai papan yang sama di laptop dan HP, dengan pilihan menggabungkan tugas dari papan lama.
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

### Login Google dan sinkronisasi perangkat

1. Buka [Google Auth Platform](https://console.cloud.google.com/auth/clients), pilih proyek Google Cloud, lalu siapkan **Branding**, **Audience**, dan akses data untuk `openid`, `email`, serta `profile`. Jika aplikasi masih berstatus **Testing**, tambahkan alamat Google yang akan dipakai ke **Test users**.
2. Buat OAuth Client bertipe **Web application**. Tambahkan `https://tenggat-manage.vercel.app/api/auth-callback` sebagai **Authorized redirect URI**. Gunakan domain produksi yang sama untuk nilai redirect di Vercel. [Panduan OAuth Google](https://developers.google.com/identity/protocols/oauth2/web-server)
3. Atur variabel berikut di **Vercel → Settings → Environment Variables** untuk **Production**.

| Variabel | Nilai |
| --- | --- |
| `GOOGLE_CLIENT_ID` | Client ID dari Google Auth Platform |
| `GOOGLE_CLIENT_SECRET` | Client Secret dari Google Auth Platform. Simpan sebagai Secret. |
| `GOOGLE_REDIRECT_URI` | `https://tenggat-manage.vercel.app/api/auth-callback` |

Deploy commit terbaru setelah konfigurasi tersimpan. Gunakan Node.js 22.12 atau lebih baru untuk build dan Vercel Functions. Setelah status deployment **Current**, buka **Masuk → Masuk dengan Google**. Ulangi di HP dengan akun yang sama. Papan akun dimuat ulang saat halaman dibuka atau aplikasi kembali terlihat.

Jika perangkat punya papan lama, pilih **Gabungkan tugas** setelah masuk. Tugas yang ID-nya sudah ada di akun dilewati, dan papan tamu tetap bisa dibuka setelah keluar. Untuk mencoba OAuth secara lokal, daftarkan `http://localhost:5173/api/auth-callback` di Google dan gunakan URI tersebut di `.env.local`.

### Pengingat tenggat di HP

Setelah `npm ci --include=dev`, jalankan dua perintah berikut di komputer. Buat kunci Web Push sekali dan simpan pasangan kuncinya untuk deployment berikutnya.

```sh
npm exec -- web-push generate-vapid-keys --json
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

Tambahkan variabel berikut di **Vercel → Environment Variables** untuk **Production**. Jika sudah memiliki file konfigurasi pengingat, impor melalui **Import .env**.

| Variabel | Nilai |
| --- | --- |
| `WEB_PUSH_PUBLIC_KEY` | `publicKey` dari keluaran perintah pertama |
| `WEB_PUSH_PRIVATE_KEY` | `privateKey` dari keluaran perintah pertama. Simpan sebagai Secret. |
| `WEB_PUSH_SUBJECT` | URL Tenggat atau alamat kontak, misalnya `mailto:nama@example.com` |
| `CRON_SECRET` | String acak dari perintah kedua. Simpan sebagai Secret. |

Deploy commit terbaru di Vercel setelah variabel tersimpan. Kemudian buka **Workers & Pages** di Cloudflare dan buat Worker bernama `tenggat-reminders`. Ganti kode awal di **Edit code** dengan isi [cloudflare/worker.js](cloudflare/worker.js), lalu deploy. [Panduan Cloudflare Workers](https://developers.cloudflare.com/workers/get-started/dashboard/)

1. Di **Settings → Variables and Secrets**, tambahkan **Secret** bernama `CRON_SECRET` dengan nilai yang sama seperti di Vercel. [Secret Cloudflare](https://developers.cloudflare.com/workers/configuration/secrets/#via-the-dashboard)
2. Di **Settings → Triggers → Cron Triggers**, tambahkan ekspresi `* * * * *` untuk memeriksa tenggat setiap menit. Jadwal baru dapat memerlukan hingga 15 menit untuk aktif. [Cron Trigger Cloudflare](https://developers.cloudflare.com/workers/configuration/cron-triggers/)
3. Buka **Pengingat → Aktifkan pengingat** di HP, lalu berikan izin. Di iPhone, buka Tenggat di Safari, pilih **Bagikan → Tambahkan ke Layar Utama**, lalu buka dari ikon Tenggat. Gunakan akun yang sama untuk membuka papan yang sudah tersinkron. [Web Push di iPhone](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)

Tenggat mengirim pengingat 3 jam, 2 jam, 1 jam, 30 menit, 20 menit, 10 menit, dan 5 menit sebelum jam pengumpulan (WIB) untuk tugas aktif yang memiliki jam. Pengiriman yang sedikit terlambat masih dapat dicoba dalam jendela dua menit. Untuk menguji, tambahkan tugas dengan jam tenggat 12 menit dari sekarang setelah Cron Trigger aktif. Harapkan pengingat dengan waktu tersisa sekitar 10 dan 5 menit.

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

Papan tamu diakses melalui cookie pada peramban dan domain yang sama. Saat papan tamu pertama kali diisi, tugas dari `localStorage` pada domain tersebut disalin otomatis. Papan akun dapat dibuka lintas perangkat dengan akun Google yang sama.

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

- Akses papan tamu mengikuti cookie peramban. Gunakan login Google untuk sinkronisasi lintas perangkat, atau fitur ekspor untuk cadangan.
- Seret-dan-lepas memakai HTML5 Drag and Drop sehingga tidak berfungsi pada sebagian peramban sentuh; tombol panah tersedia sebagai alternatif.
- Pengujian belum mencakup peramban Safari dan Firefox.
