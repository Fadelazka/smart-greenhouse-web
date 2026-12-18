# Kontrak Telemetri, OTA, dan Stabilitas

Dokumen ini adalah sumber kebenaran untuk payload antara **firmware ESP32**,
**simulator**, **backend**, dan **frontend**. Semua field baru bersifat
opsional/nullable: firmware lama yang hanya mengirim field wajib tetap diterima.

## Topik MQTT

| Topik | Arah | Retained | Isi |
| --- | --- | --- | --- |
| `greenhouse/telemetry` | device → backend | tidak | Pembacaan sensor + diagnostik |
| `greenhouse/status` | device → backend | ya | Status online/offline + identitas perangkat (LWT) |
| `greenhouse/cmd` | backend → device | tidak | Perintah aktuator/mode/restart |
| `greenhouse/config` | backend → device | ya | Threshold + kalibrasi |

## Telemetri (`greenhouse/telemetry`)

Contoh payload lengkap dari firmware saat ini:

```json
{
  "ts": "2026-12-18T10:00:00Z",
  "deviceId": "esp32-greenhouse-01",
  "suhu": 27.4,
  "humUdara": 72.1,
  "humTanah": 58.3,
  "rssi": -61,
  "mode": "auto",
  "sensorError": { "suhu": false, "humUdara": false, "humTanah": false },
  "uptimeSec": 3600,
  "freeHeap": 184320,
  "minFreeHeap": 172000,
  "bootCount": 2,
  "wifiReconnectCount": 1,
  "lastReconnectMs": 4200,
  "firmwareVersion": "1.0.0",
  "groupId": "greenhouse-01",
  "otaState": "unknown",
  "trialBootCount": 0,
  "blacklistedVersion": null,
  "healthCheckPass": true,
  "healthCheckReason": "Sensor dan memori dalam kondisi normal",
  "safeStateActive": false,
  "ip": "192.168.1.25",
  "sensor": { "soilRaw": 2310, "soilDryRaw": 4095, "soilWetRaw": 1200 },
  "relay": { "pump": false, "fan": false },
  "overrideUntil": 0
}
```

### Field wajib

`ts`, `deviceId`, `rssi`, `mode`, dan ketiga kunci sensor (`suhu`, `humUdara`,
`humTanah`) **harus ada**. Nilai sensor boleh berupa angka atau `null`.

### Sensor invalid = `null`, bukan `0`

- Firmware tidak pernah mengubah pembacaan DHT yang gagal (`NaN`) menjadi
  `0.0`. Jika belum pernah ada nilai valid, field dikirim sebagai `null` dan
  `sensorError.<nama>` bernilai `true`.
- Backend menerima `null`, menyimpannya sebagai `NULL`, dan **melewati**
  evaluasi threshold untuk sensor tersebut (tidak ada alert palsu "suhu 0°C").
- Backend mencatat activity `sensor_error` maksimal sekali per menit per
  kombinasi sensor yang error (dedupe).
- Frontend menampilkan `—` / "Error sensor / belum ada data", grafik memotong
  garis (`connectNulls={false}`), bukan menggambarkan nol.
- Firmware lama yang mengirim angka tetap diterima seperti sebelumnya.

### Field diagnostik opsional

| Field | Tipe | Arti |
| --- | --- | --- |
| `uptimeSec` | number | Uptime perangkat dalam detik. |
| `freeHeap` | number | Heap bebas ESP32 dalam byte. |
| `minFreeHeap` | number | Heap bebas terendah sejak boot (byte). |
| `bootCount` | integer | Jumlah boot lunak yang tercatat (RTC memory). |
| `wifiReconnectCount` | integer | Jumlah reconnect WiFi sejak boot. |
| `lastReconnectMs` | number | Durasi reconnect terakhir dalam ms. |
| `firmwareVersion` | string | Versi firmware aktif. |
| `groupId` | string | Identitas grup/hostname perangkat. |
| `otaState` | enum | `VALID`, `TRIAL_BOOT`, `ROLLBACK`, `UPDATING`, atau `unknown`. |
| `trialBootCount` | integer | Sisa/hitung trial boot Safe OTA. |
| `blacklistedVersion` | string \| null | Versi yang masuk blacklist Safe OTA. |
| `healthCheckPass` | boolean \| null | Hasil `projectHealthCheck()`. |
| `healthCheckReason` | string \| null | Alasan singkat hasil health check. |
| `safeStateActive` | boolean \| null | Apakah `enterSafeState()` aktif. |
| `sensorError` | object \| null | Flag per sensor yang gagal dibaca. |

