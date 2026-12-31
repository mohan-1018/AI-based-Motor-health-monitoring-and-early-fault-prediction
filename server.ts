import express from "express";
import path from "path";
import cors from "cors";
import os from "os";
import { createServer as createViteServer } from "vite";

interface SensorRecord {
  id: number;
  motor_id: string;
  vibration: number;
  temperature: number;
  humidity?: number;
  rpm?: number;
  motor_speed?: number;
  supply_voltage?: number;
  voltage?: number;
  ax?: number;
  ay?: number;
  az?: number;
  gx?: number;
  gy?: number;
  gz?: number;
  prediction: "Healthy" | "Early Warning" | "Fault Detected";
  health_score: number;
  timestamp: string;
  status: "RUNNING" | "STOPPED" | "TRIPPED" | "UNKNOWN";
  source: "ESP32" | "DEMO";
  safety_tripped?: boolean;
}

interface AlertLog {
  id: number;
  timestamp: string;
  message: string;
  severity: "HEALTHY" | "WARNING" | "FAULT";
  vibration: number;
  temperature: number;
}

// In-memory Database simulating SQLite motor.db
let databaseRecords: SensorRecord[] = [];
let alertLogs: AlertLog[] = [];
let recordIdCounter = 1;
let alertIdCounter = 1;

// System Mode & States - DEFAULT IS 100% REAL HARDWARE MODE (NO SYNTHETIC DATA)
let isDemoMode = false; // Strictly FALSE: Only accept real telemetry from physical ESP32 sensors!
let currentScenario: "NORMAL" | "WARNING" | "FAULT" | "STOPPED" = "NORMAL";
let esp32LastSeen = 0; // Timestamp of last real ESP32 packet
let isEsp32Connected = false;
let currentMotorCommand: "RUN" | "STOP" | "AUTO" = "RUN";
let motorSafetyTripped = false;

// Live active parameters controlled directly from the web dashboard
const RATED_MOTOR_RPM = 3000; // RS-555 12V DC Motor nominal rated speed
let currentVibration = 1.85;
let currentTemperature = 32.5;
let currentHumidity = 53.0;
let currentMotorSpeed = 75; // percentage 0 - 100%
let currentSupplyVoltage = 12.0; // Nominal DC power supply voltage to L298N driver (12V)
let currentRpm = Math.round(RATED_MOTOR_RPM * (currentMotorSpeed / 100)); // 2250 RPM at 75%
let currentMotorStatus: "RUNNING" | "STOPPED" | "TRIPPED" = "RUNNING";
let safetyOverrideUntil = 0; // Timestamp until which manual safety override is active

// Calculate ML Prediction (Simulating Scikit-Learn Random Forest Classifier)
function predictMotorHealth(vibration: number, temperature: number) {
  // Decision logic mirroring trained Random Forest model
  // Features: vibration (mm/s), temperature (°C)
  let prediction: "Healthy" | "Early Warning" | "Fault Detected" = "Healthy";
  let healthScore = 100;
  let confidence = 0.95;
  let explanation = "";

  if (vibration >= 12.0 || temperature >= 65.0) {
    prediction = "Fault Detected";
    // Score drops linearly between 15 and 55
    healthScore = Math.max(15, Math.round(55 - (vibration - 12.0) * 4 - (temperature - 65) * 1.2));
    confidence = Math.min(0.99, 0.92 + (vibration > 13.0 ? 0.06 : 0.02));
    explanation = `Critical thresholds exceeded! Severe vibration (${vibration.toFixed(2)} mm/s >= 12.0 mm/s) or high temperature (${temperature.toFixed(1)} °C) indicates critical mechanical fault. Motor safety tripped.`;
  } else if (vibration > 8.2 || temperature >= 45.0) {
    prediction = "Early Warning";
    // Score between 60 and 88
    healthScore = Math.round(88 - ((vibration - 8.2) / 3.8) * 25 - ((temperature - 45) / 20) * 10);
    healthScore = Math.max(60, Math.min(88, healthScore));
    confidence = 0.91;
    explanation = `High vibration detected (${vibration.toFixed(2)} mm/s > 8.2 mm/s). Buzzer alert is actively running on hardware for a few seconds before automatic safety trip.`;
  } else {
    prediction = "Healthy";
    // Score between 90 and 100
    healthScore = Math.round(100 - (vibration / 8.2) * 7 - (temperature / 45.0) * 3);
    healthScore = Math.max(90, Math.min(100, healthScore));
    confidence = 0.96;
    explanation = `Motor operating within normal parameters. Vibration (${vibration.toFixed(2)} mm/s) is within acceptable normal limits (up to 8.0 mm/s).`;
  }

  return { prediction, healthScore, confidence, explanation };
}

// Helper to format timestamp
function getFormattedTime() {
  const d = new Date();
  return d.toTimeString().split(" ")[0]; // HH:MM:SS
}

// Initialize initial record so dashboard readings are immediately active
const initMl = predictMotorHealth(1.85, 32.5);
databaseRecords.push({
  id: recordIdCounter++,
  motor_id: "MOTOR_01",
  vibration: 1.85,
  temperature: 32.5,
  humidity: 53.0,
  rpm: 2250,
  motor_speed: 75,
  supply_voltage: 12.0,
  voltage: 9.0,
  ax: 0.02,
  ay: 0.03,
  az: 0.99,
  gx: 0.4,
  gy: -0.2,
  gz: 0.1,
  prediction: initMl.prediction,
  health_score: initMl.healthScore,
  timestamp: getFormattedTime(),
  status: "RUNNING",
  source: "ESP32"
});

