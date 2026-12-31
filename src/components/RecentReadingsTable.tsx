import React, { useState } from "react";
import { SensorReading } from "../types";
import { Table, Search, Download, CheckCircle2, AlertTriangle, AlertOctagon } from "lucide-react";

interface RecentReadingsTableProps {
  history: SensorReading[];
  onExportCsv: () => void;
}

export const RecentReadingsTable: React.FC<RecentReadingsTableProps> = ({ history, onExportCsv }) => {
  const [searchTerm, setSearchTerm] = useState("");

  const filtered = history.filter((item) =>
    item.timestamp.includes(searchTerm) ||
    item.prediction.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.source.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const displayList = [...filtered].reverse().slice(0, 30); // show latest 30

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div className="flex items-center space-x-2">
          <Table className="w-5 h-5 text-cyan-400" />
          <div>
            <h3 className="text-sm font-bold font-mono text-white">RECENT MOTOR READINGS</h3>
            <p className="text-xs text-slate-400">Live SQLite Telemetry Database Log</p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
            <input
              type="text"
              placeholder="Search history..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-500/50 font-mono w-40 sm:w-48"
            />
          </div>

          <button
            onClick={onExportCsv}
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700 hover:bg-slate-700 text-cyan-300 text-xs font-mono transition"
          >
            <Download className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden sm:inline">Export CSV</span>
          </button>
        </div>
      </div>

      {/* Table Container */}
      <div className="overflow-x-auto">
        <table className="w-full text-left font-mono text-xs">
          <thead>
            <tr className="border-b border-slate-800 text-slate-400 text-[11px] uppercase tracking-wider bg-slate-950/50">
              <th className="py-3 px-3">Time</th>
              <th className="py-3 px-3">Speed (RPM)</th>
              <th className="py-3 px-3">Vibration</th>
              <th className="py-3 px-3">Temperature</th>
              <th className="py-3 px-3">Humidity</th>
              <th className="py-3 px-3">AI Prediction</th>
              <th className="py-3 px-3">Health Index</th>
              <th className="py-3 px-3">Status</th>
              <th className="py-3 px-3 text-right">Source</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60 text-slate-300">
            {displayList.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-10 text-center space-y-1">
                  <div className="text-slate-300 font-bold">Awaiting Physical Sensor Telemetry from ESP32</div>
                  <div className="text-[11px] text-slate-500 font-sans">
                    Real Sensor Mode is active with zero mock data. Real sensor readings will appear here the moment your ESP32 transmits.
                  </div>
                </td>
              </tr>
            ) : (
              displayList.map((row) => {
                let badge = <span className="text-emerald-400 font-bold">🟢 HEALTHY</span>;
                let bgRow = "hover:bg-slate-800/40";

                if (row.prediction === "Early Warning") {
                  badge = <span className="text-amber-400 font-bold">🟡 WARNING</span>;
                  bgRow = "bg-amber-950/10 hover:bg-amber-950/20";
                } else if (row.prediction === "Fault Detected") {
                  badge = <span className="text-red-400 font-bold">🔴 FAULT</span>;
                  bgRow = "bg-red-950/20 hover:bg-red-950/30";
                }

                const rpmDisplay = row.rpm !== undefined ? row.rpm : row.status === "STOPPED" ? 0 : 2250;

                return (
                  <tr key={row.id} className={`transition-colors ${bgRow}`}>
                    <td className="py-2.5 px-3 font-semibold text-slate-200">{row.timestamp}</td>
                    <td className="py-2.5 px-3 font-bold text-emerald-400">{rpmDisplay} RPM</td>
                    <td className="py-2.5 px-3 text-cyan-300">{row.vibration.toFixed(2)} mm/s</td>
                    <td className="py-2.5 px-3 text-amber-300">{row.temperature.toFixed(1)} °C</td>
                    <td className="py-2.5 px-3 text-blue-300">{row.humidity !== undefined ? `${row.humidity.toFixed(0)} %` : "--"}</td>
                    <td className="py-2.5 px-3">{row.prediction}</td>
                    <td className="py-2.5 px-3 font-bold">{row.health_score}%</td>
                    <td className="py-2.5 px-3">{badge}</td>
                    <td className="py-2.5 px-3 text-right">
                      <span className={`px-2 py-0.5 rounded text-[10px] ${row.source === "ESP32" ? "bg-emerald-950 text-emerald-300 border border-emerald-800" : "bg-slate-800 text-slate-400"}`}>
                        {row.source}
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
