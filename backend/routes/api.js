const express = require("express");
const router = express.Router();
const { GoogleGenAI } = require("@google/genai");
const SensorReading = require("../models/SensorReading");
const PumpControl = require("../models/PumpControl");

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

// ১. ESP32 থেকে সেন্সর ডেটা রিসিভ ও অটো-পাম্প লজিক
router.post("/telemetry", async (req, res) => {
  const deviceKey = req.headers["x-device-key"];
  if (!process.env.ESP32_DEVICE_KEY || deviceKey !== process.env.ESP32_DEVICE_KEY) {
    return res.status(401).json({ error: "Invalid x-device-key" });
  }

  try {
    const {
      deviceId = "ESP32_PLANT_01",
      soilMoisture,
      temperature,
      humidity,
      rssi = -58,
    } = req.body;

    let control = await PumpControl.findOne({ deviceId });
    if (!control) {
      control = await PumpControl.create({ deviceId });
    }

    // Auto মোডে থাকলে থ্রেশহোল্ড অনুযায়ী পাম্প চালু/বন্ধ
    if (control.mode === "auto") {
      control.pumpActive =
        Number(soilMoisture) < Number(control.threshold) && control.tankLevel > 5;
      if (control.pumpActive) {
        control.tankLevel = Math.max(0, +(control.tankLevel - 0.5).toFixed(1));
      }
      await control.save();
    }

    const reading = await SensorReading.create({
      deviceId,
      soilMoisture: Number(soilMoisture),
      temperature: Number(temperature),
      humidity: Number(humidity),
      rssi: Number(rssi),
      pumpActive: control.pumpActive,
    });

    res.json({
      status: "200 OK",
      pumpActive: control.pumpActive,
      mode: control.mode,
      threshold: control.threshold,
      tankLevel: control.tankLevel,
      reading,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ২. ড্যাশবোর্ডের জন্য সর্বশেষ ডেটা ও লগ পাঠানো
router.get("/dashboard", async (req, res) => {
  try {
    const control =
      (await PumpControl.findOne({ deviceId: "ESP32_PLANT_01" })) ||
      (await PumpControl.create({ deviceId: "ESP32_PLANT_01" }));

    const logs = await SensorReading.find().sort({ createdAt: -1 }).limit(24);
    res.json({ control, logs });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ৩. পাম্প মোড, ম্যানুয়াল টগল, থ্রেশহোল্ড বা ট্যাঙ্ক রিফিল আপডেট
router.post("/pump", async (req, res) => {
  try {
    const { mode, pumpActive, threshold, refillTank } = req.body;
    let control = await PumpControl.findOne({ deviceId: "ESP32_PLANT_01" });
    if (!control) {
      control = await PumpControl.create({ deviceId: "ESP32_PLANT_01" });
    }

    if (mode !== undefined) control.mode = mode;
    if (pumpActive !== undefined) control.pumpActive = Boolean(pumpActive);
    if (threshold !== undefined) control.threshold = Number(threshold);
    if (refillTank) control.tankLevel = 100;

    await control.save();
    res.json(control);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ৪. Gemini AI দিয়ে Krishi Advisory Report তৈরি (Telemetry + Leaf Image)
router.post("/ai-report", async (req, res) => {
  try {
    const { crop, soilMoisture, temperature, humidity, leafImageBase64 } = req.body;

    const promptText = `You are an expert agricultural scientist for AgroPulse AI.
Analyze the following live IoT telemetry and leaf status for "${crop}":
- Soil Moisture: ${soilMoisture}%
- Air Temperature: ${temperature}°C
- Air Humidity: ${humidity}%

Provide a concise, practical advisory report in English covering:
1. Crop Health & Stress Diagnosis (including leaf condition if an image is attached)
2. Irrigation & Microclimate Action Plan
3. Fertilizer or Disease Prevention Tip`;

    const contents = [promptText];

    if (leafImageBase64) {
      const mimeMatch = leafImageBase64.match(/^data:(image\/\w+);base64,/);
      const mimeType = mimeMatch ? mimeMatch[1] : "image/jpeg";
      const base64Data = leafImageBase64.replace(/^data:image\/\w+;base64,/, "");

      contents.push({
        inlineData: {
          data: base64Data,
          mimeType,
        },
      });
    }

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents,
    });

    res.json({ report: response.text });
  } catch (err) {
    res.status(500).json({ error: "AI Report failed: " + err.message });
  }
});

module.exports = router;