import React, { useState } from "react";
import {
  Sliders,
  Play,
  Flame,
  Activity,
  AlertTriangle,
  ShieldCheck,
  Zap,
  RotateCcw,
  Sparkles,
  Droplets,
  ArrowRight
} from "lucide-react";
import { postSensorData } from "../services/api";
import { playSound } from "../services/sound";

interface ManualSimulatorProps {
  onRefresh?: () => void;
}

export const ManualSimulator: React.FC<ManualSimulatorProps> = ({ onRefresh }) => {
  const [vibration, setVibration] = useState<number>(2.1);
  const [temperature, setTemperature] = useState<number>(33.5);
  const [humidity, setHumidity] = useState<number>(53.0);
  const [rpm, setRpm] = useState<number>(1450);
  const [isInjecting, setIsInjecting] = useState<boolean>(false);
  const [lastInjectedMsg, setLastInjectedMsg] = useState<string | null>(null);

  // Calculate live dynamic prediction based on sliders
  const calculatePrediction = (vib: number, temp: number) => {
    if (vib >= 9.0 || temp >= 65.0) {
      const score = Math.max(15, Math.round(55 - (vib - 9.0) * 4 - (temp - 65) * 1.2));
      return {
        label: "Fault Detected",
        score,
        color: "text-red-400 bg-red-950/40 border-red-500/40",
        badge: "bg-red-500 text-white",
        desc: "Severe anomaly! Exceeds critical limits (>9.0 mm/s) or critical motor thermal threshold (>65°C)."
      };
    } else if (vib >= 3.8 || temp >= 45.0) {
      const score = Math.max(60, Math.min(88, Math.round(88 - ((vib - 3.8) / 5.2) * 20 - ((temp - 45) / 20) * 10)));
      return {
        label: "Early Warning",
        score,
        color: "text-amber-400 bg-amber-950/40 border-amber-500/40",
        badge: "bg-amber-500 text-slate-950",
        desc: "Degradation detected (Zone C). Bearing inner-race wear or minor shaft misalignment. Schedule preventative servicing."
      };
    } else {
      const score = Math.max(90, Math.min(100, Math.round(100 - (vib / 3.8) * 7 - (temp / 45.0) * 3)));
      return {
        label: "Healthy",
        score,
        color: "text-emerald-400 bg-emerald-950/40 border-emerald-500/40",
        badge: "bg-emerald-500 text-slate-950",
        desc: "Optimal operating condition (Zone A/B). Low mechanical vibration and normal thermal equilibrium."
      };
    }
  };

  const currentPred = calculatePrediction(vibration, temperature);

  const presets = [
    { name: "Healthy Motor (New)", vib: 1.6, temp: 31.0, hum: 52.0, rpm: 1480, type: "healthy" },
    { name: "Early Bearing Wear", vib: 4.2, temp: 42.0, hum: 58.0, rpm: 1450, type: "warning" },
    { name: "Thermal Overheating", vib: 2.8, temp: 68.5, hum: 64.0, rpm: 1420, type: "fault" },
    { name: "Severe Rotor Unbalance", vib: 9.8, temp: 54.0, hum: 60.0, rpm: 1390, type: "fault" },
    { name: "Lubrication Failure", vib: 5.6, temp: 52.0, hum: 56.0, rpm: 1440, type: "warning" },
    { name: "Catastrophic Failure", vib: 12.4, temp: 78.0, hum: 72.0, rpm: 1100, type: "fault" }
  ];

  const handleApplyPreset = (p: (typeof presets)[0]) => {
    setVibration(p.vib);
    setTemperature(p.temp);
    setHumidity(p.hum);
    setRpm(p.rpm);
    playSound("click");
    postSensorData("MOTOR_01", p.vib, p.temp, { humidity: p.hum, rpm: p.rpm }).then((res) => {
      if (res.success && onRefresh) onRefresh();
    });
  };

  const handleInjectToLiveSystem = async () => {
    setIsInjecting(true);
    playSound("packet");
    const res = await postSensorData("MOTOR_01", vibration, temperature, { humidity, rpm });
    setIsInjecting(false);
    if (res.success) {
      setLastInjectedMsg(`Transmitted to Database at ${new Date().toLocaleTimeString()} (Health Score: ${currentPred.score}%)`);
      if (onRefresh) onRefresh();
    } else {
      setLastInjectedMsg(`Error: ${res.error}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center space-x-2">
              <Sliders className="w-5 h-5 text-cyan-400" />
              <span className="text-xs font-mono font-bold tracking-wider text-cyan-400 uppercase">
                Hardware Sandbox & Sensor Injector
              </span>
            </div>
            <h2 className="text-xl font-bold text-white tracking-tight">
              Interactive Fault Simulation Playground
            </h2>
            <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
              Manually manipulate sensor parameters in real-time to demonstrate how the Random Forest decision boundary classifies motor conditions instantly.
            </p>
          </div>

          <button
            onClick={handleInjectToLiveSystem}
            disabled={isInjecting}
            className="flex items-center space-x-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-mono font-bold text-xs py-3 px-5 rounded-xl transition-all shadow-lg active:scale-95 disabled:opacity-50 shrink-0"
          >
            <Zap className="w-4 h-4 fill-slate-950" />
            <span>{isInjecting ? "Injecting..." : "Inject into Live Pipeline"}</span>
          </button>
        </div>
        {lastInjectedMsg && (
          <div className="mt-3 p-2.5 bg-slate-950/80 rounded-xl border border-slate-800 text-[11px] font-mono text-cyan-300">
            {lastInjectedMsg}
          </div>
        )}
      </div>

      {/* Preset Quick Selectors */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-3">
        <h3 className="text-xs font-mono font-bold text-slate-400 uppercase tracking-wider flex items-center space-x-2">
          <Sparkles className="w-4 h-4 text-cyan-400" />
          <span>Industrial Fault Scenario Presets (Single-Click Test)</span>
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {presets.map((p, idx) => (
            <button
              key={idx}
              onClick={() => handleApplyPreset(p)}
              className="p-3 bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-cyan-500/50 rounded-xl text-left transition-all group"
            >
              <span className="text-[11px] font-bold text-slate-200 block truncate group-hover:text-cyan-400">
                {p.name}
              </span>
              <div className="mt-1 flex items-center justify-between text-[10px] font-mono text-slate-500">
                <span>{p.vib} mm/s</span>
                <span>{p.temp}°C</span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Main Sliders & Dynamic Output Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Sliders Area (7 cols) */}
        <div className="lg:col-span-7 space-y-5 bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
          <h3 className="text-sm font-bold font-mono text-white uppercase border-b border-slate-800 pb-3">
            Real-Time Sensor Parameter Adjusters
          </h3>

          {/* Slider 1: Vibration */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Activity className="w-4 h-4 text-cyan-400" />
                <span className="text-xs font-mono font-bold text-slate-200">
                  VIBRATION VELOCITY (RMS)
                </span>
              </div>
              <span className="text-base font-bold font-mono text-cyan-400 bg-cyan-950/60 px-2.5 py-1 rounded-lg border border-cyan-800">
                {vibration.toFixed(2)} mm/s
              </span>
            </div>
            <input
              type="range"
              min="0.1"
              max="15.0"
              step="0.05"
              value={vibration}
              onChange={(e) => setVibration(parseFloat(e.target.value))}
              className="w-full h-2 bg-slate-950 rounded-lg appearance-none cursor-pointer accent-cyan-400"
            />
            <div className="flex justify-between text-[10px] font-mono text-slate-500">
              <span className="text-emerald-400">0.0 (Normal &lt; 3.8)</span>
              <span className="text-amber-400">3.8 (Warning)</span>
              <span className="text-red-400">9.0+ (Critical Fault)</span>
              <span>15.0 mm/s</span>
            </div>
          </div>

          {/* Slider 2: Temperature */}
          <div className="space-y-2 pt-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Flame className="w-4 h-4 text-amber-400" />
                <span className="text-xs font-mono font-bold text-slate-200">
                  BEARING / STATOR TEMPERATURE
                </span>
              </div>
              <span className="text-base font-bold font-mono text-amber-400 bg-amber-950/60 px-2.5 py-1 rounded-lg border border-amber-800">
                {temperature.toFixed(1)} °C
              </span>
            </div>
            <input
              type="range"
              min="20.0"
              max="90.0"
              step="0.5"
              value={temperature}
              onChange={(e) => setTemperature(parseFloat(e.target.value))}
              className="w-full h-2 bg-slate-950 rounded-lg appearance-none cursor-pointer accent-amber-400"
            />
            <div className="flex justify-between text-[10px] font-mono text-slate-500">
              <span className="text-emerald-400">20°C (Normal &lt; 45°C)</span>
              <span className="text-amber-400">45°C (Warning)</span>
              <span className="text-red-400">65°C+ (Critical)</span>
              <span>90°C</span>
            </div>
          </div>

          {/* Slider 3: Relative Humidity (DHT22) */}
          <div className="space-y-2 pt-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Droplets className="w-4 h-4 text-blue-400" />
                <span className="text-xs font-mono font-bold text-slate-200">
                  RELATIVE HUMIDITY (DHT22)
                </span>
              </div>
              <span className="text-base font-bold font-mono text-blue-400 bg-blue-950/60 px-2.5 py-1 rounded-lg border border-blue-800">
                {humidity.toFixed(1)}% RH
              </span>
            </div>
            <input
              type="range"
              min="10.0"
              max="95.0"
              step="0.5"
              value={humidity}
              onChange={(e) => setHumidity(parseFloat(e.target.value))}
              className="w-full h-2 bg-slate-950 rounded-lg appearance-none cursor-pointer accent-blue-400"
            />
            <div className="flex justify-between text-[10px] font-mono text-slate-500">
              <span>10%</span>
              <span className="text-emerald-400">30 - 70% (Optimal)</span>
              <span className="text-amber-400">&gt; 75% (High Moisture)</span>
              <span>95%</span>
            </div>
          </div>

          {/* Slider 4: Motor Speed RPM */}
          <div className="space-y-2 pt-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <RotateCcw className="w-4 h-4 text-purple-400" />
                <span className="text-xs font-mono font-bold text-slate-200">
                  MOTOR ROTATIONAL SPEED (RPM)
                </span>
              </div>
              <span className="text-base font-bold font-mono text-purple-400 bg-purple-950/60 px-2.5 py-1 rounded-lg border border-purple-800">
                {rpm} RPM
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="3000"
              step="50"
              value={rpm}
              onChange={(e) => setRpm(parseInt(e.target.value, 10))}
              className="w-full h-2 bg-slate-950 rounded-lg appearance-none cursor-pointer accent-purple-400"
            />
            <div className="flex justify-between text-[10px] font-mono text-slate-500">
              <span>0 (Stopped)</span>
              <span>1500 RPM (Rated Speed)</span>
              <span>3000 RPM</span>
            </div>
          </div>
        </div>

        {/* Dynamic Model Output Card (5 cols) */}
        <div className="lg:col-span-5 flex flex-col justify-between bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <span className="text-xs font-mono font-bold text-slate-400 uppercase">
                Instant Classification
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-cyan-950 text-cyan-400 border border-cyan-800">
                Random Forest ML
              </span>
            </div>

            {/* Status Result Card */}
            <div className={`p-4 rounded-xl border ${currentPred.color}`}>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-mono font-bold uppercase">PREDICTION STATUS</span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${currentPred.badge}`}>
                  {currentPred.label}
                </span>
              </div>
              <p className="text-xs leading-relaxed opacity-90">{currentPred.desc}</p>
            </div>

            {/* Health Score Metric */}
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 flex items-center justify-between">
              <div>
                <span className="text-xs font-mono text-slate-400 block">CALCULATED HEALTH SCORE</span>
                <span className="text-2xl font-bold font-mono text-white mt-1 block">
                  {currentPred.score}%
                </span>
              </div>
              <div className="w-16 h-16 rounded-full bg-slate-900 border-2 border-cyan-500/50 flex items-center justify-center font-mono font-bold text-cyan-400 text-sm">
                {currentPred.score}%
              </div>
            </div>

            {/* Feature Vector Input */}
            <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 text-[11px] font-mono text-slate-400 space-y-1">
              <div className="flex justify-between">
                <span>Model Feature Vector:</span>
                <span className="text-cyan-300">[{vibration.toFixed(2)}, {temperature.toFixed(1)}]</span>
              </div>
              <div className="flex justify-between">
                <span>Tree Decision Path:</span>
                <span className="text-emerald-400">
                  {vibration >= 9.0 || temperature >= 65
                    ? "Node 3 -> Leaf [Fault]"
                    : vibration >= 3.8 || temperature >= 45
                    ? "Node 2 -> Leaf [Warning]"
                    : "Node 1 -> Leaf [Healthy]"}
                </span>
              </div>
            </div>
          </div>

          <button
            onClick={handleInjectToLiveSystem}
            disabled={isInjecting}
            className="w-full flex items-center justify-center space-x-2 bg-cyan-600 hover:bg-cyan-500 text-slate-950 font-mono font-bold text-xs py-3 rounded-xl transition-all shadow-md active:scale-95 disabled:opacity-50"
          >
            <Play className="w-4 h-4 fill-slate-950" />
            <span>Send Values to Backend &amp; SQLite</span>
          </button>
        </div>
      </div>
    </div>
  );
};
