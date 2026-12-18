/*
  smart_greenhouse_mqtt.ino
  ==========================================================
  Firmware ESP32 Smart Greenhouse - 100% selaras dengan web:
  Repo: smart-greenhouse-web (backend/frontend kontrak MQTT)

  Fitur utama:
  - WiFi STA + auto reconnect
  - MQTT publish telemetry & status (retained/LWT)
  - MQTT subscribe cmd & config (real-time dari web)
  - Auto mode lokal di ESP32 (pompa & kipas)
  - Manual override relay dengan overrideUntil (epoch ms)
  - Kalibrasi sensor + threshold realtime dari topik config
  - LCD 16x2 I2C untuk monitoring lokal

  Catatan kontrak web (backend/src/types/mqtt.ts & schemas.ts):
  - Topic telemetry: greenhouse/telemetry
    JSON WAJIB dibaca backend: ts, deviceId, suhu, humUdara, humTanah, rssi, mode
  - Topic status (retained): greenhouse/status
    JSON: ts, status, firmware, uptime
  - Topic cmd (subscribe): greenhouse/cmd
    JSON: pump/fan/light ("on"|"off"|"auto"), mode ("auto"|"manual"),
          overrideUntil (epoch ms), restart (bool)
  - Topic config (subscribe, bisa retained): greenhouse/config
    JSON: thresholds{suhu,humUdara,humTanah{min,max}}, calibration{suhu,humUdara,humTanah}

  Library:
  - WiFi.h
  - PubSubClient.h
  - Wire.h
  - LiquidCrystal_I2C.h
  - DHT.h
  - ArduinoJson.h
*/

#include <WiFi.h>
#include <PubSubClient.h>
#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <DHT.h>
#include <ArduinoJson.h>
#include <time.h>
#include <math.h>
#include <string.h>
#include <ctype.h>

// =========================
// IDENTITAS DEVICE / MQTT
// =========================
static const char* DEVICE_ID = "esp32-greenhouse-01";
static const char* FIRMWARE_VERSION = "1.0.0-esp32";
static const char* MQTT_PREFIX = "greenhouse";

static char TOPIC_TELEMETRY[64];
static char TOPIC_STATUS[64];
static char TOPIC_CMD[64];
static char TOPIC_CONFIG[64];

// =========================
// WIFI / MQTT SECRETS
// =========================
// Kredensial dipisah ke secrets.h (tidak di-commit). Lihat secrets.h.example.
#include "secrets.h"

#ifndef WIFI_SSID
#define WIFI_SSID ""
#endif
#ifndef WIFI_PASS
#define WIFI_PASS ""
#endif
#ifndef MQTT_HOST
#define MQTT_HOST "127.0.0.1"
#endif
#ifndef MQTT_PORT
#define MQTT_PORT 1883
#endif
#ifndef MQTT_USER
#define MQTT_USER ""
#endif
#ifndef MQTT_PASS
#define MQTT_PASS ""
#endif
/** Identitas grup perangkat. Boleh di-override lewat secrets.h bila dipakai. */
#ifndef GROUP_ID
#define GROUP_ID "greenhouse-01"
#endif

static const char* WIFI_SSID_VALUE = WIFI_SSID;
static const char* WIFI_PASS_VALUE = WIFI_PASS;
static const char* MQTT_HOST_VALUE = MQTT_HOST;
static const uint16_t MQTT_PORT_VALUE = (uint16_t)MQTT_PORT;
static const char* MQTT_USER_VALUE = MQTT_USER;
static const char* MQTT_PASS_VALUE = MQTT_PASS;

// Dideklarasikan di atas agar terbaca oleh auto-prototype Arduino IDE
struct HealthCheckResult {
  bool pass;
  const char* reason;
};

// =========================
// PIN & HARDWARE
// =========================
static const uint8_t PIN_DHT = 4;
static const uint8_t PIN_SOIL = 34;      // ADC1, input only
static const uint8_t PIN_RELAY_PUMP = 25;
static const uint8_t PIN_RELAY_FAN = 26;
static const uint8_t PIN_RELAY_LIGHT = 27; // UV-A
static const uint8_t PIN_RELAY_SPARE = 32;

static const uint8_t I2C_SDA = 21;
static const uint8_t I2C_SCL = 22;
static const uint8_t LCD_ADDR = 0x27;
static const uint8_t LCD_COLS = 16;
static const uint8_t LCD_ROWS = 2;

// Relay aktif LOW
static const uint8_t RELAY_ON = LOW;
static const uint8_t RELAY_OFF = HIGH;

// =========================
// SENSOR / KALIBRASI
// =========================
static const uint16_t SOIL_RAW_DRY = 3000; // tanah kering
static const uint16_t SOIL_RAW_WET = 1400; // tanah basah

// Default threshold (sama dengan backend/src/types/mqtt.ts)
struct Threshold {
  float min;
  float max;
};

struct Thresholds {
  Threshold suhu;
  Threshold humUdara;
  Threshold humTanah;
};

struct Calibration {
  float suhu;
  float humUdara;
  float humTanah;
};

Thresholds g_thresholds = {
  {18.0f, 32.0f}, // suhu
  {50.0f, 85.0f}, // humUdara
  {40.0f, 75.0f}  // humTanah
};

Calibration g_calibration = {0.0f, 0.0f, 0.0f};

// =========================
// STATE AKTUATOR / MODE
// =========================
enum DeviceMode : uint8_t { MODE_AUTO = 0, MODE_MANUAL = 1 };

