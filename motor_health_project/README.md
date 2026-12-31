# AI-Based Motor Health Monitoring and Early Fault Prediction

A complete IoT and Machine Learning engineering project featuring real-time motor condition telemetry from an ESP32 microcontroller through a local Python Flask REST API, stored in SQLite, and analyzed by a Random Forest Classifier.

## 1. Project Architecture Flow
```text
DC Motor
  ↓
Vibration Sensor (SW-420 / MPU6050) + Temperature Sensor (DS18B20 / DHT11)
  ↓
ESP32 Microcontroller
  ↓
Wi-Fi Local Network
  ↓
Python Flask REST API (app.py)
  ↓
SQLite Local Database (database/motor.db)
  ↓
Python Machine Learning Model (Random Forest Classifier in ml_model.py)
  ↓
Prediction Classification (Healthy / Early Warning / Fault)
  ↓
Web Dashboard (Real-Time UI)
```

## 2. Directory Structure
```text
motor_health_project/
├── backend/
│   ├── app.py           # Flask REST API endpoints
│   ├── database.py      # SQLite database table management
│   ├── ml_model.py      # Random Forest ML trainer and predictor
│   └── requirements.txt # Python package dependencies
├── database/
│   └── motor.db         # SQLite telemetry database file
├── model/
│   └── motor_model.pkl  # Trained Scikit-Learn Random Forest model
├── frontend/
│   ├── index.html       # Dashboard HTML5 interface
│   ├── style.css        # Modern industrial dark theme CSS3
│   └── script.js        # API polling and Chart.js graph updating
└── README.md            # Comprehensive project documentation & viva guide
```

## 3. Installation & Local Setup

### Step 1: Create Virtual Environment
```bash
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
```

### Step 2: Install Python Dependencies
```bash
pip install -r backend/requirements.txt
```

### Step 3: Run Flask Server
```bash
cd backend
python app.py
```

### Step 4: Open Dashboard
Open browser at: `http://127.0.0.1:5000`

---

## 4. Hardware Wiring & ESP32 Code Setup

### Hardware Components Required:
1. ESP32 Development Board
2. Vibration Sensor Module (SW-420 or MPU6050 accelerometer)
3. Temperature Sensor (DS18B20 or DHT11)
4. DC Motor / 12V Motor
5. Breadboard and Jumper Wires

### Sample ESP32 Arduino C++ Code Snippet:
```cpp
#include <WiFi.h>
#include <HTTPClient.h>

const char* ssid = "YOUR_WIFI_SSID";
const char* password = "YOUR_WIFI_PASSWORD";
const char* serverName = "http://192.168.1.100:5000/api/sensor"; // Your laptop IP address

void setup() {
  Serial.begin(115200);
  WiFi.begin(ssid, password);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\nWi-Fi Connected!");
}

void loop() {
  if (WiFi.status() == WL_CONNECTED) {
    HTTPClient http;
    http.begin(serverName);
    http.addHeader("Content-Type", "application/json");

    float vibration = analogRead(34) * (10.0 / 4095.0); // Sample vibration
    float temperature = 31.5 + (random(-10, 10) / 10.0);  // Sample temperature

    String json = "{\"motor_id\":\"MOTOR_01\",\"vibration\":" + String(vibration) + ",\"temperature\":" + String(temperature) + "}";
    int httpResponseCode = http.POST(json);

    Serial.print("HTTP Response code: ");
    Serial.println(httpResponseCode);
    http.end();
  }
  delay(2000);
}
```

---

## 5. Viva Voce Questions & Easy Answers

- **Q1: What is the main objective of this project?**
  *A: To build a real-time condition monitoring system for electric motors that uses IoT sensors to collect telemetry and Machine Learning to detect early fault patterns before catastrophic failure.*

- **Q2: Why use a Random Forest Classifier instead of a simple threshold script?**
  *A: Random Forest combines multiple decision trees using ensemble bagging. It handles multi-parameter interaction between vibration and temperature smoothly, resists sensor noise, and provides high classification accuracy without overfitting.*

- **Q3: How does data flow from ESP32 to the Dashboard?**
  *A: The ESP32 collects vibration and temperature, formats them into JSON, and sends an HTTP POST request over Wi-Fi to Flask's `/api/sensor` endpoint. Flask runs the ML model, saves the record to SQLite, and serves the result to the dashboard.*

- **Q4: Why is SQLite used for the database?**
  *A: SQLite is a lightweight, serverless relational database stored as a local file (`motor.db`), perfect for embedded IoT prototypes and localhost academic demonstrations.*

- **Q5: How does the dashboard update without refreshing the web page?**
  *A: The frontend uses asynchronous JavaScript `fetch()` polling every 1.5–2 seconds to query `/api/latest` and dynamically updates the DOM elements and Chart.js trend graphs.*

---

## 6. Demonstration Scripts for Viva / Presentation

### 2-Minute Project Pitch:
> "Respected External Examiner, our project is an AI-Based Motor Health Monitoring and Early Fault Prediction System. Electric motors in factories often fail unexpectedly due to bearing wear or thermal overload, causing expensive downtime. In our prototype, an ESP32 microcontroller measures motor vibration and temperature. The sensor readings travel over Wi-Fi to a local Python Flask API, where they are logged in a SQLite database and evaluated by a Scikit-Learn Random Forest Classifier. The model instantly classifies the motor state as Healthy, Early Warning, or Fault Detected, and calculates a Motor Health Score percentage. The web dashboard visualizes the 2D motor digital twin, live trend graphs, and alert banners in real time without refreshing the page."

### 5-Minute Detailed Project Walkthrough:
> "Good morning/afternoon. Today we present our final year engineering project.
> 
> **1. Problem Statement**: Industrial motors account for over 60% of manufacturing electrical energy consumption. Sudden mechanical faults like rotor imbalance or bearing friction lead to heavy equipment loss.
> 
> **2. System Architecture**: Our system has four core layers:
> - *Hardware Layer*: ESP32 microcontroller interfaced with SW-420 vibration sensor and DS18B20 temperature sensor attached to motor housing.
> - *Communication & Server Layer*: Python Flask REST API receiving telemetry JSON payloads at `/api/sensor`.
> - *Storage & ML Layer*: SQLite relational database (`motor.db`) providing historical persistence, coupled with a 100-tree Random Forest Classifier model trained on vibration and thermal feature vectors.
> - *Presentation Layer*: A responsive dashboard built with HTML5, CSS3, JavaScript, and Chart.js featuring animated 2D motor digital twin, health gauge, and alert banners.
> 
> **3. Live Demonstration**:
> - When the motor runs normally, vibration stays around 2.1 mm/s and temperature around 31°C. The dashboard displays a green HEALTHY badge and 95% health score.
> - When we simulate abnormal bearing friction in Demo Mode, vibration rises above 4.5 mm/s. The Random Forest model instantly shifts the state to yellow EARLY WARNING and issues an alert.
> - Under severe simulated fault conditions (>7.5 mm/s), the model triggers a red FAULT DETECTED status, slows the motor animation, and logs the fault event into SQLite."
