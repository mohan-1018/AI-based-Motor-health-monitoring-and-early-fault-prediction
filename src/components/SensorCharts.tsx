import React, { useState } from "react";
import { SensorReading } from "../types";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
} from "chart.js";
import { Line } from "react-chartjs-2";
import { LineChart, Activity, Thermometer, Filter, RotateCw, Droplets } from "lucide-react";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

interface SensorChartsProps {
  history: SensorReading[];
}

export const SensorCharts: React.FC<SensorChartsProps> = ({ history }) => {
  const [filterRange, setFilterRange] = useState<"1m" | "5m" | "30m" | "all">("all");

  // Filter dataset according to selected time slice
  let filteredData = history;
  if (filterRange === "1m") {
    filteredData = history.slice(-20);
  } else if (filterRange === "5m") {
    filteredData = history.slice(-50);
  } else if (filterRange === "30m") {
    filteredData = history.slice(-100);
  }

  const labels = filteredData.map((d) => d.timestamp);
  const vibrationValues = filteredData.map((d) => d.vibration);
  const tempValues = filteredData.map((d) => d.temperature);
  const humidityValues = filteredData.map((d) => d.humidity ?? 53.0);
  const rpmValues = filteredData.map((d) => d.rpm !== undefined ? d.rpm : (d.status === "STOPPED" ? 0 : 2250));

  // Chart configuration for Vibration
  const vibrationChartData = {
    labels,
    datasets: [
      {
        label: "Vibration Level (mm/s)",
        data: vibrationValues,
        borderColor: "#38bdf8", // Cyan
        backgroundColor: "rgba(56, 189, 248, 0.12)",
        fill: true,
        tension: 0.35,
        pointRadius: 2,
        pointHoverRadius: 5
      },
      {
        label: "Warning Limit (3.8 mm/s)",
        data: Array(labels.length).fill(3.8),
        borderColor: "#f59e0b",
        borderDash: [4, 4],
        pointRadius: 0,
        fill: false
      },
      {
        label: "Fault Threshold (9.0 mm/s)",
        data: Array(labels.length).fill(9.0),
        borderColor: "#ef4444",
        borderDash: [4, 4],
        pointRadius: 0,
        fill: false
      }
    ]
  };

  // Chart configuration for Temperature
  const tempChartData = {
    labels,
    datasets: [
      {
        label: "Motor Temp (°C)",
        data: tempValues,
        borderColor: "#fb923c", // Orange
        backgroundColor: "rgba(251, 146, 60, 0.12)",
        fill: true,
        tension: 0.35,
        pointRadius: 2,
        pointHoverRadius: 5
      },
      {
        label: "Warning Threshold (45.0 °C)",
        data: Array(labels.length).fill(45.0),
        borderColor: "#f59e0b",
        borderDash: [4, 4],
        pointRadius: 0,
        fill: false
      },
      {
        label: "Critical Fault (65.0 °C)",
        data: Array(labels.length).fill(65.0),
        borderColor: "#ef4444",
        borderDash: [4, 4],
        pointRadius: 0,
        fill: false
      }
    ]
  };

  // Chart configuration for RPM Speed
  const rpmChartData = {
    labels,
    datasets: [
      {
        label: "Motor Speed (RPM)",
        data: rpmValues,
        borderColor: "#10b981", // Emerald
        backgroundColor: "rgba(16, 185, 129, 0.12)",
        fill: true,
        tension: 0.3,
        pointRadius: 2,
        pointHoverRadius: 5
      }
    ]
  };

  // Chart configuration for Humidity
  const humidityChartData = {
    labels,
    datasets: [
      {
        label: "Relative Humidity (% RH)",
        data: humidityValues,
        borderColor: "#3b82f6", // Blue
        backgroundColor: "rgba(59, 130, 246, 0.12)",
        fill: true,
        tension: 0.3,
        pointRadius: 2,
        pointHoverRadius: 5
      }
    ]
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    animation: {
      duration: 300
    },
    plugins: {
      legend: {
        labels: {
          color: "#94a3b8",
          font: { family: "monospace", size: 10 }
        }
      },
      tooltip: {
        backgroundColor: "#0f172a",
        titleColor: "#f8fafc",
        bodyColor: "#38bdf8",
        borderColor: "#334155",
        borderWidth: 1
      }
    },
    scales: {
      x: {
        ticks: { color: "#64748b", font: { family: "monospace", size: 9 }, maxTicksLimit: 8 },
        grid: { color: "rgba(51, 65, 85, 0.4)" }
      },
      y: {
        ticks: { color: "#64748b", font: { family: "monospace", size: 9 } },
        grid: { color: "rgba(51, 65, 85, 0.4)" }
      }
    }
  };

  if (history.length === 0) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center space-y-3 font-mono">
        <LineChart className="w-10 h-10 text-cyan-400 mx-auto animate-pulse" />
        <h3 className="text-base font-bold text-white uppercase">Awaiting Real Telemetry to Plot Sensor Charts</h3>
        <p className="text-xs text-slate-400 max-w-lg mx-auto font-sans leading-relaxed">
          Synthetic random data is <strong>turned OFF</strong>. Real-time vibration (mm/s) and temperature (°C) trend curves will begin plotting automatically as soon as your physical ESP32 streams packets to <code className="text-cyan-300">/api/sensor</code>.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Filter Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900 border border-slate-800 p-4 rounded-2xl">
        <div className="flex items-center space-x-2">
          <LineChart className="w-5 h-5 text-cyan-400" />
          <h3 className="text-sm font-bold font-mono text-white">
            REAL-TIME SENSOR TREND ANALYZER
          </h3>
        </div>

        <div className="flex items-center space-x-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs font-mono">
          <Filter className="w-3.5 h-3.5 text-slate-500 ml-1" />
          <span className="text-slate-500 mr-2 text-[10px]">Filter:</span>

          {(["1m", "5m", "30m", "all"] as const).map((r) => (
            <button
              key={r}
              onClick={() => setFilterRange(r)}
              className={`px-2.5 py-1 rounded-lg transition ${
                filterRange === r
                  ? "bg-cyan-500/20 text-cyan-400 font-bold border border-cyan-500/30"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {r === "1m" ? "1 Min" : r === "5m" ? "5 Min" : r === "30m" ? "30 Min" : "All"}
            </button>
          ))}
        </div>
      </div>

      {/* Vibration & Temperature Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Vibration Chart */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center space-x-2">
              <Activity className="w-4 h-4 text-cyan-400" />
              <h4 className="text-xs font-mono font-bold text-slate-200 uppercase">
                VIBRATION TREND (mm/s)
              </h4>
            </div>
            <span className="text-[11px] font-mono text-cyan-400 bg-cyan-950/40 px-2 py-0.5 rounded border border-cyan-500/30">
              Latest: {vibrationValues[vibrationValues.length - 1] ?? 0} mm/s
            </span>
          </div>

          <div className="h-64 w-full relative">
            <Line data={vibrationChartData} options={chartOptions} />
          </div>
        </div>

        {/* Temperature Chart */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center space-x-2">
              <Thermometer className="w-4 h-4 text-orange-400" />
              <h4 className="text-xs font-mono font-bold text-slate-200 uppercase">
                TEMPERATURE TREND (°C)
              </h4>
            </div>
            <span className="text-[11px] font-mono text-orange-400 bg-orange-950/40 px-2 py-0.5 rounded border border-orange-500/30">
              Latest: {tempValues[tempValues.length - 1] ?? 0} °C
            </span>
          </div>

          <div className="h-64 w-full relative">
            <Line data={tempChartData} options={chartOptions} />
          </div>
        </div>
      </div>
    </div>
  );
};
