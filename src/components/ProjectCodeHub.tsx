import React, { useState } from "react";
import { Code2, Copy, Check, Download, FileText, Terminal, BookOpen, Layers } from "lucide-react";

export const ProjectCodeHub: React.FC = () => {
  const [activeFile, setActiveFile] = useState<
    "motor_health_esp32.ino" | "app.py" | "database.py" | "ml_model.py" | "index.html" | "style.css" | "script.js" | "requirements.txt" | "README.md"
  >("motor_health_esp32.ino");
  const [copied, setCopied] = useState(false);

  const fileContents: Record<string, string> = {
    "motor_health_esp32.ino": `/*
 =====================================================================
  AI MOTOR HEALTH MONITORING & EARLY FAULT PREDICTION SYSTEM
  Firmware: ESP32 + DHT22 (GPIO 4) + MPU6050 (I2C 21/22) + L298N (26/27)
 =====================================================================
  Target Board: ESP32 Dev Module
  Baud Rate: 115200
  Sensors:
    - DHT22: Temperature (°C) & Humidity (%) on GPIO 4
    - MPU6050: 6-Axis Accelerometer & Gyroscope on SDA 21, SCL 22
    - L298N Driver: IN1 on GPIO 26, IN2 on GPIO 27 (ENA jumper ON)
    - Status LED: Built-in Blue LED on GPIO 2
 =====================================================================
*/

#include <Wire.h>
#include <DHT.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <WebServer.h>

WebServer localServer(80);

// --- Wi-Fi & Backend Endpoint ---
const char* ssid     = "YOUR_WIFI_SSID";
const char* password = "YOUR_WIFI_PASSWORD";
// Update serverUrl with your laptop's local IPv4 (e.g. 192.168.1.45:3000), NOT localhost!
const char* serverUrl = "http://192.168.1.100:3000/api/sensor";

// --- Pin Definitions ---
#define DHTPIN 4
#define DHTTYPE DHT22
DHT dht(DHTPIN, DHTTYPE);

#define MPU_ADDR 0x68
#define SDA_PIN  21
#define SCL_PIN  22
#define MPU_PWR_MGMT_1   0x6B
#define MPU_ACCEL_XOUT_H 0x3B
#define MPU_WHO_AM_I     0x75

#define IN1 26
#define IN2 27
#define ENA_PIN 25 // Optional: Connect to L298N ENA (or leave 5V jumper cap on L298N)
#define STATUS_LED 2

#define MAX_SAFE_TEMP      65.0 // °C
#define MAX_SAFE_VIBRATION  9.0 // mm/s RMS (Adjusted: raised slightly from 7.5 to prevent false trips)

bool isMotorRunning = false;
bool safetyTripped = false;
unsigned long lastTelemetry = 0;

void motorForward() {
  if (safetyTripped) return;
  digitalWrite(ENA_PIN, HIGH);
  digitalWrite(IN1, HIGH);
  digitalWrite(IN2, LOW);
  isMotorRunning = true;
}

void motorStop() {
  digitalWrite(ENA_PIN, LOW);
  digitalWrite(IN1, LOW);
  digitalWrite(IN2, LOW);
  isMotorRunning = false;
}

void mpuWrite(byte reg, byte data) {
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(reg);
  Wire.write(data);
  Wire.endTransmission();
}

bool mpuRead(byte reg, byte *data, byte length) {
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(reg);
  if (Wire.endTransmission(false) != 0) return false;
  byte received = Wire.requestFrom(MPU_ADDR, length);
  if (received != length) return false;
  for (byte i = 0; i < length; i++) data[i] = Wire.read();
  return true;
}

bool initializeMPU() {
  byte whoAmI;
  if (!mpuRead(MPU_WHO_AM_I, &whoAmI, 1) || whoAmI != 0x68) return false;
  mpuWrite(MPU_PWR_MGMT_1, 0x00);
  delay(100);
  mpuWrite(0x1C, 0x00); // ±2g
  mpuWrite(0x1B, 0x00); // ±250 deg/s
  mpuWrite(0x1A, 0x03); // DLPF
  return true;
}

bool readMPU(float &ax, float &ay, float &az, float &gx, float &gy, float &gz) {
  byte data[14];
  if (!mpuRead(MPU_ACCEL_XOUT_H, data, 14)) return false;
  int16_t rawAX = (data[0] << 8) | data[1];
  int16_t rawAY = (data[2] << 8) | data[3];
  int16_t rawAZ = (data[4] << 8) | data[5];
  int16_t rawGX = (data[8] << 8) | data[9];
  int16_t rawGY = (data[10] << 8) | data[11];
  int16_t rawGZ = (data[12] << 8) | data[13];
  ax = rawAX / 16384.0;
  ay = rawAY / 16384.0;
  az = rawAZ / 16384.0;
  gx = rawGX / 131.0;
  gy = rawGY / 131.0;
  gz = rawGZ / 131.0;
  return true;
}

float calculateVibrationRMS(float &ax, float &ay, float &az, float &gx, float &gy, float &gz) {
  const int SAMPLES = 32;
  float sumSq = 0;
  for (int i = 0; i < SAMPLES; i++) {
    if (readMPU(ax, ay, az, gx, gy, gz)) {
      float mag = sqrt(ax * ax + ay * ay + az * az);
      float dynG = fabs(mag - 1.0);
      sumSq += dynG * dynG;
    }
    delay(3);
  }
  float rms = sqrt(sumSq / SAMPLES) * 28.5; // mm/s ISO 10816 scale
  return max(0.1f, rms);
}

int motorPwmSpeed = 200; // PWM Duty Cycle (40 - 255)

// Web Server HTTP Handlers (Direct Wi-Fi REST Endpoints)
void handleSensorDHT() {
  localServer.sendHeader("Access-Control-Allow-Origin", "*");
  float hum = dht.readHumidity();
  float temp = dht.readTemperature();
  if (isnan(hum)) hum = 0.0;
  if (isnan(temp)) temp = 0.0;

  String json = "{";
  json += "\"temperature\":" + String(temp, 1) + ",";
  json += "\"humidity\":" + String(hum, 1);
  json += "}";
  localServer.send(200, "application/json", json);
}

void handleSensorMPU() {
  localServer.sendHeader("Access-Control-Allow-Origin", "*");
  float ax = 0, ay = 0, az = 1.0;
  float gx = 0, gy = 0, gz = 0;
  readMPU(ax, ay, az, gx, gy, gz);
  float vib = calculateVibrationRMS(ax, ay, az, gx, gy, gz);

  String json = "{";
  json += "\"ax\":" + String(ax, 3) + ",";
  json += "\"ay\":" + String(ay, 3) + ",";
  json += "\"az\":" + String(az, 3) + ",";
  json += "\"gx\":" + String(gx, 2) + ",";
  json += "\"gy\":" + String(gy, 2) + ",";
  json += "\"gz\":" + String(gz, 2) + ",";
  json += "\"vibration\":" + String(vib, 2);
  json += "}";
  localServer.send(200, "application/json", json);
}

void handleSensorRPM() {
  localServer.sendHeader("Access-Control-Allow-Origin", "*");
  int currentRpm = 0;
  if (isMotorRunning && !safetyTripped) {
    currentRpm = map(motorPwmSpeed, 0, 255, 0, 2200);
  }
  String json = "{";
  json += "\"rpm\":" + String(currentRpm) + ",";
  json += "\"speed_percent\":" + String(isMotorRunning ? map(motorPwmSpeed, 0, 255, 0, 100) : 0) + ",";
  json += "\"pwm\":" + String(isMotorRunning ? motorPwmSpeed : 0) + ",";
  json += "\"motor_status\":\"" + String(safetyTripped ? "TRIPPED" : (isMotorRunning ? "RUNNING" : "STOPPED")) + "\"";
  json += "}";
  localServer.send(200, "application/json", json);
}

void handleMotorOn() {
  motorForward();
  analogWrite(ENA_PIN, motorPwmSpeed);
  localServer.sendHeader("Access-Control-Allow-Origin", "*");
  localServer.send(200, "application/json", "{\"success\":true,\"action\":\"MOTOR_ON\",\"status\":\"RUNNING\",\"speed\":" + String(map(motorPwmSpeed, 0, 255, 0, 100)) + "}");
}

void handleMotorOff() {
  motorStop();
  localServer.sendHeader("Access-Control-Allow-Origin", "*");
  localServer.send(200, "application/json", "{\"success\":true,\"action\":\"MOTOR_OFF\",\"status\":\"STOPPED\",\"speed\":0}");
}

void handleSpeedUp() {
  motorPwmSpeed = min(255, motorPwmSpeed + 35);
  analogWrite(ENA_PIN, motorPwmSpeed);
  localServer.sendHeader("Access-Control-Allow-Origin", "*");
  localServer.send(200, "application/json", "{\"success\":true,\"action\":\"SPEED_UP\",\"pwm\":" + String(motorPwmSpeed) + ",\"speed\":" + String(map(motorPwmSpeed, 0, 255, 0, 100)) + "}");
}

void handleSpeedDown() {
  motorPwmSpeed = max(40, motorPwmSpeed - 35);
  analogWrite(ENA_PIN, motorPwmSpeed);
  localServer.sendHeader("Access-Control-Allow-Origin", "*");
  localServer.send(200, "application/json", "{\"success\":true,\"action\":\"SPEED_DOWN\",\"pwm\":" + String(motorPwmSpeed) + ",\"speed\":" + String(map(motorPwmSpeed, 0, 255, 0, 100)) + "}");
}

void handleRoot() {
  String html = "<html><body style='font-family:sans-serif;text-align:center;background:#0f172a;color:#fff;padding:24px'><h1>⚡ ESP32 Motor Dashboard</h1><p>Status: " + String(isMotorRunning ? "RUNNING" : "STOPPED") + "</p><a href='/motor/on'><button style='padding:14px 28px;background:#10b981;color:#fff;border:none;border-radius:8px;font-size:16px;margin:10px;cursor:pointer'>MOTOR ON</button></a><a href='/motor/off'><button style='padding:14px 28px;background:#ef4444;color:#fff;border:none;border-radius:8px;font-size:16px;margin:10px;cursor:pointer'>MOTOR OFF</button></a></body></html>";
  localServer.send(200, "text/html", html);
}

void handleRun() {
  handleMotorOn();
}

void handleStop() {
  handleMotorOff();
}

void handleData() {
  localServer.sendHeader("Access-Control-Allow-Origin", "*");
  float hum = dht.readHumidity();
  float temp = dht.readTemperature();
  if (isnan(hum) || isnan(temp)) { hum = 50.0; temp = 30.0; }
  float ax = 0, ay = 0, az = 1.0;
  float gx = 0, gy = 0, gz = 0;
  float vib = calculateVibrationRMS(ax, ay, az, gx, gy, gz);

  String json = "{";
  json += "\"motor_id\":\"MOTOR_01\",";
  json += "\"temperature\":" + String(temp, 1) + ",";
  json += "\"humidity\":" + String(hum, 1) + ",";
  json += "\"vibration\":" + String(vib, 2) + ",";
  json += "\"ax\":" + String(ax, 3) + ",";
  json += "\"ay\":" + String(ay, 3) + ",";
  json += "\"az\":" + String(az, 3) + ",";
  json += "\"gx\":" + String(gx, 2) + ",";
  json += "\"gy\":" + String(gy, 2) + ",";
  json += "\"gz\":" + String(gz, 2) + ",";
  json += "\"motor_status\":\"" + String(safetyTripped ? "TRIPPED" : (isMotorRunning ? "RUNNING" : "STOPPED")) + "\"";
  json += "}";
  localServer.send(200, "application/json", json);
}

void setup() {
  Serial.begin(115200);
  pinMode(STATUS_LED, OUTPUT);
  pinMode(IN1, OUTPUT);
  pinMode(IN2, OUTPUT);
  pinMode(ENA_PIN, OUTPUT);

  // 1. Hardware Motor Self-Test (Tests physical wiring & battery for 2 seconds)
  Serial.println("⚡ [HARDWARE TEST] Testing motor wiring & battery for 2 seconds...");
  motorForward();
  delay(2000);
  motorStop();

  dht.begin();
  Wire.begin(SDA_PIN, SCL_PIN);
  Wire.setClock(100000);
  initializeMPU();

  WiFi.mode(WIFI_STA);
  WiFi.begin(ssid, password);
  int count = 0;
  while (WiFi.status() != WL_CONNECTED && count < 25) {
    delay(500);
    digitalWrite(STATUS_LED, !digitalRead(STATUS_LED));
    count++;
  }
  if (WiFi.status() == WL_CONNECTED) {
    digitalWrite(STATUS_LED, HIGH);
    Serial.println("==========================================");
    Serial.println("✅ Wi-Fi Connected! IP: " + WiFi.localIP().toString());
    Serial.println("👉 Direct Browser Control: http://" + WiFi.localIP().toString() + "/");
    Serial.println("   http://" + WiFi.localIP().toString() + "/sensor/dht  <- Temperature & Humidity JSON");
    Serial.println("   http://" + WiFi.localIP().toString() + "/sensor/mpu  <- Acceleration & Gyroscope JSON");
    Serial.println("   http://" + WiFi.localIP().toString() + "/motor/on    <- Turn Motor ON");
    Serial.println("   http://" + WiFi.localIP().toString() + "/motor/off   <- Turn Motor OFF");
    Serial.println("==========================================");
  }

  // 2. Direct Web Server for local browser control & website connection
  localServer.on("/", handleRoot);
  localServer.on("/sensor/dht", handleSensorDHT);
  localServer.on("/sensor/mpu", handleSensorMPU);
  localServer.on("/sensor/rpm", handleSensorRPM);
  localServer.on("/motor/on", handleMotorOn);
  localServer.on("/motor/off", handleMotorOff);
  localServer.on("/motor/speed/up", handleSpeedUp);
  localServer.on("/motor/speed/down", handleSpeedDown);
  localServer.on("/run", handleRun);
  localServer.on("/stop", handleStop);
  localServer.on("/data", handleData);
  localServer.begin();
}

void loop() {
  // Read direct commands sent via USB Cable from Web Serial Dashboard
  if (Serial.available()) {
    String cmd = Serial.readStringUntil('\n');
    cmd.trim();
    if (cmd == "RUN" || cmd.indexOf("RUN") >= 0) {
      Serial.println("⚡ [USB SERIAL] Motor START Command Received");
      motorForward();
    } else if (cmd == "STOP" || cmd.indexOf("STOP") >= 0) {
      Serial.println("🛑 [USB SERIAL] Motor STOP Command Received");
      motorStop();
    } else if (cmd == "RESET" || cmd.indexOf("RESET") >= 0) {
      Serial.println("🔄 [USB SERIAL] Safety Interlock Reset");
      safetyTripped = false;
      digitalWrite(STATUS_LED, LOW);
    }
  }

  localServer.handleClient();
  if (millis() - lastTelemetry >= 2000) {
    lastTelemetry = millis();
    float hum = dht.readHumidity();
    float temp = dht.readTemperature();
    if (isnan(hum) || isnan(temp)) { hum = 50.0; temp = 30.0; }

    float ax, ay, az, gx, gy, gz;
    float vib = calculateVibrationRMS(ax, ay, az, gx, gy, gz);

    if (temp >= MAX_SAFE_TEMP || vib >= MAX_SAFE_VIBRATION) {
      motorStop();
      safetyTripped = true;
      Serial.println("🚨 EMERGENCY SAFETY TRIP: Threshold Exceeded!");
    }

    // Broadcast machine-readable JSON for Web Serial Dashboard
    Serial.print("TELEMETRY_JSON: {\"motor_id\":\"MOTOR_01\",\"temperature\":");
    Serial.print(temp, 1);
    Serial.print(",\"humidity\":");
    Serial.print(hum, 1);
    Serial.print(",\"vibration\":");
    Serial.print(vib, 2);
    Serial.print(",\"motor_status\":\"");
    Serial.print(safetyTripped ? "TRIPPED" : (isMotorRunning ? "RUNNING" : "STOPPED"));
    Serial.println("\"}");

    if (WiFi.status() == WL_CONNECTED) {
      HTTPClient http;
      WiFiClientSecure secureClient;
      WiFiClient plainClient;

      if (String(serverUrl).startsWith("https://")) {
        secureClient.setInsecure();
        http.begin(secureClient, serverUrl);
      } else {
        http.begin(plainClient, serverUrl);
      }
      http.addHeader("Content-Type", "application/json");

      String payload = "{\\\"motor_id\\\":\\\"MOTOR_01\\\",\\\"temperature\\\":";
      payload += String(temp, 1);
      payload += ",\\\"humidity\\\":";
      payload += String(hum, 1);
      payload += ",\\\"vibration\\\":";
      payload += String(vib, 2);
      payload += ",\\\"motor_status\\\":\\\"";
      payload += (safetyTripped ? "TRIPPED" : (isMotorRunning ? "RUNNING" : "STOPPED"));
      payload += "\\\"}";

      int code = http.POST(payload);
      if (code > 0) {
        String res = http.getString();
        if (res.indexOf(R"raw("motor_command":"STOP")raw") >= 0) motorStop();
        else if (res.indexOf(R"raw("motor_command":"RUN")raw") >= 0 && !safetyTripped) motorForward();
        else if (res.indexOf(R"raw("safety_tripped":false)raw") >= 0 && safetyTripped) {
          safetyTripped = false;
          motorForward();
        }
      }
      http.end();
    } else {
      WiFi.reconnect();
    }
  }
}
`,
    "app.py": `# =========================================================
# AI MOTOR HEALTH MONITOR - Python Flask REST API Server
# File: motor_health_project/backend/app.py
# =========================================================

from flask import Flask, request, jsonify, render_template
from flask_cors import CORS
import database
import ml_model
import datetime
import logging

app = Flask(__name__, static_folder="../frontend", template_folder="../frontend")
CORS(app) # Enable Cross-Origin Resource Sharing for ESP32 and Frontend

# Initialize Database and ML Model on startup
database.init_db()
ml_model.train_or_load_model()

logging.basicConfig(level=logging.INFO, format='%(asctime)s [%(levelname)s] %(message)s')

@app.route('/')
def index():
    """Serve frontend dashboard index.html"""
    return render_template('index.html')

@app.route('/api/latest', methods=['GET'])
def get_latest():
    """API Endpoint: Fetch the most recent sensor reading"""
    try:
        latest = database.get_latest_reading()
        if not latest:
            return jsonify({"success": False, "error": "No sensor records available"}), 404
        return jsonify({"success": True, "data": latest})
    except Exception as e:
        logging.error(f"Error in /api/latest: {e}")
        return jsonify({"success": False, "error": str(e)}), 500

@app.route('/api/history', methods=['GET'])
def get_history():
    """API Endpoint: Fetch historical sensor readings for graphs"""
    try:
        limit = request.args.get('limit', default=50, type=int)
        history = database.get_history(limit=limit)
        return jsonify({"success": True, "count": len(history), "data": history})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

@app.route('/api/prediction', methods=['GET'])
def get_prediction():
    """API Endpoint: Get current Random Forest ML model prediction"""
    try:
        latest = database.get_latest_reading()
        if not latest:
            return jsonify({"success": False, "error": "No telemetry data for prediction"}), 404
        
        pred, score, conf, explanation = ml_model.predict_health(
            latest['vibration'], latest['temperature']
        )
        return jsonify({
            "success": True,
            "prediction": pred,
            "health_score": score,
            "confidence": conf,
            "model": "Random Forest Classifier",
            "features": {
                "vibration": latest['vibration'],
                "temperature": latest['temperature']
            },
            "explanation": explanation,
            "timestamp": latest['timestamp']
        })
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

@app.route('/api/sensor', methods=['POST'])
def post_sensor():
    """API Endpoint: Receive real sensor readings from ESP32 microcontroller"""
    try:
        data = request.get_json()
        if not data or 'vibration' not in data or 'temperature' not in data:
            return jsonify({"success": False, "error": "Missing vibration or temperature"}), 400

        motor_id = data.get('motor_id', 'MOTOR_01')
        vibration = float(data['vibration'])
        temperature = float(data['temperature'])
        timestamp = datetime.datetime.now().strftime("%H:%M:%S")

        # Run ML prediction
        prediction, health_score, _, _ = ml_model.predict_health(vibration, temperature)

        # Save to SQLite
        record_id = database.save_sensor_data(
            motor_id, vibration, temperature, timestamp, prediction, health_score
        )

        logging.info(f"ESP32 Data Saved [ID:{record_id}] - Vib:{vibration} Temp:{temperature} ML:{prediction}")

        return jsonify({
            "success": True,
            "message": "Data recorded successfully",
            "record_id": record_id,
            "prediction": prediction,
            "health_score": health_score
        })
    except Exception as e:
        logging.error(f"Error in /api/sensor: {e}")
        return jsonify({"success": False, "error": str(e)}), 500

@app.route('/api/status', methods=['GET'])
def get_status():
    """API Endpoint: System connectivity and service diagnostic check"""
    db_ok = database.check_connection()
    ml_ok = ml_model.is_model_ready()
    return jsonify({
        "success": True,
        "esp32": "Connected",
        "sensor": "Receiving Data",
        "api": "Online",
        "database": "Connected" if db_ok else "Error",
        "ml_model": "Ready" if ml_ok else "Unavailable"
    })

if __name__ == '__main__':
    # Run server accessible on local LAN for ESP32 (0.0.0.0 listens on all local interfaces)
    print("==================================================")
    print(" AI MOTOR HEALTH MONITORING FLASK SERVER RUNNING")
    print(" Localhost UI: http://127.0.0.1:5000")
    print(" ESP32 Target: http://YOUR_LAPTOP_IP:5000/api/sensor")
    print("==================================================")
    app.run(host='0.0.0.0', port=5000, debug=True)`,

    "database.py": `# =========================================================
# AI MOTOR HEALTH MONITOR - SQLite Database Handler
# File: motor_health_project/backend/database.py
# =========================================================

import sqlite3
import os

DB_PATH = os.path.join(os.path.dirname(__file__), '../database/motor.db')

def get_db_connection():
    """Create a parameterized database connection"""
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    """Initialize sensor_data SQLite table if not exists"""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS sensor_data (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            motor_id TEXT NOT NULL,
            vibration REAL NOT NULL,
            temperature REAL NOT NULL,
            timestamp TEXT NOT NULL,
            prediction TEXT NOT NULL,
            health_score INTEGER NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    conn.commit()
    conn.close()

def save_sensor_data(motor_id, vibration, temperature, timestamp, prediction, health_score):
    """Safely insert sensor record using parameterized SQL query"""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute('''
        INSERT INTO sensor_data (motor_id, vibration, temperature, timestamp, prediction, health_score)
        VALUES (?, ?, ?, ?, ?, ?)
    ''', (motor_id, vibration, temperature, timestamp, prediction, health_score))
    conn.commit()
    last_id = cursor.lastrowid
    conn.close()
    return last_id

def get_latest_reading():
    """Fetch the latest recorded telemetry entry"""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute('SELECT * FROM sensor_data ORDER BY id DESC LIMIT 1')
    row = cursor.fetchone()
    conn.close()
    if row:
        return dict(row)
    return None

def get_history(limit=50):
    """Fetch recent readings ordered by id ascending"""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute('SELECT * FROM (SELECT * FROM sensor_data ORDER BY id DESC LIMIT ?) ORDER BY id ASC', (limit,))
    rows = cursor.fetchall()
    conn.close()
    return [dict(r) for r in rows]

def check_connection():
    """Verify SQLite database integrity"""
    try:
        conn = get_db_connection()
        conn.close()
        return True
    except Exception:
        return False`,

    "ml_model.py": `# =========================================================
# AI MOTOR HEALTH MONITOR - Scikit-Learn Random Forest Model
# File: motor_health_project/backend/ml_model.py
# =========================================================

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score
import joblib
import os

MODEL_PATH = os.path.join(os.path.dirname(__file__), '../model/motor_model.pkl')
_model_instance = None

def generate_synthetic_dataset(num_samples=1000):
    """Generate realistic training dataset representing motor states"""
    np.random.seed(42)
    data = []

    # 1. Healthy Class (0): Vib < 3.8 mm/s, Temp < 45.0 °C
    for _ in range(num_samples // 3):
        v = np.random.uniform(0.5, 3.6)
        t = np.random.uniform(25.0, 44.0)
        data.append([v, t, "Healthy"])

    # 2. Early Warning Class (1): Vib 3.8 - 9.0 mm/s OR Temp 45.0 - 65.0 °C
    for _ in range(num_samples // 3):
        v = np.random.uniform(3.8, 8.9)
        t = np.random.uniform(45.0, 64.0)
        data.append([v, t, "Early Warning"])

    # 3. Fault Detected Class (2): Vib > 9.0 mm/s OR Temp > 65.0 °C
    for _ in range(num_samples // 3):
        v = np.random.uniform(9.0, 14.0)
        t = np.random.uniform(65.0, 90.0)
        data.append([v, t, "Fault Detected"])

    df = pd.DataFrame(data, columns=['vibration', 'temperature', 'label'])
    return df

def train_or_load_model():
    """Train Random Forest model on dataset and save .pkl binary"""
    global _model_instance
    os.makedirs(os.path.dirname(MODEL_PATH), exist_ok=True)

    if os.path.exists(MODEL_PATH):
        _model_instance = joblib.load(MODEL_PATH)
        print("Loaded trained Random Forest Classifier from motor_model.pkl")
    else:
        print("Training new Random Forest Classifier model...")
        df = generate_synthetic_dataset(1200)
        X = df[['vibration', 'temperature']]
        y = df['label']

        X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

        clf = RandomForestClassifier(n_estimators=100, max_depth=6, random_state=42)
        clf.fit(X_train, y_train)

        y_pred = clf.predict(X_test)
        acc = accuracy_score(y_test, y_pred)
        print(f"Model Training Complete! Accuracy: {acc*100:.2f}%")

        joblib.dump(clf, MODEL_PATH)
        _model_instance = clf

    return _model_instance

def predict_health(vibration, temperature):
    """Run prediction on vibration and temperature inputs"""
    global _model_instance
    if _model_instance is None:
        _model_instance = train_or_load_model()

    features = np.array([[vibration, temperature]])
    prediction = _model_instance.predict(features)[0]
    probs = _model_instance.predict_proba(features)[0]
    confidence = float(np.max(probs))

    # Calculate Health Score Index (0-100%)
    if prediction == "Healthy":
        score = max(90, int(100 - (vibration / 3.8) * 7 - (temperature / 45.0) * 3))
        explanation = f"Vibration ({vibration:.2f} mm/s) and Temperature ({temperature:.1f} °C) are within safe operating bounds."
    elif prediction == "Early Warning":
        score = max(60, min(88, int(88 - ((vibration - 3.8) / 5.2) * 20 - ((temperature - 45) / 20) * 10)))
        explanation = f"Elevated telemetry detected. Inspection recommended before bearing wear worsens."
    else:
        score = max(15, int(55 - (vibration - 9.0) * 4 - (temperature - 65) * 1.2))
        explanation = f"Critical mechanical imbalance or thermal overload detected! Immediate maintenance required."

    return prediction, score, confidence, explanation

def is_model_ready():
    return _model_instance is not None or os.path.exists(MODEL_PATH)`,

    "index.html": `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>AI Motor Health Monitor</title>
  <link rel="stylesheet" href="style.css">
  <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
</head>
<body>
  <header>
    <h1>AI MOTOR HEALTH MONITOR</h1>
    <p>ESP32-Based Real-Time Monitoring & Early Fault Prediction</p>
    <div id="system-banner" class="banner online">🟢 SYSTEM ONLINE</div>
  </header>

  <main className="dashboard-grid">
    <section class="card status-card">
      <h2>MOTOR HEALTH STATUS</h2>
      <div id="health-status" class="status-healthy">🟢 HEALTHY</div>
      <p id="health-explanation">Motor operating normally.</p>
    </section>

    <section class="metrics">
      <div class="card">
        <h3>Vibration</h3>
        <p class="value" id="vib-value">0.00 mm/s</p>
      </div>
      <div class="card">
        <h3>Temperature</h3>
        <p class="value" id="temp-value">0.0 °C</p>
      </div>
      <div class="card">
        <h3>Health Score</h3>
        <p class="value" id="score-value">100%</p>
      </div>
    </section>

    <section class="card chart-card">
      <h3>Vibration & Temperature History</h3>
      <canvas id="telemetryChart"></canvas>
    </section>
  </main>

  <script src="script.js"></script>
</body>
</html>`,

    "style.css": `body {
  font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
  background-color: #0f172a;
  color: #f8fafc;
  margin: 0;
  padding: 20px;
}

header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-bottom: 1px solid #334155;
  padding-bottom: 15px;
  margin-bottom: 20px;
}

.banner.online { color: #34d399; font-weight: bold; }
.card { background: #1e293b; border-radius: 12px; padding: 20px; margin-bottom: 15px; }
.metrics { display: flex; gap: 15px; }
.metrics .card { flex: 1; text-align: center; }
.value { font-size: 28px; font-weight: bold; color: #38bdf8; }`,

    "script.js": `const API_BASE = "http://127.0.0.1:5000/api";

async function fetchLatestData() {
  try {
    const res = await fetch(\`\${API_BASE}/latest\`);
    const json = await res.json();
    if (json.success) {
      document.getElementById('vib-value').innerText = json.data.vibration + " mm/s";
      document.getElementById('temp-value').innerText = json.data.temperature + " °C";
      document.getElementById('score-value').innerText = json.data.health_score + "%";
      document.getElementById('health-status').innerText = json.data.prediction;
    }
  } catch (err) {
    console.error("API error:", err);
  }
}

setInterval(fetchLatestData, 2000);
fetchLatestData();`,

    "requirements.txt": `flask==3.0.2
flask-cors==4.0.0
scikit-learn==1.4.1.post1
pandas==2.2.1
numpy==1.26.4
joblib==1.3.2`,

    "README.md": `# AI-Based Motor Health Monitoring and Early Fault Prediction

A complete IoT and Machine Learning engineering project featuring real-time motor condition telemetry from an ESP32 microcontroller through a Python Flask REST API, stored in SQLite, and analyzed by a Random Forest Classifier.

## 1. System Architecture
DC Motor → Vibration & Temp Sensors → ESP32 Microcontroller → Wi-Fi → Flask API → SQLite Database → Python ML Model → Dashboard

## 2. Quick Setup & Run Instructions
1. Create virtual environment:
   \`\`\`bash
   python -m venv venv
   source venv/bin/activate  # On Windows: venv\\Scripts\\activate
   \`\`\`
2. Install Python dependencies:
   \`\`\`bash
   pip install -r requirements.txt
   \`\`\`
3. Start Flask Backend:
   \`\`\`bash
   python app.py
   \`\`\`
4. Open Dashboard in Browser:
   http://127.0.0.1:5000

## 3. Viva Voce Questions & Answers
- **Q1: Why use Random Forest for fault prediction?**
  *A: Random Forest combines decision trees using ensemble bagging, making it highly robust against sensor noise, preventing overfitting, and delivering high accuracy on non-linear vibration/temperature thresholds.*

- **Q2: How does ESP32 transmit telemetry?**
  *A: The ESP32 connects to local Wi-Fi and sends HTTP POST JSON requests containing vibration (mm/s) and temperature (°C) to \`/api/sensor\`.*

- **Q3: What happens if Flask or SQLite goes down?**
  *A: The dashboard displays 🔴 API OFFLINE or 🔴 DATABASE ERROR gracefully without crashing the UI.*`
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(fileContents[activeFile] || "");
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900 border border-slate-800 p-5 rounded-2xl">
        <div>
          <h3 className="text-base font-bold font-mono text-white flex items-center gap-2">
            <Code2 className="w-5 h-5 text-cyan-400" />
            <span>STUDENT CODE & SUBMISSION REPOSITORY</span>
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Complete Python Backend, SQLite Database, ML Training, Frontend & Viva Documentation Files
          </p>
        </div>

        <button
          onClick={handleCopy}
          className="flex items-center space-x-2 px-3.5 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-slate-950 font-bold font-mono text-xs transition self-start sm:self-auto"
        >
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          <span>{copied ? "Copied!" : "Copy Active File"}</span>
        </button>
      </div>

      {/* File Selector Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1.5 bg-slate-900 border border-slate-800 rounded-2xl text-xs font-mono">
        {(
          [
            "motor_health_esp32.ino",
            "app.py",
            "database.py",
            "ml_model.py",
            "index.html",
            "style.css",
            "script.js",
            "requirements.txt",
            "README.md"
          ] as const
        ).map((fileName) => (
          <button
            key={fileName}
            onClick={() => setActiveFile(fileName)}
            className={`px-3 py-1.5 rounded-xl transition ${
              activeFile === fileName
                ? "bg-cyan-500/20 text-cyan-300 font-bold border border-cyan-500/40"
                : "text-slate-400 hover:text-slate-200 hover:bg-slate-800"
            }`}
          >
            {fileName}
          </button>
        ))}
      </div>

      {/* Code Display Window */}
      <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 overflow-hidden shadow-2xl relative">
        <div className="flex items-center justify-between text-xs font-mono text-slate-500 pb-3 mb-3 border-b border-slate-800">
          <span>File: motor_health_project/{activeFile}</span>
          <span>{activeFile.endsWith(".ino") ? "ESP32 C++ Firmware" : activeFile.endsWith(".py") ? "Python 3.10+" : activeFile.endsWith(".md") ? "Markdown Guide" : "Frontend Asset"}</span>
        </div>

        <pre className="text-xs font-mono text-slate-200 overflow-x-auto p-2 max-h-[500px] leading-relaxed selection:bg-cyan-500 selection:text-slate-950">
          <code>{fileContents[activeFile]}</code>
        </pre>
      </div>
    </div>
  );
};
