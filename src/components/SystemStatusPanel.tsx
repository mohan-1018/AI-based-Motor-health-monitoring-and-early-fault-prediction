import React, { useState } from "react";
import { SystemStatus } from "../types";
import { setApiBaseUrl, API_BASE_URL } from "../services/api";
import { Server, Cpu, Database, BrainCircuit, Radio, Settings, RefreshCw, CheckCircle2, AlertOctagon } from "lucide-react";

interface SystemStatusPanelProps {
  systemStatus: SystemStatus | null;
  onRefresh: () => void;
}

export const SystemStatusPanel: React.FC<SystemStatusPanelProps> = ({ systemStatus, onRefresh }) => {
  const [customUrl, setCustomUrl] = useState(API_BASE_URL);
  const [savedMsg, setSavedMsg] = useState("");

  const handleSaveUrl = (e: React.FormEvent) => {
    e.preventDefault();
    setApiBaseUrl(customUrl);
    setSavedMsg("API Base URL updated!");
    setTimeout(() => setSavedMsg(""), 3000);
    onRefresh();
  };

  const statusItems = [
    {
      title: "ESP32 Microcontroller",
      status: systemStatus?.esp32 || "Disconnected",
      isOk: Boolean(systemStatus?.esp32 && (systemStatus.esp32.includes("Connected") || systemStatus.esp32.includes("Streaming"))),
      icon: Cpu,
      sub: "Wi-Fi Telemetry Transmitter"
    },
    {
      title: "Vibration & Temp Sensors",
      status: systemStatus?.sensor || "Timeout",
      isOk: Boolean(systemStatus?.sensor && (systemStatus.sensor.includes("Receiving") || systemStatus.sensor.includes("Real"))),
      icon: Radio,
      sub: "MPU6050 (I2C) + DHT22 (GPIO 4)"
    },
    {
      title: "Flask REST API",
      status: systemStatus?.api || "Offline",
      isOk: systemStatus?.api === "Online",
      icon: Server,
      sub: "Python Backend Server"
    },
    {
      title: "SQLite Database",
      status: systemStatus?.database || "Connected",
      isOk: !systemStatus || Boolean(systemStatus.database?.toLowerCase().includes("connected")),
      icon: Database,
      sub: "motor.db Historical Storage"
    },
    {
      title: "Random Forest ML Model",
      status: systemStatus?.ml_model || "Unavailable",
      isOk: systemStatus?.ml_model === "Ready",
      icon: BrainCircuit,
      sub: "Scikit-Learn Classifier Engine"
    }
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900 border border-slate-800 p-5 rounded-2xl">
        <div>
          <h3 className="text-base font-bold font-mono text-white flex items-center gap-2">
            <Server className="w-5 h-5 text-cyan-400" />
            <span>SYSTEM STATUS & CONNECTIVITY MATRIX</span>
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Real-Time Diagnostic Monitor for Hardware, Server, Database & Machine Learning Services
          </p>
        </div>

        <button
          onClick={onRefresh}
          className="flex items-center space-x-2 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 text-xs font-mono transition self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5 text-cyan-400" />
          <span>Test Connections</span>
        </button>
      </div>

      {/* Grid of 5 Status Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {statusItems.map((item, idx) => {
          const ItemIcon = item.icon;
          return (
            <div
              key={idx}
              className={`p-4 rounded-2xl border bg-slate-900 backdrop-blur-md shadow-lg transition-all ${
                item.isOk
                  ? "border-slate-800 hover:border-emerald-500/40"
                  : "border-red-900/40 bg-red-950/10"
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="p-2 rounded-xl bg-slate-950 border border-slate-800 text-cyan-400">
                  <ItemIcon className="w-4 h-4" />
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                    item.isOk
                      ? "bg-emerald-950/60 text-emerald-400 border-emerald-500/40"
                      : "bg-red-950/60 text-red-400 border-red-500/40 animate-pulse"
                  }`}
                >
                  {item.isOk ? `🟢 ${item.status}` : `🔴 ${item.status}`}
                </span>
              </div>

              <h4 className="text-xs font-bold font-mono text-slate-200">{item.title}</h4>
              <p className="text-[11px] text-slate-400 font-sans mt-0.5">{item.sub}</p>
            </div>
          );
        })}
      </div>

      {/* API URL Config Form */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl font-mono text-xs">
        <div className="flex items-center space-x-2 mb-3">
          <Settings className="w-4 h-4 text-cyan-400" />
          <h4 className="font-bold text-white uppercase">API Endpoint Configuration</h4>
        </div>
        <p className="text-slate-400 text-[11px] font-sans mb-4">
          For physical ESP32 testing on local Wi-Fi, point this URL to your laptop's LAN IP (e.g. <code className="text-cyan-300">http://192.168.1.100:5000/api</code>).
        </p>

        <form onSubmit={handleSaveUrl} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={customUrl}
            onChange={(e) => setCustomUrl(e.target.value)}
            className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-slate-200 focus:outline-none focus:border-cyan-500"
            placeholder="http://127.0.0.1:5000/api"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-slate-950 font-bold transition shrink-0"
          >
            Update Endpoint
          </button>
        </form>
        {savedMsg && <p className="text-emerald-400 text-[11px] mt-2">{savedMsg}</p>}
      </div>
    </div>
  );
};
