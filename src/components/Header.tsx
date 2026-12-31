import React, { useState, useEffect } from "react";
import { SystemStatus } from "../types";
import { Activity, Wifi, Database, Cpu, Server, Clock, ShieldCheck, AlertOctagon, Volume2, VolumeX, Radio } from "lucide-react";
import { setMuted, getMuted, playSound } from "../services/sound";

interface HeaderProps {
  systemStatus: SystemStatus | null;
  onRefresh: () => void;
  onToggleDemoMode: (demo: boolean) => void;
  onOpenEsp32Tab?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  systemStatus,
  onRefresh,
  onToggleDemoMode,
  onOpenEsp32Tab
}) => {
  const [timeStr, setTimeStr] = useState<string>("");
  const [dateStr, setDateStr] = useState<string>("");
  const [isAudioMuted, setIsAudioMuted] = useState<boolean>(false);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTimeStr(now.toLocaleTimeString());
      setDateStr(now.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }));
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const toggleAudio = () => {
    const nextState = !isAudioMuted;
    setIsAudioMuted(nextState);
    setMuted(nextState);
    if (!nextState) {
      playSound("click");
    }
  };

  const isApiOnline = !systemStatus || systemStatus.api === "Online" || systemStatus.api?.toLowerCase().includes("online");
  const isDbConnected = !systemStatus || systemStatus.database === "Connected" || systemStatus.database?.toLowerCase().includes("connected");
  const isOverallOnline = isApiOnline && isDbConnected;
  const isDemo = systemStatus?.mode === "DEMO MODE";

  return (
    <header className="bg-slate-900 border-b border-slate-800/80 sticky top-0 z-40 backdrop-blur-md bg-slate-900/90 px-4 py-3 sm:px-6">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        {/* Left: Branding & Titles */}
        <div className="flex items-center space-x-3.5">
          <div className="relative p-2.5 rounded-xl bg-gradient-to-br from-cyan-500/20 to-blue-600/20 border border-cyan-500/30 text-cyan-400 shrink-0">
            <Activity className="w-6 h-6 animate-pulse" />
          </div>

          <div>
            <div className="flex items-center space-x-2.5">
              <h1 className="text-lg font-bold tracking-tight text-white font-mono">
                AI MOTOR HEALTH MONITOR
              </h1>
              <span className="px-2 py-0.5 text-[10px] font-mono font-semibold bg-slate-800 text-cyan-400 border border-cyan-500/30 rounded-full tracking-wider">
                MOTOR_01
              </span>
            </div>
            <p className="text-xs text-slate-400 font-sans mt-0.5">
              ESP32-Based Real-Time Monitoring &amp; Early Fault Prediction
            </p>
          </div>
        </div>

        {/* Center: System Online/Offline Banner & Connectivity Badges */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Master System Banner */}
          <div
            className={`flex items-center space-x-2 px-3 py-1.5 rounded-lg border text-xs font-mono font-semibold shadow-sm transition-all duration-300 ${
              isOverallOnline
                ? "bg-emerald-950/40 border-emerald-500/40 text-emerald-300 shadow-emerald-950/50"
                : "bg-red-950/40 border-red-500/40 text-red-300 shadow-red-950/50 animate-pulse"
            }`}
          >
            {isOverallOnline ? (
              <>
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                </span>
                <span>SYSTEM ONLINE</span>
              </>
            ) : (
              <>
                <AlertOctagon className="w-3.5 h-3.5 text-red-400" />
                <span>SYSTEM OFFLINE</span>
              </>
            )}
          </div>

          {/* Mode Badge (LIVE vs DEMO) */}
          <button
            onClick={() => onToggleDemoMode(!isDemo)}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg border text-xs font-mono font-medium transition-all ${
              isDemo
                ? "bg-amber-950/30 border-amber-500/40 text-amber-300 hover:bg-amber-900/40"
                : "bg-emerald-950/30 border-emerald-500/40 text-emerald-300 hover:bg-emerald-900/40"
            }`}
            title="Click to toggle between Real ESP32 Live Mode and Simulated Demo Mode"
          >
            <span className="w-2 h-2 rounded-full bg-current"></span>
            <span>{isDemo ? "DEMO MODE" : "LIVE ESP32"}</span>
          </button>

          {/* ESP32 Wiring Quick Link */}
          {onOpenEsp32Tab && (
            <button
              onClick={onOpenEsp32Tab}
              className="flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-950/40 border border-cyan-800/60 text-[11px] font-mono text-cyan-300 hover:bg-cyan-900/50 transition-all"
              title="Open ESP32 Hardware Pinout & Wiring Guide"
            >
              <Radio className="w-3 h-3 text-cyan-400 animate-pulse" />
              <span>Pinout &amp; Wiring</span>
            </button>
          )}

          {/* Detailed Status Pills */}
          <div className="hidden xl:flex items-center space-x-2 bg-slate-950/60 p-1 rounded-lg border border-slate-800 text-[11px] font-mono text-slate-400">
            <span className="flex items-center space-x-1 px-1.5" title="ESP32 Status">
              <Cpu className="w-3 h-3 text-slate-500" />
              <span className={systemStatus?.esp32 && systemStatus.esp32.includes("Connected") ? "text-emerald-400 font-semibold" : "text-amber-400/80"}>
                ESP32: {systemStatus?.esp32 || "Standby"}
              </span>
            </span>

            <span className="text-slate-700">|</span>

            <span className="flex items-center space-x-1 px-1.5" title="API Status">
              <Server className="w-3 h-3 text-slate-500" />
              <span className={isApiOnline ? "text-emerald-400" : "text-red-400"}>
                API: {systemStatus?.api || "Offline"}
              </span>
            </span>

            <span className="text-slate-700">|</span>

            <span className="flex items-center space-x-1 px-1.5" title="SQLite Database">
              <Database className="w-3 h-3 text-slate-500" />
              <span className={isDbConnected ? "text-emerald-400" : "text-red-400"}>
                DB: {systemStatus?.database || "Error"}
              </span>
            </span>
          </div>
        </div>

        {/* Right: Clock, Sound Toggle & Refresh */}
        <div className="flex items-center space-x-2.5 text-xs font-mono text-slate-400 self-end md:self-auto">
          {/* Audio Beep / Alarm Toggle */}
          <button
            onClick={toggleAudio}
            className={`p-1.5 rounded-lg border transition-colors ${
              isAudioMuted
                ? "bg-slate-950 border-slate-800 text-slate-600 hover:text-slate-400"
                : "bg-slate-800 border-cyan-800 text-cyan-400 hover:bg-slate-700"
            }`}
            title={isAudioMuted ? "Audio Alerts Muted (Click to Unmute)" : "Audio Alerts Active (Click to Mute)"}
          >
            {isAudioMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <div className="flex items-center space-x-1.5 bg-slate-950/80 px-3 py-1.5 rounded-lg border border-slate-800/80">
            <Clock className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span>{dateStr}</span>
            <span className="text-white font-semibold">{timeStr}</span>
          </div>

          <button
            onClick={onRefresh}
            className="p-1.5 rounded-lg bg-slate-800 border border-slate-700 hover:bg-slate-700 text-slate-300 transition-colors"
            title="Manual Data Refresh"
          >
            <ShieldCheck className="w-4 h-4 text-cyan-400" />
          </button>
        </div>
      </div>
    </header>
  );
};

