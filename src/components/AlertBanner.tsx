import React from "react";
import { CheckCircle2, AlertTriangle, AlertOctagon, X } from "lucide-react";

interface AlertBannerProps {
  prediction: string | null;
  onDismiss?: () => void;
}

export const AlertBanner: React.FC<AlertBannerProps> = ({ prediction, onDismiss }) => {
  if (!prediction) return null;

  if (prediction === "Healthy") {
    return (
      <div className="bg-emerald-950/30 border border-emerald-500/40 text-emerald-300 p-3.5 rounded-2xl flex items-center justify-between text-xs font-mono shadow-lg transition-all animate-fade-in">
        <div className="flex items-center space-x-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>🟢 Motor operating normally. Vibration and thermal signatures are optimal.</span>
        </div>
      </div>
    );
  }

  if (prediction === "Early Warning") {
    return (
      <div className="bg-amber-950/40 border border-amber-500/50 text-amber-200 p-4 rounded-2xl flex items-center justify-between text-xs font-mono shadow-xl transition-all animate-bounce-short">
        <div className="flex items-center space-x-3">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 animate-pulse" />
          <div>
            <span className="font-bold text-amber-300 block">🟡 EARLY WARNING ALERT</span>
            <span className="text-[11px] text-amber-200/80">
              Abnormal motor behavior detected. Elevated vibration or temperature level. Inspection recommended.
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (prediction === "Fault Detected") {
    return (
      <div className="bg-red-950/60 border border-red-500/60 text-red-100 p-4 rounded-2xl flex items-center justify-between text-xs font-mono shadow-2xl transition-all animate-pulse">
        <div className="flex items-center space-x-3">
          <AlertOctagon className="w-5 h-5 text-red-400 shrink-0 animate-bounce" />
          <div>
            <span className="font-bold text-red-300 block">🔴 CRITICAL FAULT DETECTED!</span>
            <span className="text-[11px] text-red-200/80">
              Severe motor fault detected. Immediate inspection and shutdown recommended to prevent hardware damage.
            </span>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
