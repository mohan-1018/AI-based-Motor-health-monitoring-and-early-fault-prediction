# ⚡ AI-Based Motor Health Monitoring & Early Fault Prediction

An end-to-end **IoT + Machine Learning** predictive maintenance system that monitors DC motor vibration, temperature, humidity, and speed in real time using an **ESP32**, classifies motor health (**Healthy / Warning / Fault**), renders a **2D Digital Twin Web Dashboard**, and triggers an autonomous **hardware safety cutoff & buzzer alarm** before failure occurs.

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![License: MIT](https://img.shields.io/badge/License-MIT-10B981?logo=opensourceinitiative&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)
![ESP32](https://img.shields.io/badge/ESP32-Arduino_C%2B%2B-00979D?logo=arduino&logoColor=white)
![Python](https://img.shields.io/badge/Python-Flask_%2B_Random_Forest-3776AB?logo=python&logoColor=white)

---

## 🖼️ Project Posters

<table>
  <tr>
    <td align="center" width="50%">
      <img src="project_poster.jpg" alt="Technical Exhibition Poster" width="100%" /><br />
      <sub><b>Technical Exhibition Poster</b></sub>
    </td>
    <td align="center" width="50%">
      <img src="expo_poster_school_friendly.jpg" alt="Expo Educational Poster" width="100%" /><br />
      <sub><b>College Expo Poster (Student-Friendly)</b></sub>
    </td>
  </tr>
</table>

---

## ✨ Key Features

- **Real-Time IoT Telemetry:** ESP32 reads **MPU6050** (vibration) and **DHT22** (temperature & humidity) and streams JSON telemetry over Wi-Fi every ~2 seconds.
- **Live Web Dashboard & 2D Digital Twin:** Interactive React + Chart.js dashboard with animated motor visuals, live RPM/voltage indicators, health score gauge, ISO 10816 vibration zones, trend charts, and CSV exportable telemetry logs.
- **Remote Motor Control:** Turn the **RS-555 12V DC motor** ON/OFF, step speed UP/DOWN, or trigger MAX speed directly over Wi-Fi via the ESP32 local HTTP server (`L298N` PWM).
- **Random Forest Fault Prediction:** 100-tree Scikit-Learn Random Forest model classifies motor condition into **Healthy**, **Early Warning**, or **Fault Detected** (`motor_health_project/backend/ml_model.py`).
- **Autonomous Safety Interlock & Alerts:**
  - Warning buzzer alert when vibration exceeds **8.0 mm/s RMS** (3-second alert window before auto-trip)
  - Critical vibration trip threshold: **12.0 mm/s RMS**
  - Over-temperature immediate cutoff: **> 65.0 °C**
  - Local **0.96" SSD1306 OLED** status display & **Passive Buzzer** alarm
- **Built-in Demo / Simulator Mode:** Test warning and fault scenarios directly from the dashboard even without live hardware attached.

---

## 🏗️ System Architecture

```text
RS-555 12V DC Motor
        │
        ├── MPU6050 (3-Axis Vibration) ──┐
        └── DHT22 (Temp & Humidity)    ──┤
                                         ▼
                                 ESP32 (Wi-Fi Edge)
                      ┌──────────────────┴──────────────────┐
                      ▼                                     ▼
        Local Protection & UI                   Wi-Fi HTTP REST API
    (L298N Cutoff, Buzzer, OLED)         (Node/Express server.ts | Flask app.py)
                                                            │
                                                            ▼
                                                 ML Fault Classification
                                             (Random Forest / Health Score)
                                                            │
                                                            ▼
                                             React 2D Digital Twin Dashboard
```

---

## 🔌 Hardware Components & ESP32 Pinout

| Component | Purpose | ESP32 Pin |
| :--- | :--- | :--- |
| **DHT22 Sensor** | Temperature & ambient humidity | `GPIO 4` |
| **MPU6050 Module** | 3-axis accelerometer & gyroscope (I2C, `0x68`) | `GPIO 21` (SDA), `GPIO 22` (SCL) |
| **SSD1306 OLED (0.96")** | Onboard status display (I2C, `0x3C`) | `GPIO 21` (SDA), `GPIO 22` (SCL) |
| **L298N Motor Driver** | Dual H-bridge direction & PWM speed control | `GPIO 26` (IN1), `GPIO 27` (IN2), `GPIO 25` (ENA PWM) |
| **Passive Buzzer** | Audible warning & safety trip alarm | `GPIO 13` |
| **Status LED** | Onboard activity indicator | `GPIO 2` |
| **RS-555 12V DC Motor** | Monitored motor load | L298N output terminals |
| **4 × 18650 Li-ion Pack** | Portable power supply (common ground) | L298N `VS` / `GND` |

---

## 📂 Repository Structure

```text
ai-motor-health-monitor/
├── src/                                  # React 19 + TypeScript + Tailwind frontend
│   ├── App.tsx                           # Main dashboard layout & tabs
│   ├── components/                       # Digital Twin, Wi-Fi controller, charts, gauges, viva hub
│   ├── services/                         # API client, Web Serial helper, sound alerts
│   └── types.ts                          # Shared TypeScript interfaces
├── server.ts                             # Express + Vite full-stack server (port 3000)
├── motor_health_project/
│   ├── backend/
│   │   ├── app.py                        # Python Flask REST API
│   │   ├── database.py                   # SQLite telemetry storage
│   │   ├── ml_model.py                   # Random Forest Classifier trainer/predictor
│   │   └── requirements.txt              # Python dependencies
│   ├── esp32_firmware/
│   │   ├── esp32_motor_monitor/
│   │   │   └── esp32_motor_monitor.ino   # Main ESP32 Arduino sketch
│   │   ├── esp32_motor_monitor.ino
│   │   └── esp32_firmware.ino
│   └── README.md                         # Additional Python backend & viva guide
├── project_poster.jpg                    # Technical exhibition poster
├── expo_poster_school_friendly.jpg       # School-friendly college expo poster
├── .env.example                          # Optional environment variable template
└── package.json
```

---

## 🚀 Getting Started

### 1. Run the Full-Stack Web Dashboard (Node.js)

```bash
git clone https://github.com/mohan-1018/AI-based-Motor-health-monitoring-and-early-fault-prediction.git
cd AI-based-Motor-health-monitoring-and-early-fault-prediction
npm install
npm run dev
```

Available scripts:
- `npm run dev` — Start development server (`tsx server.ts`)
- `npm run build` — Build React frontend + bundle server into `dist/`
- `npm run start` — Run production bundle (`node dist/server.cjs`)
- `npm run lint` — Type-check with TypeScript (`tsc --noEmit`)

*(Optional: copy `.env.example` to `.env` if you want to configure `GEMINI_API_KEY`.)*

### 2. Run the Python Flask + Random Forest Backend (Optional)

```bash
cd motor_health_project/backend
python -m venv venv
# Windows: venv\Scripts\activate
# Linux/macOS: source venv/bin/activate
pip install -r requirements.txt
python app.py
```

### 3. Flash the ESP32 Firmware

1. Open [esp32_motor_monitor.ino](motor_health_project/esp32_firmware/esp32_motor_monitor/esp32_motor_monitor.ino) in **Arduino IDE**.
2. Install required libraries: `Adafruit GFX`, `Adafruit SSD1306`, `DHT sensor library`.
3. Update these 3 lines with your own Wi-Fi & laptop IPv4 address (do **not** commit real passwords to a public repo):
   ```cpp
   const char* ssid      = "YOUR_WIFI_SSID";
   const char* password  = "YOUR_WIFI_PASSWORD";
   const char* serverUrl = "http://<YOUR_LAPTOP_IP>:3000/api/sensor";
   ```
4. Select your ESP32 board and COM port, then click **Upload**.
5. Open Serial Monitor at `115200` baud to grab the ESP32's local IP address and enter it in the dashboard's Wi-Fi controller.

---

## 👥 Project Team

**Course:** `ECB1204 – Analog Integrated Circuits` (Review-II)  
**Department:** Electronics and Communication Engineering (ECE), M. Kumarasamy College of Engineering, Karur  
**Guided By:** Dr. E. Dinesh, M.E., Ph.D. (Associate Professor, Dept. of ECE)

- **Mohanram C** (`927625BEC159`)
- **Mugilan S** (`927625BEC162`)
- **Mylesh C G** (`927625BEC164`)
- **Nitheesh S** (`927625BEC177`)

---

## 📄 License

Developed for academic, learning, and engineering exhibition purposes.