struct ActuatorOverride {
  bool active;
  bool forcedOn;
};

DeviceMode g_mode = MODE_AUTO;
bool g_pumpOn = false;
bool g_fanOn = false;
bool g_lightOn = false;
bool g_spareOn = false; // relay cadangan (manual saja via future cmd/custom)

ActuatorOverride g_ovrPump = {false, false};
ActuatorOverride g_ovrFan = {false, false};
ActuatorOverride g_ovrLight = {false, false};
unsigned long long g_overrideUntilMs = 0; // epoch ms dari web (0 = tidak ada override)
unsigned long g_overrideLocalUntilMs = 0;  // fallback lokal (millis) bila NTP belum sinkron
bool g_overrideUseLocal = false;

// =========================
// TIMER / STATUS
// =========================
static const unsigned long TELEMETRY_INTERVAL_MS = 2000;
static const unsigned long STATUS_HEARTBEAT_MS = 30000;
static const unsigned long SENSOR_READ_MS = 2000;
static const unsigned long WIFI_RETRY_MS = 20000;
static const unsigned long MQTT_RETRY_MS = 3000;
static const unsigned long LCD_REFRESH_MS = 1000;

unsigned long g_lastTelemetryMs = 0;
unsigned long g_lastStatusMs = 0;
unsigned long g_lastSensorMs = 0;
unsigned long g_lastWifiRetryMs = 0;
unsigned long g_lastMqttRetryMs = 0;
unsigned long g_lastLcdMs = 0;
unsigned long g_bootMs = 0;

// Diagnostik opsional untuk panel stabilitas/OTA. RTC_DATA_ATTR bertahan saat
// software reset (mis. perintah restart dari web), bukan saat power-off.
RTC_DATA_ATTR unsigned long g_bootCount = 0;
unsigned long g_wifiReconnectCount = 0;
unsigned long g_lastReconnectMs = 0;
unsigned long g_wifiDisconnectMs = 0;
bool g_wifiWasConnected = false;
uint32_t g_minFreeHeap = UINT32_MAX;
bool g_safeStateActive = false;

bool g_timeSynced = false;
float g_lastSuhu = NAN;
float g_lastHumUdara = NAN;
float g_lastHumTanah = NAN;
int g_lastSoilRaw = 0;

// =========================
// OBJEK GLOBAL
// =========================
WiFiClient g_wifiClient;
PubSubClient g_mqtt(g_wifiClient);
DHT g_dht(PIN_DHT, DHT22);
LiquidCrystal_I2C g_lcd(LCD_ADDR, LCD_COLS, LCD_ROWS);

// =========================
// UTIL
// =========================
static inline float clampf(float v, float lo, float hi) {
  if (v < lo) return lo;
  if (v > hi) return hi;
  return v;
}

static inline float round1(float v) {
  return roundf(v * 10.0f) / 10.0f;
}

const char* modeToStr(DeviceMode m) {
  return (m == MODE_MANUAL) ? "manual" : "auto";
}

bool parseModeStr(const char* s, DeviceMode& out) {
  if (!s) return false;
  if (strcasecmp(s, "manual") == 0) { out = MODE_MANUAL; return true; }
  if (strcasecmp(s, "auto") == 0) { out = MODE_AUTO; return true; }
  return false;
}

bool parseOnOffAuto(const char* s, bool& isAuto, bool& onVal) {
  if (!s) return false;
  if (strcasecmp(s, "auto") == 0) { isAuto = true; onVal = false; return true; }
  if (strcasecmp(s, "on") == 0)   { isAuto = false; onVal = true; return true; }
  if (strcasecmp(s, "off") == 0)  { isAuto = false; onVal = false; return true; }
  return false;
}

unsigned long long nowEpochMs() {
  time_t nowSec = time(nullptr);
  if (nowSec < 1700000000) {
    // Jika NTP belum sinkron, kembalikan 0 agar tidak dipakai sebagai epoch palsu.
    return 0ULL;
  }
  return (unsigned long long)nowSec * 1000ULL;
}

String isoTimestamp() {
  struct tm timeinfo;
  if (getLocalTime(&timeinfo, 10)) {
    char buf[30];
    // ISO8601 lokal WIB (+07:00). Backend hanya butuh string waktu valid.
    strftime(buf, sizeof(buf), "%Y-%m-%dT%H:%M:%S+07:00", &timeinfo);
    return String(buf);
  }
  // Fallback saat NTP belum siap (tetap string valid-ish untuk debug)
  char buf[32];
  unsigned long sec = millis() / 1000UL;
  snprintf(buf, sizeof(buf), "1970-01-01T00:00:%02luZ", sec % 60UL);
  return String(buf);
}

bool isOverrideActive() {
  if (g_overrideUntilMs == 0ULL && !g_overrideUseLocal) return false;

  unsigned long long nowMs = nowEpochMs();
  if (nowMs != 0ULL && g_overrideUntilMs != 0ULL) {
    // Jika NTP sudah sinkron, pakai epoch ms dari web (sumber kebenaran).
    return nowMs < g_overrideUntilMs;
  }

  // Fallback saat NTP belum sinkron: pakai deadline millis lokal.
  if (g_overrideUseLocal) {
    return (long)(g_overrideLocalUntilMs - millis()) > 0;
  }

  return false;
}

