const mongoose = require("mongoose");

const pumpControlSchema = new mongoose.Schema({
  deviceId: { type: String, default: "ESP32_PLANT_01", unique: true },
  mode: { type: String, enum: ["auto", "manual"], default: "auto" },
  threshold: { type: Number, default: 45 },
  pumpActive: { type: Boolean, default: false },
  tankLevel: { type: Number, default: 78 },
});

module.exports = mongoose.model("PumpControl", pumpControlSchema);