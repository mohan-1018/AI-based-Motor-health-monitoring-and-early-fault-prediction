export interface SensorReading {
  id: number;
  motor_id: string;
  vibration: number;
  temperature: number;
  humidity?: number;
  rpm?: number;
  motor_speed?: number;
  voltage?: number;
  supply_voltage?: number;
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
  is_stale?: boolean;
  safety_tripped?: boolean;
}

export interface PredictionResult {
  prediction: "Healthy" | "Early Warning" | "Fault Detected";
  health_score: number;
  model: string;
  confidence: number;
  features: {
    vibration: number;
    temperature: number;
  };
  explanation: string;
  timestamp: string;
}

export interface SystemStatus {
  mode: "DEMO MODE" | "LIVE MODE";
  scenario: "NORMAL" | "WARNING" | "FAULT" | "STOPPED";
  esp32: "Connected" | "Disconnected";
  sensor: "Receiving Data" | "Timeout";
  api: "Online" | "Offline";
  database: "Connected" | "Error";
  ml_model: "Ready" | "Unavailable";
  record_count: number;
  motor_command?: "RUN" | "STOP" | "AUTO";
  motor_speed?: number;
  voltage?: number;
  supply_voltage?: number;
  motor_tripped?: boolean;
  last_updated: string | null;
}

export interface AlertLog {
  id: number;
  timestamp: string;
  message: string;
  severity: "HEALTHY" | "WARNING" | "FAULT";
  vibration: number;
  temperature: number;
}

export type TabType =
  | "overview"
  | "charts"
  | "pipeline"
  | "esp32"
  | "simulator"
  | "history"
  | "status";
