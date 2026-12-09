#include <WiFi.h>
#include <WiFiClient.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <DHT.h>

// ============================================================================
// ตั้งค่าการเชื่อมต่อสำหรับบอร์ด ESP32 จริง (DHT11 -> Vercel/Discord + XAMPP)
// ============================================================================
const char* WIFI_SSID = "YOUR_WIFI_2_4GHZ";   // ชื่อ Wi-Fi 2.4 GHz (ต้องวงเดียวกับเครื่อง XAMPP)
const char* WIFI_PASS = "YOUR_WIFI_PASSWORD"; // รหัสผ่าน Wi-Fi

const char* API_URL   = "https://esp32-discord-temp.vercel.app/api/sensor";
const char* API_KEY   = "YOUR_ESP32_API_KEY"; // ใส่ให้ตรงกับ ESP32_API_KEY บน Vercel และ save.php
const char* DEVICE_ID = "esp32-main";

// ตั้งค่าส่งข้อมูลเก็บใน XAMPP (MySQL บนเครื่องคอมในวง Wi-Fi เดียวกัน)
const bool  ENABLE_XAMPP = true;
// เปลี่ยน 192.168.X.X เป็น IPv4 ของเครื่องคอมที่เปิด XAMPP (เช็กด้วยคำสั่ง ipconfig ใน CMD)
const char* XAMPP_URL    = "http://192.168.X.X/esp32/save.php";

// ตั้งค่าเซนเซอร์ DHT11 (ตามไฟล์ต้นฉบับใช้ GPIO 5)
#define DHTPIN 5
#define DHTTYPE DHT11

// ความถี่ในการส่งข้อมูล (15000 = ทุก 15 วินาที)
const unsigned long SEND_INTERVAL_MS = 15000;

DHT dht(DHTPIN, DHTTYPE);
unsigned long lastSendTime = 0;

void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;

  Serial.print("Connecting to WiFi");
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);

  unsigned long startAttempt = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - startAttempt < 20000) {
    delay(500);
    Serial.print(".");
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\nWiFi Connected! IP: " + WiFi.localIP().toString());
  } else {
    Serial.println("\nWiFi connection failed, retrying...");
  }
}

void buildPayload(char* buf, size_t bufSize, float temp, float hum) {
  snprintf(
    buf,
    bufSize,
    "{\"device_id\":\"%s\",\"temp\":%.1f,\"hum\":%.1f}",
    DEVICE_ID,
    temp,
    hum
  );
}

// 1. ส่งขึ้น Vercel (Supabase + Web Dashboard + Discord Alert/Bot)
void sendToVercel(const char* payload) {
  WiFiClientSecure client;
  client.setInsecure();

  HTTPClient http;
  http.setTimeout(10000);

  if (!http.begin(client, API_URL)) {
    Serial.println("[Vercel] Unable to initialize connection");
    return;
  }

  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-api-key", API_KEY);

  int httpCode = http.POST(payload);
  if (httpCode > 0) {
    Serial.printf("[Vercel HTTP %d] %s\n", httpCode, http.getString().c_str());
  } else {
    Serial.printf("[Vercel Error] %s\n", http.errorToString(httpCode).c_str());
  }

  http.end();
}

// 2. ส่งเก็บลง XAMPP (Apache + PHP + MySQL บนเครื่องคอมในวง LAN เดียวกัน)
void sendToXampp(const char* payload) {
  if (!ENABLE_XAMPP) return;

  WiFiClient client;
  HTTPClient http;
  // ตั้ง Timeout 4 วินาที เผื่อปิดเครื่อง XAMPP ไว้ บอร์ดจะได้ไม่ค้างและยังส่งขึ้น Vercel ได้ปกติ
  http.setTimeout(4000);

  if (!http.begin(client, XAMPP_URL)) {
    Serial.println("[XAMPP] Unable to initialize connection");
    return;
  }

  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-api-key", API_KEY);

  int httpCode = http.POST(payload);
  if (httpCode > 0) {
    Serial.printf("[XAMPP HTTP %d] %s\n", httpCode, http.getString().c_str());
  } else {
    Serial.printf("[XAMPP Error] %s (เช็ก Apache/MySQL, IP คอม, และ Windows Firewall)\n",
                  http.errorToString(httpCode).c_str());
  }

  http.end();
}

void setup() {
  Serial.begin(115200);
  delay(500);
  Serial.println("\n=== ESP32 DHT11 Monitor -> Vercel + XAMPP ===");

  dht.begin();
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

    float temperature = dht.readTemperature();
    float humidity = dht.readHumidity();

    if (isnan(temperature) || isnan(humidity)) {
      Serial.println("[DHT11] Sensor Error (ตรวจสอบการต่อสาย DATA/3V3/GND)");
      return;
    }

    char payload[128];
    buildPayload(payload, sizeof(payload), temperature, humidity);

    Serial.printf("Temperature: %.1f °C | Humidity: %.1f %%\n", temperature, humidity);
    Serial.print("[POST] Payload: ");
    Serial.println(payload);

    sendToVercel(payload);
    sendToXampp(payload);
  }
}
