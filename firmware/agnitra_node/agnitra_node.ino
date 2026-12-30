// Agnitra node (ESP32) — kirim data langsung ke Firebase Realtime Database (tanpa server).
// 1) Login akun perangkat (email/sandi dari dashboard) lewat Firebase Auth REST → idToken.
// 2) Hitung skor risiko di perangkat (port dari public/assets/js/risk.js).
// 3) Tulis readings/<ID>/<epoch-ms>, latest/<ID>, status/<ID> (+ pub/<ID>/last bila node publik).
#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <time.h>

const char* WIFI_SSID = "ISI_SSID";
const char* WIFI_PASS = "ISI_PASSWORD";
const char* API_KEY   = "AIzaSyDeiBDXnwySD8Q4ZN9204Pve4nvsnJnPr4";
const char* DB_URL    = "https://agnitra-id-default-rtdb.firebaseio.com";
const char* NODE_ID   = "AGN-0001";
const char* DEV_EMAIL = "node-agn-0001-xxxxxx@device.agnitra.id";   // dari dashboard
const char* DEV_PASS  = "XXXXXXXXXXXXXXXXXXXXXXXX";
const char* SECTOR    = "87689330cffffff";                           // dari dashboard (sektor H3 res-7)
const bool  IS_PUBLIC = true;

float clamp01(float x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
float ramp(float x, float lo, float hi) { return isnan(x) ? 0 : clamp01((x - lo) / (hi - lo)); }

// Sama dengan scoreReading() di risk.js
void score(float ts, float t30, float t60, float t100, float co, float ch4, float moist, float wt, float& s, int& lvl) {
  float deep = max(t30, max(t60, t100));
  float heat = ramp(deep, 32, 70), inv = ramp(deep - ts, 2, 20), c = ramp(co, 9, 150), m = ramp(ch4, 2.5, 25);
  float dry = max(ramp(40 - moist, 0, 25), ramp(wt, 40, 100));
  s = 100 * (0.34 * heat + 0.22 * inv + 0.26 * c + 0.08 * m + 0.10 * dry);
  if (heat > 0.5 && c > 0.4) s = max(s, 78.0f);
  s = min(100.0f, s);
  lvl = s >= 70 ? 3 : s >= 45 ? 2 : s >= 22 ? 1 : 0;
}

String idToken() {
  HTTPClient http;
  http.begin(String("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=") + API_KEY);
  http.addHeader("Content-Type", "application/json");
  int code = http.POST(String("{\"email\":\"") + DEV_EMAIL + "\",\"password\":\"" + DEV_PASS + "\",\"returnSecureToken\":true}");
  String tok;
  if (code == 200) { JsonDocument d; deserializeJson(d, http.getString()); tok = d["idToken"].as<String>(); }
  http.end();
  return tok;   // berlaku 1 jam; minta ulang setiap siklus bangun
}

bool put(const String& path, const String& json, const String& tok, const char* method = "PUT") {
  HTTPClient http;
  http.begin(String(DB_URL) + "/" + path + ".json?auth=" + tok);
  http.addHeader("Content-Type", "application/json");
  int code = http.sendRequest(method, json);
  http.end();
  return code == 200;
}

void setup() {
  Serial.begin(115200);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) delay(300);
  configTime(0, 0, "pool.ntp.org");
  while (time(nullptr) < 1700000000) delay(200);

  // TODO: ganti dengan pembacaan sensor sungguhan (DS18B20 x4, kelembapan, muka air, modul TDLAS via UART).
  float ts = 30.1, t30 = 28.0, t60 = 27.1, t100 = 26.4, moist = 48, wt = 55, co = 2.1, ch4 = 2.0, batt = 92;
  float s; int lvl;
  score(ts, t30, t60, t100, co, ch4, moist, wt, s, lvl);

  time_t now = time(nullptr);
  char iso[25]; strftime(iso, sizeof(iso), "%Y-%m-%dT%H:%M:%SZ", gmtime(&now));
  char key[16]; snprintf(key, sizeof(key), "%013lld", (long long)now * 1000LL);
  char r[400];
  snprintf(r, sizeof(r), "{\"t_surface\":%.2f,\"t_30\":%.2f,\"t_60\":%.2f,\"t_100\":%.2f,\"soil_moisture\":%.1f,\"water_table\":%.1f,"
    "\"co_ppm\":%.2f,\"ch4_ppm\":%.2f,\"battery\":%.1f,\"risk_score\":%.1f,\"risk_level\":%d", ts, t30, t60, t100, moist, wt, co, ch4, batt, s, lvl);

  String tok = idToken();
  if (tok.length()) {
    put(String("readings/") + NODE_ID + "/" + key, String(r) + "}", tok);
    String latest = String(r) + ",\"ts\":\"" + iso + "\"}";
    put(String("latest/") + NODE_ID, latest, tok);
    if (IS_PUBLIC) put(String("pub/") + NODE_ID + "/last", latest, tok);
    char st[160]; snprintf(st, sizeof(st), "{\"level\":%d,\"score\":%.1f,\"ts\":\"%s\",\"sector\":\"%s\"}", lvl, s, iso, SECTOR);
    put(String("status/") + NODE_ID, st, tok);
    put("meta/readings_count", "{\".sv\":{\"increment\":1}}", tok);
  }
  esp_sleep_enable_timer_wakeup(15ULL * 60ULL * 1000000ULL);   // 15 menit
  esp_deep_sleep_start();
}

void loop() {}
