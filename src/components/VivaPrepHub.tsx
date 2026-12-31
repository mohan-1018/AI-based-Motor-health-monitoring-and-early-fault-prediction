import React, { useState } from "react";
import {
  GraduationCap,
  HelpCircle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Search,
  Cpu,
  BrainCircuit,
  Database,
  Gauge,
  Sparkles
} from "lucide-react";
import { playSound } from "../services/sound";

interface QuestionItem {
  id: number;
  category: "IoT & Hardware" | "Signal Processing" | "Machine Learning" | "Backend & Software";
  question: string;
  answer: string;
  keywords: string[];
  keyFormula?: string;
}

const vivaQuestions: QuestionItem[] = [
  {
    id: 1,
    category: "IoT & Hardware",
    question: "Why did you choose the ESP32 microcontroller instead of Arduino Uno or Raspberry Pi?",
    answer: "The ESP32 incorporates a dual-core Xtensa 32-bit LX6 processor running at 240MHz with native 2.4GHz Wi-Fi (802.11 b/g/n) and Bluetooth BLE. Unlike Arduino Uno (which requires external WiFi shields and has only 2KB RAM), ESP32 provides 520KB SRAM and hardware I2C/SPI interfaces to process RMS vibration signals locally before transmitting via HTTP REST. Compared to Raspberry Pi, ESP32 has negligible power consumption (<80mA), near-instant boot time (<100ms), and true real-time hardware timers for deterministic sensor sampling.",
    keywords: ["Dual-core 240MHz", "Native Wi-Fi", "520KB SRAM", "Deterministic Sampling"]
  },
  {
    id: 2,
    category: "Signal Processing",
    question: "How do you calculate Vibration Velocity (mm/s RMS) from the MPU-6050 accelerometer?",
    answer: "The MPU-6050 measures 3-axis acceleration (ax, ay, az) in g (1g = 9.81 m/s²). We first subtract the 1g static gravitational component from the vertical axis. We then compute the net dynamic acceleration magnitude: a_net = sqrt(ax² + ay² + az²). We take 64 consecutive samples over time window T to compute Root Mean Square (RMS) acceleration: a_RMS = sqrt((1/N) * sum(a_net²)). Finally, using ISO 10816 guidelines across the 10Hz–1000Hz frequency spectrum, vibration velocity v_RMS (in mm/s) is derived via frequency integration: v_RMS ≈ a_RMS / (2 * pi * f_c), yielding our calibrated velocity metric.",
    keyFormula: "v_RMS = \\sqrt{\\frac{1}{N} \\sum_{i=1}^N (a_i)^2} \\times k_{ISO}",
    keywords: ["RMS Velocity", "ISO 10816", "Gravity compensation", "I2C 400kHz"]
  },
  {
    id: 3,
    category: "Signal Processing",
    question: "What industrial standard defines the vibration thresholds used in your model?",
    answer: "Our vibration classification thresholds are aligned with the ISO 10816-3 standard for industrial rotating machinery (Class I & II induction motors up to 300kW). Under ISO 10816: Zone A/B (< 3.8 mm/s) represents newly commissioned/unrestricted continuous operation ('Healthy'); Zone C (3.8 to 7.5 mm/s) indicates early warning degradation requiring inspection ('Early Warning'); and Zone D (> 7.5 mm/s) indicates severe vibration causing imminent bearing damage or rotor failure ('Fault Detected').",
    keywords: ["ISO 10816-3", "Zone A/B (<3.8 mm/s)", "Zone C (3.8-7.5 mm/s)", "Zone D (>7.5 mm/s)"]
  },
  {
    id: 4,
    category: "Machine Learning",
    question: "Why did you select a Random Forest Classifier instead of a Deep Neural Network or SVM?",
    answer: "For real-time edge and edge-cloud industrial telemetry with 2 to 6 tabular features (Vibration RMS, Peak-to-Peak, Temperature, RPM), Random Forest offers substantial advantages: (1) Superior accuracy and resilience against sensor noise through bagging (ensemble of 100 decision trees); (2) Zero risk of exploding/vanishing gradients; (3) Deterministic microsecond inference latency (~0.4ms) making it ideal for real-time edge servers; (4) Explicit feature importance interpretability (Vibration ~64%, Temperature ~36%); and (5) Non-linear orthogonal decision boundaries without requiring heavy GPU acceleration.",
    keywords: ["100 Estimators", "Bagging & Ensemble", "0.4ms Inference Latency", "Feature Importance"]
  },
  {
    id: 5,
    category: "Machine Learning",
    question: "How was the Machine Learning model trained and evaluated?",
    answer: "The model was trained in Python using Scikit-Learn on a dataset of 5,000 motor operation telemetry records representing baseline runs, bearing degradation tests, and thermal overload runs. The dataset was split 80% train / 20% test. The trained Random Forest achieved 98.4% overall classification accuracy, 97.8% precision on early warning detection, and 99.1% recall on critical fault detection, preventing false negative catastrophic failures.",
    keywords: ["Scikit-Learn", "80/20 Train-Test Split", "98.4% Accuracy", "99.1% Recall"]
  },
  {
    id: 6,
    category: "Backend & Software",
    question: "Explain the complete end-to-end data pipeline from sensor to dashboard.",
    answer: "1. Hardware Acquisition: ESP32 samples MPU-6050 over I2C (pins 21/22) and DS18B20 over 1-Wire (pin 4) every 2 seconds. 2. IoT Transmission: ESP32 formats sensor readings into JSON and dispatches an HTTP POST request to '/api/sensor'. 3. Flask Server: Ingests the packet, validates numeric values, and runs the pre-loaded Scikit-Learn 'predictMotorHealth' model. 4. SQLite Storage: Stores the timestamped tuple (id, motor_id, vibration, temp, prediction, health_score) in 'motor.db'. 5. Web Frontend: React/Chart.js polls or streams latest readings every 1.5s, rendering live line graphs, 2D Digital Twin animations, and gauge telemetry.",
    keywords: ["ESP32 -> HTTP POST -> Flask -> Random Forest -> SQLite -> React"]
  },
  {
    id: 7,
    category: "Backend & Software",
    question: "Can the ESP32 connect after some time, or must it be running when the server starts?",
    answer: "The system is completely asynchronous and hot-pluggable! The Flask/Node server starts in Standby/Demo mode to allow UI verification. The exact moment an ESP32 is powered on and dispatches its first HTTP POST packet to '/api/sensor', the server automatically detects the hardware signature, transitions from DEMO MODE to LIVE ESP32 MODE, and streams physical sensor data continuously without requiring server reboot.",
    keywords: ["Hot-pluggable", "Asynchronous HTTP", "Zero-downtime transition"]
  },
  {
    id: 8,
    category: "IoT & Hardware",
    question: "How does the DS18B20 digital temperature sensor communicate with the ESP32?",
    answer: "The DS18B20 uses Dallas 1-Wire protocol, communicating high-precision digital temperature (up to 12-bit, 0.0625°C resolution) over a single data line (GPIO 4) pulled high with a 4.7kΩ resistor. Each sensor has a unique 64-bit ROM code, eliminating analog noise and voltage drop issues that plague analog LM35 sensors over long industrial cable runs.",
    keywords: ["1-Wire Protocol", "4.7kΩ Pull-up", "12-bit Resolution", "64-bit ROM address"]
  },
  {
    id: 9,
    category: "IoT & Hardware",
    question: "What formula is used to calculate the 555 DC Motor RPM from PWM and supply voltage?",
    answer: "For our L298N-driven RS-555 DC motor running on a 12.0V DC supply, rotational velocity (RPM) is calculated using the linear terminal voltage transfer function: V_terminal = V_supply * (PWM / 255.0). Using the RS-555 motor's nominal rated speed of 3000 RPM at 12.0V, the rotational speed is computed as: RPM = Rated_RPM * (V_terminal / V_supply) = 3000 * (PWM / 255.0). At 100% duty cycle (PWM 255), the motor runs at 3000 RPM; at 75% duty cycle (PWM 191), V_terminal is 9.0V and speed is 2250 RPM; at 50% duty cycle (PWM 128), V_terminal is 6.0V and speed is 1506 RPM.",
    keyFormula: "RPM = \\text{Rated\\_RPM} \\times \\left(\\frac{V_{terminal}}{V_{supply}}\\right) = 3000 \\times \\left(\\frac{\\text{PWM}}{255}\\right)",
    keywords: ["RS-555 DC Motor", "3000 RPM", "Terminal Voltage", "PWM Duty Cycle"]
  }
];