void clearOverrides() {
  g_overrideUntilMs = 0ULL;
  g_overrideLocalUntilMs = 0;
  g_overrideUseLocal = false;
  g_ovrPump = {false, false};
  g_ovrFan = {false, false};
  g_ovrLight = {false, false};
}

// =========================
// HARDWARE ACTIONS
// =========================
void applyRelay(uint8_t pin, bool on) {
  digitalWrite(pin, on ? RELAY_ON : RELAY_OFF);
}

void applyActuators() {
  applyRelay(PIN_RELAY_PUMP, g_pumpOn);
  applyRelay(PIN_RELAY_FAN, g_fanOn);
  applyRelay(PIN_RELAY_LIGHT, g_lightOn);
  applyRelay(PIN_RELAY_SPARE, g_spareOn);
}

void setPump(bool on) { g_pumpOn = on; applyRelay(PIN_RELAY_PUMP, on); }
void setFan(bool on)  { g_fanOn = on;  applyRelay(PIN_RELAY_FAN, on); }
void setLight(bool on){ g_lightOn = on; applyRelay(PIN_RELAY_LIGHT, on); }

void allActuatorsOff() {
  g_pumpOn = false;
  g_fanOn = false;
  g_lightOn = false;
  g_spareOn = false;
  applyActuators();
}

// =========================
// SENSOR
// =========================
float readSoilPercent(int& rawOut) {
  // Rata-rata kecil untuk meredam noise ADC
  uint32_t sum = 0;
  const uint8_t samples = 10;
  for (uint8_t i = 0; i < samples; i++) {
    sum += (uint32_t)analogRead(PIN_SOIL);
    delay(5);
  }
  int raw = (int)(sum / samples);
  rawOut = raw;

  // Kalibrasi: kering=3000 -> 0%, basah=1400 -> 100%
  // Mapping linear terbalik (raw turun saat lebih basah).
  float percent = ((float)(SOIL_RAW_DRY - raw) * 100.0f) / (float)(SOIL_RAW_DRY - SOIL_RAW_WET);
  percent = clampf(percent, 0.0f, 100.0f);
  return round1(percent);
}

void readSensors() {
  float humUdara = g_dht.readHumidity();
  float suhu = g_dht.readTemperature(); // Celsius

  int soilRaw = 0;
  float humTanah = readSoilPercent(soilRaw);

  // Jika DHT gagal baca, pertahankan nilai terakhir yang valid. Jika belum pernah valid, biarkan NaN
  // agar payload mengirim null (bukan 0.0 palsu yang memicu alert).
  if (!isnan(suhu)) {
    g_lastSuhu = round1(clampf(suhu + g_calibration.suhu, -10.0f, 80.0f));
  } else {
    Serial.println("[Sensor] DHT suhu invalid (NaN)");
  }
  if (!isnan(humUdara)) {
    g_lastHumUdara = round1(clampf(humUdara + g_calibration.humUdara, 0.0f, 100.0f));
  } else {
    Serial.println("[Sensor] DHT kelembapan udara invalid (NaN)");
  }

  // Soil ADC selalu ada nilai; tetap clamp ke rentang valid.
  g_lastHumTanah = round1(clampf(humTanah + g_calibration.humTanah, 0.0f, 100.0f));
  g_lastSoilRaw = soilRaw;
}

// =========================
// AUTO LOGIC (LOKAL ESP32)
// =========================
void runAutoLogic() {
  // Pompa: ON jika tanah <= batas min, OFF jika >= batas max
  if (!isnan(g_lastHumTanah)) {
    if (g_lastHumTanah <= g_thresholds.humTanah.min) {
      g_pumpOn = true;
    } else if (g_lastHumTanah >= g_thresholds.humTanah.max) {
      g_pumpOn = false;
    }
    // Jika di antara min-max, pertahankan state sebelumnya (hysteresis).
  }

  // Kipas: ON jika suhu >= batas max, OFF jika <= batas max - 2
  if (!isnan(g_lastSuhu)) {
    float fanOffThreshold = g_thresholds.suhu.max - 2.0f;
    if (g_lastSuhu >= g_thresholds.suhu.max) {
      g_fanOn = true;
    } else if (g_lastSuhu <= fanOffThreshold) {
      g_fanOn = false;
    }
    // Jika di antara (max-2 .. max), pertahankan state sebelumnya.
  }

  // Lampu UV-A: tidak ada aturan auto wajib dari spesifikasi.
  // Default auto = OFF (kontrol manual lewat web / override).
  g_lightOn = false;
}

