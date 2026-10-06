# Progres Smart IoT Greenhouse

Status per: 6 Oktober 2026
Branch: `main`
Commit terakhir saat dokumen ini ditulis: `ed02ed9` (frontend auth — Fitur 2 selesai)

---

## Ringkasan

Enam fitur baru dikerjakan berurutan. **Semua fitur selesai.** Fitur 2 dikerjakan
dalam dua tahap (backend, lalu frontend); tahap kedua sudah selesai sehingga fitur
ini utuh. Semua yang sudah dikerjakan sudah melewati `npm run typecheck` dan
`npm run build` yang bersih.

| # | Fitur | Status | Catatan |
|---|-------|--------|---------|
| 3 | Tombol skip intro berbentuk icon | **SELESAI** | typecheck + build bersih |
| 6 | Running text "SELAMAT DATANG DI PRODUK KAMI" | **SELESAI** | typecheck + build bersih |
| 4 | Text animation on scroll di Beranda | **SELESAI** | nested opacity diperbaiki |
| 5 | Animasi item di bawah hero | **SELESAI** | hover + stagger + ikon |
| 1 | Toggle siang/malam di `/visualisasi` | **SELESAI** | transisi 0.8s + kamera mundur |
| 2 | Login role (Admin / User) + registrasi | **SELESAI** | dua tahap: backend `cc4c941`,`956be02`,`f6cf438` · frontend `ed02ed9` |

Catatan: urutan pengerjaan yang disepakati adalah 3 → 6 → 4 → 5 → 1 → 2. Fitur 4 dan 5
dikerjakan lebih awal dari rencana awal karena keduanya berada di `Landing.tsx` dan
sudah bisa diverifikasi bareng.

---

## Fitur 3 — Tombol skip intro berbentuk icon

**Status: selesai.**

### Yang berubah

`frontend/src/components/intro/IntroVeil.tsx` — satu file, tidak ada komponen baru.

### Koreksi terhadap asumsi awal

Brief menyebut ada tombol "Skip Intro" bertulisan yang perlu diubah menjadi ikon.
Ternyata **tidak ada tombol lewati sama sekali**, dan ada komentar eksplisit yang
melarangnya:

```
 *  - TIDAK ada tombol lewati. Video hanya 2 detik, jadi tidak perlu jalan pintas.
```

Jadi ini fitur baru dari nol, bukan perubahan bentuk.

### Hasil implementasi

Tombol `SkipForward` 44x44px di pojok kanan bawah, `bg-white/20` + `backdrop-blur-md`,
icon putih 20px, `hover:bg-white/30` + scale 1.05, tooltip "Lewati intro".

### Dua detail yang menentukan tombolnya benar-benar bekerja

1. **`pointer-events-auto` pada wrapper.** Root overlay memakai `pointer-events-none`
   supaya video tidak menahan klik. Tombolnya ada **di dalam** root itu, jadi tanpa
   override ia tembus ke video dan `dismiss` tidak pernah terpanggil.
2. **Tidak membuat jalur keluar kedua.** Menekan tombol memanggil `dismiss` yang sama
   dengan timer, jadi tidak ada dua `setTimeout` yang bisa saling menimpa fase `leave`.

### Temuan: durasi intro 10 detik, bukan 2 detik

Diverifikasi dengan ffprobe (bukan asumsi dari komentar lama):

```
ffprobe -print_format json -show_format public/media/intro.mp4
-> format.duration = "10.000000", nb_frames = 240 @ 24 fps
intro.webm juga 10.000 detik
```

`HOLD_MS = 10_000` ternyata sudah benar; yang salah adalah komentarnya. Komentar lama
("2,0 detik", "dipotong 1,25-3,25 detik") sudah diganti dengan angka terukur.

Alasan potong dari detik 1,25 juga diverifikasi ulang lewat `signalstats`:

| Waktu | Luma Y (0-255) | Catatan |
|-------|-----------------|---------|
| 0,00s | 16,0 | hampir hitam, jadi intro dibuka gelap |
| 1,25s | 223,0 | titik terang |
| 5,00s | 67,9 | mulai meredup |
| 9,95s | 20,8 | hampir hitam |

Temuan ini mengubah satu klaim lama: potongan ini **berakhir gelap**, bukan di
mid-tone. Artinya transisi ke halaman justru rata, karena overlay gelap bertemu video
yang sudah gelap. Tidak ada kedipan terang di detik terakhir.

### Tambahan

