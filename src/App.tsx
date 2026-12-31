import React, { useState, useEffect, useRef } from "react";
import { SensorReading, PredictionResult, SystemStatus, AlertLog, TabType } from "./types";
import {
  fetchLatestData,
  fetchHistory,
  fetchPrediction,
  fetchSystemStatus,
  fetchAlerts,
  toggleDemoMode,
  triggerDemoScenario
} from "./services/api";
import { playSound } from "./services/sound";

import { StartupScreen } from "./components/StartupScreen";
import { Header } from "./components/Header";
import { Sidebar } from "./components/Sidebar";
import { MotorStatusCard } from "./components/MotorStatusCard";
import { MotorVisualizer } from "./components/MotorVisualizer";
import { MetricCard } from "./components/MetricCard";
import { HealthGauge } from "./components/HealthGauge";
import { AIPipelineVisualizer } from "./components/AIPipelineVisualizer";
import { SensorCharts } from "./components/SensorCharts";
import { RecentReadingsTable } from "./components/RecentReadingsTable";
import { AlertBanner } from "./components/AlertBanner";
import { SystemStatusPanel } from "./components/SystemStatusPanel";
import { ESP32ConnectionStudio } from "./components/ESP32ConnectionStudio";
import { ManualSimulator } from "./components/ManualSimulator";
import { ESP32WiFiController } from "./components/ESP32WiFiController";