void applyControlLogic() {
  // Jika override aktif, mode dianggap manual oleh web; tetap jalankan logika lokal
  // untuk actuator yang tidak dioverride.
  bool overrideActive = isOverrideActive();

  if (g_mode == MODE_AUTO && !overrideActive) {
    runAutoLogic();
  } else {
    // Mode manual: mulai dari kondisi saat ini, lalu jalankan auto hanya sebagai basis
    // untuk actuator yang "auto" (jika ada override campuran). Simpler: hitung auto dulu,
    // kemudian timpa dengan override/aksi manual yang sedang aktif.
    bool prevPump = g_pumpOn;
    bool prevFan = g_fanOn;
    bool prevLight = g_lightOn;

    // Basis auto (berguna jika override hanya sebagian actuator).
    runAutoLogic();
    bool autoPump = g_pumpOn;
    bool autoFan = g_fanOn;
    bool autoLight = g_lightOn;

    // Kembalikan state manual sebelumnya dulu.
    g_pumpOn = prevPump;
    g_fanOn = prevFan;
    g_lightOn = prevLight;

    if (overrideActive) {
      // Untuk actuator yang dioverride, pakai nilai paksa.
      if (g_ovrPump.active) g_pumpOn = g_ovrPump.forcedOn; else g_pumpOn = autoPump;
      if (g_ovrFan.active)  g_fanOn = g_ovrFan.forcedOn;   else g_fanOn = autoFan;
      if (g_ovrLight.active) g_lightOn = g_ovrLight.forcedOn; else g_lightOn = autoLight;
    } else {
      // Manual tanpa override aktif: jangan ubah state aktuator kecuali ada cmd baru.
      // (state dipertahankan)
      g_pumpOn = prevPump;
      g_fanOn = prevFan;
      g_lightOn = prevLight;
    }
  }

  // Jika override sudah lewat, bersihkan flag override dan kembali ke auto.
  if (!overrideActive && g_overrideUntilMs != 0ULL) {
    clearOverrides();
    g_mode = MODE_AUTO;
  }

  // Safety fallback: jika mode auto dan tidak override, pastikan override bersih.
  if (g_mode == MODE_AUTO && !overrideActive) {
    // no-op
  }

  applyActuators();
}

// =========================
// LCD
// =========================
void lcdPrintPadded(uint8_t col, uint8_t row, const String& text) {
  String s = text;
  if ((int)s.length() < (int)LCD_COLS - col) {
    while ((int)s.length() < (int)LCD_COLS - col) s += " ";
  } else if ((int)s.length() > (int)LCD_COLS - col) {
    s = s.substring(0, LCD_COLS - col);
  }
  g_lcd.setCursor(col, row);
  g_lcd.print(s);
}

void updateLcd() {
  // Baris 0: T & H udara
  char line0[17];
  char tbuf[8];
  char hbuf[8];
  dtostrf(g_lastSuhu, 4, 1, tbuf);
  dtostrf(g_lastHumUdara, 4, 1, hbuf);
  snprintf(line0, sizeof(line0), "T%sC H%s%%", tbuf, hbuf);
  lcdPrintPadded(0, 0, String(line0));

  // Baris 1: Soil & status pompa/kipas
  char line1[17];
  char sbuf[8];
  dtostrf(g_lastHumTanah, 4, 1, sbuf);
  snprintf(line1, sizeof(line1), "S%s%% P%c K%c", sbuf, g_pumpOn ? '1' : '0', g_fanOn ? '1' : '0');
  lcdPrintPadded(0, 1, String(line1));
}

// =========================
// WIFI / NTP
// =========================
void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;

  unsigned long now = millis();
  if (g_lastWifiRetryMs != 0 && (now - g_lastWifiRetryMs) < WIFI_RETRY_MS) return;
  g_lastWifiRetryMs = now;

  Serial.printf("[WiFi] Connecting to SSID: %s\n", WIFI_SSID_VALUE);
  WiFi.disconnect(true);
  delay(200);
  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);
  WiFi.setTxPower(WIFI_POWER_15dBm);
  WiFi.begin(WIFI_SSID_VALUE, WIFI_PASS_VALUE);
}

void syncTimeIfNeeded() {
  if (g_timeSynced) return;
  if (WiFi.status() != WL_CONNECTED) return;

  // WIB (UTC+7), tanpa DST
  configTime(7 * 3600, 0, "pool.ntp.org", "time.nist.gov");

  struct tm timeinfo;
  if (getLocalTime(&timeinfo, 2000)) {
    g_timeSynced = true;
    Serial.println("[NTP] Time synced");
  } else {
    Serial.println("[NTP] Sync pending...");
  }
}

// =========================
// HEALTH CHECK / SAFE STATE
// =========================

/**
 * Pemeriksaan kesehatan proyek yang dilaporkan ke web.
 * Sengaja hanya memakai data yang benar-benar diketahui perangkat:
 * sensor valid dan memori cukup. Status OTA tidak diklaim oleh firmware
 * tanpa bootloader/OTA manager, jadi dilaporkan sebagai "unknown".
 */
HealthCheckResult projectHealthCheck() {
  if (isnan(g_lastSuhu) || isnan(g_lastHumUdara) || isnan(g_lastHumTanah)) {
    return {false, "Pembacaan sensor belum valid"};
  }
  if (ESP.getFreeHeap() < 20000) {
    return {false, "Free heap di bawah ambang aman"};
  }
  return {true, "Sensor dan memori dalam kondisi normal"};
}

/** Matikan aktuator lokal saat kondisi tidak sehat; dipulihkan kontrol auto saat sehat. */
void enterSafeState() {
  if (g_safeStateActive) return;
  g_safeStateActive = true;
  digitalWrite(PIN_RELAY_PUMP, RELAY_OFF);
  digitalWrite(PIN_RELAY_FAN, RELAY_OFF);
  digitalWrite(PIN_RELAY_LIGHT, RELAY_OFF);
  digitalWrite(PIN_RELAY_SPARE, RELAY_OFF);
  g_pumpOn = g_fanOn = g_lightOn = g_spareOn = false;
  Serial.println("[SAFE] Safe state aktif: aktuator dimatikan");
}