Semua field di atas boleh tidak ada. Frontend menampilkan "Belum dilaporkan
perangkat" atau `—` bila tidak dikirim; tidak mengarang nilai.

## Status (`greenhouse/status`)

```json
{
  "ts": "2026-12-18T10:00:00Z",
  "status": "online",
  "firmware": "1.0.0",
  "uptime": 3600,
  "deviceId": "esp32-greenhouse-01",
  "groupId": "greenhouse-01",
  "firmwareVersion": "1.0.0",
  "otaState": "unknown",
  "trialBootCount": 0,
  "blacklistedVersion": null,
  "healthCheckPass": true,
  "healthCheckReason": "Sensor dan memori dalam kondisi normal",
  "safeStateActive": false,
  "freeHeap": 184320,
  "minFreeHeap": 172000,
  "bootCount": 2,
  "wifiReconnectCount": 1,
  "lastReconnectMs": 4200,
  "ip": "192.168.1.25",
  "rssi": -61
}
```

Field lama `status`, `firmware`, `uptime` tetap wajib. Payload ini retained;
backend memakai LWT untuk mencatat transisi online/offline sebagai activity
`Wi-Fi`, lengkap dengan durasi disconnect (memakai `lastReconnectMs` bila
perangkat mengirimnya).

> Firmware di repo ini **belum** memiliki bootloader/manajer OTA. Karena itu
> ia melaporkan `otaState: "unknown"`, `trialBootCount: 0`, dan
> `blacklistedVersion: null` — bukan `VALID` palsu. Jika firmware OTA
> ditambahkan kemudian, kirim state/state counter sesuai skema di atas;
> backend dan frontend sudah menerimanya tanpa perubahan.

## Safe state & health check

- `projectHealthCheck()` gagal jika ada sensor invalid atau heap di bawah
  ambang aman, dan menyertakan `healthCheckReason`.
- Saat health check gagal, firmware memanggil `enterSafeState()`: semua relay
  dimatikan dan `safeStateActive: true`. Saat pulih, flag diclear.
- Log perubahan ini masuk kategori `Sistem & OTA` di halaman Log Aktivitas.

## Perintah (`greenhouse/cmd`)

```json
{
  "mode": "manual",
  "pump": "on",
  "fan": "auto",
  "light": "off",
  "overrideUntil": 1766000000000
}
```

Restart:

```json
{ "restart": true }
```

Restart hanya `ESP.restart()`. Konfigurasi di EEPROM/Flash **tidak dihapus**;
hanya RAM yang reset dan telemetry terputus sementara saat boot.

## Config (`greenhouse/config`)

```json
{
  "thresholds": {
    "suhu": { "min": 18, "max": 32 },
    "humUdara": { "min": 50, "max": 85 },
    "humTanah": { "min": 40, "max": 75 }
  },
  "calibration": { "suhu": 0, "humUdara": 0, "humTanah": 0 }
}
```

## Export CSV

`GET /api/sensors/export.csv?range=24h` (butuh Bearer token) menghasilkan:

```
timestamp,temperature,humidity,soil_moisture,rssi_dbm,free_heap_bytes,uptime_sec,firmware_version,ota_state,health_check,safe_state,sensor_error
```

Sel kosong berarti perangkat tidak melaporkan field itu. Sensor error ditulis
sebagai nama sensor yang valid (`suhu|humUdara`), bukan `0`.

## Kompatibilitas

| Perubahan | Dampak firmware lama |
| --- | --- |
| Sensor boleh `null` | Tetap diterima jika masih mengirim angka. |
| Field OTA/stabilitas opsional | Tidak ada field → UI menampilkan fallback jujur. |
| `otaState: unknown` | Ditampilkan sebagai "Tidak diketahui", bukan error. |
| Format CSV baru | Kolom tetap sama; hanya sel kosong untuk data yang tidak ada. |