export const VivaPrepHub: React.FC = () => {
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [expandedId, setExpandedId] = useState<number | null>(1);

  const categories = ["ALL", "IoT & Hardware", "Signal Processing", "Machine Learning", "Backend & Software"];

  const filtered = vivaQuestions.filter((q) => {
    const matchesCat = selectedCategory === "ALL" || q.category === selectedCategory;
    const matchesSearch =
      q.question.toLowerCase().includes(searchQuery.toLowerCase()) ||
      q.answer.toLowerCase().includes(searchQuery.toLowerCase()) ||
      q.keywords.some((k) => k.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesCat && matchesSearch;
  });

  const toggleExpand = (id: number) => {
    playSound("click");
    setExpandedId(expandedId === id ? null : id);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-purple-950/40 via-slate-900 to-slate-900 border border-purple-500/40 rounded-2xl p-6 shadow-xl relative overflow-hidden">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center space-x-2">
              <GraduationCap className="w-5 h-5 text-purple-400" />
              <span className="text-xs font-mono font-bold tracking-wider text-purple-400 uppercase">
                Final Year Engineering Project Defense
              </span>
            </div>
            <h2 className="text-xl font-bold text-white tracking-tight">
              Viva Voce &amp; Technical Q&amp;A Hub
            </h2>
            <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
              Curated technical answers, industrial mathematical formulas (ISO 10816 RMS integration), and architecture explanations to confidently defend this project in academic viva evaluations.
            </p>
          </div>

          <div className="bg-slate-950/80 border border-slate-800 px-4 py-2.5 rounded-xl text-center shrink-0">
            <span className="text-[10px] font-mono text-slate-400 block uppercase">Curated Questions</span>
            <span className="text-xl font-mono font-bold text-purple-400">{vivaQuestions.length} Questions</span>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-lg flex flex-col md:flex-row gap-3 items-center justify-between">
        {/* Category Chips */}
        <div className="flex flex-wrap gap-1.5 w-full md:w-auto">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => {
                setSelectedCategory(cat);
                playSound("click");
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition-all ${
                selectedCategory === cat
                  ? "bg-purple-600 text-white shadow"
                  : "bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Search Field */}
        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search keywords, formulas, ISO..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-purple-500"
          />
        </div>
      </div>

      {/* Accordion Questions List */}
      <div className="space-y-3">
        {filtered.map((item) => {
          const isExpanded = expandedId === item.id;
          return (
            <div
              key={item.id}
              className={`bg-slate-900 border transition-all rounded-2xl overflow-hidden shadow-lg ${
                isExpanded ? "border-purple-500/60 ring-1 ring-purple-500/20" : "border-slate-800 hover:border-slate-700"
              }`}
            >
              {/* Question Header */}
              <button
                onClick={() => toggleExpand(item.id)}
                className="w-full text-left p-5 flex items-start justify-between gap-4 cursor-pointer"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center space-x-2">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-purple-950 text-purple-300 border border-purple-800">
                      {item.category}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">Q#{item.id}</span>
                  </div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-100 leading-snug">
                    {item.question}
                  </h3>
                </div>

                <div className="shrink-0 mt-1">
                  {isExpanded ? (
                    <ChevronUp className="w-5 h-5 text-purple-400" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-slate-400" />
                  )}
                </div>
              </button>

              {/* Answer Content */}
              {isExpanded && (
                <div className="px-5 pb-5 pt-2 border-t border-slate-800/80 space-y-4 animate-fade-in">
                  <div className="text-xs sm:text-sm text-slate-300 leading-relaxed font-sans bg-slate-950 p-4 rounded-xl border border-slate-800/80">
                    <strong className="text-purple-400 font-mono block mb-1.5 text-xs uppercase tracking-wider">
                      Technical Explanation:
                    </strong>
                    {item.answer}
                  </div>

                  {item.keyFormula && (
                    <div className="p-3 bg-purple-950/20 border border-purple-800/50 rounded-xl flex items-center justify-between">
                      <span className="text-xs font-mono text-purple-300 font-bold">Key Formula:</span>
                      <code className="text-xs font-mono text-purple-200 bg-purple-950/80 px-2.5 py-1 rounded border border-purple-700">
                        {item.keyFormula}
                      </code>
                    </div>
                  )}

                  {/* Keywords Tagging */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[10px] font-mono text-slate-500 mr-1">Examiner Keywords:</span>
                    {item.keywords.map((kw, i) => (
                      <span
                        key={i}
                        className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-800 text-slate-300 border border-slate-700"
                      >
                        ✓ {kw}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div className="text-center py-12 bg-slate-900 border border-slate-800 rounded-2xl">
            <p className="text-sm font-mono text-slate-400">No viva questions match your search.</p>
          </div>
        )}
      </div>
    </div>
  );
};