// =========================
// MQTT PUBLISH
// =========================
void publishStatus(bool online) {
  if (!g_mqtt.connected()) return;

  StaticJsonDocument<768> doc;
  HealthCheckResult hc = projectHealthCheck();
  uint32_t uptimeSec = (uint32_t)((millis() - g_bootMs) / 1000UL);
  uint32_t heap = ESP.getFreeHeap();
  if (heap < g_minFreeHeap) g_minFreeHeap = heap;

  doc["ts"] = isoTimestamp();
  doc["status"] = online ? "online" : "offline";
  doc["firmware"] = FIRMWARE_VERSION;
  doc["uptime"] = uptimeSec;
  // Field tambahan opsional: aman untuk firmware/backend lama yang mengabaikannya.
  doc["ip"] = WiFi.localIP().toString();
  doc["rssi"] = WiFi.RSSI();
  doc["deviceId"] = DEVICE_ID;
  doc["groupId"] = GROUP_ID;
  doc["firmwareVersion"] = FIRMWARE_VERSION;
  doc["otaState"] = "unknown"; // tidak ada OTA manager di firmware ini
  doc["trialBootCount"] = 0;
  doc["blacklistedVersion"] = nullptr;
  doc["healthCheckPass"] = hc.pass;
  doc["healthCheckReason"] = hc.reason;
  doc["safeStateActive"] = g_safeStateActive;
  doc["freeHeap"] = heap;
  doc["minFreeHeap"] = g_minFreeHeap;
  doc["uptimeSec"] = uptimeSec;
  doc["bootCount"] = g_bootCount;
  doc["wifiReconnectCount"] = g_wifiReconnectCount;
  doc["lastReconnectMs"] = g_lastReconnectMs;

  char payload[768];
  size_t n = serializeJson(doc, payload, sizeof(payload));
  g_mqtt.publish(TOPIC_STATUS, (const uint8_t*)payload, n, true); // retained
}

void publishTelemetry() {
  if (!g_mqtt.connected()) return;

  // Coba baca sensor jika belum ada nilai valid.
  if (isnan(g_lastSuhu) || isnan(g_lastHumUdara) || isnan(g_lastHumTanah)) {
    readSensors();
  }

  StaticJsonDocument<1536> doc;
  HealthCheckResult hc = projectHealthCheck();
  if (!hc.pass) enterSafeState();
  else if (g_safeStateActive) {
    g_safeStateActive = false;
    Serial.println("[SAFE] Safe state selesai, kontrol lokal kembali normal");
  }
  uint32_t uptimeSec = (uint32_t)((millis() - g_bootMs) / 1000UL);
  uint32_t heap = ESP.getFreeHeap();
  if (heap < g_minFreeHeap) g_minFreeHeap = heap;

  // --- Field WAJIB (kontrak backend/src/types/mqtt.ts & schemas.ts) ---
  doc["ts"] = isoTimestamp();
  doc["deviceId"] = DEVICE_ID;
  if (isnan(g_lastSuhu)) doc["suhu"] = nullptr; else doc["suhu"] = round1(g_lastSuhu);
  if (isnan(g_lastHumUdara)) doc["humUdara"] = nullptr; else doc["humUdara"] = round1(g_lastHumUdara);
  if (isnan(g_lastHumTanah)) doc["humTanah"] = nullptr; else doc["humTanah"] = round1(g_lastHumTanah);
  doc["rssi"] = (int)WiFi.RSSI();
  doc["mode"] = modeToStr(g_mode);
  doc["sensorError"]["suhu"] = isnan(g_lastSuhu);
  doc["sensorError"]["humUdara"] = isnan(g_lastHumUdara);
  doc["sensorError"]["humTanah"] = isnan(g_lastHumTanah);

  // --- Field tambahan informatif: opsional dan backward-compatible ---
  doc["ip"] = WiFi.localIP().toString();
  doc["uptime"] = uptimeSec;
  doc["firmware"] = FIRMWARE_VERSION;
  doc["groupId"] = GROUP_ID;
  doc["firmwareVersion"] = FIRMWARE_VERSION;
  doc["otaState"] = "unknown"; // firmware ini tidak mengelola bootloader/OTA
  doc["trialBootCount"] = 0;
  doc["blacklistedVersion"] = nullptr;
  doc["healthCheckPass"] = hc.pass;
  doc["healthCheckReason"] = hc.reason;
  doc["safeStateActive"] = g_safeStateActive;
  doc["uptimeSec"] = uptimeSec;
  doc["freeHeap"] = heap;
  doc["minFreeHeap"] = g_minFreeHeap;
  doc["bootCount"] = g_bootCount;
  doc["wifiReconnectCount"] = g_wifiReconnectCount;
  doc["lastReconnectMs"] = g_lastReconnectMs;

  JsonObject sensor = doc.createNestedObject("sensor");
  if (isnan(g_lastSuhu)) sensor["suhu"] = nullptr; else sensor["suhu"] = round1(g_lastSuhu);
  if (isnan(g_lastHumUdara)) sensor["humUdara"] = nullptr; else sensor["humUdara"] = round1(g_lastHumUdara);
  if (isnan(g_lastHumTanah)) sensor["humTanah"] = nullptr; else sensor["humTanah"] = round1(g_lastHumTanah);
  sensor["soilRaw"] = g_lastSoilRaw;
  sensor["soilDryRaw"] = SOIL_RAW_DRY;
  sensor["soilWetRaw"] = SOIL_RAW_WET;

  JsonObject relay = doc.createNestedObject("relay");
  relay["pump"] = g_pumpOn ? "on" : "off";
  relay["fan"] = g_fanOn ? "on" : "off";
  relay["light"] = g_lightOn ? "on" : "off";
  relay["spare"] = g_spareOn ? "on" : "off";
  // Alias yang eksplisit untuk mapping web
  relay["relayPump"] = g_pumpOn;
  relay["relayFan"] = g_fanOn;
  relay["relayLightUvA"] = g_lightOn;
  relay["relaySpare"] = g_spareOn;

  doc["overrideUntil"] = (unsigned long long)g_overrideUntilMs; // epoch ms (0 jika tidak aktif)

  static char payload[1280];
  size_t n = serializeJson(doc, payload, sizeof(payload));
  bool ok = g_mqtt.publish(TOPIC_TELEMETRY, (const uint8_t*)payload, n, false);
  if (!ok) {
    Serial.println("[MQTT] Publish telemetry failed");
  }
}

