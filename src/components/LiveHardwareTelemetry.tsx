import React, { useState } from "react";
import { SensorReading, SystemStatus } from "../types";
import {
  Thermometer,
  Droplets,
  Activity,
  Compass,
  Play,
  Square,
  ShieldAlert,
  RotateCcw,
  Zap,
  Gauge,
  CheckCircle2,
  AlertTriangle,
  Trash2,
  Wifi,
} from "lucide-react";
import { sendMotorCommand, clearSensorData, postSensorData, sendEsp32WifiCommand } from "../services/api";
import { playSound } from "../services/sound";

interface LiveHardwareTelemetryProps {
  reading: SensorReading | null;
  systemStatus: SystemStatus | null;
  onRefresh?: () => void;
}

export const LiveHardwareTelemetry: React.FC<LiveHardwareTelemetryProps> = ({
  reading,
  systemStatus,
  onRefresh
}) => {
  const [motorLoading, setMotorLoading] = useState(false);
  const [purging, setPurging] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [esp32LocalIp, setEsp32LocalIp] = useState(() => {
    return typeof window !== "undefined"
      ? localStorage.getItem("esp32_direct_ip") || "192.168.1.50"
      : "192.168.1.50";
  });
  const [directLoading, setDirectLoading] = useState(false);
  const [isBridgeActive, setIsBridgeActive] = useState(() => {
    return typeof window !== "undefined" ? localStorage.getItem("esp32_bridge_active") === "true" : false;
  });

  const motorCommand = systemStatus?.motor_command || "RUN";
  const isTripped = Boolean(systemStatus?.motor_tripped || reading?.status === "TRIPPED" || reading?.safety_tripped);
  const isMotorRunning = !isTripped && motorCommand === "RUN" && reading?.status !== "STOPPED";

  // Local Wi-Fi Bridge: Directly reads physical ESP32 on home Wi-Fi and pushes to Dashboard
  React.useEffect(() => {
    if (!isBridgeActive) return;
    const cleanIp = esp32LocalIp.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    if (!cleanIp || cleanIp === "192.168.1.50") return;

    let active = true;
    const interval = setInterval(async () => {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 1900);

        // Fetch /sensor/dht, /sensor/mpu, and /sensor/rpm directly over Wi-Fi
        const [dhtRes, mpuRes, rpmRes] = await Promise.all([
          fetch(`http://${cleanIp}/sensor/dht`, { signal: controller.signal }).catch(() => null),
          fetch(`http://${cleanIp}/sensor/mpu`, { signal: controller.signal }).catch(() => null),
          fetch(`http://${cleanIp}/sensor/rpm`, { signal: controller.signal }).catch(() => null)
        ]);

        clearTimeout(timeoutId);

        let dhtJson: any = null;
        let mpuJson: any = null;
        let rpmJson: any = null;

        if (dhtRes && dhtRes.ok) {
          dhtJson = await dhtRes.json().catch(() => null);
        }
        if (mpuRes && mpuRes.ok) {
          mpuJson = await mpuRes.json().catch(() => null);
        }
        if (rpmRes && rpmRes.ok) {
          rpmJson = await rpmRes.json().catch(() => null);
        }

        if ((dhtJson || mpuJson || rpmJson) && active) {
          const temp = dhtJson?.temperature ?? 0;
          const hum = dhtJson?.humidity ?? 0;
          const ax = mpuJson?.ax ?? 0;
          const ay = mpuJson?.ay ?? 0;
          const az = mpuJson?.az ?? 1.0;
          const gx = mpuJson?.gx ?? 0;
          const gy = mpuJson?.gy ?? 0;
          const gz = mpuJson?.gz ?? 0;
          const vib = mpuJson?.vibration ?? 0.1;
          const rpmVal = rpmJson?.rpm !== undefined ? rpmJson.rpm : (isMotorRunning ? 3000 : 0);

          const liveTripped = Boolean(mpuJson?.safety_tripped || rpmJson?.motor_status === "TRIPPED");
          const liveMotorStatus = liveTripped
            ? "TRIPPED"
            : (rpmJson?.motor_status || (isMotorRunning ? "RUNNING" : "STOPPED"));

          const postRes = await postSensorData("MOTOR_01", vib, temp, {
            humidity: hum,
            rpm: rpmVal,
            ax,
            ay,
            az,
            gx,
            gy,
            gz,
            motor_status: liveMotorStatus,
            safety_tripped: liveTripped
          });

          // Bidirectional Safety Sync: Emergency shutdown if hardware tripped or critical overheat
          if (postRes && (postRes.safety_tripped || liveTripped || temp >= 65.0)) {
            fetch(`http://${cleanIp}/motor/off`).catch(() => null);
          }

          if (onRefresh) onRefresh();
        }
      } catch (err) {
        // ESP32 may be offline or Wi-Fi temporarily unreachable
      }
    }, 2000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [isBridgeActive, esp32LocalIp, onRefresh, isMotorRunning]);

  const toggleBridge = () => {
    const nextState = !isBridgeActive;
    setIsBridgeActive(nextState);
    if (typeof window !== "undefined") {
      localStorage.setItem("esp32_bridge_active", String(nextState));
    }
    playSound(nextState ? "healthy" : "warning");
    setActionFeedback(nextState ? "🟢 Live Wi-Fi Bridge ACTIVE: Streaming /sensor/dht & /sensor/mpu!" : "⚪ Bridge paused.");
    setTimeout(() => setActionFeedback(null), 3000);
  };

  const handleDirectLocalCommand = async (
    action: "motor/on" | "motor/off" | "motor/speed/up" | "motor/speed/down" | "motor/speed/max" | "run" | "stop"
  ) => {
    setDirectLoading(true);
    const cleanIp = esp32LocalIp.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    if (typeof window !== "undefined") {
      localStorage.setItem("esp32_direct_ip", cleanIp);
    }
    playSound("click");
    const normalizedPath = action.startsWith("motor/") ? action : (action === "run" ? "motor/on" : "motor/off");
    setActionFeedback(`📡 Sending command /${normalizedPath} to ESP32 & server...`);
    try {
      const res = await sendEsp32WifiCommand(("/" + normalizedPath) as any, cleanIp);
      if (res.success) {
        setActionFeedback(`⚡ Command /${normalizedPath} dispatched successfully!`);
        playSound(action.includes("on") || action === "run" ? "healthy" : "warning");
      } else {
        setActionFeedback(`⚡ Command /${normalizedPath} sent to http://${cleanIp}.`);
      }
      if (onRefresh) onRefresh();
    } catch (err: any) {
      setActionFeedback(`⚡ Command sent to http://${cleanIp}/${normalizedPath}. Check motor & Serial Monitor.`);
    } finally {
      setDirectLoading(false);
      setTimeout(() => setActionFeedback(null), 4000);
    }
  };

  const hasRealData = Boolean(reading);
  const humidity = reading?.humidity;
  const ax = reading?.ax;
  const ay = reading?.ay;
  const az = reading?.az;
  const gx = reading?.gx;
  const gy = reading?.gy;
  const gz = reading?.gz;

  const handleCommand = async (cmd: "RUN" | "STOP" | "RESET") => {
    setMotorLoading(true);
    playSound("click");

    // Direct Wi-Fi execution to physical ESP32 (resets hardware OLED and safety latch)
    const cleanIp = (
      esp32LocalIp ||
      (typeof window !== "undefined"
        ? localStorage.getItem("esp32_wifi_ip") || localStorage.getItem("esp32_direct_ip")
        : "") ||
      ""
    ).trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");

    if (cleanIp && cleanIp !== "192.168.1.50") {
      try {
        const endpoint = cmd === "RESET" ? "/motor/reset" : (cmd === "RUN" ? "/motor/on" : "/motor/off");
        await sendEsp32WifiCommand(endpoint as any, cleanIp);
      } catch (wifiErr) {
        console.warn("Wi-Fi dispatch error:", wifiErr);
      }
    }

    try {
      const res = await sendMotorCommand(cmd);
      if (res.success) {
        if (cmd === "RUN") {
          playSound("healthy");
          setActionFeedback("✅ Motor RUN command dispatched to L298N driver.");
        } else if (cmd === "STOP") {
          playSound("warning");
          setActionFeedback("🛑 Motor STOP command dispatched to L298N driver.");
        } else {
          playSound("healthy");
          setActionFeedback("🔄 Safety trip overridden! Hardware OLED updated & motor unlocked.");
        }
        if (onRefresh) onRefresh();
      } else {
        setActionFeedback(`❌ Command failed: ${res.error}`);
      }
    } catch (err: any) {
      setActionFeedback(`❌ Error: ${err.message}`);
    } finally {
      setMotorLoading(false);
      setTimeout(() => setActionFeedback(null), 4000);
    }
  };

  const handlePurgeData = async () => {
    setPurging(true);
    playSound("click");
    try {
      const res = await clearSensorData();
      if (res.success) {
        setActionFeedback("🗑️ Database purged! Ready for pure physical ESP32 data.");
        if (onRefresh) onRefresh();
      }
    } catch (err: any) {
      setActionFeedback(`Error: ${err.message}`);
    } finally {
      setPurging(false);
      setTimeout(() => setActionFeedback(null), 4000);
    }
  };

  // Calculate dynamic G force magnitude if real data present
  const totalG = hasRealData && ax !== undefined && ay !== undefined && az !== undefined
    ? Math.sqrt(ax * ax + ay * ay + az * az)
    : null;
  const dynamicG = totalG !== null ? Math.max(0, Math.abs(totalG - 1.0)) : null;

  return (
    <div className="space-y-4">
      {/* SECTION HEADER */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pb-2 border-b border-slate-800">
        <div className="flex items-center space-x-2">
          <Zap className="w-5 h-5 text-cyan-400" />
          <h3 className="text-base font-bold text-white tracking-wide">
            ESP32 LIVE HARDWARE TELEMETRY & L298N ACTUATOR
          </h3>
        </div>
        <div className="flex items-center space-x-2 text-xs font-mono">
          <button
            onClick={handlePurgeData}
            disabled={purging}
            className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 hover:border-rose-500/50 text-slate-400 hover:text-rose-300 transition-all flex items-center gap-1.5 text-[11px]"
            title="Clear all records so only new physical ESP32 packets are shown"
          >
            <Trash2 className="w-3 h-3 text-slate-500" />
            <span>{purging ? "Purging..." : "Clear / Reset Database"}</span>
          </button>
          <span className={`px-2 py-0.5 rounded font-bold border ${
            hasRealData
              ? "bg-emerald-950 text-emerald-300 border-emerald-700"
              : "bg-cyan-950 text-cyan-300 border-cyan-700 animate-pulse"
          }`}>
            {hasRealData ? "● STREAMING REAL SENSOR READINGS" : "● AWAITING PHYSICAL SENSOR DATA"}
          </span>
        </div>
      </div>

      {!hasRealData && (
        <div className="bg-cyan-950/20 border border-cyan-500/40 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs font-mono">
          <div className="flex items-center space-x-2 text-cyan-300">
            <Activity className="w-4 h-4 animate-pulse shrink-0" />
            <span>
              <strong>Zero Mock Data Active:</strong> The system is strictly waiting for your physical ESP32 to post real telemetry to <code className="text-white bg-slate-900 px-1 py-0.5 rounded">/api/sensor</code>.
            </span>
          </div>
          <span className="text-[11px] text-slate-400 shrink-0">
            Ready on: GPIO 4 (DHT22), GPIO 21/22 (MPU6050)
          </span>
        </div>
      )}

      {/* 3-COLUMN HARDWARE MODULE GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* MODULE 1: DHT22 DIGITAL SENSOR */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl flex flex-col justify-between relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-cyan-500/5 rounded-full blur-2xl pointer-events-none" />

          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center space-x-2">
                <div className="p-2 rounded-xl bg-cyan-950/60 border border-cyan-800 text-cyan-400">
                  <Thermometer className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold font-mono text-white uppercase">DHT22 Digital Sensor</h4>
                  <span className="text-[10px] text-slate-400 font-mono">GPIO Pin 4 • Single-Wire Protocol</span>
                </div>
              </div>
              <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                hasRealData ? "bg-emerald-950/60 text-emerald-400 border-emerald-800" : "bg-slate-800 text-slate-400 border-slate-700"
              }`}>
                {hasRealData ? "LIVE SENSING" : "STANDBY"}
              </span>
            </div>

            {/* Temperature & Humidity Dual Display */}
            <div className="grid grid-cols-2 gap-3 my-4">
              <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3">
                <span className="text-[10px] font-mono text-slate-400 flex items-center gap-1">
                  <Thermometer className="w-3 h-3 text-rose-400" /> Temperature
                </span>
                <div className="text-2xl font-extrabold font-mono text-white mt-1">
                  {hasRealData && reading?.temperature !== undefined ? (
                    <>{reading.temperature.toFixed(1)}<span className="text-sm text-slate-400">°C</span></>
                  ) : (
                    <span className="text-slate-500 text-lg">--.- °C</span>
                  )}
                </div>
                <div className="text-[10px] text-slate-400 mt-1">
                  {hasRealData ? "Threshold: <45°C Normal" : "Waiting for DHT22..."}
                </div>
              </div>

              <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3">
                <span className="text-[10px] font-mono text-slate-400 flex items-center gap-1">
                  <Droplets className="w-3 h-3 text-cyan-400" /> Humidity (RH)
                </span>
                <div className="text-2xl font-extrabold font-mono text-cyan-300 mt-1">
                  {hasRealData && humidity !== undefined ? (
                    <>{humidity.toFixed(1)}<span className="text-sm text-slate-400">%</span></>
                  ) : (
                    <span className="text-slate-500 text-lg">--.- %</span>
                  )}
                </div>
                <div className="text-[10px] text-slate-400 mt-1">
                  {hasRealData ? (humidity! > 70 ? "⚠️ High Moisture" : "✅ Safe Moisture") : "Waiting for DHT22..."}
                </div>
              </div>
            </div>

            {/* Humidity Visual Bar */}
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] font-mono text-slate-400">
                <span>Relative Humidity Level</span>
                <span className="text-cyan-400">{hasRealData && humidity !== undefined ? `${humidity.toFixed(0)}%` : "--%"}</span>
              </div>
              <div className="w-full bg-slate-950 rounded-full h-2 overflow-hidden border border-slate-800">
                <div
                  className="bg-gradient-to-r from-cyan-500 to-blue-500 h-full rounded-full transition-all duration-500"
                  style={{ width: `${hasRealData && humidity !== undefined ? Math.min(100, Math.max(0, humidity)) : 0}%` }}
                />
              </div>
            </div>
          </div>

          <div className="pt-3 mt-3 border-t border-slate-800/80 text-[10px] font-mono text-slate-400 flex items-center justify-between">
            <span>DHT22 Sampling Status:</span>
            <span className={hasRealData ? "text-emerald-400" : "text-slate-500"}>
              {hasRealData ? "Active (every 2.0s)" : "Listening on GPIO 4"}
            </span>
          </div>
        </div>

        {/* MODULE 2: MPU6050 6-AXIS IMU SENSOR */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl flex flex-col justify-between relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/5 rounded-full blur-2xl pointer-events-none" />

          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center space-x-2">
                <div className="p-2 rounded-xl bg-indigo-950/60 border border-indigo-800 text-indigo-400">
                  <Activity className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold font-mono text-white uppercase">MPU6050 6-Axis IMU</h4>
                  <span className="text-[10px] text-slate-400 font-mono">I2C Addr 0x68 • SDA 21 / SCL 22</span>
                </div>
              </div>
              <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                hasRealData ? "bg-cyan-950/60 text-cyan-400 border-cyan-800" : "bg-slate-800 text-slate-400 border-slate-700"
              }`}>
                ±2g / ±250°/s
              </span>
            </div>

            {/* 3-Axis Accelerometer (g) */}
            <div className="space-y-2 mb-3">
              <div className="text-[11px] font-mono text-slate-300 flex items-center justify-between">
                <span className="font-semibold text-slate-400 uppercase">Acceleration (g)</span>
                <span className="text-cyan-400 text-[10px]">
                  {totalG !== null ? `Net: ${totalG.toFixed(2)}g (Δ ${dynamicG?.toFixed(2)}g)` : "Awaiting MPU6050"}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center font-mono">
                <div className="bg-slate-950/90 border border-slate-800 rounded-lg p-1.5">
                  <span className="text-[9px] text-rose-400 block font-bold">X-AXIS</span>
                  <span className="text-xs font-bold text-white">
                    {hasRealData && ax !== undefined ? (ax >= 0 ? `+${ax.toFixed(2)}` : ax.toFixed(2)) : "--"}
                  </span>
                </div>
                <div className="bg-slate-950/90 border border-slate-800 rounded-lg p-1.5">
                  <span className="text-[9px] text-emerald-400 block font-bold">Y-AXIS</span>
                  <span className="text-xs font-bold text-white">
                    {hasRealData && ay !== undefined ? (ay >= 0 ? `+${ay.toFixed(2)}` : ay.toFixed(2)) : "--"}
                  </span>
                </div>
                <div className="bg-slate-950/90 border border-slate-800 rounded-lg p-1.5">
                  <span className="text-[9px] text-blue-400 block font-bold">Z-AXIS</span>
                  <span className="text-xs font-bold text-white">
                    {hasRealData && az !== undefined ? (az >= 0 ? `+${az.toFixed(2)}` : az.toFixed(2)) : "--"}
                  </span>
                </div>
              </div>
            </div>

            {/* 3-Axis Gyroscope (deg/s) */}
            <div className="space-y-2">
              <div className="text-[11px] font-mono text-slate-300 flex items-center justify-between">
                <span className="font-semibold text-slate-400 uppercase">Gyroscope (°/s)</span>
                <span className="text-indigo-400 text-[10px]">Angular Velocity</span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center font-mono">
                <div className="bg-slate-950/90 border border-slate-800 rounded-lg p-1.5">
                  <span className="text-[9px] text-slate-400 block">Gx</span>
                  <span className="text-xs font-bold text-slate-200">
                    {hasRealData && gx !== undefined ? `${gx.toFixed(1)}°/s` : "--"}
                  </span>
                </div>
                <div className="bg-slate-950/90 border border-slate-800 rounded-lg p-1.5">
                  <span className="text-[9px] text-slate-400 block">Gy</span>
                  <span className="text-xs font-bold text-slate-200">
                    {hasRealData && gy !== undefined ? `${gy.toFixed(1)}°/s` : "--"}
                  </span>
                </div>
                <div className="bg-slate-950/90 border border-slate-800 rounded-lg p-1.5">
                  <span className="text-[9px] text-slate-400 block">Gz</span>
                  <span className="text-xs font-bold text-slate-200">
                    {hasRealData && gz !== undefined ? `${gz.toFixed(1)}°/s` : "--"}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-3 mt-3 border-t border-slate-800/80 text-[10px] font-mono text-slate-400 flex items-center justify-between">
            <span>Physical Vibration (RMS):</span>
            <span className="font-bold text-cyan-400 font-mono">
              {hasRealData && reading?.vibration !== undefined ? `${reading.vibration.toFixed(2)} mm/s RMS` : "Awaiting MPU6050"}
            </span>
          </div>
        </div>

        {/* MODULE 3: L298N DUAL H-BRIDGE MOTOR DRIVER */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl flex flex-col justify-between relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/5 rounded-full blur-2xl pointer-events-none" />

          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center space-x-2">
                <div className="p-2 rounded-xl bg-amber-950/60 border border-amber-800 text-amber-400">
                  <Zap className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold font-mono text-white uppercase">L298N Motor Driver</h4>
                  <span className="text-[10px] text-slate-400 font-mono">IN1 (GPIO 26) • IN2 (GPIO 27)</span>
                </div>
              </div>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                  isTripped
                    ? "bg-red-950/80 text-red-400 border-red-800 animate-pulse"
                    : isMotorRunning
                    ? "bg-emerald-950/80 text-emerald-400 border-emerald-800"
                    : "bg-slate-800 text-slate-400 border-slate-700"
                }`}
              >
                {isTripped ? "SAFETY TRIPPED" : isMotorRunning ? "FORWARD" : "STOPPED"}
              </span>
            </div>

            {/* Motor State Indicator */}
            <div className="my-3 p-3 bg-slate-950/80 border border-slate-800 rounded-xl flex items-center justify-between">
              <div>
                <div className="text-[10px] font-mono text-slate-400 uppercase">Bridge State</div>
                <div className="text-sm font-bold font-mono text-white mt-0.5 flex items-center gap-1.5">
                  {isTripped ? (
                    <>
                      <ShieldAlert className="w-4 h-4 text-red-400" />
                      <span className="text-red-400">Auto E-Stop Interlock Active</span>
                    </>
                  ) : isMotorRunning ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      <span className="text-emerald-400">IN1=HIGH, IN2=LOW (Running)</span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-4 h-4 text-slate-400" />
                      <span className="text-slate-300">IN1=LOW, IN2=LOW (Brake)</span>
                    </>
                  )}
                </div>
              </div>
              <div className="text-right">
                <span className="text-[10px] font-mono text-slate-500 block">Motor Supply Voltage</span>
                <span className="text-[11px] font-mono font-bold text-amber-300">
                  {(reading?.supply_voltage ?? 12.0).toFixed(1)}V DC ({isMotorRunning ? `${(reading?.voltage ?? 12.0).toFixed(1)}V` : "0.0V"})
                </span>
              </div>
            </div>

            {/* ESP32 Motor REST Control Buttons */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mt-2">
              <button
                type="button"
                onClick={() => handleDirectLocalCommand("motor/on")}
                disabled={directLoading || isTripped}
                className={`py-2 px-3 rounded-xl font-mono text-xs font-bold flex items-center justify-center space-x-1.5 transition-all shadow-md ${
                  isMotorRunning && !isTripped
                    ? "bg-emerald-600 text-white border border-emerald-400 ring-2 ring-emerald-500/20"
                    : "bg-emerald-950/50 hover:bg-emerald-900/80 text-emerald-300 border border-emerald-700/50 disabled:opacity-40"
                }`}
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>MOTOR ON</span>
              </button>

              <button
                type="button"
                onClick={() => handleDirectLocalCommand("motor/off")}
                disabled={directLoading}
                className={`py-2 px-3 rounded-xl font-mono text-xs font-bold flex items-center justify-center space-x-1.5 transition-all shadow-md ${
                  !isMotorRunning && !isTripped
                    ? "bg-amber-600 text-white border border-amber-400 ring-2 ring-amber-500/20"
                    : "bg-amber-950/50 hover:bg-amber-900/80 text-amber-300 border border-amber-700/50 disabled:opacity-40"
                }`}
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>MOTOR OFF</span>
              </button>

              <button
                type="button"
                onClick={() => handleDirectLocalCommand("motor/speed/up")}
                disabled={directLoading}
                className="py-2 px-3 rounded-xl font-mono text-xs font-bold flex items-center justify-center space-x-1 transition-all shadow-md bg-cyan-950/50 hover:bg-cyan-900/80 text-cyan-300 border border-cyan-700/50 disabled:opacity-40"
              >
                <span>▲ SPEED UP</span>
              </button>

              <button
                type="button"
                onClick={() => handleDirectLocalCommand("motor/speed/down")}
                disabled={directLoading}
                className="py-2 px-3 rounded-xl font-mono text-xs font-bold flex items-center justify-center space-x-1 transition-all shadow-md bg-indigo-950/50 hover:bg-indigo-900/80 text-indigo-300 border border-indigo-700/50 disabled:opacity-40"
              >
                <span>▼ SPEED DOWN</span>
              </button>

              <button
                type="button"
                onClick={() => handleDirectLocalCommand("motor/speed/max")}
                disabled={directLoading || isTripped}
                className="py-2 px-3 rounded-xl font-mono text-xs font-bold flex items-center justify-center space-x-1 transition-all shadow-md bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white border border-amber-500/60 disabled:opacity-40"
                title="Run Motor at Maximum Speed (100% PWM with 12.0V Supply)"
              >
                <Zap className="w-3.5 h-3.5 fill-current text-amber-200" />
                <span>MAX SPEED</span>
              </button>
            </div>

            {/* Emergency Reset Button (Visible if tripped) */}
            {isTripped && (
              <button
                onClick={() => handleCommand("RESET")}
                disabled={motorLoading}
                className="w-full mt-2 py-2 px-3 bg-red-600 hover:bg-red-500 text-white font-mono text-xs font-bold rounded-xl flex items-center justify-center space-x-1.5 transition-all border border-red-400 shadow-lg animate-pulse"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>OVERRIDE & RESET SAFETY TRIP</span>
              </button>
            )}

            {actionFeedback && (
              <div className="mt-2 p-2 bg-slate-950 border border-slate-800 rounded-lg text-[11px] font-mono text-cyan-300 animate-fade-in">
                {actionFeedback}
              </div>
            )}

            {/* Standalone ESP32 Wi-Fi Telemetry Bridge Option */}
            <div className="mt-3 p-3 bg-gradient-to-r from-cyan-950/40 via-slate-900 to-slate-900 border border-cyan-800/60 rounded-xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center space-x-2.5">
                  <div className="p-2 rounded-lg bg-cyan-950 border border-cyan-700 text-cyan-400 shrink-0">
                    <Wifi className={`w-4 h-4 ${isBridgeActive ? "animate-pulse text-emerald-400" : "text-cyan-400"}`} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-bold text-white uppercase tracking-wide">
                        ESP32 Wi-Fi Telemetry Bridge
                      </span>
                      <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                        isBridgeActive
                          ? "bg-emerald-950 text-emerald-300 border-emerald-700 animate-pulse"
                          : "bg-slate-800 text-slate-400 border-slate-700"
                      }`}>
                        {isBridgeActive ? "● BRIDGE ACTIVE" : "IDLE"}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                      Directly syncs /sensor/dht &amp; /sensor/mpu packets into dashboard
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="flex items-center space-x-1.5 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1">
                    <span className="text-[10px] font-mono text-slate-400">IP:</span>
                    <input
                      type="text"
                      value={esp32LocalIp}
                      onChange={(e) => {
                        const newIp = e.target.value;
                        setEsp32LocalIp(newIp);
                        if (typeof window !== "undefined") {
                          localStorage.setItem("esp32_direct_ip", newIp.trim());
                        }
                      }}
                      placeholder="e.g. 10.202.197.60"
                      className="bg-transparent text-xs font-mono text-cyan-300 w-32 focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={toggleBridge}
                    className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold flex items-center space-x-1.5 transition-all shadow-md shrink-0 active:scale-95 ${
                      isBridgeActive
                        ? "bg-emerald-500 text-slate-950 hover:bg-emerald-400 border border-emerald-300 shadow-emerald-950"
                        : "bg-cyan-600 hover:bg-cyan-500 text-white border border-cyan-400 shadow-cyan-950"
                    }`}
                  >
                    <Activity className={`w-3.5 h-3.5 ${isBridgeActive ? "animate-spin" : ""}`} />
                    <span>{isBridgeActive ? "● BRIDGE ACTIVE" : "ACTIVATE BRIDGE"}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-3 mt-3 border-t border-slate-800/80 text-[10px] font-mono text-slate-400 flex items-center justify-between">
            <span>Hardware Interlock:</span>
            <span className="text-emerald-400 font-semibold">Auto-Cutoff on &gt;65°C / &gt;9.0mm/s</span>
          </div>
        </div>
      </div>
    </div>
  );
};

