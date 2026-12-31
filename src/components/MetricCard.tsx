import React from "react";
import { ArrowUpRight, ArrowDownRight, Minus, Activity, Thermometer, Droplets, RotateCw, Gauge, ShieldCheck, AlertCircle } from "lucide-react";

interface MetricCardProps {
  title: string;
  value: number | string;
  unit: string;
  normalRange: string;
  isAbnormal: boolean;
  trend?: "up" | "down" | "stable";
  type: "vibration" | "temperature" | "humidity" | "rpm";
  subtext?: string;
}

export const MetricCard: React.FC<MetricCardProps> = ({
  title,
  value,
  unit,
  normalRange,
  isAbnormal,
  trend = "stable",
  type,
  subtext
}) => {
  const Icon =
    type === "vibration"
      ? Activity
      : type === "temperature"
      ? Thermometer
      : type === "humidity"
      ? Droplets
      : RotateCw;

  let cardStyle = "bg-slate-900 border-slate-800 text-slate-100";
  let iconBg =
    type === "vibration"
      ? "bg-cyan-500/10 text-cyan-400 border-cyan-500/30"
      : type === "temperature"
      ? "bg-amber-500/10 text-amber-400 border-amber-500/30"
      : type === "humidity"
      ? "bg-blue-500/10 text-blue-400 border-blue-500/30"
      : "bg-emerald-500/10 text-emerald-400 border-emerald-500/30";
  let badgeStyle = "bg-emerald-950/40 text-emerald-400 border-emerald-500/30";

  // ISO 10816 Standard Zone Evaluation for Vibration
  let isoZone: { badge: string; badgeClass: string; range: string } | null = null;
  if (type === "vibration") {
    const num = typeof value === "number" ? value : parseFloat(String(value));
    if (!isNaN(num)) {
      if (num < 1.8) {
        isoZone = {
          badge: "🟢 Zone A: Good",
          badgeClass: "bg-emerald-950/60 text-emerald-300 border-emerald-500/40",
          range: "< 1.8 mm/s"
        };
      } else if (num <= 4.5) {
        isoZone = {
          badge: "🟢 Zone B: Normal",
          badgeClass: "bg-cyan-950/60 text-cyan-300 border-cyan-500/40",
          range: "1.8 - 4.5 mm/s"
        };
      } else if (num <= 7.1) {
        isoZone = {
          badge: "🟡 Zone C: Warning",
          badgeClass: "bg-amber-950/60 text-amber-300 border-amber-500/40 animate-pulse",
          range: "4.5 - 7.1 mm/s"
        };
      } else {
        isoZone = {
          badge: "🔴 Zone D: Critical",
          badgeClass: "bg-red-950/60 text-red-300 border-red-500/40 animate-pulse",
          range: "> 7.1 mm/s"
        };
      }
    }
  }

  if (isoZone && (isoZone.badge.includes("Zone C") || isoZone.badge.includes("Zone D"))) {
    if (isoZone.badge.includes("Zone D")) {
      cardStyle = "bg-red-950/20 border-red-500/50 text-red-100";
      iconBg = "bg-red-500/20 text-red-400 border-red-500/40 animate-pulse";
    } else {
      cardStyle = "bg-amber-950/20 border-amber-500/40 text-amber-100";
      iconBg = "bg-amber-500/20 text-amber-400 border-amber-500/40 animate-pulse";
    }
  } else if (isAbnormal) {
    cardStyle = "bg-amber-950/20 border-amber-500/40 text-amber-100";
    iconBg = "bg-amber-500/20 text-amber-400 border-amber-500/40 animate-pulse";
    badgeStyle = "bg-amber-950/60 text-amber-400 border-amber-500/40";
  }

  return (
    <div className={`rounded-2xl border p-5 backdrop-blur-md shadow-xl transition-all duration-300 ${cardStyle}`}>
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-mono text-slate-400 uppercase tracking-wider font-semibold">
          {title}
        </span>
        <div className={`p-2 rounded-xl border ${iconBg}`}>
          <Icon className="w-5 h-5" />
        </div>
      </div>

      <div className="flex items-baseline space-x-2 my-1 font-mono">
        <span className="text-3xl font-extrabold tracking-tight text-white">
          {value !== undefined && value !== null ? value : "N/A"}
        </span>
        <span className="text-xs text-slate-400 font-semibold">{unit}</span>
      </div>

      {subtext && (
        <div className="text-[11px] font-mono text-amber-300 font-medium -mt-0.5 mb-1 flex items-center gap-1">
          {subtext}
        </div>
      )}

      <div className="flex items-center justify-between mt-4 text-[11px] font-mono pt-3 border-t border-slate-800/80">
        {isoZone ? (
          <span className={`px-2 py-0.5 rounded-md border font-semibold flex items-center gap-1.5 ${isoZone.badgeClass}`}>
            <span>{isoZone.badge}</span>
            <span className="opacity-75 font-normal text-[10px]">({isoZone.range})</span>
          </span>
        ) : (
          <span className={`px-2 py-0.5 rounded-md border font-medium ${badgeStyle}`}>
            {isAbnormal ? "⚠️ Elevated" : "🟢 Normal"} ({normalRange})
          </span>
        )}

        <div className="flex items-center space-x-1 text-slate-400">
          {trend === "up" && <ArrowUpRight className="w-3.5 h-3.5 text-amber-400" />}
          {trend === "down" && <ArrowDownRight className="w-3.5 h-3.5 text-emerald-400" />}
          {trend === "stable" && <Minus className="w-3.5 h-3.5 text-slate-500" />}
          <span className="capitalize">{trend}</span>
        </div>
      </div>
    </div>
  );
};