// =========================
// MQTT HANDLERS
// =========================
void handleConfigMessage(JsonDocument& doc) {
  // Format yang dikirim backend (publishConfigToDevice):
  // { "ts": "...", "thresholds": {...}, "calibration": {...} }
  JsonObject thresholds = doc["thresholds"].as<JsonObject>();
  if (!thresholds.isNull()) {
    JsonObject suhu = thresholds["suhu"].as<JsonObject>();
    JsonObject humUdara = thresholds["humUdara"].as<JsonObject>();
    JsonObject humTanah = thresholds["humTanah"].as<JsonObject>();

    if (!suhu.isNull()) {
      if (suhu.containsKey("min")) g_thresholds.suhu.min = (float)suhu["min"];
      if (suhu.containsKey("max")) g_thresholds.suhu.max = (float)suhu["max"];
    }
    if (!humUdara.isNull()) {
      if (humUdara.containsKey("min")) g_thresholds.humUdara.min = (float)humUdara["min"];
      if (humUdara.containsKey("max")) g_thresholds.humUdara.max = (float)humUdara["max"];
    }
    if (!humTanah.isNull()) {
      if (humTanah.containsKey("min")) g_thresholds.humTanah.min = (float)humTanah["min"];
      if (humTanah.containsKey("max")) g_thresholds.humTanah.max = (float)humTanah["max"];
    }
  }

  JsonObject calibration = doc["calibration"].as<JsonObject>();
  if (!calibration.isNull()) {
    if (calibration.containsKey("suhu")) g_calibration.suhu = (float)calibration["suhu"];
    if (calibration.containsKey("humUdara")) g_calibration.humUdara = (float)calibration["humUdara"];
    if (calibration.containsKey("humTanah")) g_calibration.humTanah = (float)calibration["humTanah"];
  }

  // Safety clamp
  g_thresholds.suhu.min = clampf(g_thresholds.suhu.min, -10.0f, 80.0f);
  g_thresholds.suhu.max = clampf(g_thresholds.suhu.max, -10.0f, 80.0f);
  g_thresholds.humUdara.min = clampf(g_thresholds.humUdara.min, 0.0f, 100.0f);
  g_thresholds.humUdara.max = clampf(g_thresholds.humUdara.max, 0.0f, 100.0f);
  g_thresholds.humTanah.min = clampf(g_thresholds.humTanah.min, 0.0f, 100.0f);
  g_thresholds.humTanah.max = clampf(g_thresholds.humTanah.max, 0.0f, 100.0f);

  // Pastikan min < max; jika terbalik/rusak, kembalikan default aman
  if (!(g_thresholds.suhu.min < g_thresholds.suhu.max)) { g_thresholds.suhu.min = 18; g_thresholds.suhu.max = 32; }
  if (!(g_thresholds.humUdara.min < g_thresholds.humUdara.max)) { g_thresholds.humUdara.min = 50; g_thresholds.humUdara.max = 85; }
  if (!(g_thresholds.humTanah.min < g_thresholds.humTanah.max)) { g_thresholds.humTanah.min = 40; g_thresholds.humTanah.max = 75; }

  g_calibration.suhu = clampf(g_calibration.suhu, -10.0f, 10.0f);
  g_calibration.humUdara = clampf(g_calibration.humUdara, -20.0f, 20.0f);
  g_calibration.humTanah = clampf(g_calibration.humTanah, -20.0f, 20.0f);

  Serial.println("[MQTT] Config updated (threshold/calibration)");
  // Terapkan segera karena threshold bisa mengubah keputusan auto
  readSensors();
  applyControlLogic();
  publishTelemetry();
}