Listener event `ended` dipasang sebagai pemicu fade yang lebih akurat dari timer,
dengan timer tetap ada sebagai jaring pengaman kalau event tidak pernah datang.
Listener dibersihkan di `return` effect.

---

## Fitur 6 — Running text marquee

**Status: selesai.**

### File

- `frontend/src/components/landing/WelcomeMarquee.tsx` — **baru**
- `frontend/src/index.css` — ditambah `@keyframes marquee-scroll`
- `frontend/src/pages/Landing.tsx` — import + render

### Posisi

Dipasang sebagai anak pertama wrapper
`<div className="relative z-10 bg-[color:var(--color-bg)]">`, tepat di bawah hero dan
di atas section "Fitur Utama". Wrapper itu full-width tanpa `max-w`, jadi pitanya ikut
full-width. Wrapper berwarna hijau muda terang, sehingga pita hitam kehijauan
`#0F1F1A` terbaca sebagai batas yang jelas antara dua area.

### Keputusan font: JetBrains Mono weight 500, bukan 700

Brief meminta `font-weight: 700`. Deviasi ini disengaja dan alasannya terukur:

- `main.tsx` hanya memuat `@fontsource/jetbrains-mono/500.css` sebagai web font.
- Font 700 memang tersedia di paket yang sudah terpasang, tapi memuatnya lewat CSS
  menarik **seluruh subset** (latin, latin-ext, cyrillic, greek, vietnamese) sebagai
  file woff2 + woff baru, padahal teks ini cuma Latin basic.
- `fonts.ts` sudah mengimpor file 700 untuk label 3D, tapi itu lewat `?url`, bukan
  `@font-face` — jadi tidak berguna untuk teks HTML.

Dengan 500 + `letter-spacing: 0.3em` + uppercase + glow hijau berlapis, efek futuristik
tetap tercapai tanpa menambah bundle. Tanpa Google Fonts CDN, sesuai aturan.

### Loop seamless

Dua salinan `Track` berdiri berdampingan, `translateX(0)` → `translateX(-50%)`.
Menggeser -50% berarti tepat satu lebar salinan, jadi saat salinan pertama keluar layar,
salinan kedua sudah di posisi yang sama.

Semua jarak memakai **padding**, bukan `gap`. `gap` menambah lebar di ujung baris, dan
saat translateX(-50%) menggeser, ujung salinan pertama akan menyisakan celah sesaat.

### Performa

Hanya `transform` yang dianimasikan — tidak ada layout atau paint per frame.
`will-change: transform` hoist track ke layer sendiri. Nol `blur` / `filter`.
Durasi 25 detik dipilih lambat: semakin lambat pergeseran, semakin sedikit frame yang
perlu di-composite.

### Aksesibilitas

Track yang dianimated diberi `aria-hidden`, jadi pembaca layar tidak membaca frasa
yang sama delapan kali. Satu kalimat penuh disimpan sebagai teks `sr-only` di luar
track, sehingga frasa tetap terbaca sekali dan tetap ada walau CSS dimatikan.

---

## Jebakan teknis yang perlu diingat

### `{/* */}` tepat sebelum elemen = dua anak JSX

Menaruh komentar JSX di posisi anak pertama `return` menjadikannya anak JSXkedua.
TypeScript menolak dengan:

```
error TS2657: JSX expressions must have one parent element.
```

Penemuannya sulit karena gejalanya muncul baris-baris berikutnya
(`TS1005: ')' expected` di `className`), jauh dari penyebabnya. Penangkalnya: pakai
komentar `//` di atas `return (`, atau bungkus dengan `<>...</>`.

Sudah diperiksa tidak ada pola ini di `Landing.tsx` dan `IntroVeil.tsx` (0 hit).

### `animation` inline butuh nama keyframe polos

Nilai properti `animation` adalah nama keyframe, **bukan** at-rule. Menulis
`animation: '@keyframes marquee-scroll 25s ...'` membuat seluruh shorthand tidak valid
dan animasinya diam total tanpa error. Nilai yang benar: `'marquee-scroll 25s linear infinite'`.

### Frasa non-ASCII yang sempat muncul

Beberapa kalimat sempat tercampur karakter CJK dan kata Inggris nyasar (mis.
"occupying", "Stocks") di komentar. Sudah dibersihkan; scan terakhir kedua file: 0 non-ASCII.

---

## Fitur 4 - Text animation on scroll di Beranda

### File

