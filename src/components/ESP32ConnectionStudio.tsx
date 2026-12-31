import React from "react";
import {
  Cpu,
  Wifi,
  Zap,
  Activity,
  Thermometer,
  ShieldCheck,
  Tv,
  Bell
} from "lucide-react";

interface ESP32ConnectionStudioProps {
  isLiveMode?: boolean;
  esp32Status?: string;
}

export const ESP32ConnectionStudio: React.FC<ESP32ConnectionStudioProps> = ({
  isLiveMode = false,
  esp32Status = "Disconnected"
}) => {
  const isConnected = isLiveMode || esp32Status === "Connected";

  const pinGroups = [
    {
      id: "mpu",
      title: "MPU-6050 (Vibration & IMU)",
      icon: Activity,
      borderColor: "border-cyan-800/60",
      bgColor: "bg-cyan-950/30",
      textColor: "text-cyan-400",
      desc: "Measures 3-axis acceleration, angular velocity, and ISO 10816 vibration RMS.",
      pins: [
        { pin: "VCC", to: "3.3V (ESP32)", note: "Power" },
        { pin: "GND", to: "GND (ESP32)", note: "Ground" },
        { pin: "SDA", to: "GPIO 21", note: "I2C Data (0x68)" },
        { pin: "SCL", to: "GPIO 22", note: "I2C Clock" },
        { pin: "AD0", to: "GND", note: "Address Select" }
      ]
    },
    {
      id: "l298n",
      title: "L298N Dual H-Bridge Driver",
      icon: Zap,
      borderColor: "border-amber-800/60",
      bgColor: "bg-amber-950/30",
      textColor: "text-amber-400",
      desc: "Controls RS-555 DC motor direction and PWM speed switching.",
      pins: [
        { pin: "IN1", to: "GPIO 26", note: "Motor Direction A" },
        { pin: "IN2", to: "GPIO 27", note: "Motor Direction B" },
        { pin: "ENA", to: "5V Jumper ON", note: "Speed / Enable" },
        { pin: "GND", to: "ESP32 GND", note: "Mandatory Common GND" },
        { pin: "+12V", to: "External Battery (+)", note: "Motor Supply (9-12V)" }
      ]
    },
    {
      id: "dht",
      title: "DHT11 (Temperature & Humidity)",
      icon: Thermometer,
      borderColor: "border-emerald-800/60",
      bgColor: "bg-emerald-950/30",
      textColor: "text-emerald-400",
      desc: "Monitors ambient and motor thermal spikes to detect thermal runaway.",
      pins: [
        { pin: "Pin 1 (VCC)", to: "3.3V or 5V (ESP32)", note: "Power" },
        { pin: "Pin 2 (DATA)", to: "GPIO 4", note: "Single-bus Data" },
        { pin: "Pin 3 (NC)", to: "Not Connected", note: "Unused" },
        { pin: "Pin 4 (GND)", to: "GND (ESP32)", note: "Ground" }
      ]
    },
    {
      id: "oled",
      title: "SSD1306 0.96\" I2C OLED",
      icon: Tv,
      borderColor: "border-purple-800/60",
      bgColor: "bg-purple-950/30",
      textColor: "text-purple-400",
      desc: "Displays real-time hardware status, IP, RPM, and emergency trip notices.",
      pins: [
        { pin: "VCC", to: "3.3V (ESP32)", note: "Power" },
        { pin: "GND", to: "GND (ESP32)", note: "Ground" },
        { pin: "SDA", to: "GPIO 21", note: "Shared I2C Data (0x3C)" },
        { pin: "SCL", to: "GPIO 22", note: "Shared I2C Clock" }
      ]
    },
    {
      id: "buzzer",
      title: "Buzzer & Status LED",
      icon: Bell,
      borderColor: "border-rose-800/60",
      bgColor: "bg-rose-950/30",
      textColor: "text-rose-400",
      desc: "Acoustic alarm and visual strobe during fault trips and overheat events.",
      pins: [
        { pin: "Buzzer (+)", to: "GPIO 14", note: "Active Buzzer Signal" },
        { pin: "Buzzer (-)", to: "GND", note: "Ground" },
        { pin: "Status LED", to: "GPIO 2", note: "Onboard ESP32 LED" }
      ]
    },
    {
      id: "motor",
      title: "RS-555 12V DC Motor",
      icon: Cpu,
      borderColor: "border-blue-800/60",
      bgColor: "bg-blue-950/30",
      textColor: "text-blue-400",
      desc: "Industrial drive unit calibrated to 3000 RPM loaded operating speed at 12V.",
      pins: [
        { pin: "Terminal 1", to: "L298N OUT1", note: "Motor Lead A" },
        { pin: "Terminal 2", to: "L298N OUT2", note: "Motor Lead B" },
        { pin: "Rated RPM", to: "3000 RPM (Loaded)", note: "Formula Scaled" }
      ]
    }
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center space-x-3.5">
          <div className="p-3 rounded-xl bg-cyan-950 border border-cyan-800 text-cyan-400">
            <Cpu className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-bold font-mono text-white uppercase tracking-wide">
              ESP32 Hardware Pinout &amp; Wiring Map
            </h2>
            <p className="text-xs text-slate-400 font-mono mt-0.5">
              Verified wiring schematic for RS-555 Motor, MPU-6050, DHT11, OLED, and L298N Driver
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className={`px-3 py-1 rounded-lg text-xs font-mono font-bold border flex items-center gap-1.5 ${
            isConnected
              ? "bg-emerald-950 text-emerald-300 border-emerald-700 animate-pulse"
              : "bg-slate-950 text-slate-400 border-slate-800"
          }`}>
            <Wifi className="w-3.5 h-3.5" />
            <span>{isConnected ? "ESP32: LIVE LINK" : "ESP32: STANDBY"}</span>
          </span>
        </div>
      </div>

      {/* Pinout Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {pinGroups.map((group) => {
          const Icon = group.icon;
          return (
            <div
              key={group.id}
              className={`bg-slate-900/90 border ${group.borderColor} rounded-2xl p-5 shadow-lg flex flex-col justify-between space-y-4`}
            >
              <div>
                <div className="flex items-center space-x-2.5 mb-2">
                  <div className={`p-2 rounded-xl ${group.bgColor} border ${group.borderColor} ${group.textColor}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <h3 className="text-xs font-bold font-mono text-white uppercase tracking-wide">
                    {group.title}
                  </h3>
                </div>
                <p className="text-[11px] text-slate-400 font-sans leading-relaxed mb-3">
                  {group.desc}
                </p>

                <div className="bg-slate-950/80 rounded-xl border border-slate-800/80 p-3 space-y-2">
                  {group.pins.map((p, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between text-xs font-mono border-b border-slate-800/40 pb-1 last:border-0 last:pb-0"
                    >
                      <span className="text-slate-300 font-semibold">{p.pin}</span>
                      <div className="text-right">
                        <span className={`${group.textColor} font-bold`}>{p.to}</span>
                        {p.note && (
                          <span className="text-[10px] text-slate-500 block">{p.note}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Safety & Quick Checklist */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-3">
        <div className="flex items-center space-x-2 text-amber-400 font-mono font-bold text-xs uppercase">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Essential Hardware Rules</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs font-mono text-slate-300">
          <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800 space-y-1">
            <span className="text-cyan-400 font-bold block">1. Common GND Reference</span>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              ESP32 GND must be wired to L298N GND so the 3.3V logic signals from GPIO 26 &amp; 27 have a shared ground reference.
            </p>
          </div>
          <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800 space-y-1">
            <span className="text-amber-400 font-bold block">2. External 12V Power</span>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Connect external 9V-12V battery power directly to the L298N screw terminal. ESP32 3.3V/5V cannot power a DC motor.
            </p>
          </div>
          <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800 space-y-1">
            <span className="text-emerald-400 font-bold block">3. Shared I2C Bus</span>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              MPU-6050 (0x68) and OLED (0x3C) share SDA (GPIO 21) and SCL (GPIO 22) simultaneously without any address conflict.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