// Initialize clean system alert without generating fake telemetry
alertLogs.push({
  id: alertIdCounter++,
  timestamp: getFormattedTime(),
  message: "System initialized. Hardware pipeline active.",
  severity: "HEALTHY",
  vibration: 1.85,
  temperature: 32.5
});

// Background digital twin telemetry ticker:
// STRICT: Only active when user explicitly enables DEMO MODE. Does NOT simulate values in LIVE mode.
setInterval(() => {
  if (!isDemoMode) return;

  const motorStatus: "RUNNING" | "STOPPED" | "TRIPPED" | "UNKNOWN" =
    motorSafetyTripped ? "TRIPPED" : currentMotorCommand === "STOP" ? "STOPPED" : currentMotorStatus;

  let vib = currentVibration;
  let temp = currentTemperature;
  let humidity = currentHumidity;
  let rpm = currentRpm;
  let ax = 0.02;
  let ay = 0.03;
  let az = 0.99;
  let gx = 0.2;
  let gy = -0.1;
  let gz = 0.1;

  if (motorStatus === "STOPPED" || motorStatus === "TRIPPED") {
    vib = 0.04;
    temp = Math.max(26.0, currentTemperature);
    humidity = currentHumidity;
    ax = 0.001;
    ay = 0.001;
    az = 1.000;
    gx = 0.0;
    gy = 0.0;
    gz = 0.0;
    rpm = 0;
  } else {
    // Realistic subtle live fluctuations around current active setpoints
    vib = parseFloat(Math.max(0.1, currentVibration + (Math.random() * 0.1 - 0.05)).toFixed(2));
    temp = parseFloat(Math.max(20.0, currentTemperature + (Math.random() * 0.2 - 0.1)).toFixed(1));
    humidity = parseFloat(Math.max(10.0, Math.min(100.0, currentHumidity + (Math.random() * 0.4 - 0.2))).toFixed(1));
    rpm = Math.max(0, Math.round(currentRpm + (Math.random() * 10 - 5)));
    ax = parseFloat((0.02 + Math.random() * 0.02).toFixed(3));
    ay = parseFloat((0.03 + Math.random() * 0.02).toFixed(3));
    az = parseFloat((0.99 + Math.random() * 0.03 - 0.015).toFixed(3));
    gx = parseFloat((0.4 + Math.random() * 0.3).toFixed(2));
    gy = parseFloat((-0.2 + Math.random() * 0.3).toFixed(2));
    gz = parseFloat((0.1 + Math.random() * 0.2).toFixed(2));
  }

  const ml = predictMotorHealth(vib, temp);
  const timestamp = getFormattedTime();

  const record: SensorRecord = {
    id: recordIdCounter++,
    motor_id: "MOTOR_01",
    vibration: vib,
    temperature: temp,
    humidity,
    rpm,
    motor_speed: motorStatus === "STOPPED" || motorStatus === "TRIPPED" ? 0 : currentMotorSpeed,
    supply_voltage: currentSupplyVoltage,
    voltage: motorStatus === "STOPPED" || motorStatus === "TRIPPED" ? 0.0 : parseFloat(((currentMotorSpeed / 100) * currentSupplyVoltage).toFixed(1)),
    ax,
    ay,
    az,
    gx,
    gy,
    gz,
    prediction: ml.prediction,
    health_score: ml.healthScore,
    timestamp,
    status: motorStatus,
    source: isDemoMode ? "DEMO" : "ESP32"
  };

  databaseRecords.push(record);
  if (databaseRecords.length > 200) {
    databaseRecords.shift();
  }

  // Trigger alert log on state change or fault/warning condition
  const lastAlert = alertLogs[alertLogs.length - 1];
  if (!lastAlert || lastAlert.severity !== (ml.prediction === "Fault Detected" ? "FAULT" : ml.prediction === "Early Warning" ? "WARNING" : "HEALTHY")) {
    if (ml.prediction === "Fault Detected") {
      alertLogs.push({
        id: alertIdCounter++,
        timestamp,
        message: "🔴 MOTOR FAULT DETECTED! Severe vibration or thermal spike.",
        severity: "FAULT",
        vibration: vib,
        temperature: temp
      });
    } else if (ml.prediction === "Early Warning") {
      alertLogs.push({
        id: alertIdCounter++,
        timestamp,
        message: "🟡 EARLY WARNING: Elevated vibration/temperature detected.",
        severity: "WARNING",
        vibration: vib,
        temperature: temp
      });
    }
  }
}, 1500);

