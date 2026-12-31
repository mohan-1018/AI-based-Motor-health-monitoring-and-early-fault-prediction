import React from "react";
import { SensorReading } from "../types";
import { Activity, Flame, ShieldAlert, CheckCircle2 } from "lucide-react";

interface MotorVisualizerProps {
  reading: SensorReading | null;
}

export const MotorVisualizer: React.FC<MotorVisualizerProps> = ({ reading }) => {
  const prediction = reading?.prediction || "Healthy";
  const status = reading?.status || "RUNNING";
  const isStopped = status === "STOPPED";
  const isHealthy = prediction === "Healthy" && !isStopped;
  const isWarning = prediction === "Early Warning";
  const isFault = prediction === "Fault Detected";

  // Dynamic animation speeds and styles
  let rotationDuration = "1.2s"; // Normal rotation speed
  let vibrationAnim = "";
  let auraColor = "from-cyan-500/10 to-blue-500/5 border-cyan-500/30";
  let statusText = "MOTOR RUNNING";
  let statusColor = "text-emerald-400 bg-emerald-950/40 border-emerald-500/30";

  if (isStopped) {
    rotationDuration = "0s";
    statusText = "MOTOR STOPPED";
    statusColor = "text-slate-400 bg-slate-900 border-slate-700";
    auraColor = "from-slate-800/20 to-slate-900/20 border-slate-800";
  } else if (isWarning) {
    rotationDuration = "0.9s"; // Slightly erratic / faster
    vibrationAnim = "animate-[bounce_0.8s_infinite]";
    auraColor = "from-amber-500/20 to-orange-500/10 border-amber-500/40";
    statusText = "ABNORMAL VIBRATION";
    statusColor = "text-amber-400 bg-amber-950/40 border-amber-500/30";
  } else if (isFault) {
    rotationDuration = "2.5s"; // Sluggish / struggling
    vibrationAnim = "animate-[ping_1.5s_infinite]";
    auraColor = "from-red-500/30 to-rose-600/20 border-red-500/50";
    statusText = "CRITICAL FAULT DETECTED";
    statusColor = "text-red-400 bg-red-950/50 border-red-500/40 animate-pulse";
  }

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 relative overflow-hidden shadow-xl flex flex-col items-center justify-between min-h-[320px]">
      {/* Background Radial Glow */}
      <div className={`absolute inset-0 bg-gradient-to-br ${auraColor} border transition-all duration-500 pointer-events-none rounded-2xl`} />

      {/* Header Info */}
      <div className="w-full flex items-center justify-between z-10 font-mono text-xs mb-4">
        <div className="flex items-center space-x-2">
          <Activity className="w-4 h-4 text-cyan-400" />
          <span className="text-slate-300 font-bold uppercase tracking-wider">
            MOTOR 2D DIGITAL TWIN
          </span>
        </div>
        <span className={`px-2.5 py-1 rounded-full text-[10px] font-semibold border ${statusColor}`}>
          ● {statusText}
        </span>
      </div>

      {/* SVG Vector Motor Rendering */}
      <div className={`relative my-4 z-10 transition-transform duration-300 ${vibrationAnim}`}>
        <svg
          viewBox="0 0 320 200"
          className="w-64 h-40 sm:w-80 sm:h-48 drop-shadow-[0_10px_25px_rgba(0,0,0,0.5)]"
        >
          {/* Base Stand Mount */}
          <rect x="70" y="160" width="180" height="18" rx="4" fill="#1e293b" stroke="#334155" strokeWidth="2" />
          <rect x="90" y="150" width="20" height="12" fill="#334155" />
          <rect x="210" y="150" width="20" height="12" fill="#334155" />

          {/* Motor Main Housing Cylinder */}
          <rect x="80" y="40" width="160" height="110" rx="14" fill="#0f172a" stroke={isFault ? "#ef4444" : isWarning ? "#f59e0b" : "#38bdf8"} strokeWidth="3" />

          {/* Cooling Fins (Vertical Lines) */}
          {[100, 115, 130, 145, 160, 175, 190, 205, 220].map((x, i) => (
            <line
              key={i}
              x1={x}
              y1="42"
              x2={x}
              y2="148"
              stroke="#1e293b"
              strokeWidth="3"
            />
          ))}

          {/* Terminal Box Top */}
          <rect x="130" y="24" width="60" height="18" rx="3" fill="#1e293b" stroke="#475569" strokeWidth="2" />

          {/* Shaft Output (Right) */}
          <rect x="240" y="85" width="55" height="20" rx="2" fill="#475569" stroke="#64748b" strokeWidth="1.5" />

          {/* Animated Fan Rotor Blades (Left Hub) */}
          <g transform="translate(60, 95)">
            <circle cx="0" cy="0" r="28" fill="#1e293b" stroke="#334155" strokeWidth="2" />
            <g
              style={{
                transformOrigin: "0px 0px",
                animation: !isStopped ? `spin ${rotationDuration} linear infinite` : "none"
              }}
            >
              {/* Blades */}
              <path d="M -22 -6 L 22 6" stroke={isFault ? "#ef4444" : "#38bdf8"} strokeWidth="5" strokeLinecap="round" />
              <path d="M -6 22 L 6 -22" stroke={isFault ? "#ef4444" : "#38bdf8"} strokeWidth="5" strokeLinecap="round" />
              <circle cx="0" cy="0" r="8" fill="#38bdf8" />
            </g>
          </g>

          {/* Vibration Wave Ripples (Around Housing) */}
          {!isStopped && (
            <g stroke={isFault ? "#ef4444" : isWarning ? "#f59e0b" : "#38bdf8"} strokeWidth="1.5" fill="none">
              <path
                d="M 50 60 Q 40 95 50 130"
                className="animate-ping opacity-30"
              />
              <path
                d="M 270 60 Q 280 95 270 130"
                className="animate-ping opacity-30"
              />
            </g>
          )}

          {/* Heat Shimmer Aura overlay on Fault */}
          {isFault && (
            <circle cx="160" cy="95" r="75" fill="url(#heatGradient)" opacity="0.4" className="animate-pulse" />
          )}

          <defs>
            <radialGradient id="heatGradient">
              <stop offset="0%" stopColor="#ef4444" stopOpacity="0.8" />
              <stop offset="100%" stopColor="#ef4444" stopOpacity="0" />
            </radialGradient>
          </defs>
        </svg>
      </div>

      {/* Footer Metrics Overlay */}
      <div className="w-full grid grid-cols-2 sm:grid-cols-4 gap-2.5 z-10 font-mono text-xs">
        <div className="bg-slate-950/80 p-2.5 rounded-xl border border-slate-800/80 flex flex-col justify-between">
          <span className="text-slate-400 text-[10px] uppercase font-semibold">Motor Speed & Voltage</span>
          <span className={`font-bold text-sm ${isStopped ? "text-slate-400" : "text-emerald-400"}`}>
            {reading?.rpm !== undefined ? reading.rpm : isStopped ? 0 : 2250} RPM
          </span>
          <span className="text-[10px] text-amber-300 font-mono mt-0.5">
            ⚡ Supply: {(reading?.supply_voltage ?? 12.0).toFixed(1)}V ({isStopped ? "0.0V" : `${(reading?.voltage ?? (12.0 * ((reading?.motor_speed ?? 75) / 100))).toFixed(1)}V`})
          </span>
        </div>

        <div className="bg-slate-950/80 p-2.5 rounded-xl border border-slate-800/80 flex flex-col justify-between">
          <span className="text-slate-400 text-[10px] uppercase font-semibold">Temperature</span>
          <span className="font-bold text-amber-400 text-sm">{reading?.temperature !== undefined ? `${reading.temperature.toFixed(1)} °C` : "32.5 °C"}</span>
        </div>

        <div className="bg-slate-950/80 p-2.5 rounded-xl border border-slate-800/80 flex flex-col justify-between">
          <span className="text-slate-400 text-[10px] uppercase font-semibold">Humidity (DHT22)</span>
          <span className="font-bold text-blue-400 text-sm">{reading?.humidity !== undefined ? `${reading.humidity.toFixed(0)} %` : "53 %"}</span>
        </div>

        <div className="bg-slate-950/80 p-2.5 rounded-xl border border-slate-800/80 flex flex-col justify-between">
          <span className="text-slate-400 text-[10px] uppercase font-semibold">Vibration (RMS)</span>
          <span className="font-bold text-cyan-400 text-sm">{reading?.vibration !== undefined ? `${reading.vibration.toFixed(2)} mm/s` : "1.85 mm/s"}</span>
        </div>
      </div>
    </div>
  );
};
