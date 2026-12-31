import React from "react";
import { TabType } from "../types";
import {
  LayoutDashboard,
  Activity,
  LineChart,
  GitMerge,
  History,
  Server,
  Play,
  AlertTriangle,
  Flame,
  Power,
  Download,
  Wifi,
  Sliders,
  Cpu
} from "lucide-react";
import { playSound } from "../services/sound";

interface SidebarProps {
  activeTab: TabType;
  setActiveTab: (tab: TabType) => void;
  onTriggerScenario: (scenario: "NORMAL" | "WARNING" | "FAULT" | "STOPPED") => void;
  onExportCsv: () => void;
  isDemoMode: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  onTriggerScenario,
  onExportCsv,
  isDemoMode
}) => {
  const navItems: { id: TabType; label: string; icon: React.ElementType; badge?: string }[] = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "charts", label: "Sensor Data Charts", icon: LineChart },
    { id: "esp32", label: "Hardware Pinout & Wiring", icon: Cpu },
    { id: "simulator", label: "Sensor Sandbox", icon: Sliders },
    { id: "pipeline", label: "AI Pipeline & Model", icon: GitMerge },
    { id: "history", label: "Readings History", icon: History },
    { id: "status", label: "System Connectivity", icon: Server }
  ];

  const handleSelectTab = (tab: TabType) => {
    playSound("click");
    setActiveTab(tab);
  };

  const handleScenario = (scenario: "NORMAL" | "WARNING" | "FAULT" | "STOPPED") => {
    playSound("click");
    onTriggerScenario(scenario);
  };

  return (
    <aside className="w-full lg:w-64 bg-slate-900 border-r border-slate-800/80 p-4 flex flex-col justify-between shrink-0">
      <div className="space-y-5">
        {/* Navigation Tabs */}
        <div>
          <h3 className="px-3 text-[10px] font-mono uppercase tracking-wider text-slate-500 mb-2">
            Navigation
          </h3>
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleSelectTab(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium font-mono transition-all ${
                    isActive
                      ? "bg-cyan-500/10 text-cyan-400 border border-cyan-500/30 shadow-inner"
                      : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
                  }`}
                >
                  <div className="flex items-center space-x-3 truncate">
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? "text-cyan-400" : "text-slate-500"}`} />
                    <span className="truncate">{item.label}</span>
                  </div>
                  {item.badge && (
                    <span className="text-[9px] font-mono px-1.5 py-0.2 rounded font-bold bg-cyan-950 text-cyan-300 border border-cyan-800">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Demo Simulation Trigger Panel */}
        <div className="p-3 bg-slate-950/80 rounded-2xl border border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono font-semibold text-slate-300">
              Simulation Trigger
            </span>
            <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${isDemoMode ? "bg-amber-950/40 text-amber-400 border-amber-500/30" : "bg-slate-800 text-slate-500 border-slate-700"}`}>
              {isDemoMode ? "ACTIVE" : "STANDBY"}
            </span>
          </div>
          <p className="text-[10px] text-slate-400 font-sans leading-relaxed">
            Inject test sensor signals to verify ML model classification and alerts.
          </p>

          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <button
              onClick={() => handleScenario("NORMAL")}
              className="flex items-center justify-center space-x-1.5 px-2 py-1.5 rounded-lg bg-emerald-950/40 border border-emerald-500/30 text-emerald-300 hover:bg-emerald-900/50 text-[10px] font-mono font-medium transition"
              title="Inject Healthy Motor Data (Vib ~2.1mm/s, Temp ~32°C)"
            >
              <Play className="w-3 h-3 text-emerald-400" />
              <span>Normal</span>
            </button>

            <button
              onClick={() => handleScenario("WARNING")}
              className="flex items-center justify-center space-x-1.5 px-2 py-1.5 rounded-lg bg-amber-950/40 border border-amber-500/30 text-amber-300 hover:bg-amber-900/50 text-[10px] font-mono font-medium transition"
              title="Inject Early Warning Data (Vib ~4.8mm/s, Temp ~48°C)"
            >
              <AlertTriangle className="w-3 h-3 text-amber-400" />
              <span>Warning</span>
            </button>

            <button
              onClick={() => handleScenario("FAULT")}
              className="flex items-center justify-center space-x-1.5 px-2 py-1.5 rounded-lg bg-red-950/40 border border-red-500/30 text-red-300 hover:bg-red-900/50 text-[10px] font-mono font-medium transition"
              title="Inject Fault Data (Vib ~8.6mm/s, Temp ~68°C)"
            >
              <Flame className="w-3 h-3 text-red-400" />
              <span>Fault</span>
            </button>

            <button
              onClick={() => handleScenario("STOPPED")}
              className="flex items-center justify-center space-x-1.5 px-2 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-300 hover:bg-slate-700 text-[10px] font-mono font-medium transition"
              title="Simulate Motor Stop (Vib 0 mm/s)"
            >
              <Power className="w-3 h-3 text-slate-400" />
              <span>Stop</span>
            </button>
          </div>
        </div>
      </div>

      {/* CSV Export & System Footer Info */}
      <div className="pt-4 border-t border-slate-800 space-y-3">
        <button
          onClick={onExportCsv}
          className="w-full flex items-center justify-center space-x-2 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 text-xs font-mono font-medium transition-colors shadow-sm"
        >
          <Download className="w-3.5 h-3.5 text-cyan-400" />
          <span>Export SQLite CSV</span>
        </button>

        <div className="text-[10px] text-slate-500 font-mono space-y-0.5 text-center">
          <p>ESP32 + Flask + SQLite + ML</p>
          <p className="text-slate-600">College Final Year Project</p>
        </div>
      </div>
    </aside>
  );
};

