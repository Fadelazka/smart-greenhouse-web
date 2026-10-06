/**
 * Kontrak data scene hardware 3D.
 *
 * SEMUA ukuran komponen dan warna kabel di file ini diturunkan dari
 * `diagram.json` (Wokwi) dan `sketch.ino` (firmware), bukan dikarang.
 *
 * TENTANG POSISI
 * --------------
 * Posisi TIDAK lagi mengikuti tata letak `diagram.json`. Versi sebelumnya
 * memakai posisi kanvas Wokwi apa adanya, dan hasilnya adalah berantakan:
 * DHT22 kiri-atas tapi potentiometer juga di kiri jauh, OLED menumpuk di
 * belakang relay, dan grow light melayang tepat di atas ESP32 sehingga menutupi
 * board utama. Untuk scene presentasi, bukan rekonstruksi diagram, tata letak
 * yang bisa dibaca jauh lebih berharga daripada kesetiaan pada koordinat Wokwi.
 *
 * Posisi sekarang disusun per kelompok fungsi dengan jarak antar tepi yang
 * seragam. Sumber angkanya satu file, `LAYOUT` di bawah, supaya menggeser satu
 * komponen cukup mengubah satu baris. `PIN_ANCHOR` tetap koordinat lokal
 * terhadap komponennya, jadi perubahan posisi tidak menyentuh data kabel.
 *
 * Pin
 * ---
 * DHT22 tercatat sebagai `dht1:SDA` di `diagram.json`, tapi itu hanya label
 * Wokwi. DHT22 adalah protokol satu-kawat (single-wire): VCC, GND, dan DATA.
 * Tidak ada I2C di DHT22 sama sekali. Jadi label di sini memakai DATA.
 */

import type { HardwareComponentId, HardwareStatus } from '@/types';

/** Satu pin yang terhubung antara komponen dan ESP32. */
export type HardwarePin = {
  /** Nama pin pada komponen, misal "DATA". */
  label: string;
  /** Pin ESP32 tujuan, misal "GPIO 15". */
  espPin: string;
  /** Keterangan tambahan opsional, misal "input-only". */
  note?: string;
};

export type HardwarePartMeta = {
  id: HardwareComponentId;
  /** Nama lengkap untuk panel detail. */
  name: string;
  /** Nama pendek untuk label kecil di atas model. */
  shortName: string;
  /** Fungsi dalam Bahasa Indonesia. */
  description: string;
  /** Posisi pusat komponen di scene, dibaca dari `LAYOUT`. */
  position: [number, number, number];
  /** Ukuran dasar [lebar X, tinggi Y, dalam Z] dalam unit scene. */
  size: [number, number, number];
  pins: HardwarePin[];
};

/** Warna kabel, diambil dari field ketiga tiap entri `connections`. */
export const WIRE_COLOR = {
  gnd: '#4b5563',
  vcc: '#ef4444',
  sig: '#facc15',
  data: '#22d3ee',
  in: '#84cc16',
  sda: '#e879f9',
  scl: '#f8fafc',
} as const;

/**
 * Catatan soal "hitam".
 *
 * `diagram.json` menulis GND sebagai "black". Pure black di atas background
 * gelap scene (`#0F1F1A`) praktis tidak terlihat, jadi dipakai abu-abu gelap
 * yang tetap terbaca sebagai kabel hitam. Ini penyimpangan yang disengaja.
 */
export const WIRE_COLOR_NOTE =
  'GND digambar abu-abu gelap, bukan hitam pekat, karena hitam tidak terlihat di atas background gelap.';

/*
 * Posisi susunan rakitan, dikelompokkan menurut fungsi.
 *
 * Bentuknya U terbuka ke kamera:
 *
 *   - `esp32` di tengah, board utama.
 *   - Kolom kiri   : sensor   (dht22, potentiometer, ldr, ultrasonic)
 *   - Kolom kanan  : aktuator (growLight, relay, fan, pump)
 *   - Baris depan  : display  (lcd, oled)
 *
 * Semua jarak dihitung dari TEPI komponen ke tepi komponen terdekat, bukan dari
 * pusat ke pusat. Itulah yang membuat LDR (lebar 0.375) dan LCD (lebar 2.325)
 * terlihat berjarak sama, padahal pusatnya berjauhan. Jarak tepi minimum yang
 * dituju 1.8 unit.
 *
 * Komponen kecil di satu kolom mendapat jarak tepi lebih lebar dari 1.8 unit.
 * Itu pilihan sadar: memaksakan angka yang sama persis dengan menyusun kolom
 * jadi zig-zag demi kelurusan kolom, dan kolom yang lurus lebih penting.
 *
 * Semua posisi memakai sistem koordinat yang sama dengan `PIN_ANCHOR` (titik
 * acuan lokal per komponen), jadi menggeser komponen di sini tidak perlu
 * menyentuh data kabel maupun anchor.
 */
