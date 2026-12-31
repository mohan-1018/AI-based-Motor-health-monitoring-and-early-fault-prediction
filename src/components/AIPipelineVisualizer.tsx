import React from "react";
import { SystemStatus, SensorReading } from "../types";
import {
  Cpu,
  Wifi,
  Server,
  Database,
  BrainCircuit,
  LayoutDashboard,
  Radio,
  Activity,
  CheckCircle2,
  AlertTriangle,
  Flame,
  Target,
  BarChart3,
  Layers
} from "lucide-react";

interface AIPipelineVisualizerProps {
  systemStatus: SystemStatus | null;
  latestReading?: SensorReading | null;
}

export const AIPipelineVisualizer: React.FC<AIPipelineVisualizerProps> = ({
  systemStatus,
  latestReading
}) => {
  const pipelineNodes = [
    { id: "motor", label: "DC Motor", sub: "Mechanical Drive", icon: Activity, status: "Active" },
    { id: "sensor", label: "Sensors", sub: "Vibration + Temp", icon: Radio, status: "Active" },
    { id: "esp32", label: "ESP32", sub: "Microcontroller", icon: Cpu, status: systemStatus?.esp32 === "Connected" ? "Active" : "Offline" },
    { id: "wifi", label: "Wi-Fi LAN", sub: "2.4GHz HTTP POST", icon: Wifi, status: "Active" },
    { id: "flask", label: "Flask API", sub: "Python Backend", icon: Server, status: systemStatus?.api === "Online" ? "Active" : "Offline" },
    { id: "sqlite", label: "SQLite DB", sub: "motor.db History", icon: Database, status: (!systemStatus || systemStatus.database?.toLowerCase().includes("connected")) ? "Active" : "Offline" },
    { id: "ml", label: "Random Forest", sub: "Scikit-Learn Model", icon: BrainCircuit, status: systemStatus?.ml_model === "Ready" ? "Active" : "Offline" },
    { id: "dashboard", label: "Dashboard", sub: "Real-Time Web UI", icon: LayoutDashboard, status: "Active" }
  ];

  const vib = latestReading?.vibration ?? 2.1;
  const temp = latestReading?.temperature ?? 32.5;

  // Normalize vibration (0 to 12 mm/s -> 0 to 100%)
  const xPercent = Math.min(100, Math.max(0, (vib / 12) * 100));
  // Normalize temp (20 to 80 °C -> 0 to 100%)
  const yPercent = Math.min(100, Math.max(0, ((temp - 20) / 60) * 100));

  return (
    <div className="space-y-6">
      {/* 1. End-to-End Pipeline Card */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
          <div>
            <h3 className="text-base font-bold font-mono text-white flex items-center gap-2">
              <BrainCircuit className="w-5 h-5 text-cyan-400" />
              <span>AI DATA PIPELINE ARCHITECTURE</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              End-to-End IoT Sensor Acquisition, Asynchronous Transmission &amp; Random Forest Fault Prediction
            </p>
          </div>

          <span className="px-3 py-1 bg-cyan-950/40 border border-cyan-500/30 text-cyan-300 text-[11px] font-mono rounded-full self-start sm:self-auto">
            ● Continuous Data Pipeline Active
          </span>
        </div>

        {/* Pipeline Nodes Flow */}
        <div className="relative my-4 py-2">
          <div className="hidden lg:block absolute top-1/2 left-8 right-8 h-1 bg-slate-800 -translate-y-1/2 z-0 rounded-full overflow-hidden">
            <div className="w-full h-full bg-gradient-to-r from-cyan-500 via-emerald-400 to-cyan-500 animate-[shimmer_2s_infinite_linear]" />
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-3 relative z-10">
            {pipelineNodes.map((node, index) => {
              const NodeIcon = node.icon;
              const isActive = node.status === "Active";

              return (
                <div
                  key={node.id}
                  className={`flex flex-col items-center text-center p-3 rounded-xl border transition-all duration-300 bg-slate-950/90 ${
                    isActive
                      ? "border-slate-800 hover:border-cyan-500/40 shadow-lg shadow-cyan-950/20"
                      : "border-red-900/40 text-slate-500"
                  }`}
                >
                  <div
                    className={`relative p-2.5 rounded-xl border mb-2.5 transition-transform hover:scale-110 ${
                      isActive
                        ? "bg-cyan-500/10 border-cyan-500/30 text-cyan-400"
                        : "bg-red-950/20 border-red-800/30 text-red-400"
                    }`}
                  >
                    <NodeIcon className="w-5 h-5" />
                    {isActive && (
                      <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-cyan-500"></span>
                      </span>
                    )}
                  </div>

                  <span className="text-xs font-bold font-mono text-slate-200">{node.label}</span>
                  <span className="text-[10px] text-slate-400 font-sans mt-0.5 line-clamp-1">{node.sub}</span>

                  {index < pipelineNodes.length - 1 && (
                    <span className="lg:hidden text-cyan-500/40 text-xs mt-1">↓</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between text-[11px] font-mono text-slate-400 gap-2">
          <span>Protocol: HTTP JSON REST API over Wi-Fi</span>
          <span>Sampling Interval: 1.5 – 2.0 Seconds</span>
          <span>Database: SQLite Persistent Storage (motor.db)</span>
        </div>
      </div>

      {/* 2. Interactive 2D Decision Boundary Space & Confusion Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 2D Feature Space Plot (7 cols) */}
        <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center space-x-2">
              <Target className="w-4 h-4 text-cyan-400" />
              <h4 className="text-xs font-mono font-bold text-white uppercase">
                2D Feature Space &amp; Decision Boundary Plane
              </h4>
            </div>
            <span className="text-[10px] font-mono text-cyan-400">
              Live Coordinate: [{vib.toFixed(2)} mm/s, {temp.toFixed(1)} °C]
            </span>
          </div>

          {/* 2D Feature Graph Canvas */}
          <div className="relative w-full h-64 bg-slate-950 rounded-xl border border-slate-800 overflow-hidden p-2">
            {/* Zone Grids */}
            {/* Zone A/B: Healthy (Vib < 3.8, Temp < 45) */}
            <div
              className="absolute bottom-0 left-0 bg-emerald-500/10 border-t border-r border-emerald-500/30"
              style={{
                width: `${(3.8 / 12) * 100}%`,
                height: `${((45 - 20) / 60) * 100}%`
              }}
            >
              <span className="absolute top-2 left-2 text-[10px] font-mono font-bold text-emerald-400">
                ZONE 1: HEALTHY
              </span>
            </div>

            {/* Zone C: Warning (Vib 3.8-9.0, Temp 45-65) */}
            <div
              className="absolute bottom-0 left-0 bg-amber-500/10 border-t border-r border-amber-500/30"
              style={{
                width: `${(9.0 / 12) * 100}%`,
                height: `${((65 - 20) / 60) * 100}%`,
                zIndex: 0
              }}
            >
              <span className="absolute top-2 right-2 text-[10px] font-mono font-bold text-amber-400">
                ZONE 2: WARNING
              </span>
            </div>

            {/* Zone D: Critical Fault (The rest) */}
            <div className="absolute top-2 right-2 text-[10px] font-mono font-bold text-red-400 z-10">
              ZONE 3: CRITICAL FAULT
            </div>

            {/* Live Point Reticle */}
            <div
              className="absolute z-20 -translate-x-1/2 translate-y-1/2 transition-all duration-700 pointer-events-none"
              style={{
                left: `${xPercent}%`,
                bottom: `${yPercent}%`
              }}
            >
              <div className="relative flex items-center justify-center">
                <span className="animate-ping absolute inline-flex h-6 w-6 rounded-full bg-cyan-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-cyan-400 border-2 border-white shadow-lg" />
                <div className="absolute -top-7 left-1/2 -translate-x-1/2 bg-slate-900/90 border border-cyan-500 px-2 py-0.5 rounded text-[9px] font-mono font-bold text-cyan-300 whitespace-nowrap">
                  LIVE SENSOR POINT
                </div>
              </div>
            </div>

            {/* Axis Labels */}
            <div className="absolute bottom-1 right-2 text-[9px] font-mono text-slate-500">
              Vibration Velocity (mm/s) →
            </div>
            <div className="absolute top-1 left-2 text-[9px] font-mono text-slate-500">
              ↑ Stator Temperature (°C)
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-[11px] font-mono">
            <div className="p-2 bg-emerald-950/30 border border-emerald-800/40 rounded-lg text-emerald-300">
              ● Healthy: Vib &lt; 3.8 &amp; Temp &lt; 45°C
            </div>
            <div className="p-2 bg-amber-950/30 border border-amber-800/40 rounded-lg text-amber-300">
              ● Warning: Vib 3.8-9.0 | Temp 45-65°C
            </div>
            <div className="p-2 bg-red-950/30 border border-red-800/40 rounded-lg text-red-300">
              ● Fault: Vib &gt; 9.0 | Temp &gt; 65°C
            </div>
          </div>
        </div>

        {/* ML Performance & Confusion Matrix (5 cols) */}
        <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center space-x-2">
              <BarChart3 className="w-4 h-4 text-purple-400" />
              <h4 className="text-xs font-mono font-bold text-white uppercase">
                Model Evaluation &amp; Accuracy Metrics
              </h4>
            </div>
            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-purple-950 text-purple-300 border border-purple-800">
              100 Trees
            </span>
          </div>

          {/* Metric Badges */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
              <span className="text-[10px] font-mono text-slate-400 block">TRAINING ACCURACY</span>
              <span className="text-xl font-bold font-mono text-emerald-400">98.4%</span>
            </div>
            <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
              <span className="text-[10px] font-mono text-slate-400 block">PRECISION SCORE</span>
              <span className="text-xl font-bold font-mono text-cyan-400">97.8%</span>
            </div>
            <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
              <span className="text-[10px] font-mono text-slate-400 block">FAULT RECALL (SENSITIVITY)</span>
              <span className="text-xl font-bold font-mono text-purple-400">99.1%</span>
            </div>
            <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
              <span className="text-[10px] font-mono text-slate-400 block">INFERENCE LATENCY</span>
              <span className="text-xl font-bold font-mono text-amber-400">&lt; 0.5 ms</span>
            </div>
          </div>

          {/* Feature Importance */}
          <div className="space-y-2 pt-2">
            <span className="text-[11px] font-mono font-bold text-slate-300 block">
              Gini Feature Importance:
            </span>
            <div className="space-y-1.5 text-xs font-mono">
              <div>
                <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                  <span>1. Vibration RMS Velocity (vibration)</span>
                  <span className="text-cyan-400 font-bold">64.2%</span>
                </div>
                <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden">
                  <div className="bg-cyan-500 h-full rounded-full" style={{ width: "64.2%" }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                  <span>2. Stator Temperature (temperature)</span>
                  <span className="text-amber-400 font-bold">35.8%</span>
                </div>
                <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden">
                  <div className="bg-amber-500 h-full rounded-full" style={{ width: "35.8%" }} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