export function App() {
  const [showStartup, setShowStartup] = useState(true);
  const [activeTab, setActiveTab] = useState<TabType>("overview");

  // State
  const [latestReading, setLatestReading] = useState<SensorReading | null>(null);
  const [history, setHistory] = useState<SensorReading[]>([]);
  const [prediction, setPrediction] = useState<PredictionResult | null>(null);
  const [systemStatus, setSystemStatus] = useState<SystemStatus | null>(null);
  const [alerts, setAlerts] = useState<AlertLog[]>([]);

  const lastPredictionRef = useRef<string | null>(null);

  const loadAllData = React.useCallback(async () => {
    try {
      const [latestRes, historyRes, predRes, statusRes, alertRes] = await Promise.all([
        fetchLatestData(),
        fetchHistory(60),
        fetchPrediction(),
        fetchSystemStatus(),
        fetchAlerts()
      ]);

      if (latestRes.success && latestRes.data) {
        setLatestReading(latestRes.data);
      }
      if (historyRes.success && historyRes.data) {
        setHistory(historyRes.data);
      }
      if (predRes.success) {
        const currentPred = (predRes.prediction as any) || "Healthy";
        // Sound trigger on state change
        if (lastPredictionRef.current && lastPredictionRef.current !== currentPred) {
          if (currentPred === "Fault Detected") {
            playSound("fault");
          } else if (currentPred === "Early Warning") {
            playSound("warning");
          } else if (currentPred === "Healthy") {
            playSound("healthy");
          }
        }
        lastPredictionRef.current = currentPred;

        setPrediction({
          prediction: currentPred,
          health_score: predRes.health_score ?? 100,
          model: predRes.model || "Random Forest Classifier",
          confidence: predRes.confidence ?? 0.95,
          features: predRes.features || { vibration: 0, temperature: 0 },
          explanation: predRes.explanation || "",
          timestamp: predRes.timestamp || ""
        });
      }
      if (statusRes.success) {
        setSystemStatus({
          mode: (statusRes.mode as any) || "DEMO MODE",
          scenario: (statusRes.scenario as any) || "NORMAL",
          esp32: (statusRes.esp32 as any) || "Connected",
          sensor: (statusRes.sensor as any) || "Receiving Data",
          api: (statusRes.api as any) || "Online",
          database: (statusRes.database as any) || "Connected",
          ml_model: (statusRes.ml_model as any) || "Ready",
          record_count: statusRes.record_count || 0,
          motor_command: statusRes.motor_command || "RUN",
          motor_tripped: Boolean(statusRes.motor_tripped),
          last_updated: statusRes.last_updated || null
        });
      }
      if (alertRes.success && alertRes.alerts) {
        setAlerts(alertRes.alerts);
      }
    } catch (err) {
      console.error("Failed to load telemetry:", err);
    }
  }, []);

  // Refresh interval
  useEffect(() => {
    loadAllData();
    const interval = setInterval(loadAllData, 1500);

    return () => {
      clearInterval(interval);
    };
  }, [loadAllData]);

  const handleToggleDemoMode = async (enable: boolean) => {
    await toggleDemoMode(enable);
    const res = await fetchSystemStatus();
    if (res.success && res.mode) {
      setSystemStatus((prev) => prev ? { ...prev, mode: res.mode as any } : null);
    }
  };

  const handleTriggerScenario = async (scenario: "NORMAL" | "WARNING" | "FAULT" | "STOPPED") => {
    await triggerDemoScenario(scenario);
    const [latestRes, predRes, statusRes] = await Promise.all([
      fetchLatestData(),
      fetchPrediction(),
      fetchSystemStatus()
    ]);
    if (latestRes.success && latestRes.data) setLatestReading(latestRes.data);
    if (predRes.success) {
      setPrediction({
        prediction: (predRes.prediction as any) || "Healthy",
        health_score: predRes.health_score ?? 100,
        model: predRes.model || "Random Forest Classifier",
        confidence: predRes.confidence ?? 0.95,
        features: predRes.features || { vibration: 0, temperature: 0 },
        explanation: predRes.explanation || "",
        timestamp: predRes.timestamp || ""
      });
    }
    if (statusRes.success) {
      setSystemStatus({
        mode: (statusRes.mode as any) || "DEMO MODE",
        scenario: (statusRes.scenario as any) || "NORMAL",
        esp32: (statusRes.esp32 as any) || "Connected",
        sensor: (statusRes.sensor as any) || "Receiving Data",
        api: (statusRes.api as any) || "Online",
        database: (statusRes.database as any) || "Connected",
        ml_model: (statusRes.ml_model as any) || "Ready",
        record_count: statusRes.record_count || 0,
        motor_command: statusRes.motor_command || "RUN",
        motor_tripped: Boolean(statusRes.motor_tripped),
        last_updated: statusRes.last_updated || null
      });
    }
  };

  const handleExportCsv = () => {
    window.open("/api/export/csv", "_blank");
  };

  if (showStartup) {
    return <StartupScreen onComplete={() => setShowStartup(false)} />;
  }

  const isVibAbnormal = (latestReading?.vibration ?? 0) >= 4.5;
  const isTempAbnormal = (latestReading?.temperature ?? 0) >= 45.0;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-cyan-500 selection:text-slate-950">
      {/* Header */}
      <Header
        systemStatus={systemStatus}
        onRefresh={() => window.location.reload()}
        onToggleDemoMode={handleToggleDemoMode}
        onOpenEsp32Tab={() => setActiveTab("esp32")}
      />

      {/* Main Layout Container */}
      <div className="flex-1 flex flex-col lg:flex-row max-w-7xl w-full mx-auto p-4 sm:p-6 gap-6">
        {/* Navigation Sidebar */}
        <Sidebar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          onTriggerScenario={handleTriggerScenario}
          onExportCsv={handleExportCsv}
          isDemoMode={systemStatus?.mode === "DEMO MODE"}
        />

        {/* Dynamic Content Views */}
        <main className="flex-1 space-y-6 min-w-0">
          {/* Top Priority Alert Notification */}
          <AlertBanner prediction={prediction?.prediction || latestReading?.prediction || null} />

          {/* TAB 1: OVERVIEW */}
          {activeTab === "overview" && (
            <div className="space-y-6 animate-fade-in">
              {/* Main Status Banner */}
              <MotorStatusCard reading={latestReading} prediction={prediction} />

              {/* Top 4 Core Parameter Cards Row: Speed (RPM), Temperature, Humidity, Vibration */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <MetricCard
                  title="Motor Speed (RPM)"
                  value={
                    latestReading?.rpm !== undefined
                      ? latestReading.rpm
                      : latestReading?.status === "STOPPED"
                      ? 0
                      : 2250
                  }
                  unit="RPM"
                  normalRange="2000 - 3000 RPM • RS-555 12V"
                  subtext={
                    latestReading?.status === "STOPPED"
                      ? "⚡ Supply: 12.0V DC (0.0V terminal)"
                      : `⚡ Supply: ${(latestReading?.supply_voltage ?? 12.0).toFixed(1)}V DC (${(latestReading?.voltage ?? (12.0 * ((latestReading?.motor_speed ?? 75) / 100))).toFixed(1)}V terminal)`
                  }
                  isAbnormal={
                    Boolean(latestReading?.status === "RUNNING" && (latestReading?.rpm ?? 2250) < 1500)
                  }
                  trend={latestReading?.status === "STOPPED" ? "down" : "stable"}
                  type="rpm"
                />

                <MetricCard
                  title="Motor Temperature"
                  value={latestReading ? `${latestReading.temperature.toFixed(1)}` : "32.5"}
                  unit="°C"
                  normalRange="Normal < 45.0 °C"
                  isAbnormal={latestReading ? isTempAbnormal : false}
                  trend={latestReading ? (isTempAbnormal ? "up" : "stable") : "stable"}
                  type="temperature"
                />

                <MetricCard
                  title="Relative Humidity"
                  value={latestReading?.humidity !== undefined ? `${latestReading.humidity.toFixed(1)}` : "53.0"}
                  unit="% RH"
                  normalRange="Normal 30 - 70%"
                  isAbnormal={
                    Boolean((latestReading?.humidity ?? 53.0) > 75.0 || (latestReading?.humidity ?? 53.0) < 20.0)
                  }
                  trend="stable"
                  type="humidity"
                />

                <MetricCard
                  title="Vibration (ISO 10816)"
                  value={latestReading ? `${latestReading.vibration.toFixed(2)}` : "1.85"}
                  unit="mm/s"
                  normalRange="ISO 10816 Zone A/B (< 4.5 mm/s)"
                  isAbnormal={latestReading ? isVibAbnormal : false}
                  trend={latestReading ? (isVibAbnormal ? "up" : "stable") : "stable"}
                  type="vibration"
                />
              </div>

              {/* Health Score & AI Prediction Diagnostics Row */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <HealthGauge
                  score={prediction?.health_score ?? latestReading?.health_score ?? 100}
                  prediction={prediction?.prediction || latestReading?.prediction || "Healthy"}
                />

                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-mono text-slate-400 uppercase tracking-wider font-semibold">
                      AI PREDICTION & FAULT CLASSIFIER
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-cyan-950 text-cyan-400 border border-cyan-800">
                      Random Forest Model
                    </span>
                  </div>

                  <div className="my-2">
                    <h4 className="text-xl font-bold font-mono text-white">
                      {prediction?.prediction || latestReading?.prediction || "Healthy"}
                    </h4>
                    <p className="text-[11px] text-slate-400 font-sans mt-1">
                      Model Confidence: {((prediction?.confidence || 0.95) * 100).toFixed(0)}% • ISO 10816-1 Standard Evaluation
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-800 text-[10px] font-mono text-slate-400 flex items-center justify-between">
                    <span>Feature Input Vector:</span>
                    <span className="text-cyan-300">
                      [{latestReading?.vibration ?? 1.85} mm/s, {latestReading?.temperature ?? 32.5} °C]
                    </span>
                  </div>
                </div>
              </div>

              {/* 2D Digital Twin Motor Visualizer */}
              <MotorVisualizer reading={latestReading} />

              {/* ESP32 Wi-Fi Motor Controller & Sensor Telemetry Hub */}
              <ESP32WiFiController reading={latestReading} systemStatus={systemStatus} onRefresh={loadAllData} />

              {/* AI Pipeline Architecture */}
              <AIPipelineVisualizer systemStatus={systemStatus} latestReading={latestReading} />

              {/* Real-time Sensor Charts */}
              <SensorCharts history={history} />

              {/* Telemetry Log Table */}
              <RecentReadingsTable history={history} onExportCsv={handleExportCsv} />
            </div>
          )}

          {/* TAB 2: CHARTS */}
          {activeTab === "charts" && (
            <div className="space-y-6 animate-fade-in">
              <SensorCharts history={history} />
            </div>
          )}

          {/* TAB 4: ESP32 HOT-PLUG SETUP */}
          {activeTab === "esp32" && (
            <div className="space-y-6 animate-fade-in">
              <ESP32ConnectionStudio
                isLiveMode={systemStatus?.mode === "LIVE MODE"}
                esp32Status={systemStatus?.esp32 || "Disconnected"}
              />
            </div>
          )}

          {/* TAB 5: MANUAL SENSOR SIMULATOR */}
          {activeTab === "simulator" && (
            <div className="space-y-6 animate-fade-in">
              <ManualSimulator />
            </div>
          )}

          {/* TAB 6: AI PIPELINE */}
          {activeTab === "pipeline" && (
            <div className="space-y-6 animate-fade-in">
              <AIPipelineVisualizer systemStatus={systemStatus} latestReading={latestReading} />
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl font-mono text-xs space-y-4">
                <h3 className="text-sm font-bold text-white uppercase">Random Forest Classification Logic</h3>
                <p className="text-slate-300 font-sans leading-relaxed">
                  The Python ML model evaluates sensor telemetry against a trained 100-estimator Random Forest Classifier.
                  It splits features into 3 non-overlapping condition boundaries:
                </p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="p-3 bg-emerald-950/20 border border-emerald-500/30 rounded-xl">
                    <span className="font-bold text-emerald-400 block mb-1">🟢 HEALTHY</span>
                    <span className="text-[11px] text-slate-300">Vibration &lt; 3.8 mm/s AND Temp &lt; 45.0 °C</span>
                  </div>
                  <div className="p-3 bg-amber-950/20 border border-amber-500/30 rounded-xl">
                    <span className="font-bold text-amber-400 block mb-1">🟡 EARLY WARNING</span>
                    <span className="text-[11px] text-slate-300">Vibration 3.8-9.0 mm/s OR Temp 45-65 °C</span>
                  </div>
                  <div className="p-3 bg-red-950/20 border border-red-500/30 rounded-xl">
                    <span className="font-bold text-red-400 block mb-1">🔴 FAULT DETECTED</span>
                    <span className="text-[11px] text-slate-300">Vibration &gt; 9.0 mm/s OR Temp &gt; 65.0 °C</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 7: HISTORY */}
          {activeTab === "history" && (
            <div className="space-y-6 animate-fade-in">
              <RecentReadingsTable history={history} onExportCsv={handleExportCsv} />
            </div>
          )}

          {/* TAB 8: STATUS */}
          {activeTab === "status" && (
            <div className="space-y-6 animate-fade-in">
              <SystemStatusPanel systemStatus={systemStatus} onRefresh={() => window.location.reload()} />
            </div>
          )}
        </main>
      </div>

      {/* Footer */}
      <footer className="bg-slate-900 border-t border-slate-800 py-4 px-6 mt-12 text-center text-xs font-mono text-slate-500">
        <p>AI-Based Motor Health Monitoring and Early Fault Prediction using ESP32</p>
        <p className="mt-1 text-[11px] text-slate-600">
          ESP32 + Node.js / Express + SQLite + Machine Learning (Random Forest Classifier)
        </p>
      </footer>
    </div>
  );
}

export default App;