void handleCmdMessage(JsonDocument& doc) {
  // Restart command dari web
  if (doc.containsKey("restart") && doc["restart"].as<bool>() == true) {
    Serial.println("[MQTT] Restart command received");
    publishStatus(false);
    delay(200);
    ESP.restart();
    return;
  }

  // Mode update (opsional)
  if (doc.containsKey("mode")) {
    const char* modeStr = doc["mode"] | "auto";
    DeviceMode newMode = g_mode;
    if (parseModeStr(modeStr, newMode)) {
      g_mode = newMode;
    }
  }

  // overrideUntil (epoch ms). Web mengirim null untuk hapus override.
  if (doc.containsKey("overrideUntil")) {
    if (doc["overrideUntil"].isNull()) {
      clearOverrides();
      // Jika web mengirim mode auto + overrideUntil null, ini berarti kembali auto.
    } else {
      unsigned long long untilMs = (unsigned long long)doc["overrideUntil"].as<uint64_t>();
      g_overrideUntilMs = untilMs;
      g_mode = MODE_MANUAL;

      // Fallback lokal jika NTP belum sinkron (epoch ESP32 belum valid).
      unsigned long long nowMs = nowEpochMs();
      if (nowMs != 0ULL && untilMs > nowMs) {
        unsigned long long remain = untilMs - nowMs;
        if (remain > 3600000ULL) remain = 3600000ULL; // clamp 1 jam
        g_overrideLocalUntilMs = millis() + (unsigned long)remain;
        g_overrideUseLocal = true;
      } else {
        // NTP belum sinkron: pakai fallback 65 detik (default web 60 detik).
        g_overrideLocalUntilMs = millis() + 65000UL;
        g_overrideUseLocal = true;
      }
    }
  }

  // Actuator commands: "on"|"off"|"auto"
  // Backend saat ini mengirim satu actuator per command.
  bool hasActuatorCmd = false;

  if (doc.containsKey("pump")) {
    const char* v = doc["pump"] | "auto";
    bool isAuto = true, onVal = false;
    if (parseOnOffAuto(v, isAuto, onVal)) {
      hasActuatorCmd = true;
      if (isAuto) {
        g_ovrPump = {false, false};
      } else {
        g_ovrPump = {true, onVal};
        g_pumpOn = onVal; // apply immediate for manual
      }
    }
  }

  if (doc.containsKey("fan")) {
    const char* v = doc["fan"] | "auto";
    bool isAuto = true, onVal = false;
    if (parseOnOffAuto(v, isAuto, onVal)) {
      hasActuatorCmd = true;
      if (isAuto) {
        g_ovrFan = {false, false};
      } else {
        g_ovrFan = {true, onVal};
        g_fanOn = onVal;
      }
    }
  }

  if (doc.containsKey("light")) {
    const char* v = doc["light"] | "auto";
    bool isAuto = true, onVal = false;
    if (parseOnOffAuto(v, isAuto, onVal)) {
      hasActuatorCmd = true;
      if (isAuto) {
        g_ovrLight = {false, false};
      } else {
        g_ovrLight = {true, onVal};
        g_lightOn = onVal;
      }
    }
  }

  // Jika web mengirim actuator "auto" dan mode auto + overrideUntil null,
  // bersihkan override agar kontrol lokal auto berjalan penuh.
  bool modeIsAuto = (g_mode == MODE_AUTO);
  bool overrideNullOrCleared = (!doc.containsKey("overrideUntil")) ? (g_overrideUntilMs == 0ULL) : doc["overrideUntil"].isNull();
  if (modeIsAuto && overrideNullOrCleared && !g_ovrPump.active && !g_ovrFan.active && !g_ovrLight.active) {
    clearOverrides();
  }

  // Jika ada command manual actuator tapi overrideUntil tidak dikirim, tetap izinkan
  // (fallback), namun ini sebaiknya tidak terjadi dengan web ini.
  if (hasActuatorCmd && !doc.containsKey("overrideUntil")) {
    // Pertahankan overrideUntil existing; jangan buat expiry palsu.
  }

  Serial.println("[MQTT] CMD received");
  readSensors();
  applyControlLogic();
  publishTelemetry(); // feedback cepat ke web
}

void onMqttMessage(char* topic, byte* payload, unsigned int length) {
  // Copy payload ke buffer aman + null-terminated
  static char msgBuf[1024];
  if (length >= sizeof(msgBuf)) {
    Serial.println("[MQTT] Payload too large, ignored");
    return;
  }
  memcpy(msgBuf, payload, length);
  msgBuf[length] = '\0';

  StaticJsonDocument<1024> doc;
  DeserializationError err = deserializeJson(doc, msgBuf);
  if (err) {
    Serial.printf("[MQTT] JSON parse error on %s: %s\n", topic, err.c_str());
    return;
  }

  if (strcmp(topic, TOPIC_CONFIG) == 0) {
    handleConfigMessage(doc);
    return;
  }

  if (strcmp(topic, TOPIC_CMD) == 0) {
    handleCmdMessage(doc);
    return;
  }

  Serial.printf("[MQTT] Unhandled topic: %s\n", topic);
}

bool mqttConnect() {
  if (g_mqtt.connected()) return true;

  unsigned long now = millis();
  if (g_lastMqttRetryMs != 0 && (now - g_lastMqttRetryMs) < MQTT_RETRY_MS) return false;
  g_lastMqttRetryMs = now;

  // LWT (retained false di PubSubClient API lama, tapi payload status akan dipublish retained saat online)
  StaticJsonDocument<192> willDoc;
  willDoc["ts"] = isoTimestamp();
  willDoc["status"] = "offline";
  willDoc["firmware"] = FIRMWARE_VERSION;
  willDoc["uptime"] = (uint32_t)((millis() - g_bootMs) / 1000UL);
  char willPayload[192];
  size_t willLen = serializeJson(willDoc, willPayload, sizeof(willPayload));

  String clientId = String("esp32-") + String(DEVICE_ID) + "-" + String((uint32_t)ESP.getEfuseMac(), HEX);

  Serial.printf("[MQTT] Connecting to %s:%u ...\n", MQTT_HOST_VALUE, MQTT_PORT_VALUE);
  bool ok = false;
  if (strlen(MQTT_USER_VALUE) > 0) {
    ok = g_mqtt.connect(clientId.c_str(), MQTT_USER_VALUE, MQTT_PASS_VALUE, TOPIC_STATUS, 1, true, willPayload);
  } else {
    ok = g_mqtt.connect(clientId.c_str(), TOPIC_STATUS, 1, true, willPayload);
  }

  if (!ok) {
    Serial.printf("[MQTT] Connect failed, rc=%d\n", g_mqtt.state());
    return false;
  }

  Serial.println("[MQTT] Connected");
  g_mqtt.subscribe(TOPIC_CMD, 1);
  g_mqtt.subscribe(TOPIC_CONFIG, 1);

  // Publish status online retained setelah connect
  publishStatus(true);
  // Publish telemetry awal agar web langsung dapat data
  readSensors();
  applyControlLogic();
  publishTelemetry();
  return true;
}

