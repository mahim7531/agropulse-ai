#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <DHT.h>

// Wi-Fi ও সার্ভার কনফিগারেশন
const char* ssid = "YOUR_WIFI_SSID";
const char* password = "YOUR_WIFI_PASSWORD";
const char* serverUrl = "http://192.168.1.100:5000/api/telemetry"; // আপনার PC-এর IP দিন
const char* deviceKey = "agro_secret_key_2026";
const char* deviceId = "ESP32_PLANT_01";

// পিন নির্ধারণ
#define DHTPIN 4
#define DHTTYPE DHT11
#define SOIL_PIN 34
#define RELAY_PIN 26

DHT dht(DHTPIN, DHTTYPE);

void setup() {
  Serial.begin(115200);
  dht.begin();
  pinMode(SOIL_PIN, INPUT);
  pinMode(RELAY_PIN, OUTPUT);
  digitalWrite(RELAY_PIN, HIGH); // Active LOW রিলে শুরুতে OFF

  WiFi.begin(ssid, password);
  Serial.print("Connecting to WiFi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\nWiFi Connected! IP: " + WiFi.localIP().toString());
}

void loop() {
  float humidity = dht.readHumidity();
  float temperature = dht.readTemperature();
  int rawSoil = analogRead(SOIL_PIN);

  // মাটির আর্দ্রতা % এ রূপান্তর (4095 = শুকনা 0%, 1200 = ভেজা 100%)
  int soilMoisture = constrain(map(rawSoil, 4095, 1200, 0, 100), 0, 100);

  if (isnan(humidity) || isnan(temperature)) {
    Serial.println("DHT11 sensor read failed!");
    delay(2000);
    return;
  }

  if (WiFi.status() == WL_CONNECTED) {
    HTTPClient http;
    http.begin(serverUrl);
    http.addHeader("Content-Type", "application/json");
    http.addHeader("x-device-key", deviceKey);

    // JSON তৈরি
    StaticJsonDocument<256> doc;
    doc["deviceId"] = deviceId;
    doc["soilMoisture"] = soilMoisture;
    doc["temperature"] = temperature;
    doc["humidity"] = humidity;
    doc["rssi"] = WiFi.RSSI();

    String payload;
    serializeJson(doc, payload);

    int httpCode = http.POST(payload);
    if (httpCode > 0) {
      String response = http.getString();
      Serial.println("Server Response: " + response);

      // সার্ভার থেকে আসা পাম্প কমান্ড অনুযায়ী রিলে অন/অফ
      StaticJsonDocument<256> resDoc;
      deserializeJson(resDoc, response);
      bool pumpActive = resDoc["pumpActive"];

      digitalWrite(RELAY_PIN, pumpActive ? LOW : HIGH);
      Serial.println(pumpActive ? "Pump: ON" : "Pump: OFF");
    } else {
      Serial.println("POST Error: " + String(httpCode));
    }
    http.end();
  }

  delay(5000); // প্রতি ৫ সেকেন্ড পরপর আপডেট
}