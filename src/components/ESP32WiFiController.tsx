import React, { useState, useEffect, useRef } from "react";
import {
  Wifi,
  Play,
  Square,
  ChevronUp,
  ChevronDown,
  Gauge,
  Thermometer,
  Droplets,
  Activity,
  Compass,
  CheckCircle2,
  Radio,
  Zap,
  Clock,
  RotateCcw
} from "lucide-react";
import { SensorReading, SystemStatus } from "../types";
import {
  sendEsp32WifiCommand,
  fetchSensorDHT,
  fetchSensorMPU,
  fetchSensorRPM,
  postSensorData,
  DhtSensorData,
  MpuSensorData,
  RpmSensorData
} from "../services/api";
import { playSound } from "../services/sound";

interface ESP32WiFiControllerProps {
  reading: SensorReading | null;
  systemStatus: SystemStatus | null;
  onRefresh?: () => void;
}

export const ESP32WiFiController: React.FC<ESP32WiFiControllerProps> = ({
  reading,
  systemStatus,
  onRefresh
}) => {
  // Local IP storage with persistence
  const [esp32Ip, setEsp32Ip] = useState<string>(() => {
    return typeof window !== "undefined"
      ? localStorage.getItem("esp32_wifi_ip") || "192.168.1.50"
      : "192.168.1.50";
  });

  const [motorState, setMotorState] = useState<"ON" | "OFF">(() => {
    return systemStatus?.motor_command === "STOP" || reading?.status === "STOPPED" ? "OFF" : "ON";
  });
  const [motorSpeed, setMotorSpeed] = useState<number>(() => {
    return systemStatus?.motor_speed ?? reading?.motor_speed ?? 75;
  });
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [feedbackType, setFeedbackType] = useState<"success" | "warning" | "error">("success");
  const [isSending, setIsSending] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string>("");

  // Live sensor readings fetched directly from /sensor/dht, /sensor/mpu, /sensor/rpm
  const [dhtData, setDhtData] = useState<DhtSensorData | null>(null);
  const [mpuData, setMpuData] = useState<MpuSensorData | null>(null);
  const [rpmData, setRpmData] = useState<RpmSensorData | null>(null);
  const [hasReceivedLiveSensor, setHasReceivedLiveSensor] = useState<boolean>(false);

  const dhtDataRef = useRef(dhtData);
  dhtDataRef.current = dhtData;
  const mpuDataRef = useRef(mpuData);
  mpuDataRef.current = mpuData;
  const rpmDataRef = useRef(rpmData);
  rpmDataRef.current = rpmData;
  const motorStateRef = useRef(motorState);
  motorStateRef.current = motorState;

  // Save IP change to local storage
  const handleIpChange = (newIp: string) => {
    setEsp32Ip(newIp);
    if (typeof window !== "undefined") {
      localStorage.setItem("esp32_wifi_ip", newIp.trim());
    }
  };

  // Sync internal speed/state from incoming telemetry props
  useEffect(() => {
    if (systemStatus?.motor_command) {
      setMotorState(systemStatus.motor_command === "STOP" ? "OFF" : "ON");
    }
    if (systemStatus?.motor_speed !== undefined) {
      setMotorSpeed(systemStatus.motor_speed);
    }
  }, [systemStatus]);

  // Execute Wi-Fi HTTP Command (/motor/on, /motor/off, /motor/speed/up, /motor/speed/down, /motor/speed/max, /motor/reset)
  const handleCommand = async (
    endpoint: "/motor/on" | "/motor/off" | "/motor/speed/up" | "/motor/speed/down" | "/motor/speed/max" | "/motor/reset",
    buttonLabel: string
  ) => {
    setIsSending(true);
    playSound("click");
    setActionFeedback(`📡 Sending fetch() request to http://${esp32Ip}${endpoint}...`);
    setFeedbackType("warning");

    try {
      const res = await sendEsp32WifiCommand(endpoint, esp32Ip);

      if (endpoint === "/motor/on") {
        setMotorState("ON");
        playSound("healthy");
      } else if (endpoint === "/motor/off") {
        setMotorState("OFF");
        playSound("warning");
      } else if (endpoint === "/motor/speed/up") {
        setMotorSpeed((prev) => Math.min(100, prev + 15));
        playSound("healthy");
      } else if (endpoint === "/motor/speed/down") {
        setMotorSpeed((prev) => Math.max(10, prev - 15));
        playSound("click");
      } else if (endpoint === "/motor/speed/max") {
        setMotorState("ON");
        setMotorSpeed(100);
        playSound("healthy");
      } else if (endpoint === "/motor/reset") {
        setMotorState("OFF");
        setMpuData((prev) => (prev ? { ...prev, safety_tripped: false } : null));
        setRpmData((prev) => (prev ? { ...prev, motor_status: "STOPPED" } : null));
        playSound("healthy");
      }

      if (res.speed !== undefined) {
        setMotorSpeed(res.speed);
      }

      setFeedbackType("success");
      setActionFeedback(
        `✅ [${buttonLabel}] fetch() request to ${endpoint} executed successfully! ${res.message || ""}`
      );

      if (onRefresh) onRefresh();
    } catch (err: any) {
      setFeedbackType("error");
      setActionFeedback(`❌ Error sending request to ${endpoint}: ${err.message || "Network error"}`);
    } finally {
      setIsSending(false);
      setTimeout(() => {
        setActionFeedback(null);
      }, 5000);
    }
  };

  // Fixed 2-Second Periodic Refresh calling /sensor/dht and /sensor/mpu via JavaScript fetch()
  useEffect(() => {
    let active = true;

    const pollSensorData = async () => {
      try {
        setIsRefreshing(true);

        // Fetch /sensor/dht, /sensor/mpu, and /sensor/rpm simultaneously via fetch() API every 2 seconds
        const [dhtRes, mpuRes, rpmRes] = await Promise.all([
          fetchSensorDHT(esp32Ip),
          fetchSensorMPU(esp32Ip),
          fetchSensorRPM(esp32Ip)
        ]);

        if (!active) return;

        let gotRealPacket = false;

        if (dhtRes.success && dhtRes.data) {
          setDhtData(dhtRes.data);
          gotRealPacket = true;
        }

        if (mpuRes.success && mpuRes.data) {
          setMpuData(mpuRes.data);
          gotRealPacket = true;
        }

        if (rpmRes.success && rpmRes.data) {
          setRpmData(rpmRes.data);
          gotRealPacket = true;
        }

        if (gotRealPacket) {
          setHasReceivedLiveSensor(true);

          // Update backend database with pure live hardware sensor values
          const liveTemp = dhtRes.data?.temperature ?? dhtDataRef.current?.temperature;
          const liveHum = dhtRes.data?.humidity ?? dhtDataRef.current?.humidity;
          const axVal = mpuRes.data?.ax ?? mpuDataRef.current?.ax;
          const ayVal = mpuRes.data?.ay ?? mpuDataRef.current?.ay;
          const azVal = mpuRes.data?.az ?? mpuDataRef.current?.az;
          const gxVal = mpuRes.data?.gx ?? mpuDataRef.current?.gx;
          const gyVal = mpuRes.data?.gy ?? mpuDataRef.current?.gy;
          const gzVal = mpuRes.data?.gz ?? mpuDataRef.current?.gz;
          const liveVib = mpuRes.data?.vibration ?? mpuDataRef.current?.vibration;
          const liveRpm = rpmRes.data?.rpm ?? rpmDataRef.current?.rpm;
          const liveTripped = Boolean(mpuRes.data?.safety_tripped || rpmRes.data?.motor_status === "TRIPPED");
          const liveMotorStatus = liveTripped
            ? "TRIPPED"
            : (rpmRes.data?.motor_status || (motorStateRef.current === "ON" ? "RUNNING" : "STOPPED"));

          if (liveTripped && motorStateRef.current !== "OFF") {
            setMotorState("OFF");
          }

          if (liveTemp !== undefined || liveVib !== undefined || liveRpm !== undefined) {
            const postRes = await postSensorData("MOTOR_01", liveVib ?? 0.0, liveTemp ?? 0.0, {
              humidity: liveHum,
              rpm: liveRpm,
              ax: axVal,
              ay: ayVal,
              az: azVal,
              gx: gxVal,
              gy: gyVal,
              gz: gzVal,
              motor_status: liveMotorStatus,
              safety_tripped: liveTripped
            });

            // Bidirectional Safety Trip Sync: When hardware safety trip occurs, sync state to OFF
            if (postRes && (postRes.safety_tripped || liveTripped || (liveTemp !== undefined && liveTemp >= 65.0))) {
              setMotorState("OFF");
            }
          }
        }

        // Trigger parent state refresh without page reload
        if (onRefresh && active) {
          onRefresh();
        }

        if (active) {
          const now = new Date();
          setLastRefreshedAt(now.toTimeString().split(" ")[0]);
        }
      } catch (e) {
        // Tolerates intermittent wireless packets
      } finally {
        if (active) setIsRefreshing(false);
      }
    };

    // Initial fetch
    pollSensorData();

    // 1000ms fixed interval for instant responsiveness
    const interval = setInterval(pollSensorData, 1000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [esp32Ip, onRefresh]);

  // Determine displayed sensor values (prefers actual /sensor/dht, /sensor/mpu, /sensor/rpm readings)
  const displayTemp = dhtData ? dhtData.temperature : reading?.temperature;
  const displayHumidity = dhtData ? dhtData.humidity : reading?.humidity;
  const displayAx = mpuData ? mpuData.ax : reading?.ax;
  const displayAy = mpuData ? mpuData.ay : reading?.ay;
  const displayAz = mpuData ? mpuData.az : reading?.az;
  const displayGx = mpuData ? mpuData.gx : reading?.gx;
  const displayGy = mpuData ? mpuData.gy : reading?.gy;
  const displayGz = mpuData ? mpuData.gz : reading?.gz;
  const displayRpm = rpmData ? rpmData.rpm : reading?.rpm;
  const displaySupplyVoltage = rpmData?.supply_voltage ?? reading?.supply_voltage ?? 12.0;

  const isTempNormal = displayTemp !== undefined ? displayTemp < 45.0 : true;
  const isDirectHardwareTripped = Boolean(mpuData?.safety_tripped || rpmData?.motor_status === "TRIPPED");
  const isTripped = Boolean(systemStatus?.motor_tripped || reading?.status === "TRIPPED" || reading?.safety_tripped || isDirectHardwareTripped);
  const isRunning = !isTripped && motorState === "ON" && reading?.status !== "STOPPED";
  const displayVoltage = isRunning
    ? (rpmData?.voltage ?? reading?.voltage ?? parseFloat(((motorSpeed / 100) * displaySupplyVoltage).toFixed(1)))
    : 0.0;

  return (
    <section
      aria-label="ESP32 Wi-Fi Motor Controls and Sensor Telemetry"
      className="bg-slate-900 border border-cyan-800/50 rounded-2xl p-5 shadow-2xl space-y-5 relative overflow-hidden transition-all duration-300"
    >
      {/* Decorative Cyan Glow Effect */}
      <div className="absolute top-0 right-0 w-64 h-64 bg-cyan-500/5 rounded-full blur-3xl pointer-events-none" />

      {/* SECTION HEADER: Title, Wi-Fi IP input, and live auto-refresh status */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div className="flex items-center space-x-3">
          <div className="p-2.5 rounded-xl bg-cyan-950/80 border border-cyan-700/60 text-cyan-400 shadow-md shadow-cyan-950/40">
            <Wifi className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold font-mono text-white tracking-wide">
                ESP32 WI-FI MOTOR CONTROLLER & LIVE SENSOR HUB
              </h3>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-cyan-950 text-cyan-300 border border-cyan-800">
                DIRECT WI-FI
              </span>
            </div>
            <p className="text-xs text-slate-400 font-sans">
              Calling <code className="text-cyan-300">/sensor/dht</code> & <code className="text-cyan-300">/sensor/mpu</code> every 2.0s via JavaScript <code className="text-white">fetch()</code>
            </p>
          </div>
        </div>

        {/* ESP32 IP Configuration Box */}
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <div className="flex items-center space-x-1.5 bg-slate-950/90 border border-slate-700 rounded-xl px-2.5 py-1 text-xs font-mono w-full sm:w-auto">
            <Radio className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <label htmlFor="esp32-ip-input" className="text-slate-400 text-[11px] whitespace-nowrap">
              ESP32 IP:
            </label>
            <input
              id="esp32-ip-input"
              type="text"
              value={esp32Ip}
              onChange={(e) => handleIpChange(e.target.value)}
              placeholder="e.g. 192.168.1.50"
              aria-label="ESP32 Microcontroller IP Address"
              className="bg-transparent text-cyan-300 font-mono text-xs focus:outline-none w-28 sm:w-32"
            />
          </div>

          {/* Fixed Interval Status Indicator */}
          <div
            className="flex items-center space-x-1.5 px-2.5 py-1 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300"
            title="Telemetric requests continuously refreshed every 2000 milliseconds via JavaScript fetch()"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isRefreshing ? "bg-cyan-400 animate-ping" : "bg-emerald-400"
              }`}
            />
            <span>2s Auto-Refresh</span>
            {lastRefreshedAt && <span className="text-slate-500 text-[10px]">({lastRefreshedAt})</span>}
          </div>
        </div>
      </div>

      {/* FEEDBACK BANNER (If command dispatched) */}
      {actionFeedback && (
        <div
          role="status"
          aria-live="polite"
          className={`p-3 rounded-xl border text-xs font-mono flex items-center justify-between gap-2 animate-fade-in ${
            feedbackType === "success"
              ? "bg-emerald-950/40 border-emerald-700/60 text-emerald-300"
              : feedbackType === "warning"
              ? "bg-amber-950/40 border-amber-700/60 text-amber-300"
              : "bg-rose-950/40 border-rose-700/60 text-rose-300"
          }`}
        >
          <span>{actionFeedback}</span>
          <button
            onClick={() => setActionFeedback(null)}
            className="text-slate-400 hover:text-white text-xs px-1.5 py-0.5 rounded"
            aria-label="Dismiss message"
          >
            ✕
          </button>
        </div>
      )}

      {/* HARDWARE SAFETY TRIP OVERRIDE BANNER */}
      {isTripped && (
        <div className="p-4 rounded-xl border-2 border-red-500 bg-red-950/70 shadow-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-pulse">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-xl bg-red-900 border border-red-400 text-white shrink-0">
              <RotateCcw className="w-5 h-5 animate-spin" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-xs font-extrabold font-mono text-red-200 uppercase tracking-wide">
                  ⚠️ HARDWARE SAFETY TRIP ACTIVE (! TRIPPED !)
                </h4>
                <span className="px-1.5 py-0.5 text-[9px] font-mono font-bold bg-red-900 text-red-100 rounded border border-red-400">
                  OLED LOCKED
                </span>
              </div>
              <p className="text-[11px] text-red-200 font-sans mt-0.5">
                Physical ESP32 & OLED are locked by autonomous safety interlock. Click to override hardware trip, clear OLED, and restore complete motor control.
              </p>
            </div>
          </div>
          <button
            type="button"
            id="btn-wifi-safety-override"
            onClick={() => handleCommand("/motor/reset", "Hardware Safety Override")}
            disabled={isSending}
            className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-gradient-to-r from-red-600 via-rose-600 to-amber-600 hover:from-red-500 hover:to-amber-500 text-white font-mono text-xs font-extrabold flex items-center justify-center space-x-2 transition-all shadow-xl shadow-red-950 border border-red-300 active:scale-95 shrink-0"
          >
            <RotateCcw className="w-4 h-4" />
            <span>OVERRIDE & UNLOCK HARDWARE</span>
          </button>
        </div>
      )}

      {/* 4 ACCESSIBLE CONTROL BUTTONS: Responsive Grid */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-1">
          <span className="text-xs font-mono font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-cyan-400" />
            Accessible Motor Controls (Direct HTTP Endpoints)
          </span>
          <span className="text-[11px] font-mono text-slate-400 flex flex-wrap items-center gap-1.5">
            Speed: <strong className="text-cyan-300">{motorSpeed}%</strong> • Supply:{" "}
            <strong className="text-amber-300">{displaySupplyVoltage.toFixed(1)}V DC</strong> (
            <span className={isRunning ? "text-emerald-400" : "text-slate-400"}>
              {displayVoltage.toFixed(1)}V terminal
            </span>
            ) • State:{" "}
            <strong className={isRunning ? "text-emerald-400" : "text-amber-400"}>
              {isRunning ? "RUNNING (ON)" : "STOPPED (OFF)"}
            </strong>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {/* BUTTON 1: Motor ON */}
          <button
            type="button"
            id="btn-motor-on"
            aria-label="Turn Motor ON (sends HTTP GET/POST to /motor/on)"
            onClick={() => handleCommand("/motor/on", "Motor ON")}
            disabled={isSending || isTripped}
            className={`group relative overflow-hidden py-3 px-3 rounded-xl font-mono text-xs font-bold flex items-center justify-center space-x-2 transition-all duration-200 shadow-lg active:scale-98 focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:ring-offset-2 focus:ring-offset-slate-900 ${
              isRunning
                ? "bg-emerald-600 text-white border border-emerald-400 shadow-emerald-950/60 ring-2 ring-emerald-500/30"
                : "bg-emerald-950/60 hover:bg-emerald-900/80 text-emerald-300 border border-emerald-700/60 disabled:opacity-40"
            }`}
          >
            <Play className="w-4 h-4 fill-current transition-transform group-hover:scale-110" />
            <span className="tracking-wide">Motor ON</span>
            <span className="text-[10px] opacity-75 font-normal block font-sans">(/motor/on)</span>
          </button>

          {/* BUTTON 2: Motor OFF */}
          <button
            type="button"
            id="btn-motor-off"
            aria-label="Turn Motor OFF (sends HTTP GET/POST to /motor/off)"
            onClick={() => handleCommand("/motor/off", "Motor OFF")}
            disabled={isSending}
            className={`group relative overflow-hidden py-3 px-3 rounded-xl font-mono text-xs font-bold flex items-center justify-center space-x-2 transition-all duration-200 shadow-lg active:scale-98 focus:outline-none focus:ring-2 focus:ring-rose-400 focus:ring-offset-2 focus:ring-offset-slate-900 ${
              !isRunning && !isTripped
                ? "bg-rose-600 text-white border border-rose-400 shadow-rose-950/60 ring-2 ring-rose-500/30"
                : "bg-rose-950/60 hover:bg-rose-900/80 text-rose-300 border border-rose-700/60 disabled:opacity-40"
            }`}
          >
            <Square className="w-4 h-4 fill-current transition-transform group-hover:scale-110" />
            <span className="tracking-wide">Motor OFF</span>
            <span className="text-[10px] opacity-75 font-normal block font-sans">(/motor/off)</span>
          </button>

          {/* BUTTON 3: Motor Speed Increase */}
          <button
            type="button"
            id="btn-motor-speed-up"
            aria-label="Increase Motor Speed (sends HTTP GET/POST to /motor/speed/up)"
            onClick={() => handleCommand("/motor/speed/up", "Speed Increase")}
            disabled={isSending || motorSpeed >= 100}
            className="group relative overflow-hidden py-3 px-3 rounded-xl font-mono text-xs font-bold flex items-center justify-center space-x-2 transition-all duration-200 shadow-lg active:scale-98 bg-cyan-950/60 hover:bg-cyan-900/80 text-cyan-300 border border-cyan-700/60 disabled:opacity-40 focus:outline-none focus:ring-2 focus:ring-cyan-400 focus:ring-offset-2 focus:ring-offset-slate-900"
          >
            <ChevronUp className="w-4 h-4 transition-transform group-hover:-translate-y-0.5" />
            <span className="tracking-wide">Speed Increase</span>
            <span className="text-[10px] opacity-75 font-normal block font-sans">(+15%)</span>
          </button>

          {/* BUTTON 4: Motor Speed Decrease */}
          <button
            type="button"
            id="btn-motor-speed-down"
            aria-label="Decrease Motor Speed (sends HTTP GET/POST to /motor/speed/down)"
            onClick={() => handleCommand("/motor/speed/down", "Speed Decrease")}
            disabled={isSending || motorSpeed <= 10}
            className="group relative overflow-hidden py-3 px-3 rounded-xl font-mono text-xs font-bold flex items-center justify-center space-x-2 transition-all duration-200 shadow-lg active:scale-98 bg-indigo-950/60 hover:bg-indigo-900/80 text-indigo-300 border border-indigo-700/60 disabled:opacity-40 focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:ring-offset-2 focus:ring-offset-slate-900"
          >
            <ChevronDown className="w-4 h-4 transition-transform group-hover:translate-y-0.5" />
            <span className="tracking-wide">Speed Decrease</span>
            <span className="text-[10px] opacity-75 font-normal block font-sans">(-15%)</span>
          </button>

          {/* BUTTON 5: Maximum Speed (100% PWM 255) */}
          <button
            type="button"
            id="btn-motor-max-speed"
            aria-label="Set Motor to Maximum Speed (100% PWM 255 with 12.0V Supply)"
            onClick={() => handleCommand("/motor/speed/max", "Maximum Speed")}
            disabled={isSending || isTripped}
            className={`group relative overflow-hidden py-3 px-3 rounded-xl font-mono text-xs font-bold flex items-center justify-center space-x-2 transition-all duration-200 shadow-lg active:scale-98 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:ring-offset-2 focus:ring-offset-slate-900 ${
              isRunning && motorSpeed === 100
                ? "bg-gradient-to-r from-amber-600 to-orange-600 text-white border border-amber-400 shadow-amber-950/70 ring-2 ring-amber-500/40"
                : "bg-amber-950/60 hover:bg-amber-900/80 text-amber-300 border border-amber-600/60 disabled:opacity-40"
            }`}
          >
            <Zap className="w-4 h-4 fill-current transition-transform group-hover:scale-125 text-amber-300" />
            <span className="tracking-wide">MAX SPEED</span>
            <span className="text-[10px] opacity-80 font-normal block font-sans">(100%)</span>
          </button>
        </div>

        {/* Dynamic Speed Progress Bar with Supply Voltage */}
        <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 space-y-1.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between text-xs font-mono gap-1">
            <span className="text-slate-400 flex items-center gap-1.5">
              <Gauge className="w-3.5 h-3.5 text-cyan-400" />
              PWM Velocity Duty Cycle & Motor Voltage
            </span>
            <span className="text-white font-bold">
              {motorSpeed}% Speed • PWM: {Math.round((motorSpeed / 100) * 255)} / 255 • ~{Math.round(3000 * (motorSpeed / 100))} RPM •{" "}
              <span className="text-amber-300 font-bold">Supply: {displaySupplyVoltage.toFixed(1)}V DC</span> (
              <span className="text-emerald-400">{displayVoltage.toFixed(1)}V Active</span>)
            </span>
          </div>
          <div className="w-full bg-slate-900 rounded-full h-2.5 overflow-hidden border border-slate-800">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                motorSpeed === 100
                  ? "bg-gradient-to-r from-cyan-500 via-amber-500 to-orange-500 animate-pulse"
                  : "bg-gradient-to-r from-cyan-500 via-blue-500 to-indigo-500"
              }`}
              style={{ width: `${motorSpeed}%` }}
            />
          </div>
        </div>
      </div>

      {/* REAL-TIME ESP32 SENSOR READINGS DISPLAY (/sensor/dht & /sensor/mpu) */}
      <div className="space-y-3 pt-2 border-t border-slate-800">
        <div className="flex items-center justify-between">
          <span className="text-xs font-mono font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-emerald-400" />
            Live Physical Sensor Telemetry (Actual Hardware Data)
          </span>
          <span className="text-[11px] font-mono text-emerald-400 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" />
            {hasReceivedLiveSensor ? "Live Sensor Stream Active" : "Polling /sensor/dht & /sensor/mpu"}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* SENSOR 1: DHT SENSOR (/sensor/dht) */}
          <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
              <div className="flex items-center space-x-2">
                <div className="p-1.5 rounded-lg bg-cyan-950 border border-cyan-800 text-cyan-400">
                  <Thermometer className="w-4 h-4 text-rose-400" />
                </div>
                <div>
                  <h4 className="text-xs font-bold font-mono text-white">DHT Sensor (/sensor/dht)</h4>
                  <span className="text-[10px] text-slate-400 font-mono">Actual Temperature & Humidity</span>
                </div>
              </div>
              <span className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                displayTemp !== undefined && isTempNormal
                  ? "bg-emerald-950/80 text-emerald-400 border-emerald-800"
                  : displayTemp !== undefined
                  ? "bg-rose-950/80 text-rose-400 border-rose-800 animate-pulse"
                  : "bg-slate-800 text-slate-400 border-slate-700"
              }`}>
                {displayTemp !== undefined ? (isTempNormal ? "SAFE TEMPERATURE" : "HIGH TEMP") : "AWAITING /sensor/dht"}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {/* Temperature Tile */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-3">
                <span className="text-[10px] font-mono text-slate-400 flex items-center gap-1">
                  <Thermometer className="w-3 h-3 text-rose-400" /> Temperature (°C)
                </span>
                <div className="text-2xl font-extrabold font-mono text-white mt-1">
                  {displayTemp !== undefined ? (
                    <>{displayTemp.toFixed(1)} <span className="text-xs text-slate-400 font-normal">°C</span></>
                  ) : (
                    <span className="text-slate-500 text-lg">--.- °C</span>
                  )}
                </div>
                <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                  Safe threshold: &lt;45.0 °C
                </div>
              </div>

              {/* Humidity Tile */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-3">
                <span className="text-[10px] font-mono text-slate-400 flex items-center gap-1">
                  <Droplets className="w-3 h-3 text-cyan-400" /> Relative Humidity (%)
                </span>
                <div className="text-2xl font-extrabold font-mono text-cyan-300 mt-1">
                  {displayHumidity !== undefined ? (
                    <>{displayHumidity.toFixed(1)} <span className="text-xs text-slate-400 font-normal">%</span></>
                  ) : (
                    <span className="text-slate-500 text-lg">--.- %</span>
                  )}
                </div>
                <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                  Safe range: 30 - 70%
                </div>
              </div>
            </div>
          </div>

          {/* SENSOR 2: MPU6050 (/sensor/mpu) */}
          <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
              <div className="flex items-center space-x-2">
                <div className="p-1.5 rounded-lg bg-indigo-950 border border-indigo-800 text-indigo-400">
                  <Compass className="w-4 h-4 text-indigo-400" />
                </div>
                <div>
                  <h4 className="text-xs font-bold font-mono text-white">MPU6050 Motion (/sensor/mpu)</h4>
                  <span className="text-[10px] text-slate-400 font-mono">Actual Acceleration & Gyroscope</span>
                </div>
              </div>
              <span className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                displayAx !== undefined
                  ? "bg-emerald-950/80 text-emerald-400 border-emerald-800"
                  : "bg-slate-800 text-slate-400 border-slate-700"
              }`}>
                {displayAx !== undefined ? "MPU ACTIVE" : "AWAITING /sensor/mpu"}
              </span>
            </div>

            {/* Acceleration (ax, ay, az) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                <span>Acceleration (ax, ay, az):</span>
                <span className="text-cyan-300 text-[10px]">
                  {displayAx !== undefined && displayAy !== undefined && displayAz !== undefined
                    ? `Net: ${Math.sqrt(displayAx * displayAx + displayAy * displayAy + displayAz * displayAz).toFixed(2)}g`
                    : "--"}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center font-mono">
                <div className="bg-slate-900 border border-slate-800 rounded p-1.5">
                  <span className="text-[9px] text-rose-400 block font-bold">ax</span>
                  <span className="text-xs font-bold text-white">
                    {displayAx !== undefined ? `${displayAx >= 0 ? "+" : ""}${displayAx.toFixed(2)}g` : "--"}
                  </span>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded p-1.5">
                  <span className="text-[9px] text-emerald-400 block font-bold">ay</span>
                  <span className="text-xs font-bold text-white">
                    {displayAy !== undefined ? `${displayAy >= 0 ? "+" : ""}${displayAy.toFixed(2)}g` : "--"}
                  </span>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded p-1.5">
                  <span className="text-[9px] text-blue-400 block font-bold">az</span>
                  <span className="text-xs font-bold text-white">
                    {displayAz !== undefined ? `${displayAz >= 0 ? "+" : ""}${displayAz.toFixed(2)}g` : "--"}
                  </span>
                </div>
              </div>
            </div>

            {/* Gyroscope (gx, gy, gz) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                <span>Gyroscope Angular Rate (gx, gy, gz):</span>
                <span className="text-indigo-400 text-[10px]">°/s Angular Velocity</span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center font-mono">
                <div className="bg-slate-900 border border-slate-800 rounded p-1.5">
                  <span className="text-[9px] text-slate-400 block font-bold">gx</span>
                  <span className="text-xs font-bold text-slate-200">
                    {displayGx !== undefined ? `${displayGx.toFixed(1)}°/s` : "--"}
                  </span>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded p-1.5">
                  <span className="text-[9px] text-slate-400 block font-bold">gy</span>
                  <span className="text-xs font-bold text-slate-200">
                    {displayGy !== undefined ? `${displayGy.toFixed(1)}°/s` : "--"}
                  </span>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded p-1.5">
                  <span className="text-[9px] text-slate-400 block font-bold">gz</span>
                  <span className="text-xs font-bold text-slate-200">
                    {displayGz !== undefined ? `${displayGz.toFixed(1)}°/s` : "--"}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* SENSOR 3: MOTOR RPM (/sensor/rpm) */}
          <div className="md:col-span-2 bg-slate-950/80 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
              <div className="flex items-center space-x-2">
                <div className="p-1.5 rounded-lg bg-emerald-950 border border-emerald-800 text-emerald-400">
                  <Gauge className="w-4 h-4 text-emerald-400" />
                </div>
                <div>
                  <h4 className="text-xs font-bold font-mono text-white">Motor Velocity Sensor (/sensor/rpm)</h4>
                  <span className="text-[10px] text-slate-400 font-mono">Actual Motor Rotations Per Minute & Status</span>
                </div>
              </div>
              <span className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                displayRpm !== undefined && displayRpm > 0
                  ? "bg-emerald-950/80 text-emerald-400 border-emerald-800"
                  : "bg-slate-800 text-slate-400 border-slate-700"
              }`}>
                {displayRpm !== undefined ? (displayRpm > 0 ? "MOTOR SPINNING" : "MOTOR IDLE / STOPPED") : "AWAITING /sensor/rpm"}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-mono">
              <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-3">
                <span className="text-[10px] text-slate-400 flex items-center gap-1">
                  <Activity className="w-3 h-3 text-emerald-400" /> Rotational Speed (RPM)
                </span>
                <div className="text-2xl font-extrabold text-white mt-1">
                  {displayRpm !== undefined ? (
                    <>{displayRpm} <span className="text-xs text-slate-400 font-normal">RPM</span></>
                  ) : (
                    <span className="text-slate-500 text-lg">---- RPM</span>
                  )}
                </div>
                <div className="text-[10px] text-emerald-400/90 font-mono mt-0.5">
                  Formula: RPM = 3000 × (V_terminal / 12.0V) • RS-555
                </div>
              </div>

              <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-3">
                <span className="text-[10px] text-slate-400 flex items-center gap-1">
                  <Gauge className="w-3 h-3 text-cyan-400" /> Velocity Duty Cycle
                </span>
                <div className="text-2xl font-extrabold text-cyan-300 mt-1">
                  {rpmData?.speed_percent !== undefined ? (
                    <>{rpmData.speed_percent}%</>
                  ) : (
                    <>{motorState === "ON" ? motorSpeed : 0}%</>
                  )}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  PWM Pin 25: {rpmData?.pwm ?? (motorState === "ON" ? Math.round((motorSpeed / 100) * 255) : 0)} / 255
                </div>
              </div>

              {/* Motor Supply & Effective Voltage Metric Tile */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-3">
                <span className="text-[10px] text-slate-400 flex items-center gap-1">
                  <Zap className="w-3 h-3 text-amber-400" /> Motor Supply Voltage
                </span>
                <div className="text-2xl font-extrabold text-amber-300 mt-1">
                  {displaySupplyVoltage.toFixed(1)} <span className="text-xs text-slate-400 font-normal">V DC</span>
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">
                  Effective terminal: <strong className={isRunning ? "text-emerald-400" : "text-slate-500"}>{displayVoltage.toFixed(1)}V</strong> ({motorSpeed === 100 ? "MAX 100%" : `${motorSpeed}%`})
                </div>
              </div>

              <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-3">
                <span className="text-[10px] text-slate-400 flex items-center gap-1">
                  <Zap className="w-3 h-3 text-cyan-400" /> Telemetry Endpoints
                </span>
                <div className="text-xs font-bold text-slate-200 mt-1.5 flex flex-wrap items-center gap-1">
                  <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-cyan-300 text-[10px]">
                    /sensor/rpm
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-amber-300 text-[10px]">
                    /sensor/voltage
                  </span>
                </div>
                <div className="text-[10px] text-slate-500 mt-1.5">
                  Status: {rpmData?.motor_status || (motorState === "ON" ? "RUNNING" : "STOPPED")}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