// =========================
// SETUP / LOOP
// =========================
void setupTopics() {
  snprintf(TOPIC_TELEMETRY, sizeof(TOPIC_TELEMETRY), "%s/telemetry", MQTT_PREFIX);
  snprintf(TOPIC_STATUS, sizeof(TOPIC_STATUS), "%s/status", MQTT_PREFIX);
  snprintf(TOPIC_CMD, sizeof(TOPIC_CMD), "%s/cmd", MQTT_PREFIX);
  snprintf(TOPIC_CONFIG, sizeof(TOPIC_CONFIG), "%s/config", MQTT_PREFIX);
}

void setup() {
  Serial.begin(115200);
  delay(200);
  Serial.println();
  Serial.println("=== Smart Greenhouse ESP32 MQTT ===");

  g_bootMs = millis();
  g_bootCount += 1;
  g_minFreeHeap = ESP.getFreeHeap();
  setupTopics();

  // Pin relay (aktif LOW): set OFF dulu sebelum mode OUTPUT agar tidak kedip ON saat boot.
  digitalWrite(PIN_RELAY_PUMP, RELAY_OFF);
  digitalWrite(PIN_RELAY_FAN, RELAY_OFF);
  digitalWrite(PIN_RELAY_LIGHT, RELAY_OFF);
  digitalWrite(PIN_RELAY_SPARE, RELAY_OFF);
  pinMode(PIN_RELAY_PUMP, OUTPUT);
  pinMode(PIN_RELAY_FAN, OUTPUT);
  pinMode(PIN_RELAY_LIGHT, OUTPUT);
  pinMode(PIN_RELAY_SPARE, OUTPUT);
  allActuatorsOff();

  // ADC soil moisture (ESP32)
  analogReadResolution(12); // 0..4095
  analogSetPinAttenuation(PIN_SOIL, ADC_11db); // range tegangan penuh ADC

  // Sensor DHT
  g_dht.begin();

  // I2C + LCD
  Wire.begin(I2C_SDA, I2C_SCL);
  g_lcd.init();
  g_lcd.backlight();
  g_lcd.clear();
  lcdPrintPadded(0, 0, "SmartGreenhouse");
  lcdPrintPadded(0, 1, "Booting...");

  // WiFi
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.persistent(false);
  connectWiFi();

  // MQTT
  g_mqtt.setServer(MQTT_HOST_VALUE, MQTT_PORT_VALUE);
  g_mqtt.setCallback(onMqttMessage);
  g_mqtt.setBufferSize(1536);
  g_mqtt.setKeepAlive(30);

  // Baca sensor awal
  readSensors();
  applyControlLogic();
  updateLcd();

  Serial.println("[BOOT] Setup complete");
}

void loop() {
  // WiFi reconnect + durasi putus ada di payload sebagai lastReconnectMs.
  bool wifiConnected = WiFi.status() == WL_CONNECTED;
  if (!wifiConnected) {
    connectWiFi();
    if (g_wifiWasConnected && g_wifiDisconnectMs == 0) {
      g_wifiDisconnectMs = millis();
    }
  } else {
    syncTimeIfNeeded();
    if (!g_wifiWasConnected && g_wifiDisconnectMs != 0) {
      g_lastReconnectMs = millis() - g_wifiDisconnectMs;
      g_wifiDisconnectMs = 0;
      g_wifiReconnectCount += 1;
    }
  }
  g_wifiWasConnected = wifiConnected;

  uint32_t heapNow = ESP.getFreeHeap();
  if (heapNow < g_minFreeHeap) g_minFreeHeap = heapNow;

  // MQTT reconnect + loop
  if (WiFi.status() == WL_CONNECTED) {
    if (!g_mqtt.connected()) {
      mqttConnect();
    }
    g_mqtt.loop();
  }

  unsigned long now = millis();

  // Sensor read + kontrol lokal
  if (g_lastSensorMs == 0 || (now - g_lastSensorMs) >= SENSOR_READ_MS) {
    g_lastSensorMs = now;
    readSensors();
    applyControlLogic();
  }

  // Publish telemetry periodik
  if (g_mqtt.connected() && (g_lastTelemetryMs == 0 || (now - g_lastTelemetryMs) >= TELEMETRY_INTERVAL_MS)) {
    g_lastTelemetryMs = now;
    publishTelemetry();
  }

  // Heartbeat status retained (agar uptime/status tetap segar)
  if (g_mqtt.connected() && (g_lastStatusMs == 0 || (now - g_lastStatusMs) >= STATUS_HEARTBEAT_MS)) {
    g_lastStatusMs = now;
    publishStatus(true);
  }

  // LCD refresh
  if (g_lastLcdMs == 0 || (now - g_lastLcdMs) >= LCD_REFRESH_MS) {
    g_lastLcdMs = now;
    updateLcd();
  }
}