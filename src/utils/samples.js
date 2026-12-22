import { dateInJakarta, parseISODate, toISODate } from './dates.js'

const offset = (days, base) => {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + days)
  return toISODate(d)
}

/** Contoh data agar pengguna baru dapat langsung mencoba fitur aplikasi. */
export function buildSampleTasks(now = new Date()) {
  const base = parseISODate(dateInJakarta(now))
  return [
    { title: 'Laporan praktikum basis data', course: 'Basis Data', description: 'ERD dan query join untuk studi kasus perpustakaan.', deadline: offset(-1, base), priority: 'tinggi', status: 'doing' },
    { title: 'Proposal proyek aplikasi web', course: 'Pengembangan Aplikasi Berbasis Web', description: 'Minimal lima halaman, memuat gambar dan contoh kode.', deadline: offset(2, base), priority: 'tinggi', status: 'doing' },
    { title: 'Latihan soal algoritma graf', course: 'Struktur Data', description: '', deadline: offset(5, base), priority: 'sedang', status: 'todo' },
    { title: 'Ringkasan jurnal interaksi manusia dan komputer', course: 'Interaksi Manusia dan Komputer', description: 'Pilih satu jurnal dari tiga tahun terakhir.', deadline: offset(9, base), priority: 'rendah', status: 'todo' },
    { title: 'Kuis jaringan komputer', course: 'Jaringan Komputer', description: 'Materi subnetting dan routing statis.', deadline: offset(-3, base), priority: 'sedang', status: 'done' },
  ]
}