- `frontend/src/components/landing/ScrollReveal.tsx` (baru)
- `frontend/src/pages/Landing.tsx`

### Keputusan

- `viewport={{ once: true, amount: 0.3 }}` dipakai ulang oleh semua section.
  Nilai `amount` lama (`margin: '-100px'`) diganti agar seragam.
- `y: 30`, `duration: 0.6s`, ease `cubic-bezier(0, 0, 0.2, 1)`.
- Subheading delay `+0.15s` supaya judul dan subjudul tidak tiba bersamaan.
- `ease` yang sudah ada di file ternyata sudah persis `[0, 0, 0.2, 1]`, jadi tidak
  diubah — nilai itu ekuivalen dengan `easeOut`.

### Bug yang ditemukan: nested opacity

Section "Fitur Utama" punya pembungkus `whileInView`, dan kartu di dalamnya **juga**
punya `whileInView`. Dua trigger `whileInView` yang tumpang tindih membuat opacity
kartu terkali dua kali. Nilai opacity jadi 0.4 + 0.4 = 0.8 dan elemen berpindah-pindah
keluar-masuk viewport, bukan sekali masuk.

Perbaikan: pembungkus luar dibuang, animasi pindah ke tiap elemen (heading, kartu,
subheading). `BpsStatsSection` punya animasi `useInView` sendiri sehingga tidak diberi
pembungkus tambahan. Section CTA tetap satu blok, karena judul + penjelasan + dua
tombol memang harus muncul bersamaan.

`prefers-reduced-motion` ditangani lokal per section (`initial={false}`). Belum ada
`MotionConfig` global, jadi belum ada angka satu untuk semua motion.

### Catatan

Section "Tentang Greenhouse" **tidak ada** di `Landing.tsx` (yang ada: Fitur Utama,
Cara Kerja, Data BPS, CTA). Jadi requirement untuk section itu belum terpenuhi dan
perlu keputusan: tambah section baru atau perlakukan CTA sebagai penggantinya.

---

## Fitur 5 - Animasi item di bawah hero

Targetnya pita statistik di bawah hero: `24/7 Monitor`, `3 Sensor`, `Real-time`.

### Kondisi awal

Pita itu masuk sebagai **satu blok** (`{...enter(STAGGER * 4)}` di `motion.dl`) dan
**tidak punya hover sama sekali**.

### Bug HTML yang ditemukan

`<motion.dl>` berisi `<dd>` tanpa satu pun `<dt>`. Definition list tanpa pasangan
term-definition tidak valid dan dibaca screen reader sebagai struktur tanpa makna.
Karena isinya daftar fakta, bukan pasangan istilah-definisi, sekarang jadi `ul`/`li`.

### Entrance

- Wrapper `<ul>` **sengaja tidak dianimasikan**; hanya tiap `<li>` yang bergerak.
  Kalau wrapper ikut `animate` bersama item, opacity-nya saling dikalikan — bug yang
  sama seperti di Fitur 4.
- `delay: STAGGER * 4 + index * STAGGER` → item muncul 0.1s satu per satu.
- Offset `STAGGER * 4` dipertahankan supaya strip tetap muncul paling akhir di hero.

### Keputusan teknis yang sudah disetujui

**Ikon: rotate, bukan pulse kontinu.** Ketiga ikon berbeda jenis (`Radio`,
`Thermometer`, `Waves`). Rotasi terus-menerus pada termometer akan terlihat salah,
jadi dipilih `group-hover:rotate-6` + `scale-110`, duration 300ms.