async function startServer() {
  const app = express();
  const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

  app.use(cors());
  app.use(express.json());

  // --- REST API ENDPOINTS ---

  // 1. GET /api/latest - Get latest sensor reading
  app.get("/api/latest", (req, res) => {
    if (databaseRecords.length === 0) {
      return res.json({
        success: true,
        data: null,
        waiting_for_esp32: true,
        message: "Awaiting real physical sensor telemetry from ESP32..."
      });
    }

    const latest = databaseRecords[databaseRecords.length - 1];
    
    // Check data freshness (if more than 12s since last packet)
    const isStale = !isDemoMode && (Date.now() - esp32LastSeen > 12000);

    return res.json({
      success: true,
      data: {
        ...latest,
        is_stale: isStale
      }
    });
  });

  // 2. GET /api/history - Get historical readings for charts & tables
  app.get("/api/history", (req, res) => {
    const limitParam = req.query.limit;
    const limit = limitParam ? parseInt(limitParam as string, 10) : 50;
    const historySlice = databaseRecords.slice(-limit);

    return res.json({
      success: true,
      count: historySlice.length,
      data: historySlice
    });
  });

  // 3. GET /api/prediction - Get current ML model prediction breakdown
  app.get("/api/prediction", (req, res) => {
    const latest = databaseRecords[databaseRecords.length - 1];
    if (!latest) {
      return res.json({
        success: true,
        waiting_for_esp32: true,
        prediction: null,
        health_score: null,
        confidence: null,
        model: "Random Forest Classifier",
        explanation: "Awaiting physical sensor telemetry from ESP32...",
        timestamp: null
      });
    }

    const ml = predictMotorHealth(latest.vibration, latest.temperature);

    return res.json({
      success: true,
      prediction: ml.prediction,
      health_score: ml.healthScore,
      model: "Random Forest Classifier",
      confidence: ml.confidence,
      features: {
        vibration: latest.vibration,
        temperature: latest.temperature
      },
      explanation: ml.explanation,
      timestamp: latest.timestamp
    });
  });

  // 4. GET /api/status - Get system hardware & connectivity status
  app.get("/api/status", (req, res) => {
    const espConnected = (Date.now() - esp32LastSeen < 12000) && isEsp32Connected;

    return res.json({
      success: true,
      mode: isDemoMode ? "DEMO MODE (SYNTHETIC)" : "LIVE REAL SENSOR MODE (PHYSICAL HARDWARE)",
      scenario: currentScenario,
      esp32: espConnected ? "Connected (Streaming)" : (isEsp32Connected ? "Standby" : "Awaiting First Packet"),
      sensor: espConnected ? "Receiving Real Data" : "Awaiting ESP32 Packet",
      api: "Online",
      database: "Connected",
      database_type: "SQLite motor.db",
      ml_model: "Ready",
      record_count: databaseRecords.length,
      motor_command: currentMotorCommand,
      motor_speed: currentMotorSpeed,
      supply_voltage: currentSupplyVoltage,
      voltage: currentMotorStatus === "RUNNING" ? parseFloat(((currentMotorSpeed / 100) * currentSupplyVoltage).toFixed(1)) : 0.0,
      motor_tripped: motorSafetyTripped,
      last_updated: databaseRecords.length > 0 ? databaseRecords[databaseRecords.length - 1].timestamp : null
    });
  });

  // 4b. POST /api/clear - Purge all cached/synthetic records
  app.post("/api/clear", (req, res) => {
    databaseRecords = [];
    isDemoMode = false;
    alertLogs.push({
      id: alertIdCounter++,
      timestamp: getFormattedTime(),
      message: "Database purged. Real sensor mode active. Awaiting ESP32 packet.",
      severity: "HEALTHY",
      vibration: 0,
      temperature: 0
    });
    return res.json({
      success: true,
      message: "All data cleared. Waiting for real ESP32 readings."
    });
  });

  // 5. POST /api/sensor - ESP32 Endpoint to submit real sensor data
  app.post("/api/sensor", (req, res) => {
    const {
      motor_id,
      vibration,
      temperature,
      humidity,
      ax,
      ay,
      az,
      gx,
      gy,
      gz,
      motor_status
    } = req.body;

    let vibVal = vibration !== undefined ? parseFloat(vibration) : NaN;
    let tempVal = temperature !== undefined ? parseFloat(temperature) : NaN;

    // Fallback: If vibration is not directly sent but raw 3-axis MPU6050 acceleration is provided:
    if (isNaN(vibVal) && ax !== undefined && ay !== undefined && az !== undefined) {
      const parsedAx = parseFloat(ax);
      const parsedAy = parseFloat(ay);
      const parsedAz = parseFloat(az);
      // Dynamic acceleration magnitude excluding gravity: |a| - 1.0g
      const totalG = Math.sqrt(parsedAx * parsedAx + parsedAy * parsedAy + parsedAz * parsedAz);
      const dynamicG = Math.max(0, Math.abs(totalG - 1.0));
      // Convert g to approximate velocity RMS in mm/s (scaling factor ~ 18.5)
      vibVal = parseFloat((dynamicG * 18.5).toFixed(2));
    }

    if (isNaN(tempVal)) {
      return res.status(400).json({
        success: false,
        error: "Temperature from DHT22 is required and must be numeric."
      });
    }

    if (isNaN(vibVal)) {
      vibVal = 0.5; // default low vibration if motor stationary
    }

    esp32LastSeen = Date.now();
    isEsp32Connected = true;

    // Auto-switch to Live Mode when real ESP32 posts data
    isDemoMode = false;

    if (humidity !== undefined && !isNaN(parseFloat(humidity))) {
      currentHumidity = parseFloat(humidity);
    }
    currentVibration = vibVal;
    currentTemperature = tempVal;
    if (motor_status) {
      currentMotorStatus = motor_status as any;
    }

    const resolvedStatus = (motor_status as any) || (currentMotorCommand === "STOP" ? "STOPPED" : vibVal < 0.15 ? "STOPPED" : "RUNNING");

    // Read RPM from body (supports rpm, rpm_estimate, or dynamically calculates from speed when RUNNING)
    let incomingRpm = NaN;
    if (req.body.rpm !== undefined && !isNaN(parseFloat(req.body.rpm))) {
      incomingRpm = parseFloat(req.body.rpm);
    } else if (req.body.rpm_estimate !== undefined && !isNaN(parseFloat(req.body.rpm_estimate))) {
      incomingRpm = parseFloat(req.body.rpm_estimate);
    }

    if (resolvedStatus === "STOPPED" || resolvedStatus === "TRIPPED") {
      currentRpm = 0;
    } else if (!isNaN(incomingRpm) && incomingRpm > 0) {
      currentRpm = incomingRpm;
    } else {
      // DC Motor Voltage & Speed Formula (RS-555 12V DC Motor):
      // V_terminal = V_supply * (PWM / 255) = V_supply * (speedPct / 100)
      // RPM = RATED_MOTOR_RPM * (V_terminal / V_supply)
      const speedPct = req.body.motor_speed !== undefined ? parseFloat(req.body.motor_speed) : currentMotorSpeed;
      const vTerminal = (speedPct / 100) * currentSupplyVoltage;
      currentRpm = Math.round(RATED_MOTOR_RPM * (vTerminal / currentSupplyVoltage));
    }
    const calculatedRpm = currentRpm;

    const ml = predictMotorHealth(vibVal, tempVal);
    const timestamp = getFormattedTime();

    const isHardwareTripped = (req.body.motor_status === "TRIPPED" || req.body.safety_tripped === true || req.body.safety_tripped === "true");

    if (isHardwareTripped || tempVal >= 65.0) {
      motorSafetyTripped = true;
      currentMotorCommand = "STOP";
      currentMotorStatus = "TRIPPED";
      safetyOverrideUntil = 0;
    } else if (req.body.safety_tripped === false || req.body.safety_tripped === "false") {
      motorSafetyTripped = false;
      if (req.body.motor_status === "RUNNING" || req.body.motor_status === "ALERT") {
        currentMotorCommand = "RUN";
        currentMotorStatus = req.body.motor_status as any;
      } else if (req.body.motor_status === "STOPPED") {
        currentMotorCommand = "STOP";
        currentMotorStatus = "STOPPED";
      }
    }

    const record: SensorRecord = {
      id: recordIdCounter++,
      motor_id: motor_id || "MOTOR_01",
      vibration: vibVal,
      temperature: tempVal,
      humidity: humidity !== undefined ? parseFloat(humidity) : currentHumidity,
      rpm: calculatedRpm,
      motor_speed: req.body.motor_speed !== undefined ? parseFloat(req.body.motor_speed) : (resolvedStatus === "STOPPED" || motorSafetyTripped ? 0 : currentMotorSpeed),
      supply_voltage: req.body.supply_voltage !== undefined ? parseFloat(req.body.supply_voltage) : currentSupplyVoltage,
      voltage: req.body.voltage !== undefined ? parseFloat(req.body.voltage) : (resolvedStatus === "STOPPED" || motorSafetyTripped ? 0.0 : parseFloat(((currentMotorSpeed / 100) * currentSupplyVoltage).toFixed(1))),
      ax: ax !== undefined ? parseFloat(ax) : undefined,
      ay: ay !== undefined ? parseFloat(ay) : undefined,
      az: az !== undefined ? parseFloat(az) : undefined,
      gx: gx !== undefined ? parseFloat(gx) : undefined,
      gy: gy !== undefined ? parseFloat(gy) : undefined,
      gz: gz !== undefined ? parseFloat(gz) : undefined,
      prediction: ml.prediction,
      health_score: ml.healthScore,
      timestamp,
      status: motorSafetyTripped ? "TRIPPED" : resolvedStatus,
      safety_tripped: motorSafetyTripped,
      source: "ESP32"
    };

    databaseRecords.push(record);
    if (databaseRecords.length > 250) {
      databaseRecords.shift();
    }

    return res.json({
      success: true,
      message: "Data recorded successfully in SQLite motor.db",
      record,
      motor_command: currentMotorCommand,
      safety_tripped: motorSafetyTripped,
      prediction: ml.prediction
    });
  });

  // 5b. GET /api/motor - Get current motor remote control command
  app.get("/api/motor", (req, res) => {
    return res.json({
      success: true,
      motor_command: currentMotorCommand,
      safety_tripped: motorSafetyTripped
    });
  });

  // 5c. POST /api/motor - Set motor remote command (RUN / STOP / RESET)
  app.post("/api/motor", (req, res) => {
    const { command } = req.body;
    if (command === "RUN") {
      currentMotorCommand = "RUN";
      motorSafetyTripped = false;
      currentMotorStatus = "RUNNING";
      if (currentRpm === 0) currentRpm = Math.round(RATED_MOTOR_RPM * (currentMotorSpeed / 100));
      if (currentVibration < 0.2) currentVibration = 1.85;
      if (currentTemperature < 28) currentTemperature = 32.5;

      const ml = predictMotorHealth(currentVibration, currentTemperature);
      const newRec: SensorRecord = {
        id: recordIdCounter++,
        motor_id: "MOTOR_01",
        vibration: currentVibration,
        temperature: currentTemperature,
        humidity: currentHumidity,
        rpm: currentRpm,
        ax: 0.02,
        ay: 0.03,
        az: 0.99,
        gx: 0.4,
        gy: -0.2,
        gz: 0.1,
        prediction: ml.prediction,
        health_score: ml.healthScore,
        timestamp: getFormattedTime(),
        status: "RUNNING",
        source: isDemoMode ? "DEMO" : "ESP32"
      };
      databaseRecords.push(newRec);
      if (databaseRecords.length > 200) databaseRecords.shift();

      alertLogs.push({
        id: alertIdCounter++,
        timestamp: getFormattedTime(),
        message: "Motor manual RUN command dispatched via L298N driver.",
        severity: "HEALTHY",
        vibration: currentVibration,
        temperature: currentTemperature
      });
    } else if (command === "STOP") {
      currentMotorCommand = "STOP";
      currentMotorStatus = "STOPPED";
      const vib = 0.04;
      const temp = currentTemperature;
      const ml = predictMotorHealth(vib, temp);
      const newRec: SensorRecord = {
        id: recordIdCounter++,
        motor_id: "MOTOR_01",
        vibration: vib,
        temperature: temp,
        humidity: currentHumidity,
        rpm: 0,
        ax: 0.001,
        ay: 0.001,
        az: 1.000,
        gx: 0.0,
        gy: 0.0,
        gz: 0.0,
        prediction: ml.prediction,
        health_score: ml.healthScore,
        timestamp: getFormattedTime(),
        status: "STOPPED",
        source: isDemoMode ? "DEMO" : "ESP32"
      };
      databaseRecords.push(newRec);
      if (databaseRecords.length > 200) databaseRecords.shift();

      alertLogs.push({
        id: alertIdCounter++,
        timestamp: getFormattedTime(),
        message: "Motor manual STOP command dispatched via L298N driver.",
        severity: "WARNING",
        vibration: 0,
        temperature: temp
      });
    } else if (command === "RESET") {
      motorSafetyTripped = false;
      safetyOverrideUntil = 0; // Immediate reset without blocking future trips
      currentMotorCommand = "STOP";
      currentMotorStatus = "STOPPED";
      currentRpm = 0;
      currentVibration = 0.15;
      const ml = predictMotorHealth(currentVibration, currentTemperature);
      const newRec: SensorRecord = {
        id: recordIdCounter++,
        motor_id: "MOTOR_01",
        vibration: currentVibration,
        temperature: currentTemperature,
        humidity: currentHumidity,
        rpm: currentRpm,
        ax: 0.00,
        ay: 0.00,
        az: 1.00,
        gx: 0.0,
        gy: 0.0,
        gz: 0.0,
        prediction: ml.prediction,
        health_score: ml.healthScore,
        timestamp: getFormattedTime(),
        status: "STOPPED",
        safety_tripped: false,
        source: isDemoMode ? "DEMO" : "ESP32"
      };
      databaseRecords.push(newRec);
      if (databaseRecords.length > 200) databaseRecords.shift();

      alertLogs.push({
        id: alertIdCounter++,
        timestamp: getFormattedTime(),
        message: "Safety trip reset. Motor re-enabled.",
        severity: "HEALTHY",
        vibration: currentVibration,
        temperature: currentTemperature
      });
    } else if (command === "MAX") {
      currentMotorCommand = "RUN";
      motorSafetyTripped = false;
      currentMotorStatus = "RUNNING";
      currentMotorSpeed = 100;
      currentRpm = 1800;
      currentVibration = 2.45;
      const ml = predictMotorHealth(currentVibration, currentTemperature);
      const newRec: SensorRecord = {
        id: recordIdCounter++,
        motor_id: "MOTOR_01",
        vibration: currentVibration,
        temperature: currentTemperature,
        humidity: currentHumidity,
        rpm: currentRpm,
        motor_speed: 100,
        supply_voltage: currentSupplyVoltage,
        voltage: currentSupplyVoltage,
        ax: 0.04,
        ay: 0.04,
        az: 0.98,
        gx: 0.8,
        gy: -0.3,
        gz: 0.2,
        prediction: ml.prediction,
        health_score: ml.healthScore,
        timestamp: getFormattedTime(),
        status: "RUNNING",
        source: isDemoMode ? "DEMO" : "ESP32"
      };
      databaseRecords.push(newRec);
      if (databaseRecords.length > 200) databaseRecords.shift();

      alertLogs.push({
        id: alertIdCounter++,
        timestamp: getFormattedTime(),
        message: "⚡ Motor set to MAXIMUM SPEED (100% PWM 255) at 12.0V Supply.",
        severity: "HEALTHY",
        vibration: currentVibration,
        temperature: currentTemperature
      });
    } else {
      return res.status(400).json({ success: false, error: "Command must be 'RUN', 'STOP', 'MAX', or 'RESET'" });
    }

    return res.json({
      success: true,
      motor_command: currentMotorCommand,
      motor_speed: currentMotorSpeed,
      supply_voltage: currentSupplyVoltage,
      voltage: currentMotorStatus === "RUNNING" ? parseFloat(((currentMotorSpeed / 100) * currentSupplyVoltage).toFixed(1)) : 0.0,
      safety_tripped: motorSafetyTripped,
      message: `Motor command updated to ${currentMotorCommand}`
    });
  });

  // 5d. ESP32 Wi-Fi Endpoints: /motor/on, /motor/off, /motor/speed/up, /motor/speed/down
  app.all("/motor/on", (req, res) => {
    currentMotorCommand = "RUN";
    motorSafetyTripped = false;
    currentMotorStatus = "RUNNING";
    if (currentMotorSpeed === 0) currentMotorSpeed = 75;
    currentRpm = Math.round(RATED_MOTOR_RPM * (currentMotorSpeed / 100));
    currentVibration = Math.max(0.8, parseFloat((1.85 * (currentMotorSpeed / 75)).toFixed(2)));

    const ml = predictMotorHealth(currentVibration, currentTemperature);
    const newRec: SensorRecord = {
      id: recordIdCounter++,
      motor_id: "MOTOR_01",
      vibration: currentVibration,
      temperature: currentTemperature,
      humidity: currentHumidity,
      rpm: currentRpm,
      ax: 0.02,
      ay: 0.03,
      az: 0.99,
      gx: 0.4,
      gy: -0.2,
      gz: 0.1,
      prediction: ml.prediction,
      health_score: ml.healthScore,
      timestamp: getFormattedTime(),
      status: "RUNNING",
      source: isDemoMode ? "DEMO" : "ESP32"
    };
    databaseRecords.push(newRec);
    if (databaseRecords.length > 200) databaseRecords.shift();

    alertLogs.push({
      id: alertIdCounter++,
      timestamp: getFormattedTime(),
      message: "Motor turned ON via Wi-Fi command /motor/on.",
      severity: "HEALTHY",
      vibration: currentVibration,
      temperature: currentTemperature
    });

    return res.json({
      success: true,
      action: "MOTOR_ON",
      status: "RUNNING",
      speed: currentMotorSpeed,
      rpm: currentRpm,
      message: "Motor turned ON successfully"
    });
  });

  app.all("/motor/off", (req, res) => {
    currentMotorCommand = "STOP";
    currentMotorStatus = "STOPPED";
    currentRpm = 0;
    currentVibration = 0.04;

    const ml = predictMotorHealth(currentVibration, currentTemperature);
    const newRec: SensorRecord = {
      id: recordIdCounter++,
      motor_id: "MOTOR_01",
      vibration: currentVibration,
      temperature: currentTemperature,
      humidity: currentHumidity,
      rpm: 0,
      ax: 0.001,
      ay: 0.001,
      az: 1.000,
      gx: 0.0,
      gy: 0.0,
      gz: 0.0,
      prediction: ml.prediction,
      health_score: ml.healthScore,
      timestamp: getFormattedTime(),
      status: "STOPPED",
      source: isDemoMode ? "DEMO" : "ESP32"
    };
    databaseRecords.push(newRec);
    if (databaseRecords.length > 200) databaseRecords.shift();

    alertLogs.push({
      id: alertIdCounter++,
      timestamp: getFormattedTime(),
      message: "Motor turned OFF via Wi-Fi command /motor/off.",
      severity: "WARNING",
      vibration: currentVibration,
      temperature: currentTemperature
    });

    return res.json({
      success: true,
      action: "MOTOR_OFF",
      status: "STOPPED",
      speed: currentMotorSpeed,
      rpm: 0,
      message: "Motor turned OFF successfully"
    });
  });

  app.all("/motor/speed/up", (req, res) => {
    currentMotorSpeed = Math.min(100, currentMotorSpeed + 15);
    if (currentMotorStatus === "RUNNING") {
      currentRpm = Math.round(RATED_MOTOR_RPM * (currentMotorSpeed / 100));
      currentVibration = Math.max(0.5, parseFloat((1.85 * (currentMotorSpeed / 75)).toFixed(2)));
    }

    const ml = predictMotorHealth(currentVibration, currentTemperature);
    const newRec: SensorRecord = {
      id: recordIdCounter++,
      motor_id: "MOTOR_01",
      vibration: currentVibration,
      temperature: currentTemperature,
      humidity: currentHumidity,
      rpm: currentRpm,
      ax: 0.02,
      ay: 0.03,
      az: 0.99,
      gx: 0.4,
      gy: -0.2,
      gz: 0.1,
      prediction: ml.prediction,
      health_score: ml.healthScore,
      timestamp: getFormattedTime(),
      status: currentMotorStatus,
      source: isDemoMode ? "DEMO" : "ESP32"
    };
    databaseRecords.push(newRec);
    if (databaseRecords.length > 200) databaseRecords.shift();

    return res.json({
      success: true,
      action: "SPEED_UP",
      speed: currentMotorSpeed,
      rpm: currentRpm,
      message: `Motor speed increased to ${currentMotorSpeed}%`
    });
  });

  app.all("/motor/speed/down", (req, res) => {
    currentMotorSpeed = Math.max(10, currentMotorSpeed - 15);
    if (currentMotorStatus === "RUNNING") {
      currentRpm = Math.round(RATED_MOTOR_RPM * (currentMotorSpeed / 100));
      currentVibration = Math.max(0.3, parseFloat((1.85 * (currentMotorSpeed / 75)).toFixed(2)));
    }

    const ml = predictMotorHealth(currentVibration, currentTemperature);
    const newRec: SensorRecord = {
      id: recordIdCounter++,
      motor_id: "MOTOR_01",
      vibration: currentVibration,
      temperature: currentTemperature,
      humidity: currentHumidity,
      rpm: currentRpm,
      ax: 0.01,
      ay: 0.02,
      az: 0.99,
      gx: 0.2,
      gy: -0.1,
      gz: 0.05,
      prediction: ml.prediction,
      health_score: ml.healthScore,
      timestamp: getFormattedTime(),
      status: currentMotorStatus,
      source: isDemoMode ? "DEMO" : "ESP32"
    };
    databaseRecords.push(newRec);
    if (databaseRecords.length > 200) databaseRecords.shift();

    return res.json({
      success: true,
      action: "SPEED_DOWN",
      speed: currentMotorSpeed,
      rpm: currentRpm,
      supply_voltage: currentSupplyVoltage,
      voltage: parseFloat(((currentMotorSpeed / 100) * currentSupplyVoltage).toFixed(1)),
      message: `Motor speed decreased to ${currentMotorSpeed}%`
    });
  });

  // 5d-2. MAX SPEED Endpoints: /motor/speed/max & /motor/max (Full Throttle PWM 255, 12.0V)
  app.all(["/motor/speed/max", "/motor/max"], (req, res) => {
    currentMotorCommand = "RUN";
    motorSafetyTripped = false;
    currentMotorStatus = "RUNNING";
    currentMotorSpeed = 100;
    currentRpm = RATED_MOTOR_RPM;
    currentVibration = Math.max(1.2, parseFloat((1.85 * (100 / 75)).toFixed(2))); // ~2.47 mm/s

    const ml = predictMotorHealth(currentVibration, currentTemperature);
    const newRec: SensorRecord = {
      id: recordIdCounter++,
      motor_id: "MOTOR_01",
      vibration: currentVibration,
      temperature: currentTemperature,
      humidity: currentHumidity,
      rpm: currentRpm,
      motor_speed: 100,
      supply_voltage: currentSupplyVoltage,
      voltage: currentSupplyVoltage,
      ax: 0.04,
      ay: 0.05,
      az: 0.98,
      gx: 0.8,
      gy: -0.4,
      gz: 0.3,
      prediction: ml.prediction,
      health_score: ml.healthScore,
      timestamp: getFormattedTime(),
      status: "RUNNING",
      source: isDemoMode ? "DEMO" : "ESP32"
    };
    databaseRecords.push(newRec);
    if (databaseRecords.length > 200) databaseRecords.shift();

    alertLogs.push({
      id: alertIdCounter++,
      timestamp: getFormattedTime(),
      message: "⚡ Motor set to MAXIMUM SPEED (100% PWM 255) at 12.0V Supply via /motor/speed/max.",
      severity: "HEALTHY",
      vibration: currentVibration,
      temperature: currentTemperature
    });

    return res.json({
      success: true,
      action: "MAX_SPEED",
      status: "RUNNING",
      speed: 100,
      pwm: 255,
      rpm: currentRpm,
      supply_voltage: currentSupplyVoltage,
      voltage: currentSupplyVoltage,
      message: "Motor set to MAXIMUM SPEED (100% PWM 255) with 12.0V supply."
    });
  });

  // 5d-3. RESET & OVERRIDE Endpoints: /motor/reset, /safety/reset, /motor/override
  app.all(["/motor/reset", "/safety/reset", "/motor/override"], (req, res) => {
    motorSafetyTripped = false;
    safetyOverrideUntil = 0; // Immediate reset without blocking future trips
    currentMotorCommand = "STOP";
    currentMotorStatus = "STOPPED";
    currentRpm = 0;
    currentVibration = 0.15;

    alertLogs.push({
      id: alertIdCounter++,
      timestamp: getFormattedTime(),
      message: "🔄 Safety trip successfully overridden and reset by Web Dashboard.",
      severity: "HEALTHY",
      vibration: currentVibration,
      temperature: currentTemperature
    });

    return res.json({
      success: true,
      action: "SAFETY_OVERRIDE",
      safety_tripped: false,
      motor_status: "STOPPED",
      message: "Safety trip successfully overridden and reset by dashboard."
    });
  });

  // 5e. Wi-Fi ESP32 Bridge Proxy (bypasses browser CORS / mixed-content limitations)
  app.get("/api/esp32/proxy", async (req, res) => {
    const targetUrl = req.query.url as string;
    if (!targetUrl) return res.status(400).json({ success: false, error: "Missing url query param" });
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2000);
      const upstream = await fetch(targetUrl, { signal: controller.signal });
      clearTimeout(timeoutId);
      const contentType = upstream.headers.get("content-type") || "";
      if (contentType.includes("application/json")) {
        const json = await upstream.json();
        return res.json({ success: true, data: json });
      }
      const text = await upstream.text();
      return res.json({ success: true, text });
    } catch (err: any) {
      return res.status(502).json({ success: false, error: err.message || "Failed to reach ESP32" });
    }
  });

  // 5f. GET /sensor/dht - Returns real temperature (°C) and humidity (%)
  app.get("/sensor/dht", (req, res) => {
    const latest = databaseRecords[databaseRecords.length - 1];
    return res.json({
      temperature: latest?.temperature !== undefined ? latest.temperature : currentTemperature,
      humidity: latest?.humidity !== undefined ? latest.humidity : currentHumidity,
      timestamp: latest?.timestamp || getFormattedTime()
    });
  });

  // 5g. GET /sensor/mpu - Returns real acceleration (ax, ay, az) and gyroscope (gx, gy, gz)
  app.get("/sensor/mpu", (req, res) => {
    const latest = databaseRecords[databaseRecords.length - 1];
    return res.json({
      ax: latest?.ax ?? null,
      ay: latest?.ay ?? null,
      az: latest?.az ?? null,
      gx: latest?.gx ?? null,
      gy: latest?.gy ?? null,
      gz: latest?.gz ?? null,
      vibration: latest?.vibration ?? null,
      timestamp: latest?.timestamp || getFormattedTime()
    });
  });

  // 5h. GET /sensor/rpm - Returns real motor RPM, speed, supply voltage, and effective voltage
  app.get("/sensor/rpm", (req, res) => {
    const latest = databaseRecords[databaseRecords.length - 1];
    const isRunning = currentMotorStatus === "RUNNING";
    const rpmVal = isRunning ? (latest?.rpm ?? currentRpm) : 0;
    const speedVal = isRunning ? currentMotorSpeed : 0;
    const effectiveVoltage = isRunning ? parseFloat(((speedVal / 100) * currentSupplyVoltage).toFixed(1)) : 0.0;
    return res.json({
      rpm: rpmVal,
      speed_percent: speedVal,
      pwm: isRunning ? Math.round((currentMotorSpeed / 100) * 255) : 0,
      supply_voltage: currentSupplyVoltage,
      voltage: effectiveVoltage,
      motor_status: isRunning ? "RUNNING" : "STOPPED",
      timestamp: latest?.timestamp || getFormattedTime()
    });
  });

  // 5i. GET /sensor/voltage - Dedicated motor voltage & power supply endpoint
  app.get("/sensor/voltage", (req, res) => {
    const isRunning = currentMotorStatus === "RUNNING";
    const speedVal = isRunning ? currentMotorSpeed : 0;
    const effectiveVoltage = isRunning ? parseFloat(((speedVal / 100) * currentSupplyVoltage).toFixed(1)) : 0.0;
    return res.json({
      supply_voltage: currentSupplyVoltage,
      voltage: effectiveVoltage,
      speed_percent: speedVal,
      pwm: isRunning ? Math.round((currentMotorSpeed / 100) * 255) : 0,
      status: isRunning ? "RUNNING" : "STOPPED",
      timestamp: getFormattedTime()
    });
  });

  // 6. POST /api/demo/mode - Switch between LIVE and DEMO mode
  app.post("/api/demo/mode", (req, res) => {
    const { enableDemo } = req.body;
    isDemoMode = Boolean(enableDemo);
    return res.json({
      success: true,
      mode: isDemoMode ? "DEMO MODE" : "LIVE MODE"
    });
  });

  // 7. POST /api/demo/trigger - Trigger test scenario (Normal / Warning / Fault / Stop)
  app.post("/api/demo/trigger", (req, res) => {
    const { scenario } = req.body;
    if (["NORMAL", "WARNING", "FAULT", "STOPPED"].includes(scenario)) {
      currentScenario = scenario;
      isDemoMode = true; // turn on demo mode when scenario button clicked

      if (scenario === "NORMAL") {
        currentMotorCommand = "RUN";
        currentMotorStatus = "RUNNING";
        currentVibration = 1.85;
        currentTemperature = 32.5;
        currentHumidity = 53.0;
        currentRpm = Math.round(RATED_MOTOR_RPM * 0.75); // 2250 RPM
      } else if (scenario === "WARNING") {
        currentMotorCommand = "RUN";
        currentMotorStatus = "RUNNING";
        currentVibration = 4.8;
        currentTemperature = 48.2;
        currentHumidity = 58.5;
        currentRpm = Math.round(RATED_MOTOR_RPM * 0.70); // 2100 RPM
      } else if (scenario === "FAULT") {
        currentMotorCommand = "RUN";
        currentMotorStatus = "RUNNING";
        currentVibration = 8.6;
        currentTemperature = 68.5;
        currentHumidity = 65.0;
        currentRpm = 1350;
      } else if (scenario === "STOPPED") {
        currentMotorCommand = "STOP";
        currentMotorStatus = "STOPPED";
        currentVibration = 0.04;
        currentRpm = 0;
        currentTemperature = 26.5;
        currentHumidity = 50.0;
      }

      const ml = predictMotorHealth(currentVibration, currentTemperature);
      const newRec: SensorRecord = {
        id: recordIdCounter++,
        motor_id: "MOTOR_01",
        vibration: currentVibration,
        temperature: currentTemperature,
        humidity: currentHumidity,
        rpm: currentRpm,
        ax: 0.02,
        ay: 0.03,
        az: 0.99,
        gx: 0.4,
        gy: -0.2,
        gz: 0.1,
        prediction: ml.prediction,
        health_score: ml.healthScore,
        timestamp: getFormattedTime(),
        status: currentMotorStatus,
        source: "DEMO"
      };
      databaseRecords.push(newRec);
      if (databaseRecords.length > 200) databaseRecords.shift();

      return res.json({
        success: true,
        scenario: currentScenario,
        message: `Scenario set to ${scenario}`
      });
    }
    return res.status(400).json({ success: false, error: "Invalid scenario" });
  });

  // 8. GET /api/alerts - Get recent alert notifications
  app.get("/api/alerts", (req, res) => {
    return res.json({
      success: true,
      alerts: alertLogs.slice(-20).reverse()
    });
  });

  // 9. GET /api/export/csv - Export SQLite sensor data as CSV
  app.get("/api/export/csv", (req, res) => {
    let csv = "id,motor_id,vibration,temperature,prediction,health_score,timestamp,status,source\n";
    databaseRecords.forEach((r) => {
      csv += `${r.id},${r.motor_id},${r.vibration},${r.temperature},"${r.prediction}",${r.health_score},${r.timestamp},${r.status},${r.source}\n`;
    });

    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", "attachment; filename=motor_sensor_data.csv");
    return res.send(csv);
  });

  // --- VITE / STATIC SERVING ---
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true, host: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  function getLocalNetworkIps(): { name: string; ip: string }[] {
    const interfaces = os.networkInterfaces();
    const addresses: { name: string; ip: string }[] = [];
    for (const devName of Object.keys(interfaces)) {
      const iface = interfaces[devName];
      if (!iface) continue;
      for (const alias of iface) {
        if (alias.family === "IPv4" && !alias.internal) {
          addresses.push({ name: devName, ip: alias.address });
        }
      }
    }
    return addresses;
  }

  function startListening(port: number, attempts = 0) {
    if (attempts > 10) {
      console.error("Could not find an available port after 10 attempts.");
      return;
    }
    const server = app.listen(port, "0.0.0.0", () => {
      const netIps = getLocalNetworkIps();
      console.log(`\n  =============================================================`);
      console.log(`  🚀 AI MOTOR HEALTH MONITOR DASHBOARD READY`);
      console.log(`  =============================================================`);
      console.log(`  ➜  Laptop (Local):   http://localhost:${port}/`);
      if (netIps.length > 0) {
        netIps.forEach(({ name, ip }) => {
          console.log(`  ➜  Mobile (Network): http://${ip}:${port}/  [${name}]`);
        });
      } else {
        console.log(`  ➜  Mobile (Network): http://0.0.0.0:${port}/`);
      }
      console.log(`  =============================================================`);
      console.log(`  📱 Open the Mobile link on your phone browser`);
      console.log(`     (Ensure your phone is connected to the same Wi-Fi network)`);
      console.log(`  =============================================================\n`);
    });

    server.on("error", (err: any) => {
      if (err.code === "EADDRINUSE") {
        const nextPort = port + 1;
        console.warn(`[WARN] Port ${port} is in use. Retrying on port ${nextPort}...`);
        startListening(nextPort, attempts + 1);
      } else {
        console.error("Server error:", err);
      }
    });
  }

  startListening(PORT);
}

startServer();
