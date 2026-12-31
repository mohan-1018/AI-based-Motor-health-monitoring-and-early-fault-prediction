import React, { useState, useEffect, useRef } from "react";
import {
  Usb,
  Cable,
  Play,
  Square,
  RotateCcw,
  Terminal,
  X,
  Trash2,
  Send,
  Zap,
  CheckCircle2,
  AlertTriangle,
  Activity,
  Thermometer,
  Droplets,
  Radio
} from "lucide-react";
import { webSerial, SerialTelemetryData } from "../services/webSerial";
import { playSound } from "../services/sound";
import { postSensorData, sendMotorCommand } from "../services/api";

interface DirectHardwareConsoleModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRefresh?: () => void;
}

export const DirectHardwareConsoleModal: React.FC<DirectHardwareConsoleModalProps> = ({
  isOpen,
  onClose,
  onRefresh
}) => {
  const [serialStatus, setSerialStatus] = useState(webSerial.getStatus());
  const [logs, setLogs] = useState<string[]>([]);
  const [customCmd, setCustomCmd] = useState("");
  const [autoScroll, setAutoScroll] = useState(true);
  const [telemetry, setTelemetry] = useState<SerialTelemetryData | null>(null);
  const [motorState, setMotorState] = useState<string>("STOPPED");
  const [feedback, setFeedback] = useState<string | null>(null);
  const terminalEndRef = useRef<HTMLDivElement>(null);

  const isSupported = webSerial.isSupported();

  useEffect(() => {
    const unsubStatus = webSerial.onStatus((status, msg) => {
      setSerialStatus(status);
      if (msg) setFeedback(msg);
    });

    const unsubTelemetry = webSerial.onTelemetry(async (data) => {
      setTelemetry((prev) => ({ ...prev, ...data }));
      if (data.status) setMotorState(data.status);

      // Auto-save to central database
      try {
        await postSensorData("MOTOR_01", data.vibration ?? 1.5, data.temperature ?? 30, {
          humidity: data.humidity,
          ax: data.ax,
          ay: data.ay,
          az: data.az,
          gx: data.gx,
          gy: data.gy,
          gz: data.gz,
          motor_status: data.status
        });
        if (onRefresh) onRefresh();
      } catch (err) {
        // Silently handled
      }
    });

    const unsubLogs = webSerial.onLog((line) => {
      setLogs((prev) => [...prev.slice(-99), line]);
    });

    return () => {
      unsubStatus();
      unsubTelemetry();
      unsubLogs();
    };
  }, [onRefresh]);

  useEffect(() => {
    if (autoScroll && terminalEndRef.current) {
      terminalEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [logs, autoScroll]);

  if (!isOpen) return null;

  const handleToggleConnection = async () => {
    playSound("click");
    if (serialStatus === "connected") {
      await webSerial.disconnect();
      setFeedback("🔌 USB Serial disconnected.");
    } else {
      const ok = await webSerial.connect(115200);
      if (ok) {
        playSound("healthy");
        setFeedback("✅ Connected to ESP32 at 115200 baud! Hardware linked directly to this website.");
      }
    }
  };

  const handleSendAction = async (cmd: "RUN" | "STOP" | "RESET" | "MAX") => {
    playSound("click");
    if (serialStatus === "connected") {
      await webSerial.sendCommand(cmd);
      setFeedback(`⚡ Dispatched [${cmd}] directly over USB to L298N Motor Driver!`);
      if (cmd === "RUN" || cmd === "MAX") setMotorState("RUNNING");
      if (cmd === "STOP") setMotorState("STOPPED");
    } else {
      // Fallback to cloud queue
      await sendMotorCommand(cmd as any);
      setFeedback(`📡 Dispatched [${cmd}] to backend queue.`);
      if (cmd === "RUN" || cmd === "MAX") setMotorState("RUNNING");
      if (cmd === "STOP") setMotorState("STOPPED");
    }
    if (onRefresh) onRefresh();
  };

  const handleSendCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customCmd.trim()) return;
    playSound("click");
    await webSerial.sendCommand(customCmd.trim());
    setCustomCmd("");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 backdrop-blur-md animate-fade-in">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl w-full max-w-4xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-slate-950/60">
          <div className="flex items-center space-x-3">
            <div className={`p-2 rounded-xl border ${
              serialStatus === "connected"
                ? "bg-emerald-950/80 border-emerald-600 text-emerald-400"
                : "bg-slate-800 border-slate-700 text-slate-400"
            }`}>
              <Usb className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-base font-bold text-white font-mono uppercase tracking-wide">
                  Direct Hardware Console (USB Web Serial)
                </h3>
                <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                  serialStatus === "connected"
                    ? "bg-emerald-950 text-emerald-300 border-emerald-600 animate-pulse"
                    : "bg-slate-800 text-slate-400 border-slate-700"
                }`}>
                  {serialStatus === "connected" ? "● CONNECTED (115200 BAUD)" : "DISCONNECTED"}
                </span>
              </div>
              <p className="text-xs text-slate-400 font-mono mt-0.5">
                100% native direct access to your physical ESP32 directly from this website.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Action Toolbar */}
        <div className="px-5 py-3 bg-slate-950/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {isSupported ? (
              <button
                onClick={handleToggleConnection}
                className={`px-3 py-1.5 rounded-xl font-mono text-xs font-bold flex items-center space-x-2 transition-all shadow-md active:scale-95 ${
                  serialStatus === "connected"
                    ? "bg-rose-950/80 hover:bg-rose-900 border border-rose-700 text-rose-300"
                    : "bg-emerald-600 hover:bg-emerald-500 text-slate-950 border border-emerald-400"
                }`}
              >
                <Cable className="w-4 h-4" />
                <span>{serialStatus === "connected" ? "Disconnect USB" : "Connect ESP32 (One-Click USB)"}</span>
              </button>
            ) : (
              <span className="text-xs font-mono text-amber-400 bg-amber-950/60 border border-amber-800 px-3 py-1.5 rounded-xl">
                ⚠️ Use Google Chrome or Microsoft Edge for Web Serial
              </span>
            )}

            {/* Direct Hardware Motor Controls */}
            <div className="flex items-center space-x-1.5 bg-slate-900 p-1 rounded-xl border border-slate-800">
              <button
                onClick={() => handleSendAction("RUN")}
                disabled={motorState === "RUNNING"}
                className="px-3 py-1 rounded-lg font-mono text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-slate-950 flex items-center space-x-1 transition-all disabled:opacity-40"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>START MOTOR</span>
              </button>

              <button
                onClick={() => handleSendAction("STOP")}
                disabled={motorState === "STOPPED"}
                className="px-3 py-1 rounded-lg font-mono text-xs font-bold bg-amber-600 hover:bg-amber-500 text-white flex items-center space-x-1 transition-all disabled:opacity-40"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>STOP MOTOR</span>
              </button>

              <button
                onClick={() => handleSendAction("MAX")}
                className="px-2.5 py-1 rounded-lg font-mono text-xs font-bold bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 flex items-center space-x-1 transition-all shadow-md"
                title="Run Motor at Maximum Speed (100% PWM with 12.0V Supply)"
              >
                <Zap className="w-3 h-3 fill-current" />
                <span>MAX SPEED</span>
              </button>

              <button
                onClick={() => handleSendAction("RESET")}
                className="px-2.5 py-1 rounded-lg font-mono text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center space-x-1 transition-all"
                title="Reset Safety Trip"
              >
                <RotateCcw className="w-3 h-3" />
                <span>RESET TRIP</span>
              </button>
            </div>
          </div>

          <div className="flex items-center space-x-3 text-xs font-mono text-slate-400">
            <label className="flex items-center space-x-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={autoScroll}
                onChange={(e) => setAutoScroll(e.target.checked)}
                className="rounded bg-slate-950 border-slate-700 text-cyan-400"
              />
              <span>Autoscroll</span>
            </label>

            <button
              onClick={() => setLogs([])}
              className="flex items-center space-x-1 text-slate-400 hover:text-rose-400 transition-colors"
              title="Clear terminal buffer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          </div>
        </div>

        {/* Live Hardware Telemetry Strip */}
        <div className="bg-slate-900 px-5 py-2.5 border-b border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
          <div className="flex items-center space-x-2 bg-slate-950/60 p-2 rounded-xl border border-slate-800">
            <Thermometer className="w-4 h-4 text-amber-400 shrink-0" />
            <div>
              <span className="text-[10px] text-slate-500 block">DHT22 Temp</span>
              <strong className="text-white text-xs">
                {telemetry?.temperature !== undefined ? `${telemetry.temperature.toFixed(1)} °C` : "--"}
              </strong>
            </div>
          </div>

          <div className="flex items-center space-x-2 bg-slate-950/60 p-2 rounded-xl border border-slate-800">
            <Droplets className="w-4 h-4 text-blue-400 shrink-0" />
            <div>
              <span className="text-[10px] text-slate-500 block">DHT22 Humidity</span>
              <strong className="text-white text-xs">
                {telemetry?.humidity !== undefined ? `${telemetry.humidity.toFixed(0)} %` : "--"}
              </strong>
            </div>
          </div>

          <div className="flex items-center space-x-2 bg-slate-950/60 p-2 rounded-xl border border-slate-800">
            <Activity className="w-4 h-4 text-cyan-400 shrink-0" />
            <div>
              <span className="text-[10px] text-slate-500 block">MPU6050 Vib RMS</span>
              <strong className="text-cyan-400 text-xs">
                {telemetry?.vibration !== undefined ? `${telemetry.vibration.toFixed(2)} mm/s` : "--"}
              </strong>
            </div>
          </div>

          <div className="flex items-center space-x-2 bg-slate-950/60 p-2 rounded-xl border border-slate-800">
            <Zap className="w-4 h-4 text-emerald-400 shrink-0" />
            <div>
              <span className="text-[10px] text-slate-500 block">L298N & Supply Voltage</span>
              <strong className={`text-xs ${motorState === "RUNNING" ? "text-emerald-400" : "text-amber-400"}`}>
                {motorState} • 12.0V DC
              </strong>
            </div>
          </div>
        </div>

        {/* Terminal Screen */}
        <div className="p-4 bg-slate-950 flex-1 overflow-y-auto font-mono text-xs min-h-[280px] max-h-[380px] space-y-1 scrollbar-thin scrollbar-thumb-slate-800">
          {logs.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-48 text-slate-500 text-center space-y-2">
              <Terminal className="w-8 h-8 opacity-40" />
              <p className="max-w-md text-xs leading-relaxed">
                Connect your ESP32 with your USB cable and click <strong>"Connect ESP32 (One-Click USB)"</strong> above.
                Live serial logs (115200 baud) will stream right here with <strong>zero external software required</strong>!
              </p>
            </div>
          ) : (
            logs.map((log, index) => (
              <div
                key={index}
                className={`break-all leading-relaxed ${
                  log.includes("[COMMAND SENT]")
                    ? "text-emerald-400 font-bold"
                    : log.includes("✅") || log.includes("TELEMETRY")
                    ? "text-cyan-300"
                    : log.includes("⚠️") || log.includes("🛑")
                    ? "text-amber-300"
                    : log.includes("🚨") || log.includes("❌")
                    ? "text-rose-400 font-semibold"
                    : "text-slate-300"
                }`}
              >
                <span className="text-slate-600 select-none mr-2 font-mono text-[10px]">
                  {String(index + 1).padStart(3, "0")}
                </span>
                {log}
              </div>
            ))
          )}
          <div ref={terminalEndRef} />
        </div>

        {/* Feedback Bar */}
        {feedback && (
          <div className="px-5 py-2 bg-slate-900 border-t border-slate-800 text-[11px] font-mono text-cyan-300 flex items-center justify-between">
            <span>{feedback}</span>
            <button onClick={() => setFeedback(null)} className="text-slate-500 hover:text-slate-300">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Command Input Form */}
        <form onSubmit={handleSendCustom} className="p-3 bg-slate-950 border-t border-slate-800 flex items-center gap-2">
          <span className="text-xs font-mono text-cyan-400 select-none pl-2">&gt;</span>
          <input
            type="text"
            value={customCmd}
            onChange={(e) => setCustomCmd(e.target.value)}
            disabled={serialStatus !== "connected"}
            placeholder={
              serialStatus === "connected"
                ? "Send command directly to ESP32 (e.g. RUN, STOP, RESET, STATUS)..."
                : "Connect USB above to send commands..."
            }
            className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={serialStatus !== "connected" || !customCmd.trim()}
            className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-slate-950 font-mono font-bold text-xs rounded-xl flex items-center space-x-1.5 transition-all shadow-md"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Send</span>
          </button>
        </form>
      </div>
    </div>
  );
};
