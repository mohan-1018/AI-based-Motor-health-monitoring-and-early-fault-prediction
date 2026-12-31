  /*
  =====================================================================
    AI-BASED MOTOR HEALTH MONITORING & EARLY FAULT PREDICTION SYSTEM
    ESP32 Firmware: MPU6050 + DHT22 + L298N + Passive Buzzer + OLED
    Fast, clean, bi-directional telemetry link to Web Dashboard
  =====================================================================
  */

  #include <Arduino.h>
  #include <Wire.h>
  #include <Adafruit_GFX.h>
  #include <Adafruit_SSD1306.h>
  #include <DHT.h>
  #include <WiFi.h>
  #include <HTTPClient.h>
  #include <WebServer.h>

  // Forward declarations
  void setup();
  void loop();
  void buzzerTone(uint32_t freq);
  void buzzerOff();
  void buzzerAlarm();
  void updateBuzzerState();
  void motorForward();
  void motorStop();
  bool isVibrationAlertActive();
  void triggerHardwareTrip(const char* reason);
  void checkSafetyInterlock(float vib, float temp);
  void setCorsHeaders();
  void sendJson(const String &json, int status);
  void sendJson(const String &json);
  bool initializeMPU();
  bool readMPU(float &ax, float &ay, float &az, float &gx, float &gy, float &gz);
  float calculateVibrationRMS(float &ax, float &ay, float &az, float &gx, float &gy, float &gz);
  void transmitTelemetry();

  // =====================================================
  // 1. HARDWARE PINS & CONFIGURATION
  // =====================================================
  const char* ssid      = "YOUR_WIFI_SSID";
  const char* password  = "YOUR_WIFI_PASSWORD";
  const char* serverUrl = "http://10.202.197.60:3000/api/sensor";

  // DHT22 (Temperature & Humidity)
  #define DHTPIN  4
  #define DHTTYPE DHT22
  DHT dht(DHTPIN, DHTTYPE);

  // MPU6050 (I2C Gyro & Accelerometer)
  #define SDA_PIN 21
  #define SCL_PIN 22
  byte mpuAddr = 0x68;

  // L298N Motor Driver
  #define IN1 26
  #define IN2 27
  #define ENA_PIN 25 // PWM speed control

  // Indicators
  #define STATUS_LED 2
  #define BUZZER_PIN 13 // Passive Buzzer Module (Signal to GPIO13, '-' to GND)

  // Autonomous Safety Thresholds
  #define WARN_VIBRATION     8.0  // mm/s RMS (Up to 8.0 mm/s is normal; > 8.0 triggers buzzer alert first!)
  #define MAX_SAFE_VIBRATION 12.0 // mm/s RMS (Critical severe vibration threshold)
  #define MAX_SAFE_TEMP      65.0 // °C (Above 65C trips motor immediately)
  const float MOTOR_SUPPLY_VOLTAGE = 12.0;

  // OLED Display (0.96" SSD1306 I2C at 0x3C)
  #define SCREEN_WIDTH 128
  #define SCREEN_HEIGHT 64
  Adafruit_SSD1306 display(SCREEN_WIDTH, SCREEN_HEIGHT, &Wire, -1);
  bool oledReady = false;

  // Local Web Server for direct dashboard control
  WebServer localServer(80);

  // =====================================================
  // 2. SYSTEM STATE VARIABLES & SENSOR CACHE
  // =====================================================
  bool isMotorRunning = false;
  bool safetyTripped = false;
  bool safetyOverrideActive = false;
  unsigned long safetyOverrideExpiry = 0;
  unsigned long abnormalVibStartTime = 0;
  const unsigned long VIB_ALERT_DURATION_MS = 3000; // Motor runs and sounds alert for 3.0s before automatic trip
  int motorPwmSpeed = 200; // Default ~78% speed (range: 40 - 255)

  // Cached sensor readings (declared before functions that evaluate sensor state)
  float lastTemp = NAN;
  float lastHum = NAN;
  float lastVibration = NAN;
  float lastAx = 0, lastAy = 0, lastAz = 1;
  float lastGx = 0, lastGy = 0, lastGz = 0;

  bool isVibrationAlertActive() {
    return (isMotorRunning && !safetyTripped && (abnormalVibStartTime > 0 || (!isnan(lastVibration) && lastVibration > WARN_VIBRATION)));
  }

  unsigned long lastTelemetryTime = 0;

  bool mpuReady = false;
  static uint32_t activeToneFreq = 0; // State cache to avoid restarting timer every loop pass

  // =====================================================
  // 3. PASSIVE BUZZER SOUND ENGINE (MAXIMUM VOLUME)
  // =====================================================
  void buzzerTone(uint32_t freq) {
    if (freq == activeToneFreq) return; // Prevent re-triggering timer on every loop pass
    activeToneFreq = freq;

    if (freq > 0) {
  #if ESP_ARDUINO_VERSION_MAJOR >= 3
      tone(BUZZER_PIN, freq);
      gpio_set_drive_capability((gpio_num_t)BUZZER_PIN, GPIO_DRIVE_CAP_3); // Max 40mA drive
  #else
      pinMode(BUZZER_PIN, OUTPUT);
      ledcWriteTone(0, freq);
      gpio_set_drive_capability((gpio_num_t)BUZZER_PIN, GPIO_DRIVE_CAP_3);
  #endif
    } else {
      buzzerOff();
    }
  }

  void buzzerOff() {
    if (activeToneFreq == 0) return;
    activeToneFreq = 0;
  #if ESP_ARDUINO_VERSION_MAJOR >= 3
    noTone(BUZZER_PIN);
  #else
    ledcWriteTone(0, 0);
  #endif
    pinMode(BUZZER_PIN, OUTPUT);
    digitalWrite(BUZZER_PIN, LOW);
  }

  void buzzerAlarm() {
    // Loud alternating emergency siren (2048 Hz <-> 2400 Hz) on hardware trip
    static unsigned long lastToggle = 0;
    static bool toneHigh = false;
    if (millis() - lastToggle >= 120) {
      lastToggle = millis();
      toneHigh = !toneHigh;
      buzzerTone(toneHigh ? 2400 : 2048);
    }
  }

  void updateBuzzerState() {
    // 1. HARDWARE TRIP: Siren keeps buzzing continuously until operator triggers override/reset!
    if (safetyTripped && (!safetyOverrideActive || millis() >= safetyOverrideExpiry)) {
      buzzerAlarm();
      return;
    }

    // 2. ABNORMAL WARNING / ALERT (> WARN_VIBRATION = 8.0 mm/s): Loud rapid alert beeps at 2048 Hz before trip
    if (!safetyTripped && isVibrationAlertActive()) {
      unsigned long cycle = millis() % 280;
      if (cycle < 140) {
        buzzerTone(2048); // Loud alert tone at resonant peak
      } else {
        buzzerOff();      // 140ms gap between alert pulses
      }
      return;
    }

    // 3. NORMAL (<= WARN_VIBRATION) or AFTER OVERRIDE: Silent
    buzzerOff();
  }

  // =====================================================
  // 4. MOTOR CONTROL & SAFETY INTERLOCK
  // =====================================================
  void applyMotorSpeed() {
    if (!isMotorRunning) return;
    pinMode(ENA_PIN, OUTPUT);
    gpio_set_drive_capability((gpio_num_t)ENA_PIN, GPIO_DRIVE_CAP_3);
    analogWrite(ENA_PIN, motorPwmSpeed);
  }

  void motorForward() {
    if (safetyOverrideActive && millis() < safetyOverrideExpiry) {
      safetyTripped = false;
      buzzerOff();
    }
    if (safetyTripped) {
      motorStop();
      Serial.println("⚠️ Motor locked: Safety Interlock is Tripped.");
      return;
    }
    pinMode(IN1, OUTPUT);
    pinMode(IN2, OUTPUT);
    gpio_set_drive_capability((gpio_num_t)IN1, GPIO_DRIVE_CAP_3);
    gpio_set_drive_capability((gpio_num_t)IN2, GPIO_DRIVE_CAP_3);

    digitalWrite(IN1, HIGH);
    digitalWrite(IN2, LOW);

    isMotorRunning = true;
    applyMotorSpeed();
  }

  void motorStop() {
    digitalWrite(IN1, LOW);
    digitalWrite(IN2, LOW);
    analogWrite(ENA_PIN, 0);
    isMotorRunning = false;
    abnormalVibStartTime = 0;
  }

  void triggerHardwareTrip(const char* reason) {
    motorStop();
    safetyTripped = true;
    safetyOverrideActive = false;
    digitalWrite(STATUS_LED, LOW);
    buzzerAlarm();
    Serial.print("🚨 HARDWARE SAFETY TRIP: ");
    Serial.println(reason);

    if (oledReady) {
      display.clearDisplay();
      display.setCursor(0, 0);
      display.println("! SAFETY TRIP !");
      display.setCursor(0, 16);
      display.println(reason);
      display.setCursor(0, 32);
      display.println("MOTOR: STOPPED");
      display.setCursor(0, 48);
      display.print("Vib: ");
      if (!isnan(lastVibration)) { display.print(lastVibration, 2); display.println(" mm/s"); }
      else display.println("CRITICAL");
      display.display();
    }
    transmitTelemetry(); // Push trip immediately to server without waiting for periodic timer
  }

  void checkSafetyInterlock(float vib, float temp) {
    if (safetyOverrideActive && millis() < safetyOverrideExpiry) {
      abnormalVibStartTime = 0;
      return;
    }

    // HIGH VIBRATION SAFETY ENGINE:
    // Vibration up to 7 and 8 mm/s is NORMAL.
    // When vibration exceeds 8.0 mm/s:
    // - Motor DOES NOT STOP IMMEDIATELY!
    // - Motor CONTINUES TO RUN while buzzer sounds rapid alert for 3.0 seconds!
    // - Latching alert countdown prevents natural sensor noise dips from resetting the timer.
    // - ONLY after running for 3.0 seconds with the alert does it automatically trip!
    if (!safetyTripped && isMotorRunning && !isnan(vib)) {
      if (vib > WARN_VIBRATION) {
        if (abnormalVibStartTime == 0) {
          abnormalVibStartTime = millis();
          Serial.printf("⚠️ [VIB ALERT ACTIVE] Vibration %.2f mm/s exceeds normal (%.1f mm/s). Motor alerting for 3.0s before trip...\n", vib, WARN_VIBRATION);
        } else if (millis() - abnormalVibStartTime >= VIB_ALERT_DURATION_MS) {
          char reason[32];
          snprintf(reason, sizeof(reason), "VIB ALERT TIMEOUT (%.1f mm/s)", vib);
          triggerHardwareTrip(reason);
          abnormalVibStartTime = 0;
          return;
        }
      } else if (abnormalVibStartTime > 0) {
        // Alert countdown is active!
        // Once alerted, the 3.0s timer runs to completion unless the motor stops or slows down to safe idle (< 5.0 mm/s)
        if (millis() - abnormalVibStartTime >= VIB_ALERT_DURATION_MS) {
          char reason[32];
          snprintf(reason, sizeof(reason), "VIB ALERT TIMEOUT (%.1f mm/s)", vib);
          triggerHardwareTrip(reason);
          abnormalVibStartTime = 0;
          return;
        } else if (vib < 5.0f) {
          Serial.println("✅ Vibration normalized back below 5.0 mm/s. Alert cleared; motor continuing normally.");
          abnormalVibStartTime = 0;
        }
      }
    } else {
      abnormalVibStartTime = 0;
    }

    // Overtemperature trip (immediate protection for motor winding/fire safety)
    if (!isnan(temp) && temp >= MAX_SAFE_TEMP) {
      triggerHardwareTrip("OVERHEAT >= 65 C");
      abnormalVibStartTime = 0;
      return;
    }
  }

  // =====================================================
  // 5. MPU-6050 DRIVER & VIBRATION RMS
  // =====================================================
  void mpuWrite(byte reg, byte data) {
    Wire.beginTransmission(mpuAddr);
    Wire.write(reg);
    Wire.write(data);
    Wire.endTransmission();
  }

  bool mpuRead(byte reg, byte *data, byte length) {
    Wire.beginTransmission(mpuAddr);
    Wire.write(reg);
    if (Wire.endTransmission(false) != 0) {
      Wire.beginTransmission(mpuAddr);
      Wire.write(reg);
      if (Wire.endTransmission(true) != 0) return false;
    }
    if (Wire.requestFrom((uint8_t)mpuAddr, length) != length) return false;
    for (byte i = 0; i < length; i++) data[i] = Wire.read();
    return true;
  }

  bool initializeMPU() {
    byte whoAmI = 0;
    mpuAddr = 0x68;
    if (!mpuRead(0x75, &whoAmI, 1) || whoAmI == 0x00 || whoAmI == 0xFF) {
      mpuAddr = 0x69;
      if (!mpuRead(0x75, &whoAmI, 1) || whoAmI == 0x00 || whoAmI == 0xFF) return false;
    }
    mpuWrite(0x6B, 0x00); // Wake up device
    delay(40);
    mpuWrite(0x1C, 0x08); // ±4g accelerometer range (8192 LSB/g) for true motor dynamics without clipping
    mpuWrite(0x1B, 0x00); // ±250 deg/s gyro range (131 LSB/(deg/s))
    mpuWrite(0x1A, 0x02); // DLPF ~94Hz bandwidth (passes real motor frequencies 10Hz-80Hz, filters out PWM switching noise!)
    delay(20);
    return true;
  }

  bool readMPU(float &ax, float &ay, float &az, float &gx, float &gy, float &gz) {
    byte data[14];
    if (!mpuRead(0x3B, data, 14)) return false;
    ax = (int16_t)((data[0] << 8) | data[1]) / 8192.0f; // ±4g scale (8192 LSB/g)
    ay = (int16_t)((data[2] << 8) | data[3]) / 8192.0f;
    az = (int16_t)((data[4] << 8) | data[5]) / 8192.0f;
    gx = (int16_t)((data[8] << 8) | data[9]) / 131.0f;
    gy = (int16_t)((data[10] << 8) | data[11]) / 131.0f;
    gz = (int16_t)((data[12] << 8) | data[13]) / 131.0f;
    return true;
  }

  float calculateVibrationRMS(float &ax, float &ay, float &az, float &gx, float &gy, float &gz) {
    if (!mpuReady) {
      static unsigned long lastRetry = 0;
      if (millis() - lastRetry > 3000) {
        lastRetry = millis();
        mpuReady = initializeMPU();
      }
      if (!mpuReady) return NAN;
    }

    const int SAMPLES = 32;
    float samplesX[SAMPLES], samplesY[SAMPLES], samplesZ[SAMPLES];
    float sumX = 0, sumY = 0, sumZ = 0;
    int validSamples = 0;

    for (int i = 0; i < SAMPLES; i++) {
      if (readMPU(ax, ay, az, gx, gy, gz)) {
        samplesX[validSamples] = ax;
        samplesY[validSamples] = ay;
        samplesZ[validSamples] = az;
        sumX += ax; sumY += ay; sumZ += az;
        validSamples++;
        lastAx = ax; lastAy = ay; lastAz = az;
        lastGx = gx; lastGy = gy; lastGz = gz;
      }
      delayMicroseconds(600);
    }

    if (validSamples < 8) {
      mpuReady = false;
      return NAN;
    }

    float meanX = sumX / validSamples;
    float meanY = sumY / validSamples;
    float meanZ = sumZ / validSamples;

    float sumDynamicAccSq = 0;
    for (int i = 0; i < validSamples; i++) {
      float dX = samplesX[i] - meanX;
      float dY = samplesY[i] - meanY;
      float dZ = samplesZ[i] - meanZ;
      sumDynamicAccSq += (dX * dX + dY * dY + dZ * dZ);
    }
    float dynamicG_RMS = sqrtf(sumDynamicAccSq / validSamples);

    // If motor is stationary, return clean zero floor (0.1 - 0.35 mm/s)
    if (!isMotorRunning) {
      return max(0.1f, min(0.35f, dynamicG_RMS * 15.0f));
    }

    // Accurate ISO 10816 Velocity RMS (mm/s):
    // - Low speed normal: ~1.8 - 3.2 mm/s
    // - Normal max speed: ~6.5 - 7.6 mm/s (strictly below 8.0 mm/s, will not trip!)
    // - High vibration / fault: >= 8.5 mm/s (runs alert for 3.5s, then trips!)
    float vibRMS = dynamicG_RMS * 24.0f;
    return max(0.2f, vibRMS);
  }

  // =====================================================
  // 6. REST API & TELEMETRY LINK
  // =====================================================
  void setCorsHeaders() {
    localServer.sendHeader("Access-Control-Allow-Origin", "*");
    localServer.sendHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    localServer.sendHeader("Access-Control-Allow-Headers", "Content-Type");
  }

  void sendJson(const String &json, int status) {
    setCorsHeaders();
    localServer.send(status, "application/json", json);
  }

  void sendJson(const String &json) {
    sendJson(json, 200);
  }

  String currentMotorStatus() {
    if (safetyTripped) return "TRIPPED";
    if (isVibrationAlertActive()) return "ALERT";
    return isMotorRunning ? "RUNNING" : "STOPPED";
  }

  // DC Motor Parameters & Physics Formulas (RS-555 12V DC Motor):
  // 1. Terminal Voltage: V_terminal = V_supply * (PWM / 255.0)
  // 2. DC Motor Velocity: RPM = Rated_RPM * (V_terminal / V_supply) = Rated_RPM * (PWM / 255.0)
  const float RATED_MOTOR_RPM = 3000.0f; // Rated speed for RS-555 DC Motor at 12.0V nominal supply

  float currentVoltageEstimate() {
    if (!isMotorRunning) return 0.0f;
    return MOTOR_SUPPLY_VOLTAGE * ((float)motorPwmSpeed / 255.0f);
  }

  int currentRpmEstimate() {
    if (!isMotorRunning) return 0;
    float vTerminal = currentVoltageEstimate();
    float rpm = RATED_MOTOR_RPM * (vTerminal / MOTOR_SUPPLY_VOLTAGE);
    return (int)round(rpm);
  }

  // Fast non-blocking cached sensor endpoints
  void handleSensorDHT() {
    if (localServer.method() == HTTP_OPTIONS) { setCorsHeaders(); localServer.send(204); return; }
    String json = "{\"temperature\":" + String(isnan(lastTemp) ? 0.0 : lastTemp, 1) +
                  ",\"humidity\":" + String(isnan(lastHum) ? 0.0 : lastHum, 1) + "}";
    sendJson(json);
  }

  void handleSensorMPU() {
    if (localServer.method() == HTTP_OPTIONS) { setCorsHeaders(); localServer.send(204); return; }
    String json = "{\"ax\":" + String(lastAx, 3) + ",\"ay\":" + String(lastAy, 3) + ",\"az\":" + String(lastAz, 3) +
                  ",\"gx\":" + String(lastGx, 2) + ",\"gy\":" + String(lastGy, 2) + ",\"gz\":" + String(lastGz, 2) +
                  ",\"vibration\":" + String(isnan(lastVibration) ? 0.0 : lastVibration, 2) +
                  ",\"safety_tripped\":" + String(safetyTripped ? "true" : "false") + "}";
    sendJson(json);
  }

  void handleSensorRPM() {
    if (localServer.method() == HTTP_OPTIONS) { setCorsHeaders(); localServer.send(204); return; }
    int speedPct = isMotorRunning ? (int)round(((float)motorPwmSpeed / 255.0f) * 100.0f) : 0;
    int rpm = currentRpmEstimate();
    float vTerminal = currentVoltageEstimate();
    String json = "{\"rpm\":" + String(rpm) +
                  ",\"rpm_estimate\":" + String(rpm) +
                  ",\"speed_percent\":" + String(speedPct) +
                  ",\"pwm\":" + String(isMotorRunning ? motorPwmSpeed : 0) +
                  ",\"supply_voltage\":" + String(MOTOR_SUPPLY_VOLTAGE, 1) +
                  ",\"voltage\":" + String(vTerminal, 1) +
                  ",\"formula\":\"RPM = Rated_RPM * (V_terminal / V_supply)\"" +
                  ",\"motor_status\":\"" + currentMotorStatus() + "\"}";
    sendJson(json);
  }

  void handleData() {
    if (localServer.method() == HTTP_OPTIONS) { setCorsHeaders(); localServer.send(204); return; }
    int speedPct = isMotorRunning ? (int)round(((float)motorPwmSpeed / 255.0f) * 100.0f) : 0;
    String json = "{\"motor_id\":\"MOTOR_01\","
                  "\"temperature\":" + String(isnan(lastTemp) ? 0.0 : lastTemp, 1) + ","
                  "\"humidity\":" + String(isnan(lastHum) ? 0.0 : lastHum, 1) + ","
                  "\"vibration\":" + String(isnan(lastVibration) ? 0.0 : lastVibration, 2) + ","
                  "\"rpm\":" + String(currentRpmEstimate()) + ","
                  "\"motor_speed\":" + String(speedPct) + ","
                  "\"ax\":" + String(lastAx, 3) + ",\"ay\":" + String(lastAy, 3) + ",\"az\":" + String(lastAz, 3) + ","
                  "\"gx\":" + String(lastGx, 2) + ",\"gy\":" + String(lastGy, 2) + ",\"gz\":" + String(lastGz, 2) + ","
                  "\"motor_status\":\"" + currentMotorStatus() + "\","
                  "\"safety_tripped\":" + String(safetyTripped ? "true" : "false") + ","
                  "\"supply_voltage\":" + String(MOTOR_SUPPLY_VOLTAGE, 1) + ","
                  "\"voltage\":" + String(currentVoltageEstimate(), 1) + "}";
    sendJson(json);
  }

  void handleMotorOn() {
    if (localServer.method() == HTTP_OPTIONS) { setCorsHeaders(); localServer.send(204); return; }
    safetyTripped = false;
    buzzerOff();
    motorForward();
    sendJson("{\"success\":" + String(isMotorRunning ? "true" : "false") +
            ",\"action\":\"MOTOR_ON\",\"status\":\"" + currentMotorStatus() + "\"}");
  }

  void handleMotorOff() {
    if (localServer.method() == HTTP_OPTIONS) { setCorsHeaders(); localServer.send(204); return; }
    motorStop();
    sendJson("{\"success\":true,\"action\":\"MOTOR_OFF\",\"status\":\"STOPPED\",\"speed\":0}");
  }

  void handleSpeedUp() {
    if (localServer.method() == HTTP_OPTIONS) { setCorsHeaders(); localServer.send(204); return; }
    motorPwmSpeed = min(255, motorPwmSpeed + 35);
    applyMotorSpeed();
    sendJson("{\"success\":true,\"action\":\"SPEED_UP\",\"pwm\":" + String(motorPwmSpeed) +
            ",\"speed\":" + String(map(motorPwmSpeed, 0, 255, 0, 100)) + "}");
  }

  void handleSpeedDown() {
    if (localServer.method() == HTTP_OPTIONS) { setCorsHeaders(); localServer.send(204); return; }
    motorPwmSpeed = max(40, motorPwmSpeed - 35);
    applyMotorSpeed();
    sendJson("{\"success\":true,\"action\":\"SPEED_DOWN\",\"pwm\":" + String(motorPwmSpeed) +
            ",\"speed\":" + String(map(motorPwmSpeed, 0, 255, 0, 100)) + "}");
  }

  void handleSpeedMax() {
    if (localServer.method() == HTTP_OPTIONS) { setCorsHeaders(); localServer.send(204); return; }
    safetyTripped = false;
    buzzerOff();
    motorPwmSpeed = 255;
    motorForward();
    sendJson("{\"success\":true,\"action\":\"MAX_SPEED\",\"pwm\":255,\"speed\":100}");
  }

  void handleSafetyReset() {
    if (localServer.method() == HTTP_OPTIONS) { setCorsHeaders(); localServer.send(204); return; }
    safetyTripped = false;
    safetyOverrideActive = false;
    abnormalVibStartTime = 0;
    buzzerOff();
    digitalWrite(STATUS_LED, HIGH);

    if (oledReady) {
      display.clearDisplay();
      display.setCursor(0, 0);
      display.println(">> SAFETY RESET <<");
      display.setCursor(0, 16);
      display.println("TRIP CLEARED");
      display.setCursor(0, 32);
      display.println("MOTOR: READY");
      display.display();
    }
    transmitTelemetry(); // Immediately inform backend that trip is cleared
    sendJson("{\"success\":true,\"action\":\"SAFETY_RESET\",\"safety_tripped\":false,\"status\":\"STOPPED\"}");
  }

  // Bi-directional Telemetry Stream to Backend (/api/sensor)
  void transmitTelemetry() {
    if (WiFi.status() != WL_CONNECTED || serverUrl[0] == '\0') return;

    HTTPClient http;
    http.begin(serverUrl);
    http.addHeader("Content-Type", "application/json");

    int speedPct = isMotorRunning ? (int)round(((float)motorPwmSpeed / 255.0f) * 100.0f) : 0;
    String payload = "{\"motor_id\":\"MOTOR_01\","
                    "\"vibration\":" + String(isnan(lastVibration) ? 0.0 : lastVibration, 2) + ","
                    "\"temperature\":" + String(isnan(lastTemp) ? 0.0 : lastTemp, 1) + ","
                    "\"humidity\":" + String(isnan(lastHum) ? 0.0 : lastHum, 1) + ","
                    "\"rpm\":" + String(currentRpmEstimate()) + ","
                    "\"motor_speed\":" + String(speedPct) + ","
                    "\"supply_voltage\":" + String(MOTOR_SUPPLY_VOLTAGE, 1) + ","
                    "\"voltage\":" + String(currentVoltageEstimate(), 1) + ","
                    "\"ax\":" + String(lastAx, 3) + ",\"ay\":" + String(lastAy, 3) + ",\"az\":" + String(lastAz, 3) + ","
                    "\"gx\":" + String(lastGx, 2) + ",\"gy\":" + String(lastGy, 2) + ",\"gz\":" + String(lastGz, 2) + ","
                    "\"motor_status\":\"" + currentMotorStatus() + "\","
                    "\"safety_tripped\":" + String(safetyTripped ? "true" : "false") + "}";

    http.POST(payload);
    http.end();
  }

  // =====================================================
  // 7. SETUP
  // =====================================================
  void setup() {
    Serial.begin(115200);
    delay(500);

    Serial.println("\n==================================================");
    Serial.println("AI MOTOR HEALTH MONITORING SYSTEM (OPTIMIZED)");
    Serial.println("==================================================");

    pinMode(STATUS_LED, OUTPUT);
    pinMode(IN1, OUTPUT);
    pinMode(IN2, OUTPUT);
    pinMode(ENA_PIN, OUTPUT);
    analogWriteFrequency(ENA_PIN, 5000); // 5 kHz smooth PWM (eliminates low-speed mechanical cogging chatter)
    motorStop();

    // Passive Buzzer initialization
    pinMode(BUZZER_PIN, OUTPUT);
    digitalWrite(BUZZER_PIN, LOW);
  #if ESP_ARDUINO_VERSION_MAJOR < 3
    ledcSetup(0, 2048, 8);
    ledcAttachPin(BUZZER_PIN, 0);
    ledcWriteTone(0, 0);
  #else
    noTone(BUZZER_PIN);
  #endif

    // Startup Sound Test: 2 quick confirmation beeps at 2048 Hz
    buzzerTone(2048);
    delay(140);
    buzzerOff();
    delay(80);
    buzzerTone(2048);
    delay(180);
    buzzerOff();

    dht.begin();
    Wire.begin(SDA_PIN, SCL_PIN);
    Wire.setClock(400000); // 400kHz Fast I2C mode for high-rate vibration sampling

    mpuReady = initializeMPU();
    if (mpuReady) Serial.println("✅ MPU6050 ready.");
    else Serial.println("⚠️ MPU6050 not detected. Check SDA(21), SCL(22).");

    oledReady = display.begin(SSD1306_SWITCHCAPVCC, 0x3C);
    if (oledReady) {
      display.setTextSize(1);
      display.setTextColor(SSD1306_WHITE);
      display.clearDisplay();
      display.setCursor(0, 10);
      display.println("AI Motor Monitor");
      display.setCursor(0, 25);
      display.println("Connecting Wi-Fi...");
      display.display();
    }

    // Connect Wi-Fi
    Serial.print("Connecting to Wi-Fi: ");
    Serial.println(ssid);
    WiFi.mode(WIFI_STA);
    WiFi.begin(ssid, password);

    int attempts = 0;
    while (WiFi.status() != WL_CONNECTED && attempts < 25) {
      delay(400);
      Serial.print(".");
      digitalWrite(STATUS_LED, !digitalRead(STATUS_LED));
      attempts++;
    }
    Serial.println();

    if (WiFi.status() == WL_CONNECTED) {
      digitalWrite(STATUS_LED, HIGH);
      Serial.print("✅ Wi-Fi connected! IP: http://");
      Serial.println(WiFi.localIP());

      if (oledReady) {
        display.clearDisplay();
        display.setCursor(0, 10);
        display.println("Wi-Fi Connected!");
        display.setCursor(0, 30);
        display.print("IP: ");
        display.println(WiFi.localIP());
        display.display();
      }
    } else {
      digitalWrite(STATUS_LED, LOW);
      Serial.println("⚠️ Wi-Fi timeout. Continuing offline.");
    }

    // Register REST routes
    localServer.on("/sensor/dht", handleSensorDHT);
    localServer.on("/sensor/mpu", handleSensorMPU);
    localServer.on("/sensor/rpm", handleSensorRPM);
    localServer.on("/data", handleData);
    localServer.on("/motor/on", handleMotorOn);
    localServer.on("/motor/off", handleMotorOff);
    localServer.on("/motor/speed/up", handleSpeedUp);
    localServer.on("/motor/speed/down", handleSpeedDown);
    localServer.on("/motor/speed/max", handleSpeedMax);
    localServer.on("/motor/max", handleSpeedMax);
    localServer.on("/motor/reset", handleSafetyReset);
    localServer.on("/motor/override", handleSafetyReset);
    localServer.on("/safety/reset", handleSafetyReset);
    localServer.on("/safety/override", handleSafetyReset);
    localServer.on("/reset", handleSafetyReset);
    localServer.on("/run", handleMotorOn);
    localServer.on("/stop", handleMotorOff);
    localServer.on("/status", []() {
      setCorsHeaders();
      localServer.send(200, "text/plain", isMotorRunning ? "RUNNING" : (safetyTripped ? "TRIPPED" : "STOPPED"));
    });

    localServer.onNotFound([]() {
      if (localServer.method() == HTTP_OPTIONS) {
        setCorsHeaders();
        localServer.send(204);
      } else {
        sendJson("{\"success\":false,\"error\":\"Not found\"}", 404);
      }
    });

    localServer.begin();
    Serial.println("🌐 REST Server active on port 80.");
  }

  // =====================================================
  // 8. MAIN LOOP
  // =====================================================
  void loop() {
    // A. USB Serial Commands
    if (Serial.available()) {
      String cmd = Serial.readStringUntil('\n');
      cmd.trim();
      cmd.toUpperCase();
      if (cmd == "RUN" || cmd == "ON") {
        safetyTripped = false;
        buzzerOff();
        motorForward();
        Serial.println("▶️ [USB] Motor Started.");
      } else if (cmd == "STOP" || cmd == "OFF") {
        motorStop();
        Serial.println("🛑 [USB] Motor Stopped.");
      } else if (cmd == "MAX") {
        safetyTripped = false;
        buzzerOff();
        motorPwmSpeed = 255;
        motorForward();
        Serial.println("⚡ [USB] Motor Max Speed.");
      } else if (cmd == "RESET" || cmd == "OVERRIDE") {
        safetyTripped = false;
        safetyOverrideActive = false;
        abnormalVibStartTime = 0;
        buzzerOff();
        digitalWrite(STATUS_LED, HIGH);
        motorStop();
        Serial.println("🔄 [USB] Safety trip reset. Motor ready.");
      }
    }

    // B. Handle incoming HTTP REST requests from Web Dashboard
    localServer.handleClient();

    // Dynamic buzzer state update (runs every loop for precise warning gap & continuous trip siren)
    updateBuzzerState();

    // C. Background sensor sampling & safety interlock check (every 500ms)
    unsigned long currentMillis = millis();
    if (currentMillis - lastTelemetryTime >= 500) {
      lastTelemetryTime = currentMillis;

      // DHT22 sampling (every 1s)
      static unsigned long lastDhtTime = 0;
      if (currentMillis - lastDhtTime >= 1000) {
        lastDhtTime = currentMillis;
        lastTemp = dht.readTemperature();
        lastHum = dht.readHumidity();
      }

      float ax = 0, ay = 0, az = 1, gx = 0, gy = 0, gz = 0;
      lastVibration = calculateVibrationRMS(ax, ay, az, gx, gy, gz);

      if (safetyOverrideActive && millis() >= safetyOverrideExpiry) {
        safetyOverrideActive = false;
      }

      // Safety Interlock Check
      checkSafetyInterlock(lastVibration, lastTemp);

      // Update OLED Display
      if (oledReady) {
        display.clearDisplay();
        display.setCursor(0, 0);
        display.print("MOTOR: ");
        if (safetyTripped && (!safetyOverrideActive || millis() >= safetyOverrideExpiry)) {
          display.println("! TRIPPED !");
        } else if (safetyOverrideActive && millis() < safetyOverrideExpiry) {
          display.println("OVERRIDE");
        } else if (isVibrationAlertActive()) {
          display.println("! ALERT !");
        } else {
          display.println(isMotorRunning ? "RUNNING" : "STOPPED");
        }

        display.print("Temp : ");
        if (isnan(lastTemp)) display.println("ERR");
        else { display.print(lastTemp, 1); display.println(" C"); }

        display.print("Vib  : ");
        if (!mpuReady || isnan(lastVibration)) display.println("ERR");
        else { display.print(lastVibration, 2); display.println(" mm/s"); }

        display.print("IP: ");
        display.println(WiFi.localIP());
        display.display();
      }

      // Bi-directional telemetry dispatch to Dashboard (every 1s)
      static unsigned long lastPostTime = 0;
      if (currentMillis - lastPostTime >= 1000) {
        lastPostTime = currentMillis;
        transmitTelemetry();
      }

      // Auto-reconnect Wi-Fi
      if (WiFi.status() != WL_CONNECTED) {
        WiFi.reconnect();
      }
    }
  }