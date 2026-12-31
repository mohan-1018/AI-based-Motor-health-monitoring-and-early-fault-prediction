import React, { useState, useEffect } from "react";
import { Cpu, Database, Activity, CheckCircle2, Server, ArrowRight } from "lucide-react";

interface StartupScreenProps {
  onComplete: () => void;
}

export const StartupScreen: React.FC<StartupScreenProps> = ({ onComplete }) => {
  const [step, setStep] = useState(0);

  const steps = [
    { label: "Initializing ESP32 Wi-Fi Protocol...", icon: Cpu },
    { label: "Connecting to Flask REST API (http://127.0.0.1:5000)...", icon: Server },
    { label: "Verifying SQLite Database Connection (motor.db)...", icon: Database },
    { label: "Loading Random Forest ML Fault Classifier...", icon: Activity }
  ];

  useEffect(() => {
    const timer = setInterval(() => {
      setStep((prev) => {
        if (prev >= steps.length - 1) {
          clearInterval(timer);
          setTimeout(onComplete, 600);
          return steps.length;
        }
        return prev + 1;
      });
    }, 500);

    return () => clearInterval(timer);
  }, []);

  return (
    <div className="fixed inset-0 bg-slate-950 text-slate-100 flex flex-col items-center justify-center z-50 p-6 selection:bg-cyan-500 selection:text-slate-900">
      {/* Background Subtle Mesh */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-slate-900 via-slate-950 to-black opacity-80 pointer-events-none" />

      <div className="relative max-w-md w-full bg-slate-900/90 border border-slate-800/80 rounded-2xl p-8 shadow-2xl backdrop-blur-xl text-center">
        {/* Animated Brand Logo Icon */}
        <div className="relative inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-gradient-to-br from-cyan-500/20 to-blue-600/20 border border-cyan-500/30 mb-6 shadow-inner">
          <Activity className="w-10 h-10 text-cyan-400 animate-pulse" />
          <div className="absolute inset-0 rounded-2xl border border-cyan-500/20 animate-ping opacity-25" />
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-white mb-2 font-mono">
          AI MOTOR HEALTH MONITOR
        </h1>
        <p className="text-xs text-slate-400 mb-8 tracking-wide">
          ESP32-Based Real-Time Monitoring & Early Fault Prediction
        </p>

        {/* Progress Bar */}
        <div className="w-full bg-slate-800/80 h-2 rounded-full overflow-hidden mb-8 border border-slate-700/50">
          <div
            className="bg-gradient-to-r from-cyan-500 via-blue-500 to-emerald-400 h-full transition-all duration-300 ease-out"
            style={{ width: `${Math.min(100, ((step + 1) / steps.length) * 100)}%` }}
          />
        </div>

        {/* Check Sequence List */}
        <div className="space-y-3 text-left mb-8">
          {steps.map((item, idx) => {
            const StepIcon = item.icon;
            const isDone = idx < step;
            const isCurrent = idx === step;

            return (
              <div
                key={idx}
                className={`flex items-center space-x-3 text-xs p-2.5 rounded-lg border transition-all duration-300 ${
                  isDone
                    ? "bg-emerald-950/20 border-emerald-800/40 text-emerald-300"
                    : isCurrent
                    ? "bg-cyan-950/30 border-cyan-500/40 text-cyan-200 animate-pulse"
                    : "bg-slate-900/40 border-slate-800/50 text-slate-500"
                }`}
              >
                {isDone ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <StepIcon className={`w-4 h-4 shrink-0 ${isCurrent ? "text-cyan-400" : "text-slate-600"}`} />
                )}
                <span className="font-mono text-[11px] truncate">{item.label}</span>
              </div>
            );
          })}
        </div>

        <div className="text-xs text-slate-400 flex items-center justify-center gap-2 font-mono">
          <span>Booting Dashboard Interface</span>
          <ArrowRight className="w-3.5 h-3.5 animate-bounce" />
        </div>
      </div>
    </div>
  );
};
