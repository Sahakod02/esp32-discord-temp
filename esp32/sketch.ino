#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include "DHTesp.h"

// ============================================================================
// ตั้งค่าการเชื่อมต่อ (แก้ไขค่าให้ตรงกับโปรเจกต์ Vercel ของคุณ)
// ============================================================================
const char* WIFI_SSID = "Wokwi-GUEST"; // บอร์ดจริง: เปลี่ยนเป็นชื่อ Wi-Fi 2.4 GHz
const char* WIFI_PASS = "";            // บอร์ดจริง: ใส่รหัสผ่าน Wi-Fi

// URL ของ API บน Vercel (เช่น https://esp32-discord-temp.vercel.app/api/sensor)
const char* API_URL = "https://YOUR-PROJECT.vercel.app/api/sensor";

// ต้องตรงกับค่า ESP32_API_KEY ที่ตั้งไว้ใน Environment Variables บน Vercel
const char* API_KEY = "YOUR_ESP32_API_KEY";

// รหัสประจำอุปกรณ์ (รองรับการเพิ่มหลายบอร์ดในอนาคต)
const char* DEVICE_ID = "esp32-main";

// ขาต่อเซนเซอร์ DHT22 (บน Wokwi ใช้ D15; บอร์ดจริงแนะนำเปลี่ยนเป็น GPIO 4, 16, 17, 21 หรือ 22)
const int DHT_PIN = 15;

// ความถี่ในการส่งข้อมูล (มิลลิวินาที): 15000 = ทุก 15 วินาที (ตอนทดสอบลดเป็น 5000 ได้)
const unsigned long SEND_INTERVAL_MS = 15000;

DHTesp dhtSensor;
unsigned long lastSendTime = 0;

void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;

  Serial.print("Connecting to WiFi");
  // Channel 6 ช่วยให้เชื่อมต่อ Wokwi-GUEST ได้เร็วขึ้น (หากใช้บอร์ดจริง ให้ลบ , 6 ออก)
  WiFi.begin(WIFI_SSID, WIFI_PASS, 6);

  unsigned long startAttempt = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - startAttempt < 15000) {
    delay(300);
    Serial.print(".");
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\nWiFi connected! IP: " + WiFi.localIP().toString());
  } else {
    Serial.println("\nWiFi connection timeout, retrying soon...");
  }
}

void sendSensorReading(float temp, float hum) {
  WiFiClientSecure client;
  // ข้ามการตรวจใบรับรอง CA เพื่อความสะดวกบน Wokwi และลดปัญหา Root CA หมดอายุ
  client.setInsecure();

  HTTPClient http;
  http.setTimeout(10000);

  if (!http.begin(client, API_URL)) {
    Serial.println("[HTTP] Unable to initialize connection");
    return;
  }

  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-api-key", API_KEY);

  char payload[128];
  snprintf(
    payload,
    sizeof(payload),
    "{\"device_id\":\"%s\",\"temp\":%.1f,\"hum\":%.1f}",
    DEVICE_ID,
    temp,
    hum
  );

  Serial.print("[POST] Sending: ");
  Serial.println(payload);

  int httpCode = http.POST(payload);
  if (httpCode > 0) {
    String response = http.getString();
    Serial.printf("[HTTP %d] %s\n", httpCode, response.c_str());
  } else {
    Serial.printf("[HTTP Error] %s\n", http.errorToString(httpCode).c_str());
  }

  http.end();
}

void setup() {
  Serial.begin(115200);
  delay(500);
  Serial.println("\n=== ESP32 Temperature Monitor (HTTPS -> Vercel) ===");

  dhtSensor.setup(DHT_PIN, DHTesp::DHT22);
  connectWiFi();
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    connectWiFi();
    delay(1000);
    return;
  }

  unsigned long now = millis();
  if (lastSendTime == 0 || now - lastSendTime >= SEND_INTERVAL_MS) {
    lastSendTime = now;

    TempAndHumidity data = dhtSensor.getTempAndHumidity();
    if (isnan(data.temperature) || isnan(data.humidity)) {
      Serial.println("[DHT22] Failed to read sensor data");
      return;
    }

    sendSensorReading(data.temperature, data.humidity);
  }
}
