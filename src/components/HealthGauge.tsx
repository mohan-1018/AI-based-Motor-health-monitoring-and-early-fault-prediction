import React from "react";
import { ShieldCheck, AlertTriangle, AlertOctagon } from "lucide-react";

interface HealthGaugeProps {
  score: number | null | undefined; // 0 - 100 or null if awaiting
  prediction: string | null | undefined;
}

export const HealthGauge: React.FC<HealthGaugeProps> = ({ score, prediction }) => {
  const isAwaiting = score === null || score === undefined;
  const safeScore = isAwaiting ? 0 : Math.max(0, Math.min(100, score));
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = isAwaiting ? circumference : circumference - (safeScore / 100) * circumference;

  let strokeColor = "#10b981"; // Emerald green
  let glowColor = "shadow-emerald-950/50";
  let labelColor = "text-emerald-400";
  let statusText = "HEALTHY";

  if (isAwaiting) {
    strokeColor = "#38bdf8"; // Cyan
    glowColor = "shadow-cyan-950/50";
    labelColor = "text-cyan-400";
    statusText = "AWAITING";
  } else if (prediction === "Early Warning" || (safeScore >= 60 && safeScore < 85)) {
    strokeColor = "#f59e0b"; // Amber yellow
    glowColor = "shadow-amber-950/50";
    labelColor = "text-amber-400";
    statusText = "WARNING";
  } else if (prediction === "Fault Detected" || safeScore < 60) {
    strokeColor = "#ef4444"; // Red
    glowColor = "shadow-red-950/50";
    labelColor = "text-red-400";
    statusText = "FAULT";
  }

  return (
    <div className={`bg-slate-900 border border-slate-800 rounded-2xl p-5 backdrop-blur-md shadow-xl flex flex-col items-center justify-between ${glowColor}`}>
      <div className="w-full flex items-center justify-between font-mono text-xs mb-2">
        <span className="text-slate-400 uppercase tracking-wider font-semibold">
          MOTOR HEALTH SCORE
        </span>
        <span className={`px-2 py-0.5 rounded text-[10px] font-bold border border-current ${labelColor}`}>
          {statusText}
        </span>
      </div>

      {/* SVG Circular Gauge */}
      <div className="relative my-3 flex items-center justify-center">
        <svg className="w-36 h-36 transform -rotate-90">
          {/* Background circle track */}
          <circle
            cx="72"
            cy="72"
            r={radius}
            stroke="#1e293b"
            strokeWidth="10"
            fill="transparent"
          />
          {/* Progress circle arc */}
          <circle
            cx="72"
            cy="72"
            r={radius}
            stroke={strokeColor}
            strokeWidth="10"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            fill="transparent"
            className="transition-all duration-700 ease-out"
          />
        </svg>

        {/* Inner Score Label */}
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center font-mono">
          <span className="text-3xl font-black text-white tracking-tight">
            {isAwaiting ? "--%" : `${safeScore}%`}
          </span>
          <span className="text-[10px] text-slate-400 font-sans mt-0.5">
            {isAwaiting ? "Awaiting Data" : "Condition Index"}
          </span>
        </div>
      </div>

      {/* Footnote */}
      <p className="text-[10px] text-slate-400 font-mono text-center mt-1">
        Calculated via Random Forest decision confidence & feature deviation.
      </p>
    </div>
  );
};
