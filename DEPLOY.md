# Panduan Deploy Online

Panduan ini untuk menjalankan Smart IoT Greenhouse di server (bukan `localhost`).
Semua konfigurasi memakai environment variable. **Jangan pernah commit file `.env`.**

## 1. Arsitektur singkat

```
Browser  ──HTTPS──>  Frontend (Vite build, static)
                 │
                 ├── REST /api ─┐
                 └── Socket.io ─┼──> Backend (Express, port dari env.PORT)
ESP32 / simulator ──MQTT───────┘      Broker MQTT (Aedes lokal / broker cloud)
```

Saat frontend dan backend berada di domain yang sama, pakai reverse proxy
(Nginx/Caddy/Cloudflare) untuk meneruskan `/api` dan `/socket.io` ke backend.
Frontend produksi otomatis memakai `window.location.origin` bila
`VITE_API_URL` / `VITE_SOCKET_URL` kosong.

## 2. Backend

```bash
npm install
npm run build --workspace backend
cd backend && node dist/index.js
```

Salin `backend/.env.example` menjadi `backend/.env` lalu isi minimal:

| Variable | Wajib | Catatan |
| --- | --- | --- |
| `PORT` | opsional | Default `3001`. |
| `NODE_ENV` | **ya** | `production`. |
| `JWT_SECRET` | **ya** | Minimal 16 karakter; backend menolak startup jika masih default dev. |
| `CORS_ORIGIN` | **ya** | Origin frontend, comma-separated jika lebih dari satu. Tanpa wildcard. |
| `APP_URL` | opsional | Dipakai untuk teks tautan reset password. |
| `SUPABASE_DB_URL` | opsional | Kosong = fallback in-memory + file `backend/.data/`. Isi untuk durability 24 jam/global. |
| `MQTT_BROKER_ENABLED` | opsional | `true` jika backend menjalankan broker Aedes sendiri; `false` jika memakai broker eksternal. |
| `MQTT_HOST` | opsional | Host broker yang dipakai client backend. Default `localhost`; isi IP/domain broker cloud saat memakai broker eksternal. |
| `MQTT_PORT` / `MQTT_WS_PORT` | opsional | Default `1883` / `9001`. Perlu dibuka hanya untuk ESP32/simulator. |
| `MQTT_USERNAME` / `MQTT_PASSWORD` | opsional | Kredensial broker; jangan dipsi di frontend. |
| `MANIFEST_URL` | opsional | URL manifest firmware (mis. GitHub Pages). Kosong = tombol "Cek Update Firmware" dinonaktifkan. |
| `OPENWEATHER_API_KEY`, `GREENHOUSE_*`, `BPS_API_KEY`, `TELEGRAM_*` | opsional | Fitur tetap jalan dengan status "belum dikonfigurasi". |

Contoh produksi:

```env
NODE_ENV=production
PORT=3001
JWT_SECRET=ganti-dengan-random-64-karakter
CORS_ORIGIN=https://greenhouse.example.com
APP_URL=https://greenhouse.example.com
MANIFEST_URL=https://username.github.io/smart-greenhouse-web/firmware-manifest.json
SUPABASE_DB_URL=postgresql://...
MQTT_BROKER_ENABLED=true
MQTT_HOST=localhost
```

Jika memakai Supabase/Timescale, jalankan sekali:

```bash
npm run db:setup
```

## 3. Frontend

```bash
npm install
npm run build --workspace frontend
```

Hasil ada di `frontend/dist/`. Upload ke static hosting (Nginx, Netlify,
Cloudflare Pages, GitHub Pages, dll.). Salin `frontend/.env.example` menjadi
`frontend/.env` **sebelum build**:

```env
VITE_API_URL=
VITE_SOCKET_URL=
```

Kosong keduanya saat memakai reverse proxy di origin yang sama. Jika backend
ada di domain lain, isi keduanya dengan URL absolut yang sudah HTTPS:

```env
VITE_API_URL=https://api.greenhouse.example.com/api
VITE_SOCKET_URL=https://api.greenhouse.example.com
```

> `VITE_*` ikut ter-bundle ke browser. Jangan pernah memasukkan kunci rahasia
> di sini. Semua kunci (OpenWeather, BPS, Telegram, database, MQTT admin)
> tetap berada di backend.

## 4. Reverse proxy (contoh Nginx)

```nginx
server {
    listen 443 ssl;
    server_name greenhouse.example.com;

    root /var/www/greenhouse/dist;
    try_files $uri $uri/ /index.html;

    location /api/ {
        proxy_pass http://127.0.0.1:3001;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }

    location /socket.io/ {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
```

## 5. ESP32 / MQTT saat online

- Flash firmware dari `firmware/smart_greenhouse_mqtt/`. Salin `secrets.h.example`
  menjadi `secrets.h` (file ini di-ignore git) lalu isi WiFi dan broker.
- `MQTT_HOST` di `secrets.h` harus menunjuk ke host backend/broker yang dapat
  dijangkau ESP32 (IP privat atau domain MQTT). Bukan `localhost` dari
  perangkat.
- Topik: `greenhouse/telemetry`, `greenhouse/status`, `greenhouse/cmd`,
  `greenhouse/config`. Detail payload ada di `docs/TELEMETRY_OTA_CONTRACT.md`.
- Firewall: izinkan TCP `1883` (MQTT) dan `9001` (WebSocket MQTT, opsional)
  hanya dari perangkat yang dipercaya. Jangan ekspos broker ke internet tanpa
  autentikasi/TLS.
- Telemetry sensor gagal dikirim sebagai `null` + `sensorError`, bukan `0`.
  Dashboard menampilkan `—`, bukan angka palsu.

## 6. Akses demo untuk pemeriksa

1. Buka `https://greenhouse.example.com`.
2. Login dengan akun admin bawaan yang dibuat otomatis saat backend pertama
   kali start: `admin@greenhouse.com` / `admin123`.
3. **Segera ganti kata sandi** lewat menu Pengaturan → Kata sandi sebelum
   memperlihatkan demo, atau buat akun khusus examiner.
4. Peran:
   - **Admin**: dapat mengubah mode, menyalakan pompa/kipas/lampu, threshold,
     kalibrasi, dan restart perangkat.
   - **Operator**: hanya melihat data dan log.
5. Untuk demo tanpa ESP32 fisik, jalankan simulator (`npm run dev:simulator`)
   atau pakai panel Dev Mode di halaman Visualisasi. Log simulasi diberi
   prefix `[SIMULASI]` agar tidak disalahartikan sebagai error perangkat nyata.
6. Unduh CSV: halaman Riwayat → **Unduh CSV**. Request memakai token login
   (`Authorization: Bearer ...`), jadi tetap berfungsi ketika endpoint
   `/api/sensors/export.csv` dilindungi autentikasi.

## 7. Checklist sebelum produksi

- [ ] `.env` tidak ikut ter-commit.
- [ ] `JWT_SECRET` diganti dan `NODE_ENV=production`.
- [ ] `CORS_ORIGIN` hanya berisi domain sendiri.
- [ ] HTTPS aktif untuk frontend, REST, dan Socket.io.
- [ ] MQTT broker tidak terbuka publik tanpa auth.
- [ ] `npm run typecheck` dan `npm run build` lulus.
- [ ] Login, Dashboard, Visualisasi, Riwayat + CSV, Log, Pengaturan sudah
      dicoba di domain produksi.