const LAYOUT: Record<HardwareComponentId, [number, number, number]> = {
  // --- Tengah: board utama ---------------------------------------------
  esp32: [0, 0, 0],

  /*
   * --- Kolom kiri: sensor, dari belakang ke depan ---------------------
   *
   * `x = -4.1` dihitung dari tepi kiri ESP32 (-1.8) + jarak minimum 1.8 +
   * setengah lebar komponen terlebar di kolom ini (DHT22 0.465). Jarak tepinya
   * tepat 1.835.
   *
   * Jarak pusat antar sensor 2.4 menghasilkan jarak tepi 1.55 - 2.03.
   */
  dht22: [-4.1, 0, -3.6],
  potentiometer: [-4.1, 0, -1.2],
  ldr: [-4.1, 0, 1.2],
  ultrasonic: [-4.1, 0, 3.6],

  /*
   * --- Kolom kanan: aktuator, dari belakang ke depan -------------------
   *
   * `x = 4.4` bukan 4.1: relay lebar 1.575 (tepi 0.7875), jadi di 4.1
   * jaraknya hanya 1.51 - masih di bawah jarak minimum. Memakai 4.4 memberi
   * 1.81. Kolomnya jadi sedikit lebih lebar dari kolom kiri; itu konsekuensi
   * relay memang lebih lebar dari DHT22, dan membuat keduanya simetris dengan
   * memalsukan lebar relay tidak akan membantu.
   *
   * growLight diangkat ke y 2.4 karena panel LED digantung di atas, bukan
   * diletakkan di lantai. Kalau tidak, ia menutupi relay dari sudut pandang
   * kamera default.
   */
  growLight: [4.4, 2.4, -3.6],
  fan: [4.4, 0, -1.2],
  relay: [4.4, 0, 1.2],
  pump: [4.4, 0, 3.6],

  /*
   * --- Baris depan: display -------------------------------------------
   *
   * Ditaruh di depan ESP32 supaya kelihatan dari sudut pandang kamera default,
   * bukan tertutup board utama. Jarak tepi yang sebenarnya lebih longgar dari
   * jarak minimum: tepi depan board di z 0.975, tepi belakang LCD di z 3.63,
   * jadi jaraknya 1.955. Baris ini diberi kelonggaran karena LCD dan OLED
   * adalah komponen tertinggi di scene (LCD setinggi 0.75), dan kalau
   * ditumpuk rapat ke baris aktuator di z 3.6 keduanya akan saling menutupi.
   *
   * LCD di kiri dan OLED di kanan: keduanya lebar, dan menumpuknya di pusat
   * akan menutupi pin GPIO yang justru jadi fokus scene hardware ini.
   * Jarak tepi antara keduanya 1.975.
   */
  lcd: [-1, 0, 3.9],
  oled: [2.4, 0, 3.9],
};

