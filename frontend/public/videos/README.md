# Background video halaman Beranda

Folder ini menyimpan file video yang dipakai `<VideoBackground />`
(`src/components/landing/VideoBackground.tsx`) sebagai background halaman
Beranda. **Folder ini sengaja berisi file executable yang di-host sendiri,
jangan di-commit ke git** (video cukup besar, bikin repo berat).

## Nama file yang dibaca aplikasi

Taruh tepat dengan nama ini, huruf besar/kecil harus sama:

| File                | Peran                                        | Wajib?                  |
| ------------------- | -------------------------------------------- | ----------------------- |
| `greenhouse-bg.webm` | Sumber pertama (VP9/VP8, paling ringan)     | sangat disarankan      |
| `greenhouse-bg.mp4`  | Cadangan kalau WebM tidak didukung          | sangat disarankan      |
| `greenhouse-bg-poster.jpg` | Thumbnail saat loading / gambar statis | sangat disarankan |

Kalau file belum ada, halaman **tidak akan error**: komponen turun ke
gradient hijau lembut seperti sebelumnya.

## Syarat file

- Resolusi: 1920x1080 (16:9)
- Durasi: 8-15 detik (memang di-loop)
- Ukuran: **< 2 MB per file**
- Tanpa audio (`-an`) supaya hemat dan tidak memicuemblahan autoplay
- Gerakan pelan, kontras sedang-tinggi: teks hero dan tombol diletakkan di
  atasnya, jadi jangan pakai video yang sangat ramai atau sangat gelap

## Cara membuat versi ringan dari video sumber

```bash
# WebM (VP9, kompresi paling baik) - dipakai lebih dulu oleh browser
ffmpeg -i input.mp4 -c:v libvpx-vp9 -crf 35 -b:v 1M -an greenhouse-bg.webm

# MP4 (H.264) - cadangan untuk Safari dan browser lama
ffmpeg -i input.mp4 -c:v libx264 -crf 28 -preset slow -an greenhouse-bg.mp4

# Poster: ambil satu frame sebagai gambar JPEG
ffmpeg -i input.mp4 -ss 00:00:02 -vframes 1 -q:v 3 greenhouse-bg-poster.jpg
```

## Kenapa `preload="metadata"`

Video dimuat dengan `preload="metadata"`, jadi browser hanya mengambil
ukuran/durasi dulu, bukan seluruh file. playback baru berjalan saat layer
ini benar-benar terlihat di layar (`IntersectionObserver`).
