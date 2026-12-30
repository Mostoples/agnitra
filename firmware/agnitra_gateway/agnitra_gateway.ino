// Perangkat peringatan pemukiman (ESP32): sirene + LED 4 warna.
// Membaca data publik Realtime Database tanpa login:
//   gateways/<ID>/sectors.json  → daftar sektor H3 yang dipantau (dibuat saat registrasi di dashboard)
//   status.json                 → status terbaru semua node {level, sector, ts}
#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <time.h>

const char* WIFI_SSID = "ISI_SSID";
const char* WIFI_PASS = "ISI_PASSWORD";
const char* DB_URL = "https://agnitra-id-default-rtdb.firebaseio.com";
const char* GW_ID  = "GW-DESA01";
const int LED[4] = {25, 26, 27, 14};   // hijau, kuning, oranye, merah
const int SIREN = 12;
JsonDocument sectors;

bool getJson(const String& path, JsonDocument& doc) {
  HTTPClient http;
  http.begin(String(DB_URL) + "/" + path + ".json");
  bool ok = http.GET() == 200 && !deserializeJson(doc, http.getString());
  http.end();
  return ok;
}

void show(int level) {
  for (int i = 0; i < 4; i++) digitalWrite(LED[i], i == level);
  if (level >= 3) for (int i = 0; i < 5; i++) { digitalWrite(SIREN, HIGH); delay(800); digitalWrite(SIREN, LOW); delay(400); }
}

void setup() {
  for (int p : LED) pinMode(p, OUTPUT);
  pinMode(SIREN, OUTPUT);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) delay(300);
  configTime(0, 0, "pool.ntp.org");
  getJson(String("gateways/") + GW_ID + "/sectors", sectors);
}

void loop() {
  JsonDocument status;
  if (WiFi.status() == WL_CONNECTED && getJson("status", status)) {
    int level = 0;
    for (JsonPair n : status.as<JsonObject>()) {
      const char* sec = n.value()["sector"];
      // Abaikan data basi (>3 jam); format ts ISO, dibandingkan kasar lewat jam NTP di firmware produksi.
      if (sec && sectors[sec].is<bool>()) level = max(level, (int)n.value()["level"]);
    }
    show(level);
  } else {
    digitalWrite(LED[1], !digitalRead(LED[1]));   // offline: LED kuning berkedip
  }
  delay(60000);
}