export const HARDWARE_PARTS: Record<HardwareComponentId, HardwarePartMeta> = {
  esp32: {
    id: 'esp32',
    name: 'ESP32 DevKit C V4',
    shortName: 'ESP32',
    description:
      'Board utama. Menjalankan firmware AgriShield v1.0: membaca sensor, menampilkan ke LCD, lalu mengendalikan relay. Menggabungkan Wi-Fi dan Bluetooth dalam satu chip ESP32-WROOM-32D.',
    position: LAYOUT.esp32,
    size: [3.6, 0.24, 1.95],
    pins: [
      { label: '3V3', espPin: '3V3' },
      { label: 'GND', espPin: 'GND' },
      { label: 'GPIO 15', espPin: 'GPIO 15', note: 'input, DHT22 DATA' },
      { label: 'GPIO 34', espPin: 'GPIO 34', note: 'input-only, ADC1_CH6' },
      { label: 'GPIO 2', espPin: 'GPIO 2', note: 'output, relay active-LOW' },
      { label: 'GPIO 21', espPin: 'GPIO 21', note: 'I2C SDA, LCD' },
      { label: 'GPIO 22', espPin: 'GPIO 22', note: 'I2C SCL, LCD' },
    ],
  },

  dht22: {
    id: 'dht22',
    name: 'DHT22',
    shortName: 'DHT22',
    description:
      'Sensor suhu dan kelembapan udara dengan protokol satu-kawat. Firmware memanggil isnan() pada hasil bacaan; kalau NaN, firmware mencetak "Gagal baca DHT22!" lalu melewati satu siklus. Sinyalnya jangkauan sekitar 1 m, jadi harus dekat dengan udara yang diukur.',
    position: LAYOUT.dht22,
    size: [0.93, 0.75, 0.63],
    pins: [
      { label: 'VCC', espPin: '3V3' },
      { label: 'GND', espPin: 'GND' },
      { label: 'DATA', espPin: 'GPIO 15', note: 'satu-kawat, bukan SDA' },
    ],
  },

  potentiometer: {
    id: 'potentiometer',
    name: 'Potensiometer (Simulasi Tanah)',
    shortName: 'Pot 0-100%',
    description:
      'Berperan sebagai sensor kelembapan tanah simulasi. Firmware membaca analogRead lalu memetakan 0-4095 menjadi 0-100 persen. GPIO 34 termasuk ADC1 dan hanya bisa jadi input, jadi knob tidak pernah bisa jadi output.',
    position: LAYOUT.potentiometer,
    size: [0.87, 0.93, 0.87],
    pins: [
      { label: 'VCC', espPin: '3V3' },
      { label: 'GND', espPin: 'GND' },
      { label: 'SIG', espPin: 'GPIO 34', note: 'input-only, ADC1_CH6' },
    ],
  },

  relay: {
    id: 'relay',
    name: 'Relay Module 2-Channel',
    shortName: 'Relay Pompa',
    description:
      'Modul relay 2-channel active-LOW: pin LOW menyalakan, HIGH mematikan. Firmware menyalakan pompa saat kelembapan di bawah 30 persen dan mematikannya di atas 70 persen. Di antara 30 sampai 70 persen status sebelumnya dipertahankan, jadi ada histeresis dan tidak berkedip tiap tick.',
    position: LAYOUT.relay,
    size: [1.575, 0.63, 1.17],
    pins: [
      { label: 'VCC', espPin: '3V3' },
      { label: 'GND', espPin: 'GND' },
      { label: 'IN', espPin: 'GPIO 2', note: 'active-LOW' },
    ],
  },

  lcd: {
    id: 'lcd',
    name: 'LCD 1602 I2C',
    shortName: 'LCD 16x2',
    description:
      'LCD 16x2 karakter di alamat I2C 0x27 dengan modul backpack di belakangnya. Baris pertama menampilkan kelembapan tanah dan suhu, baris kedua menampilkan status pompa. Saat menyala pertama kali layar menunjukkan "AgriShield v1.0" selama 2 detik lalu dibersihkan.',
    position: LAYOUT.lcd,
    size: [2.325, 0.93, 0.54],
    pins: [
      { label: 'VCC', espPin: '3V3' },
      { label: 'GND', espPin: 'GND' },
      { label: 'SDA', espPin: 'GPIO 21', note: 'I2C data' },
      { label: 'SCL', espPin: 'GPIO 22', note: 'I2C clock' },
    ],
  },

  oled: {
    id: 'oled',
    name: 'OLED SSD1306 128x64',
    shortName: 'OLED',
    description:
      'OLED I2C 128x64 untuk tampilan status sistem tambahan. Alamat I2C 0x3C. Layar hitam kontras tinggi, cocok untuk menampilkan suhu, kelembapan, dan status perangkat.',
    position: LAYOUT.oled,
    size: [0.525, 0.375, 0.15],
    pins: [
      { label: 'VCC', espPin: '3V3' },
      { label: 'GND', espPin: 'GND' },
      { label: 'SDA', espPin: 'GPIO 21', note: 'I2C data' },
      { label: 'SCL', espPin: 'GPIO 22', note: 'I2C clock' },
    ],
  },

  ldr: {
    id: 'ldr',
    name: 'Sensor LDR (Cahaya)',
    shortName: 'LDR',
    description:
      'Sensor Light Dependent Resistor untuk mendeteksi intensitas cahaya. Digunakan untuk kontrol otomatis lampu grow light berdasarkan cahaya alami. Output analog ke GPIO 33.',
    position: LAYOUT.ldr,
    size: [0.375, 0.225, 0.375],
    pins: [
      { label: 'VCC', espPin: '3V3' },
      { label: 'GND', espPin: 'GND' },
      { label: 'SIG', espPin: 'GPIO 33', note: 'input-only, ADC1_CH5' },
    ],
  },

  ultrasonic: {
    id: 'ultrasonic',
    name: 'Ultrasonic HC-SR04',
    shortName: 'Ultrasonic',
    description:
      'Sensor jarak ultrasonik HC-SR04 untuk mengukur ketinggian air tangki atau mendeteksi kehadiran objek. Trigger dan Echo ke GPIO 25 & 26.',
    position: LAYOUT.ultrasonic,
    size: [0.675, 0.225, 0.375],
    pins: [
      { label: 'VCC', espPin: '3V3' },
      { label: 'GND', espPin: 'GND' },
      { label: 'TRIG', espPin: 'GPIO 25', note: 'output' },
      { label: 'ECHO', espPin: 'GPIO 26', note: 'input' },
    ],
  },

  fan: {
    id: 'fan',
    name: 'Kipas DC 120mm',
    shortName: 'Kipas',
    description:
      'Kipas DC 120mm 12V untuk sirkulasi udara di greenhouse. Dikendalikan via relay (GPIO 2 channel 2). Blade 7 daun, RPM ~2500.',
    position: LAYOUT.fan,
    size: [0.75, 0.75, 0.375],
    pins: [
      { label: 'VCC', espPin: '3V3' },
      { label: 'GND', espPin: 'GND' },
      { label: 'PWM', espPin: 'GPIO 2', note: 'via relay ch2' },
    ],
  },

  pump: {
    id: 'pump',
    name: 'Pompa Air Mini',
    shortName: 'Pompa',
    description:
      'Pompa air submersible mini 12V untuk irigasi otomatis. Dikendalikan relay K1 (GPIO 2). Debit ~200ml/menit, selang 4mm.',
    position: LAYOUT.pump,
    size: [0.375, 0.525, 0.375],
    pins: [
      { label: 'VCC', espPin: '3V3' },
      { label: 'GND', espPin: 'GND' },
      { label: 'CTRL', espPin: 'GPIO 2', note: 'via relay K1' },
    ],
  },

  growLight: {
    id: 'growLight',
    name: 'Lampu LED Grow Light',
    shortName: 'Grow Light',
    description:
      'Panel LED full spectrum untuk fotosintesa tanaman. Spektrum merah (660nm) + biru (450nm) + putih. Dikendalikan relay K2 (GPIO 4). Daya ~20W.',
    position: LAYOUT.growLight,
    size: [1.125, 0.15, 0.6],
    pins: [
      { label: 'VCC', espPin: '3V3' },
      { label: 'GND', espPin: 'GND' },
      { label: 'CTRL', espPin: 'GPIO 4', note: 'via relay K2' },
    ],
  },
};

