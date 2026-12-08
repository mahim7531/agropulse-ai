import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import {
  Sprout, Droplets, Thermometer, Wind, Power, Sun, Moon,
  RefreshCw, Sparkles, Camera, ShieldCheck, Activity
} from "lucide-react";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

export default function App() {
  const [darkMode, setDarkMode] = useState(true);
  const [liveSim, setLiveSim] = useState(false); // হার্ডওয়্যারের সাথে দ্বন্দ্ব এড়াতে ডিফল্ট false রাখা হলো
  const [telemetry, setTelemetry] = useState({
    soilMoisture: 42,
    temperature: 28.4,
    humidity: 64,
    rssi: -58,
  });
  const [control, setControl] = useState({
    mode: "auto",
    threshold: 45,
    pumpActive: false,
    tankLevel: 78,
  });
  const [logs, setLogs] = useState([]);
  const [crop, setCrop] = useState("Tomato");
  const [leafImage, setLeafImage] = useState(null);
  const [aiReport, setAiReport] = useState("");
  const [loadingReport, setLoadingReport] = useState(false);

  // ব্যাকএন্ড থেকে ডেটা ফেচ করা
  const fetchDashboard = useCallback(async () => {
    try {
      const { data } = await axios.get(`${API_URL}/dashboard`);
      if (data.control) setControl(data.control);
      if (data.logs?.length) {
        setLogs(data.logs);
        const latest = data.logs[0];
        setTelemetry({
          soilMoisture: latest.soilMoisture,
          temperature: latest.temperature,
          humidity: latest.humidity,
          rssi: latest.rssi || -58,
        });
      }
    } catch {
      // ব্যাকএন্ড বন্ধ থাকলে লোকাল সিমুলেশন চলবে
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
    const poll = setInterval(fetchDashboard, 4000);
    return () => clearInterval(poll);
  }, [fetchDashboard]);

  // লাইভ সিমুলেশন লুপ (শুধু Live Sim ON থাকলে এবং Auto মোডে থাকলে পাম্প আপডেট করবে)
  useEffect(() => {
    if (!liveSim) return;
    const timer = setInterval(() => {
      setTelemetry((prev) => {
        const nextSoil = control.pumpActive
          ? Math.min(95, +(prev.soilMoisture + 1.5).toFixed(1))
          : Math.max(15, +(prev.soilMoisture - 0.4).toFixed(1));
        const nextTemp = +(prev.temperature + (Math.random() - 0.5) * 0.4).toFixed(1);
        const nextHum = Math.min(95, Math.max(30, Math.round(prev.humidity + (Math.random() - 0.5) * 2)));

        if (control.mode === "auto") {
          const shouldPump = nextSoil < control.threshold && control.tankLevel > 5;
          if (shouldPump !== control.pumpActive) {
            updatePump({ pumpActive: shouldPump });
          }
        }

        const newLog = {
          _id: Date.now(),
          createdAt: new Date().toISOString(),
          deviceId: "ESP32_PLANT_01",
          soilMoisture: nextSoil,
          temperature: nextTemp,
          humidity: nextHum,
          pumpActive: control.pumpActive,
        };
        setLogs((old) => [newLog, ...old.slice(0, 11)]);
        return { ...prev, soilMoisture: nextSoil, temperature: nextTemp, humidity: nextHum };
      });
    }, 3000);
    return () => clearInterval(timer);
  }, [liveSim, control]);

  // পাম্প, মোড, থ্রেশহোল্ড বা ট্যাঙ্ক আপডেট
  const updatePump = async (payload) => {
    const optimistic = { ...control, ...payload };
    if (payload.refillTank) optimistic.tankLevel = 100;
    setControl(optimistic);
    try {
      const { data } = await axios.post(`${API_URL}/pump`, payload);
      if (data && typeof data === "object") {
        setControl((prev) => ({ ...prev, ...data }));
      }
    } catch {}
  };

  // পাতার ছবি আপলোড
  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => setLeafImage(reader.result);
    reader.readAsDataURL(file);
  };

  // Gemini AI রিপোর্ট জেনারেট
  const generateReport = async () => {
    setLoadingReport(true);
    try {
      const { data } = await axios.post(`${API_URL}/ai-report`, {
        crop,
        soilMoisture: telemetry.soilMoisture,
        temperature: telemetry.temperature,
        humidity: telemetry.humidity,
        leafImageBase64: leafImage,
      });
      setAiReport(data.report);
    } catch {
      setAiReport(
        `Rule-Based Fallback Advisory (${crop}):\n• Soil Moisture is ${telemetry.soilMoisture}% (${
          telemetry.soilMoisture < control.threshold ? "Irrigation Recommended" : "Optimal"
        }).\n• Temperature is ${telemetry.temperature}°C and Humidity is ${telemetry.humidity}%.\n• Connect backend with valid GEMINI_API_KEY for full multimodal leaf diagnosis.`
      );
    } finally {
      setLoadingReport(false);
    }
  };

  const bgClass = darkMode ? "bg-slate-950 text-slate-100" : "bg-slate-50 text-slate-900";
  const cardClass = darkMode
    ? "bg-slate-900/80 border-slate-800"
    : "bg-white border-slate-200 shadow-sm";

  return (
    <div className={`min-h-screen transition-colors ${bgClass} p-4 md:p-6`}>
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Top Navbar */}
        <header className={`flex flex-wrap items-center justify-between gap-4 p-4 rounded-2xl border ${cardClass}`}>
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/20 text-emerald-400">
              <Sprout className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight">
                AgroPulse AI <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400">v2.4 IoT</span>
              </h1>
              <p className="text-xs text-slate-400">Smart IoT Irrigation & Plant Health Monitor</p>
            </div>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <span className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full bg-teal-500/10 text-teal-400 border border-teal-500/20">
              <ShieldCheck className="w-3.5 h-3.5" /> ESP32_PLANT_01 ({telemetry.rssi} dBm)
            </span>
            <button
              onClick={() => setLiveSim(!liveSim)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                liveSim ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-400" : "border-slate-700 text-slate-400"
              }`}
            >
              Live Sim: {liveSim ? "ON" : "PAUSED"}
            </button>
            <button onClick={fetchDashboard} className="p-2 rounded-lg border border-slate-700 hover:bg-slate-800">
              <RefreshCw className="w-4 h-4" />
            </button>
            <button onClick={() => setDarkMode(!darkMode)} className="p-2 rounded-lg border border-slate-700 hover:bg-slate-800">
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Top 4 KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className={`p-5 rounded-2xl border ${cardClass}`}>
            <div className="flex justify-between items-center text-slate-400 text-xs">
              <span>SOIL MOISTURE (PIN 34)</span>
              <Droplets className="w-4 h-4 text-sky-400" />
            </div>
            <div className="text-3xl font-bold mt-2">{telemetry.soilMoisture}%</div>
            <div className="w-full bg-slate-800 h-2 rounded-full mt-3 overflow-hidden">
              <div className="bg-sky-400 h-full transition-all" style={{ width: `${telemetry.soilMoisture}%` }} />
            </div>
          </div>

          <div className={`p-5 rounded-2xl border ${cardClass}`}>
            <div className="flex justify-between items-center text-slate-400 text-xs">
              <span>AIR TEMPERATURE (D4)</span>
              <Thermometer className="w-4 h-4 text-amber-400" />
            </div>
            <div className="text-3xl font-bold mt-2">{telemetry.temperature}°C</div>
            <p className="text-xs text-slate-400 mt-2">Heat Index: {(telemetry.temperature + 1.8).toFixed(1)}°C</p>
          </div>

          <div className={`p-5 rounded-2xl border ${cardClass}`}>
            <div className="flex justify-between items-center text-slate-400 text-xs">
              <span>AIR HUMIDITY (D4)</span>
              <Wind className="w-4 h-4 text-teal-400" />
            </div>
            <div className="text-3xl font-bold mt-2">{telemetry.humidity}%</div>
            <p className="text-xs text-slate-400 mt-2">VPD: 1.18 kPa (Optimal)</p>
          </div>

          <div className={`p-5 rounded-2xl border ${cardClass}`}>
            <div className="flex justify-between items-center text-slate-400 text-xs">
              <span>RESERVOIR & AI HEALTH</span>
              <Activity className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="text-3xl font-bold mt-2">{control.tankLevel}%</div>
            <button
              onClick={() => updatePump({ refillTank: true })}
              className="mt-2 text-xs px-2.5 py-1 rounded bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30"
            >
              Refill Tank
            </button>
          </div>
        </div>

        {/* Irrigation Control & Gemini AI Krishi Report */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Pump Control Panel */}
          <div className={`p-6 rounded-2xl border space-y-5 ${cardClass}`}>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-base">Irrigation & Relay Control (GPIO 26)</h2>
              <div className="flex gap-2">
                {["auto", "manual"].map((m) => (
                  <button
                    key={m}
                    onClick={() => updatePump({ mode: m })}
                    className={`px-3 py-1 rounded-lg text-xs uppercase font-medium ${
                      control.mode === m ? "bg-emerald-500 text-slate-950" : "bg-slate-800 text-slate-400"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-800/50 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">Submersible DC Water Pump</p>
                <p className="text-xs text-slate-400">
                  Status:{" "}
                  <span className={control.pumpActive ? "text-emerald-400 font-bold" : "text-slate-400"}>
                    {control.pumpActive ? "RUNNING" : "STANDBY"}
                  </span>
                </p>
              </div>
              <button
                disabled={control.mode === "auto"}
                onClick={() => updatePump({ mode: "manual", pumpActive: !control.pumpActive })}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition ${
                  control.pumpActive
                    ? "bg-rose-500 text-white"
                    : "bg-emerald-500 text-slate-950 disabled:opacity-40"
                }`}
              >
                <Power className="w-4 h-4" />
                {control.pumpActive ? "Stop Pump" : "Start Pump"}
              </button>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-2">
                <span className="text-slate-400">Auto-Irrigation Moisture Threshold</span>
                <span className="font-semibold text-emerald-400">{control.threshold}%</span>
              </div>
              <input
                type="range"
                min="30"
                max="70"
                value={control.threshold}
                onChange={(e) => updatePump({ threshold: Number(e.target.value) })}
                className="w-full accent-emerald-500"
              />
            </div>
          </div>

          {/* Gemini AI Krishi Report */}
          <div className={`p-6 rounded-2xl border space-y-4 ${cardClass}`}>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-base flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-400" /> AI Krishi Advisory Report (Gemini)
              </h2>
            </div>

            <div className="flex flex-wrap gap-3">
              <select
                value={crop}
                onChange={(e) => setCrop(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-sm"
              >
                <option>Tomato</option>
                <option>Paddy / Dhan</option>
                <option>Green Chili</option>
                <option>Potato</option>
              </select>

              <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs cursor-pointer hover:bg-slate-700">
                <Camera className="w-4 h-4 text-teal-400" />
                <span>{leafImage ? "Leaf Image Attached" : "Upload Leaf Photo"}</span>
                <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
              </label>

              <button
                onClick={generateReport}
                disabled={loadingReport}
                className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-semibold hover:bg-emerald-400 disabled:opacity-50"
              >
                {loadingReport ? "Analyzing..." : "Generate AI Report"}
              </button>
            </div>

            {leafImage && (
              <div className="flex items-center gap-3">
                <img src={leafImage} alt="Leaf preview" className="w-14 h-14 object-cover rounded-lg border border-slate-700" />
                <button onClick={() => setLeafImage(null)} className="text-xs text-rose-400">
                  Remove photo
                </button>
              </div>
            )}

            <div className="p-4 rounded-xl bg-slate-800/50 text-xs leading-relaxed whitespace-pre-line min-h-[120px] text-slate-300">
              {aiReport || "Select a crop (optionally attach a leaf photo) and click 'Generate AI Report' for Gemini-powered diagnosis."}
            </div>
          </div>
        </div>

        {/* Live HTTP POST Event Logs */}
        <div className={`p-6 rounded-2xl border ${cardClass}`}>
          <h2 className="font-semibold text-base mb-4">Live Telemetry Event Logs</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2">Timestamp</th>
                  <th>Device ID</th>
                  <th>Soil Moisture</th>
                  <th>Temp / Humidity</th>
                  <th>Pump State</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {logs.map((log) => (
                  <tr key={log._id}>
                    <td className="py-2.5 text-slate-400">{new Date(log.createdAt).toLocaleTimeString()}</td>
                    <td className="font-mono">{log.deviceId}</td>
                    <td>{log.soilMoisture}%</td>
                    <td>{log.temperature}°C / {log.humidity}%</td>
                    <td>
                      <span className={`px-2 py-0.5 rounded-full ${log.pumpActive ? "bg-emerald-500/20 text-emerald-400" : "bg-slate-800 text-slate-400"}`}>
                        {log.pumpActive ? "ON" : "OFF"}
                      </span>
                    </td>
                    <td className="text-emerald-400">200 OK</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  ); 
}