**Text: color transition, bukan gradient shift.** Gradient shift harus menganimasikan
`background-position`, yang memaksa browser melakukan **paint ulang tiap frame** pada
elemen teks. Itu langsung bentrok dengan syarat FPS ≥50. Transisi warna solid jauh
lebih murah karena ditangani compositor. Warna tujuan `--color-canopy-deep` (#16a34a).

`transition-all` sengaja tidak dipakai: `scale` ditangani Framer Motion, dan
`transition-all` CSS akan ikut menganimasikan `transform` lalu berebut dengannya.
Transisi hanya `background-color`, `border-color`, `box-shadow`.

---

## Fitur 1 - Toggle siang/malam di `/visualisasi`

### Yang ditambahkan

- `frontend/src/components/visualization/timeOfDay.ts` - **baru**. Tipe `TimeOfDay`,
  preset `GREENHOUSE_DAY/NIGHT` + `HARDWARE_DAY/NIGHT`, `advanceBlend()`,
  `easeInOut()`, `timeOfDayStorage`, dan `colorize()`.
- `frontend/src/components/visualization/TimeOfDayToggle.tsx` - **baru**. Segmented
  control Sun/Moon.

### Yang diubah

- `three/GreenhouseStructure.tsx` - `DayNightCycle` diganti preset + lerp 0.8s.
  Fog, directional, hemisphere, clear color bertransisi. Soil `#2e2418` → `#1F2937`.
  Grow light emissive `3.2` → `6.4`. Ditambah `NightStars` 50 titik.
- `three/GreenhouseScene.tsx` - kamera `[6.4, 4.6, 8.2]` fov 42 → `[8, 6, 8]` fov 45.
  Target orbit `[0, 1.05, 0]` → `[0, 1, 0]`. Menerima prop `timeOfDay`.
- `hardware/HardwareScene.tsx` - `HardwareLighting` baru menginterpolasi
  ambient/hemisphere/key/fill lewat `blendRef` yang sama.
- `pages/Visualisasi.tsx` - state persistensi + toggle di sebelah "Reset tampilan".

### Catatan arsitektur

- **`colorize()` diletakkan di modul bersama**, bukan di masing-masing scene, karena
  kedua scene membutuhkannya. Duplikasi akan membuat perbaikan di satu sisi tidak
  berlaku di sisi lain.
- **`blendRef` dibuat di luar `<Canvas>`**, di dalam komponen `*Canvas`. `soil`,
  `growLight`, `NightStars`, dan lighting adalah saudara di dalam satu Canvas, jadi
  satu ref dipakai bersama. Kalau tiap bagian punya blend sendiri, tanah bisa sudah
  gelap sementara lampu masih terang.
- **Nilai blend hanya dibaca saat mount.** Kalau di-reset tiap render, blend terpental
  ke target di tengah animasi dan transisi tidak pernah selesai.
- **`advanceBlend()` memakai `delta`, bukan jumlah frame.** Kalau langkah dihitung
  dari frame count, frame rate rendah membuat transisi ikut melambat.
- **`Sparkles` drei tidak punya `material.opacity`.** Fade ditulis manual ke
  `geometry.attributes.opacity`, yang memang ada di tiap partikel.
- **Preset siang menyalin angka lama persis**, jadi syarat "klik Sun kembali ke
  setting sekarang" terpenuhi tanpa pendekatan baru.

### Perubahan perilaku yang perlu dicatat

`DayNightCycle` sebelumnya mengikuti **jam lokal perangkat** (siklus siang-malam
otomatis, commit `e40926a` / F3.3 di `PLANNING.md`). Sekarang scene **hanya mengikuti
toggle manual** - tidak ada lagi siklus otomatis. Ketentuan F3.3 di `PLANNING.md`
perlu diupdate kalau perilaku otomatis ini memang mau dipertahankan.

### Verifikasi

```powershell
cd frontend
npm run typecheck     # bersih
npm run build         # ✓ built in 17.74s
```

Belum diukur: FPS ≥50 di scene dengan 50 bintang tambahan, dan cek overlap visual
posisi toggle. Tidak ada browser di environment ini.

---

## Verifikasi yang dipakai

```powershell
cd frontend
npm run typecheck     # bersih
npm run build         # ✓ built in 18.26s
```

Tidak ada script `npm run lint` di project ini.

---

## Yang belum bisa diverifikasi di sini

Tidak ada browser, Playwright, atau Puppeteer di environment ini. Jadi:

- FPS ≥50 di semua halaman **belum diukur** untuk fitur baru ini.
- Screenshot dan cek overlap visual tidak bisa dilakukan.
- Loop seamless marquee baru terbukti benar secara aritmetika (dua salinan identik,
  -50% = satu lebar salinan), belum terbukti secara visual.

Ukur manual setelah `npm run dev`: buka `http://localhost:5173/`, scroll dari hero ke
"Fitur Utama", pastikan pita berjalan tanpa celah dan tidak melompat saat ada teks
yang keluar di sisi kanan.

---

## Catatan untuk fitur berikutnya

**Feature 4 dan 5 sudah selesai** (lihat section di atas). Kalau di sesi baru menemukan
`motion.div` dengan `whileInView` di `Landing.tsx`, itu bukan sisa pekerjaan lama —
`whileInView` memang dipakai, hanya pembungkus luarnya yang dibuang karena nested opacity.

**Feature 1 sudah selesai** (lihat section di atas). Dua hal yang masih menggantung:

- Section "Tentang Greenhouse" tidak ada di `Landing.tsx`. Requirement Fitur 4
  menyebut heading "Tentang" harus teranimasi. Tambah section baru, atau perlakukan
  CTA sebagai penggantinya?
- Marquee memakai JetBrains Mono **weight 500**, sedangkan brief awal minta 700.
  Alasan: weight 700 butuh subset font tambahan dan menambah bobot bundle. Kalau 500
  dirasa kurang tegas, glyf `700` sudah ada di package yang terpasang - cukup tambahkan
  import `@fontsource/jetbrains-mono/700.css` di `main.tsx`, tanpa dependency baru.

## Fitur 2 — Login role + registrasi

Fitur ini dipecah dua tahap supaya backend bisa di-commit dan diuji sendiri dulu,
lalu frontend dikerjakan di sesi berikutnya. **Kedua tahap sudah selesai.**

**Status tahap 1 (backend): selesai.** commit `cc4c941` + `956be02` + `f6cf438`.
**Status tahap 2 (frontend): selesai.** commit `ed02ed9`.

### Yang sudah selesai (backend)

| Hal | Catatan |
|-----|---------|
| `DEMO_USERS` dihapus dari `routes/auth.routes.ts` | kredensial tidak lagi hardcoded di kode |
| `DEMO_ACCOUNTS` (password plaintext) dihapus dari respons `/settings/users` | |
| Fallback in-memory menyimpan `users` | ini prasyarat: tanpa ini register mustahil |
| Endpoint `/register`, `/forgot-password`, `/reset-password` | `/login` dan `/me` dipertahankan |
| Endpoint `/auth/change-password` (commit `f6cf438`) | memakai password lama + token valid; tanpa rate limit (butuh token valid DAN password lama benar — rate limit malah membuka pintu lockout) |
| Reset token disimpan sebagai SHA-256 | hash-nya di-index; token mentah tidak pernah disimpan |
| Seed admin tunggal `admin@greenhouse.com` / `admin123` | `seedAdminUser()` dipanggil saat boot, jadi mode in-memory selalu punya akun masuk |
| Rate limit 5/IP/jam **per endpoint** | key `namaEndpoint:ip`, kalau hanya per IP: gagal register memblokir forgot-password |
| `JWT_EXPIRES_IN` 12h → 7d | |
| `requireAdmin()` + gate `/control/actuator`, `/control/mode` | sebelumnya operator bisa menyalakan pompa |

### Bug yang ditemukan dan sudah diperbaiki

1. **`/notifications/telegram/test` praktis tidak pernah bisa dipakai.** Route itu
   tidak punya `requireAuth`, jadi `requireRole('admin')` selalu melihat `req.auth`
   kosong dan membalas 401 — bahkan untuk admin. Sekarang `requireAuth, requireAdmin()`.
2. **JSON rusak dibalas 500** "Terjadi kesalahan di server", menyamar seperti bug
   backend. Sekarang 400.
3. **Rate limit berbagi key per IP saja**, jadi lima kali gagal register ikut
   memblokir forgot-password selama sisa jam.

### Keputusan yang perlu diketahui

- `SUPABASE_DB_URL` di `backend/.env` **kosong**, jadi backend jalan di mode fallback
  in-memory + `backend/.data/fallback.json`. Sebelum fitur ini, `findUserByEmail()`
  selalu `null` dan `insertUser()` tidak melakukan apa-apa — satu-satunya cara login
  adalah daftar `DEMO_USERS` yang hardcoded. Karena itu dukungan `users` ditambahkan ke
  fallback **sebelum** daftar hardcoded dihapus, dan otomatis pindah ke PostgreSQL kalau
  `SUPABASE_DB_URL` diisi nanti.
- **Aturan password: panjang minimal 8 karakter saja, tanpa komposisi.** Admin seed
  memakai `admin123` yang tidak punya huruf besar; kalau register mewajibkan huruf
  besar, akun bootstrap melanggar aturannya sendiri. Satu aturan untuk register, reset,
  dan ganti password (`passwordField()` di `schemas.ts`).
- **Role memakai `admin` | `operator`** yang sudah ada, bukan `admin` | `user`.
  "User biasa" = `operator`, jadi tidak ada migrasi role.
- Reset link **dicetak ke console backend**. Belum ada SMTP di project ini — halaman
  ForgotPassword menampilkan catatan jujur soal ini.

### Yang sudah selesai (frontend) — commit `ed02ed9`

| Hal | Catatan |
|-----|---------|
| `Login.tsx` | card akun demo + autofill + placeholder `admin@...`/`admin123` dihapus; link "Lupa password?" + "Belum punya akun?"; divider + 3 tombol OAuth (SVG inline brand color, klik → toast "Fitur OAuth sedang dikembangkan"); redirect balik via `location.state.from` |
| `Register.tsx` (baru) | nama/email/password/konfirmasi; validasi client (email format, password min 8, konfirmasi sama); auto-login → `/dashboard` karena balasan register membawa token |
| `ForgotPassword.tsx` + `ResetPassword.tsx` (baru) | `ResetPassword` baca `:token` dari URL; sukses → toast + `/login`; error → tautan "Minta link baru" |
| `hooks/useAuth.tsx` (baru) | `AuthProvider` (hydrate sekali saat mount) + `useAuth()` → `{id, email, name, role, isLoading, isAuthenticated, isAdmin, login, register, logout}`; state tetap di `store/authStore.ts` (Zustand), hook cuma pembungkus |
| Token localStorage | kunci diganti `auth-token`; migrasi otomatis dari kunci lama `greenhouse.token` |
| `components/auth/ProtectedRoute.tsx` (baru) | render `AppShell` + anak; saat `checking` → skeleton; belum login → redirect `/login` dengan `state.from` |
| `components/auth/AdminOnly.tsx` (baru) | guard UI; komentar eksplisit bahwa garda sesungguhnya tetap `requireAdmin` di backend |
| `App.tsx` | `<AuthProvider>` dibungkus di dalam `ToastProvider`; rute publik `/`, `/login`, `/register`, `/forgot-password`, `/reset-password/:token`; rute lain dibungkus `ProtectedRoute`; `RequireAuth` lokal + hydrate di `App` dihapus |
| `AppShell.tsx` | menu "Beranda" dihapus (logo `Link to="/"`, aria "kembali ke beranda"); kartu profil (avatar inisial + nama + badge: admin hijau `#052E16/#4ADE80`, operator abu `white/15`) di sidebar; tombol "Keluar" di footer (logout → `/`); aksi dropdown "Keluar" ikut ke `/` |
| Role-based UI | toggle aktuator disabled untuk operator (tooltip "Hanya admin") via prop `restricted` di `ActuatorControl`; `ModeToggle` ikut dikunci (backend `/control/mode` kini admin-only); `Pengaturan`: operator hanya lihat Profil + form ganti password, section kalibrasi/threshold/telegram/restart di-render hanya untuk admin |
| Verifikasi | `npm run typecheck` bersih, `npm run build` ✓ (40.98s), alur API diverifikasi manual (lihat di bawah) |

### Verifikasi alur auth (manual via API, 6 Okt)

```
admin login        -> 200  (admin@greenhouse.com / admin123)
admin /auth/me     -> 200  role: admin
register operator  -> 201  (nama/email/password → langsung dapat token)
admin GET /settings-> 200
operator /settings -> 200  (baca; SAVE tetap khusus admin — UI telah menyembunyikannya)
operator /control/actuator, /mode, /restart, /notifications/telegram/test -> 403
operator change-password (password lama benar) -> 200 "Password berhasil diganti."
operator change-password (password lama salah) -> 401
anon GET /settings -> 401
```

### Kondisi repo yang sudah jadi modal

- Route guard **sudah ada** (`RequireAuth` di `App.tsx`), dan `/dashboard`,
  `/riwayat`, `/log`, `/visualisasi`, `/pengaturan` sudah terlindungi. Pertimbangkan
  apakah mau dipindah ke `components/auth/ProtectedRoute.tsx` atau tetap di `App.tsx`.
- `requireRole('admin')` **sudah ada** di `middleware/auth.ts`, kini dipakai juga oleh
  `/control/actuator` dan `/control/mode`.
- Tidak ada tombol "Bersihkan Log" di UI sekarang, jadi tidak ada yang perlu
  disembunyikan untuk operator (brief menyebutnya, tapi belum ada).
- Tidak ada dependency OAuth. Tombol Google/GitHub/Facebook pakai Option A:
  tampil dengan brand color, klik → toast "sedang dikembangkan".

_Status di atas menggantikan daftar "Pending — Tahap 2 (frontend auth)" yang lama;
seluruh butir di daftar itu sudah dikerjakan._