/**
 * Titik anchor tiap pin, dalam koordinat lokal terhadap pusat komponennya.
 *
 * Anchor dipakai untuk menyambungkan ujung kabel ke titik yang benar pada tepi
 * komponen, bukan asal menaruh di pusat komponen.
 *
 * Konvensinya satu untuk semua: anchor berada di sisi komponen yang menghadap
 * pusat rakitan (ESP32) pada `y = 0.09`, kecuali pin yang tujuannya bukan ESP32
 * (misal PWM fan dan CTRL growLight), yang menghadap komponen tujuannya.
 * Angka ini diskalakan 1.5x dari posisi asli Wokwi.
 */
export const PIN_ANCHOR: Record<string, [number, number, number]> = {
  // ESP32: header ada di dua TEPI PANJANG (sisi -Z dan +Z), bukan di ujung
  // pendek. Port USB berada di ujung -X, modul WROOM di ujung +X.
  // Original * 1.5: board width 2.4→3.6, depth 1.3→1.95
  'esp32:3V3': [-1.125, 0.135, -0.975],
  'esp32:GND': [-0.45, 0.135, -0.975],
  'esp32:GPIO 15': [0.15, 0.135, -0.975],
  'esp32:GPIO 34': [0.75, 0.135, -0.975],
  'esp32:GPIO 2': [1.35, 0.135, -0.975],
  'esp32:GPIO 21': [0.9, 0.135, 0.975],
  'esp32:GPIO 22': [1.425, 0.135, 0.975],
  // GPIO 25, 26, dan 33 dipakai LDR dan ultrasonic. Semula belum punya anchor
  // padahal kabelnya ada di HARDWARE_WIRES, jadi ujungnya jatuh ke tengah
  // board. Ditaruh di sisi +Z dengan jarak 0.525, melanjutkan baris GPIO 21/22
  // ke arah -X supaya tidak bertumpuk dengan anchor yang sudah ada.
  'esp32:GPIO 25': [0.375, 0.135, 0.975],
  'esp32:GPIO 26': [-0.15, 0.135, 0.975],
  'esp32:GPIO 33': [-0.675, 0.135, 0.975],

  // DHT22: tiga pin di sisi bawah, menghadap ESP32 (sisi +X).
  // Original * 1.5: width 0.62→0.93, depth 0.42→0.63
  'dht22:VCC': [0.465, 0.09, 0.18],
  'dht22:GND': [0.465, 0.09, -0.03],
  'dht22:DATA': [0.465, 0.09, -0.24],

  // Potensiometer: tiga pin di sisi +X, menghadap ESP32.
  // Sisi pin ikut pindah karena potentiometer pindah dari kolom kanan ke kolom
  // kiri di `LAYOUT`. Orientasi pin selalu "sisi yang menghadap ESP32".
  // Original * 1.5: width 0.58→0.87, depth 0.58→0.87
  'potentiometer:VCC': [0.435, 0.09, 0.21],
  'potentiometer:GND': [0.435, 0.09, 0],
  'potentiometer:SIG': [0.435, 0.09, -0.21],

  // Relay: header 4 pin di sisi -Z (lihat `RelayModel`), menghadap ESP32.
  // Posisi pin diambil dari model: x -0.225/-0.075/0.075/0.225,
  // y PCB_T+0.075 = 0.111, z -D/2+0.09 = -0.495.
  // Original * 1.5: width 1.05→1.575, depth 0.78→1.17
  'relay:VCC': [-0.225, 0.111, -0.495],
  'relay:GND': [-0.075, 0.111, -0.495],
  'relay:IN': [0.075, 0.111, -0.495],

  // LCD: header 4 pin di belakang modul I2C (lihat `LcdModel`), sisi -Z.
  // Posisi pin dari model: x -0.18/-0.06/0.06/0.18, y 0.042,
  // z -D/2 - BACKPACK_T/2 = -0.27 - 0.045 = -0.315.
  // Original * 1.5: width 1.55→2.325, depth 0.36→0.54
  'lcd:VCC': [-0.18, 0.042, -0.315],
  'lcd:GND': [-0.06, 0.042, -0.315],
  'lcd:SDA': [0.06, 0.042, -0.315],
  'lcd:SCL': [0.18, 0.042, -0.315],

  /*
   * OLED: empat pin di sisi -Z, menghadap ESP32.
   *
   * Dulu anchor-nya di sisi -X. Sekarang pindah ke -Z supaya sama dengan LCD:
   * keduanya display I2C di baris depan, keduanya header-nya di belakang, dan
   * keduanya menghadap board utama. x diambil dari sebaran pin model
   * (OledModel): -0.12/-0.04/0.04/0.12.
   *
   * z -0.075 adalah tepi papan (dalam 0.15 dibagi dua), bukan z -0.15 tempat
   * model menggambar pin emasnya - pin itu keluar 0.075 dari bodi.
   */
  // size: 0.525 x 0.375 x 0.15
  'oled:VCC': [-0.12, 0.09, -0.075],
  'oled:GND': [-0.04, 0.09, -0.075],
  'oled:SDA': [0.04, 0.09, -0.075],
  'oled:SCL': [0.12, 0.09, -0.075],

  /*
   * Anchor berikutnya TIDAK memakai koordinat pin emas yang digambar model.
   *
* Kedengarannya seperti bug, tapi pin emas itu memang tidak bisa dipakai di
   * sini. Semua model perkecil ada di bawah bodi komponen (`y` 0.03 sampai
   * 0.18), persis seperti pin sungguhan yang masuk ke PCB. Kalau kabel
* ditancapkan ke sana, setiap kabel akan muncul dari bawah komponen dan route
   * pertamanya menembus PCB - yang justru lebih buruk daripada sekarang. Pin
   * emas tetap menggambar wafers di model supaya komponennya terlihat utuh.
   *
   * Jadi anchor = titik di tepi komponen tempat kabel keluar ke arah ESP32,
   * setinggi `y = 0.09` supaya kabel keluar dari sisi badan, bukan dari bawah
   * papan. Semua sisi yang dipakai menghadap pusat rakitan (ESP32).
   */

  // LDR: tiga pin di tepi +X, menghadap ESP32 (kolom kiri).
  // Dipindah dari -X ke +X karena LDR pindah ke kolom kiri di `LAYOUT`.
  // Jarak antar pin 0.1: papan LDR dalam 0.375, jadi tiga pin muat dengan
  // sisa 0.075 di tiap ujungnya.
  // size: 0.375 x 0.225 x 0.375
  'ldr:VCC': [0.1875, 0.09, 0.1],
  'ldr:GND': [0.1875, 0.09, 0],
  'ldr:SIG': [0.1875, 0.09, -0.1],

  // Ultrasonic: empat pin di tepi +X, menghadap ESP32 (kolom kiri).
  // Dipindah dari -X ke +X karena ultrasonic pindah ke kolom kiri di `LAYOUT`.
  // Empat pin harus naik dari batas -0.1875 ke 0.1875 dengan langkah 0.125; kalau
  // langkah 0.175 seperti sebelumnya, pin terakhir keluar dari tepi papan.
  // size: 0.675 x 0.225 x 0.375
  'ultrasonic:VCC': [0.3375, 0.09, 0.1875],
  'ultrasonic:GND': [0.3375, 0.09, 0.0625],
  'ultrasonic:TRIG': [0.3375, 0.09, -0.0625],
  'ultrasonic:ECHO': [0.3375, 0.09, -0.1875],

  /*
   * Fan: VCC dan GND di tepi -X (menghadap ESP32), PWM di tepi +Z.
   *
   * PWM tidak ikut ke -X karena tujuannya relay K2, bukan ESP32. Fan ada di
   * z -1.2 dan relay di z 1.2, jadi sisi +Z fan adalah arah yang benar.
   */
  // size: 0.75 x 0.75 x 0.375
  'fan:VCC': [-0.375, 0.09, 0.125],
  'fan:GND': [-0.375, 0.09, -0.125],
  'fan:PWM': [0.15, 0.09, 0.1875],

  // Pump: tiga pin di tepi -X, menghadap ESP32 (kolom kanan).
  // Ketiganya dibagi rata di tepi papan yang dalam 0.375, jadi 0.125 per pin.
  // size: 0.375 x 0.525 x 0.375
  'pump:VCC': [-0.1875, 0.09, 0.125],
  'pump:GND': [-0.1875, 0.09, 0],
  'pump:CTRL': [-0.1875, 0.09, -0.125],

  /*
   * GrowLight: VCC dan GND di tepi -X (menghadap ESP32), CTRL di tepi +Z.
   *
   * GrowLight melayang di y 2.4 (lihat `LAYOUT`), jadi VCC/GND harus turun ke
   * ESP32 di lantai. CTRL ke +Z karena growLight ada di z -3.6 dan relay K2 di
   * z 1.2, jadi arah menuju relay adalah +Z - sama dengan sisi +Z fan, sehingga
   * keduanya tidak saling berhadapan.
   *
   * x -0.3 dipakai agar pin tidak menabrak silkscreen di x 0.6 pada baris
   * label grow light, dan tetap 0.2625 di dalam tepi papan 0.5625.
   */
  // size: 1.125 x 0.15 x 0.6
  'growLight:VCC': [-0.3, 0.09, -0.15],
  'growLight:GND': [-0.3, 0.09, 0],
  'growLight:CTRL': [-0.3, 0.09, 0.15],
};

