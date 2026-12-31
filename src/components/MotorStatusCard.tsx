import React from "react";
import { SensorReading, PredictionResult } from "../types";
import { CheckCircle2, AlertTriangle, AlertOctagon, Activity, Cpu } from "lucide-react";

interface MotorStatusCardProps {
  reading: SensorReading | null;
  prediction: PredictionResult | null;
}

export const MotorStatusCard: React.FC<MotorStatusCardProps> = ({ reading, prediction }) => {
  const isAwaiting = !reading;
  const currentStatus = prediction?.prediction || reading?.prediction || "Healthy";
  const isHealthy = currentStatus === "Healthy";
  const isWarning = currentStatus === "Early Warning";
  const isFault = currentStatus === "Fault Detected";

  // Card theme styling according to status
  let themeClasses = "bg-emerald-950/20 border-emerald-500/40 text-emerald-300 shadow-emerald-950/50";
  let glowClasses = "bg-emerald-500/10 border-emerald-500/30";
  let statusBadge = "HEALTHY";
  let statusColor = "text-emerald-400";
  let icon = <CheckCircle2 className="w-8 h-8 text-emerald-400 animate-pulse" />;

  if (isAwaiting) {
    themeClasses = "bg-cyan-950/20 border-cyan-500/40 text-cyan-300 shadow-cyan-950/50";
    glowClasses = "bg-cyan-500/10 border-cyan-500/30";
    statusBadge = "AWAITING REAL SENSOR PACKET";
    statusColor = "text-cyan-400";
    icon = <Activity className="w-8 h-8 text-cyan-400 animate-pulse" />;
  } else if (isWarning) {
    themeClasses = "bg-amber-950/20 border-amber-500/40 text-amber-300 shadow-amber-950/50";
    glowClasses = "bg-amber-500/10 border-amber-500/30";
    statusBadge = "EARLY WARNING";
    statusColor = "text-amber-400";
    icon = <AlertTriangle className="w-8 h-8 text-amber-400 animate-pulse" />;
  } else if (isFault) {
    themeClasses = "bg-red-950/30 border-red-500/50 text-red-300 shadow-red-950/50";
    glowClasses = "bg-red-500/20 border-red-500/40";
    statusBadge = "FAULT DETECTED";
    statusColor = "text-red-400";
    icon = <AlertOctagon className="w-8 h-8 text-red-400 animate-bounce" />;
  }

  return (
    <div className={`relative overflow-hidden rounded-2xl border p-6 backdrop-blur-md shadow-2xl transition-all duration-500 ${themeClasses}`}>
      {/* Background Soft Animated Pulse Glow */}
      <div className={`absolute inset-0 rounded-2xl border ${glowClasses} animate-pulse pointer-events-none opacity-40`} />

      <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex items-start space-x-4">
          <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-lg shrink-0">
            {icon}
          </div>

          <div>
            <div className="flex items-center space-x-3 mb-1">
              <span className="text-xs font-mono text-slate-400 uppercase tracking-widest">
                MOTOR HEALTH STATUS
              </span>
              <span className={`px-2.5 py-0.5 text-[10px] font-mono font-bold rounded-full border ${
                isAwaiting
                  ? "bg-cyan-950/80 text-cyan-400 border-cyan-800 animate-pulse"
                  : reading?.source === "ESP32"
                  ? "bg-emerald-950/80 text-emerald-400 border-emerald-800"
                  : "bg-slate-900/80 text-slate-300 border-slate-700"
              }`}>
                {isAwaiting ? "● WAITING FOR ESP32" : reading?.source === "ESP32" ? "● REAL HARDWARE DATA" : reading?.status || "RUNNING"}
              </span>
            </div>

            <h2 className={`text-2xl sm:text-3xl font-extrabold font-mono tracking-tight ${statusColor} flex items-center gap-2`}>
              {statusBadge}
            </h2>

            <p className="text-xs text-slate-300 mt-2 max-w-xl font-sans leading-relaxed">
              {isAwaiting
                ? "Live Mode is active with synthetic/random data completely disabled. The server is listening on /api/sensor for real readings from your DHT22 and MPU6050 sensors."
                : prediction?.explanation ||
                  (isHealthy
                    ? "Motor operating normally. Real physical vibration and temperature readings are within safe operating limits."
                    : isWarning
                    ? "Abnormal motor behavior detected. Elevated physical sensor readings indicate early mechanical or thermal stress."
                    : "Critical fault detected! Real physical thresholds exceeded. Immediate inspection recommended.")}
            </p>
          </div>
        </div>

        {/* ML Model Transparency Badge */}
        <div className="bg-slate-900/80 border border-slate-800/90 p-3.5 rounded-xl text-right font-mono shrink-0 self-stretch md:self-auto flex flex-col justify-center">
          <div className="text-[10px] text-slate-400 uppercase tracking-wider flex items-center justify-end gap-1.5 mb-1">
            <Cpu className="w-3.5 h-3.5 text-cyan-400" />
            <span>AI Classifier Model</span>
          </div>
          <div className="text-xs font-bold text-slate-200">
            Random Forest Classifier
          </div>
          <div className="text-[11px] text-cyan-400 mt-1">
            {isAwaiting ? "Awaiting Input Vector" : `Confidence: ${((prediction?.confidence || 0.95) * 100).toFixed(0)}%`}
          </div>
        </div>
      </div>
    </div>
  );
};