/** Satu kabel penghubung antara pin komponen ke pin ESP32. */
export type HardwareWire = {
  /**
   * Komponen asal dan pin di komponen itu.
   *
   * Kedua ujung kabel ditulis lengkap, tidak ada asumsi bahwa satu ujung
   * selalu ESP32. Bentuk yang lebih ringkas pernah dipakai di sini, tapi
   * menyiratkan arah dan menyebabkan pin salah resolve.
   */
  from: HardwareComponentId;
  fromPin: string;
  fromLabel: string;
  to: HardwareComponentId;
  toPin: string;
  toLabel: string;
  color: string;
};

/**
 * Tiga belas kabel yang cocok dengan `connections` di `diagram.json`:
 * 4 GND + 4 VCC + 5 sinyal.
 *
 * Dua entri lain di diagram.json (esp:TX dan esp:RX) tidak dihitung karena
 * menghubungkan ESP32 ke serial monitor, bukan antar komponen di scene.
 *
 * Semua kabel ditulis dari komponen peripherals ke ESP32 supaya urutannya
 * mudah diperiksa terhadap daftar di `diagram.json`.
 */
export const HARDWARE_WIRES: HardwareWire[] = [
  // GND
  { from: 'dht22', fromPin: 'GND', fromLabel: 'GND', to: 'esp32', toPin: 'GND', toLabel: 'GND', color: WIRE_COLOR.gnd },
  { from: 'potentiometer', fromPin: 'GND', fromLabel: 'GND', to: 'esp32', toPin: 'GND', toLabel: 'GND', color: WIRE_COLOR.gnd },
  { from: 'relay', fromPin: 'GND', fromLabel: 'GND', to: 'esp32', toPin: 'GND', toLabel: 'GND', color: WIRE_COLOR.gnd },
  { from: 'lcd', fromPin: 'GND', fromLabel: 'GND', to: 'esp32', toPin: 'GND', toLabel: 'GND', color: WIRE_COLOR.gnd },
  { from: 'oled', fromPin: 'GND', fromLabel: 'GND', to: 'esp32', toPin: 'GND', toLabel: 'GND', color: WIRE_COLOR.gnd },
  { from: 'ldr', fromPin: 'GND', fromLabel: 'GND', to: 'esp32', toPin: 'GND', toLabel: 'GND', color: WIRE_COLOR.gnd },
  { from: 'ultrasonic', fromPin: 'GND', fromLabel: 'GND', to: 'esp32', toPin: 'GND', toLabel: 'GND', color: WIRE_COLOR.gnd },
  { from: 'fan', fromPin: 'GND', fromLabel: 'GND', to: 'esp32', toPin: 'GND', toLabel: 'GND', color: WIRE_COLOR.gnd },
  { from: 'pump', fromPin: 'GND', fromLabel: 'GND', to: 'esp32', toPin: 'GND', toLabel: 'GND', color: WIRE_COLOR.gnd },
  { from: 'growLight', fromPin: 'GND', fromLabel: 'GND', to: 'esp32', toPin: 'GND', toLabel: 'GND', color: WIRE_COLOR.gnd },

  // VCC
  { from: 'dht22', fromPin: 'VCC', fromLabel: 'VCC', to: 'esp32', toPin: '3V3', toLabel: '3V3', color: WIRE_COLOR.vcc },
  { from: 'potentiometer', fromPin: 'VCC', fromLabel: 'VCC', to: 'esp32', toPin: '3V3', toLabel: '3V3', color: WIRE_COLOR.vcc },
  { from: 'relay', fromPin: 'VCC', fromLabel: 'VCC', to: 'esp32', toPin: '3V3', toLabel: '3V3', color: WIRE_COLOR.vcc },
  { from: 'lcd', fromPin: 'VCC', fromLabel: 'VCC', to: 'esp32', toPin: '3V3', toLabel: '3V3', color: WIRE_COLOR.vcc },
  { from: 'oled', fromPin: 'VCC', fromLabel: 'VCC', to: 'esp32', toPin: '3V3', toLabel: '3V3', color: WIRE_COLOR.vcc },
  { from: 'ldr', fromPin: 'VCC', fromLabel: 'VCC', to: 'esp32', toPin: '3V3', toLabel: '3V3', color: WIRE_COLOR.vcc },
  { from: 'ultrasonic', fromPin: 'VCC', fromLabel: 'VCC', to: 'esp32', toPin: '3V3', toLabel: '3V3', color: WIRE_COLOR.vcc },
  { from: 'fan', fromPin: 'VCC', fromLabel: 'VCC', to: 'esp32', toPin: '3V3', toLabel: '3V3', color: WIRE_COLOR.vcc },
  { from: 'pump', fromPin: 'VCC', fromLabel: 'VCC', to: 'esp32', toPin: '3V3', toLabel: '3V3', color: WIRE_COLOR.vcc },
  { from: 'growLight', fromPin: 'VCC', fromLabel: 'VCC', to: 'esp32', toPin: '3V3', toLabel: '3V3', color: WIRE_COLOR.vcc },

  // Sinyal
  { from: 'dht22', fromPin: 'DATA', fromLabel: 'DATA', to: 'esp32', toPin: 'GPIO 15', toLabel: 'GPIO 15', color: WIRE_COLOR.data },
  { from: 'potentiometer', fromPin: 'SIG', fromLabel: 'SIG', to: 'esp32', toPin: 'GPIO 34', toLabel: 'GPIO 34', color: WIRE_COLOR.sig },
  { from: 'relay', fromPin: 'IN', fromLabel: 'IN', to: 'esp32', toPin: 'GPIO 2', toLabel: 'GPIO 2', color: WIRE_COLOR.in },
  { from: 'lcd', fromPin: 'SDA', fromLabel: 'SDA', to: 'esp32', toPin: 'GPIO 21', toLabel: 'GPIO 21', color: WIRE_COLOR.sda },
  { from: 'lcd', fromPin: 'SCL', fromLabel: 'SCL', to: 'esp32', toPin: 'GPIO 22', toLabel: 'GPIO 22', color: WIRE_COLOR.scl },

  { from: 'oled', fromPin: 'SDA', fromLabel: 'SDA', to: 'esp32', toPin: 'GPIO 21', toLabel: 'GPIO 21', color: WIRE_COLOR.sda },
  { from: 'oled', fromPin: 'SCL', fromLabel: 'SCL', to: 'esp32', toPin: 'GPIO 22', toLabel: 'GPIO 22', color: WIRE_COLOR.scl },

  { from: 'ldr', fromPin: 'SIG', fromLabel: 'SIG', to: 'esp32', toPin: 'GPIO 33', toLabel: 'GPIO 33', color: WIRE_COLOR.sig },

  { from: 'ultrasonic', fromPin: 'TRIG', fromLabel: 'TRIG', to: 'esp32', toPin: 'GPIO 25', toLabel: 'GPIO 25', color: WIRE_COLOR.sig },
  { from: 'ultrasonic', fromPin: 'ECHO', fromLabel: 'ECHO', to: 'esp32', toPin: 'GPIO 26', toLabel: 'GPIO 26', color: WIRE_COLOR.sig },

  { from: 'fan', fromPin: 'PWM', fromLabel: 'PWM', to: 'relay', toPin: 'IN', toLabel: 'IN', color: WIRE_COLOR.in },

  { from: 'pump', fromPin: 'CTRL', fromLabel: 'CTRL', to: 'relay', toPin: 'IN', toLabel: 'IN', color: WIRE_COLOR.in },

  { from: 'growLight', fromPin: 'CTRL', fromLabel: 'CTRL', to: 'relay', toPin: 'IN', toLabel: 'IN', color: WIRE_COLOR.in },
];

/** Label status dalam Bahasa Indonesia, selalu dipakai bersama ikon. */
export const STATUS_LABEL: Record<HardwareStatus, string> = {
  normal: 'Normal',
  warning: 'Peringatan',
  error: 'Error',
};

/** Warna status sesuai permintaan: hijau, kuning, merah. */
export const STATUS_COLOR: Record<HardwareStatus, string> = {
  normal: '#22c55e',
  warning: '#eab308',
  error: '#ef4444',
};

/**
 * Target orbit default: titik berat seluruh komponen.
 *
 * ESP32 ada di titik (0,0,0), jadi memakai titik asal sebagai target akan
 * membuat seluruh rakitan bergeser ke depan di dalam bingkai. Kolom sensor
 * (4 komponen di x -4.1) dan kolom aktuator (4 komponen di x 4.4) saling
 * meniadakan di sumbu X, jadi penggeseran yang tersisa datang dari baris display
 * di depan: x (0 + -1 + 2.4) / 11 dan z (3.9 + 3.9) / 11.
 *
 * Angka di bawah adalah rata-rata posisi sebelas komponen, dibulatkan ke dua
 * desimal: x 2.6 / 11, y 2.4 / 11 (growLight satu-satunya yang melayang), dan
 * z 7.8 / 11. Ubah `LAYOUT` lalu hitung ulang; kalau tidak, orbit akan terasa
 * condong.
 */
export const HARDWARE_ORBIT_TARGET: [number, number, number] = [0.24, 0.22, 0.71];
