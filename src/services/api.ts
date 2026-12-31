import { SensorReading, PredictionResult, SystemStatus, AlertLog } from "../types";

// Base API URL configuration - defaults to relative endpoint (or http://127.0.0.1:5000 in custom setups)
export let API_BASE_URL = "/api";

export function setApiBaseUrl(url: string) {
  API_BASE_URL = url.replace(/\/$/, "");
}

export async function fetchLatestData(): Promise<{ success: boolean; data?: SensorReading; error?: string }> {
  try {
    const res = await fetch(`${API_BASE_URL}/latest`);
    if (!res.ok) {
      throw new Error(`API returned HTTP ${res.status}`);
    }
    const json = await res.json();
    return json;
  } catch (err: any) {
    return { success: false, error: err.message || "Failed to reach Flask API" };
  }
}

export async function fetchHistory(limit = 50): Promise<{ success: boolean; count?: number; data?: SensorReading[]; error?: string }> {
  try {
    const res = await fetch(`${API_BASE_URL}/history?limit=${limit}`);
    if (!res.ok) {
      throw new Error(`API returned HTTP ${res.status}`);
    }
    return await res.json();
  } catch (err: any) {
    return { success: false, error: err.message || "Failed to fetch history" };
  }
}

export async function fetchPrediction(): Promise<{ success: boolean; prediction?: string; health_score?: number; model?: string; confidence?: number; features?: { vibration: number; temperature: number }; explanation?: string; timestamp?: string; error?: string }> {
  try {
    const res = await fetch(`${API_BASE_URL}/prediction`);
    if (!res.ok) {
      throw new Error(`API returned HTTP ${res.status}`);
    }
    return await res.json();
  } catch (err: any) {
    return { success: false, error: err.message || "AI Model service unreachable" };
  }
}

export async function fetchSystemStatus(): Promise<{
  success: boolean;
  mode?: string;
  scenario?: string;
  esp32?: string;
  sensor?: string;
  api?: string;
  database?: string;
  ml_model?: string;
  record_count?: number;
  motor_command?: "RUN" | "STOP" | "AUTO";
  motor_tripped?: boolean;
  last_updated?: string;
  error?: string;
}> {
  try {
    const res = await fetch(`${API_BASE_URL}/status`);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } catch (err: any) {
    return {
      success: false,
      api: "Offline",
      esp32: "Disconnected",
      sensor: "Timeout",
      database: "Error",
      ml_model: "Unavailable",
      error: "Unable to reach API server"
    };
  }
}

export async function fetchAlerts(): Promise<{ success: boolean; alerts?: AlertLog[]; error?: string }> {
  try {
    const res = await fetch(`${API_BASE_URL}/alerts`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function toggleDemoMode(enableDemo: boolean) {
  try {
    const res = await fetch(`${API_BASE_URL}/demo/mode`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enableDemo })
    });
    return await res.json();
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function triggerDemoScenario(scenario: "NORMAL" | "WARNING" | "FAULT" | "STOPPED") {
  try {
    const res = await fetch(`${API_BASE_URL}/demo/trigger`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scenario })
    });
    return await res.json();
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function postSensorData(
  motor_id: string,
  vibration: number,
  temperature: number,
  extra?: {
    humidity?: number;
    rpm?: number;
    ax?: number;
    ay?: number;
    az?: number;
    gx?: number;
    gy?: number;
    gz?: number;
    motor_status?: string;
    safety_tripped?: boolean;
  }
) {
  try {
    const res = await fetch(`${API_BASE_URL}/sensor`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        motor_id,
        vibration,
        temperature,
        ...extra
      })
    });
    return await res.json();
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function sendMotorCommand(command: "RUN" | "STOP" | "RESET"): Promise<{ success: boolean; motor_command?: string; safety_tripped?: boolean; error?: string }> {
  try {
    const res = await fetch(`${API_BASE_URL}/motor`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ command })
    });
    return await res.json();
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function fetchMotorState(): Promise<{ success: boolean; motor_command?: "RUN" | "STOP" | "AUTO"; safety_tripped?: boolean; error?: string }> {
  try {
    const res = await fetch(`${API_BASE_URL}/motor`);
    return await res.json();
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function clearSensorData(): Promise<{ success: boolean; message?: string; error?: string }> {
  try {
    const res = await fetch(`${API_BASE_URL}/clear`, { method: "POST" });
    return await res.json();
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export type Esp32WifiEndpoint =
  | "/motor/on"
  | "/motor/off"
  | "/motor/speed/up"
  | "/motor/speed/down"
  | "/motor/speed/max"
  | "/motor/max"
  | "/motor/reset"
  | "/motor/override"
  | "/safety/reset";

export async function sendEsp32WifiCommand(
  endpoint: Esp32WifiEndpoint,
  esp32Ip?: string
): Promise<{
  success: boolean;
  statusText?: string;
  statusCode?: number;
  message?: string;
  speed?: number;
  target?: string;
  error?: string;
}> {
  const cleanIp = esp32Ip?.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  let directOk = false;
  let directMsg = "";

  // 1. Send direct HTTP fetch to ESP32 if IP is provided
  if (cleanIp && cleanIp !== "192.168.1.50") {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2000);
      const directUrl = `http://${cleanIp}${endpoint}`;
      const res = await fetch(directUrl, {
        method: "GET",
        signal: controller.signal,
        mode: "no-cors"
      });
      clearTimeout(timeoutId);
      directOk = true;
      directMsg = `Direct HTTP fetch to http://${cleanIp}${endpoint} dispatched!`;
    } catch (err: any) {
      // If direct fetch fails (e.g. Mixed Content or offline), try server proxy
      try {
        const proxyUrl = `${API_BASE_URL}/esp32/proxy?url=${encodeURIComponent(`http://${cleanIp}${endpoint}`)}`;
        await fetch(proxyUrl);
        directOk = true;
        directMsg = `Command proxied to http://${cleanIp}${endpoint}`;
      } catch (proxyErr) {
        // Continue to server sync
      }
    }
  }

  // 2. Also notify local server so state, digital twin, and charts update immediately
  try {
    if (endpoint === "/motor/reset" || endpoint === "/motor/override" || endpoint === "/safety/reset") {
      await fetch(`${API_BASE_URL}/motor`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ command: "RESET" })
      });
    }
    const localRes = await fetch(endpoint, { method: "POST" });
    if (localRes.ok) {
      const json = await localRes.json();
      return {
        success: true,
        statusCode: localRes.status,
        statusText: localRes.statusText || "OK",
        message: directOk ? directMsg : json.message || "Command executed",
        speed: json.speed,
        target: cleanIp ? `ESP32 (${cleanIp}) & Local API` : "Local API"
      };
    }
  } catch (err) {
    // If local fetch had an error but direct went through:
    if (directOk) {
      return {
        success: true,
        message: directMsg,
        target: `ESP32 (${cleanIp})`
      };
    }
  }

  return {
    success: directOk,
    message: directOk ? directMsg : "Request dispatched to ESP32",
    target: cleanIp || "Localhost"
  };
}

export async function fetchEsp32DirectTelemetry(esp32Ip: string): Promise<{
  success: boolean;
  data?: {
    motor_id?: string;
    vibration?: number;
    temperature?: number;
    humidity?: number;
    ax?: number;
    ay?: number;
    az?: number;
    gx?: number;
    gy?: number;
    gz?: number;
    rpm?: number;
    motor_status?: string;
    safety_tripped?: boolean;
  };
  error?: string;
}> {
  const cleanIp = esp32Ip.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (!cleanIp) return { success: false, error: "Invalid ESP32 IP" };

  // Try direct fetch first
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 1900);
    const res = await fetch(`http://${cleanIp}/data`, { signal: controller.signal });
    clearTimeout(timeoutId);
    if (res.ok) {
      const data = await res.json();
      return { success: true, data };
    }
  } catch (err: any) {
    // Try proxy route
    try {
      const proxyRes = await fetch(`${API_BASE_URL}/esp32/proxy?url=${encodeURIComponent(`http://${cleanIp}/data`)}`);
      if (proxyRes.ok) {
        const proxyJson = await proxyRes.json();
        if (proxyJson.success && proxyJson.data) {
          return { success: true, data: proxyJson.data };
        }
      }
    } catch {
      // Fallback failed
    }
    return { success: false, error: err.message || "Could not reach ESP32 on Wi-Fi" };
  }

  return { success: false, error: "Empty response from ESP32" };
}

export interface DhtSensorData {
  temperature: number;
  humidity: number;
}

export interface MpuSensorData {
  ax?: number;
  ay?: number;
  az?: number;
  gx?: number;
  gy?: number;
  gz?: number;
  vibration?: number;
  safety_tripped?: boolean;
}

export async function fetchSensorDHT(esp32Ip?: string): Promise<{ success: boolean; data?: DhtSensorData; error?: string }> {
  const cleanIp = esp32Ip?.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");

  // 1. Direct fetch from physical ESP32
  if (cleanIp && cleanIp !== "192.168.1.50") {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 1900);
      const res = await fetch(`http://${cleanIp}/sensor/dht`, { signal: controller.signal });
      clearTimeout(timeoutId);
      if (res.ok) {
        const json = await res.json();
        return { success: true, data: { temperature: parseFloat(json.temperature), humidity: parseFloat(json.humidity) } };
      }
    } catch {
      // Fallback via server proxy
      try {
        const proxyRes = await fetch(`${API_BASE_URL}/esp32/proxy?url=${encodeURIComponent(`http://${cleanIp}/sensor/dht`)}`);
        if (proxyRes.ok) {
          const pJson = await proxyRes.json();
          if (pJson.success && pJson.data) {
            return { success: true, data: { temperature: parseFloat(pJson.data.temperature), humidity: parseFloat(pJson.data.humidity) } };
          }
        }
      } catch {}
    }
  }

  // 2. Fetch from server endpoint /sensor/dht
  try {
    const res = await fetch("/sensor/dht");
    if (res.ok) {
      const json = await res.json();
      return { success: true, data: { temperature: parseFloat(json.temperature), humidity: parseFloat(json.humidity) } };
    }
  } catch (err: any) {
    return { success: false, error: err.message };
  }

  return { success: false, error: "Unable to reach /sensor/dht" };
}

const safeFloat = (v: any): number | undefined => {
  if (v === null || v === undefined) return undefined;
  const num = parseFloat(v);
  return isNaN(num) ? undefined : num;
};

export async function fetchSensorMPU(esp32Ip?: string): Promise<{ success: boolean; data?: MpuSensorData; error?: string }> {
  const cleanIp = esp32Ip?.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");

  // 1. Direct fetch from physical ESP32
  if (cleanIp && cleanIp !== "192.168.1.50") {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 1900);
      const res = await fetch(`http://${cleanIp}/sensor/mpu`, { signal: controller.signal });
      clearTimeout(timeoutId);
      if (res.ok) {
        const json = await res.json();
        return {
          success: true,
          data: {
            ax: safeFloat(json.ax),
            ay: safeFloat(json.ay),
            az: safeFloat(json.az),
            gx: safeFloat(json.gx),
            gy: safeFloat(json.gy),
            gz: safeFloat(json.gz),
            vibration: safeFloat(json.vibration)
          }
        };
      }
    } catch {
      // Fallback via server proxy
      try {
        const proxyRes = await fetch(`${API_BASE_URL}/esp32/proxy?url=${encodeURIComponent(`http://${cleanIp}/sensor/mpu`)}`);
        if (proxyRes.ok) {
          const pJson = await proxyRes.json();
          if (pJson.success && pJson.data) {
            return {
              success: true,
              data: {
                ax: safeFloat(pJson.data.ax),
                ay: safeFloat(pJson.data.ay),
                az: safeFloat(pJson.data.az),
                gx: safeFloat(pJson.data.gx),
                gy: safeFloat(pJson.data.gy),
                gz: safeFloat(pJson.data.gz),
                vibration: safeFloat(pJson.data.vibration)
              }
            };
          }
        }
      } catch {}
    }
  }

  // 2. Fetch from server endpoint /sensor/mpu
  try {
    const res = await fetch("/sensor/mpu");
    if (res.ok) {
      const json = await res.json();
      return {
        success: true,
        data: {
          ax: safeFloat(json.ax),
          ay: safeFloat(json.ay),
          az: safeFloat(json.az),
          gx: safeFloat(json.gx),
          gy: safeFloat(json.gy),
          gz: safeFloat(json.gz),
          vibration: safeFloat(json.vibration)
        }
      };
    }
  } catch (err: any) {
    return { success: false, error: err.message };
  }

  return { success: false, error: "Unable to reach /sensor/mpu" };
}

export interface RpmSensorData {
  rpm: number;
  speed_percent?: number;
  pwm?: number;
  supply_voltage?: number;
  voltage?: number;
  motor_status?: string;
}

export async function fetchSensorRPM(esp32Ip?: string): Promise<{ success: boolean; data?: RpmSensorData; error?: string }> {
  const cleanIp = esp32Ip?.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");

  // 1. Direct fetch from physical ESP32
  if (cleanIp && cleanIp !== "192.168.1.50") {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 1900);
      const res = await fetch(`http://${cleanIp}/sensor/rpm`, { signal: controller.signal });
      clearTimeout(timeoutId);
      if (res.ok) {
        const json = await res.json();
        const parsedRpm = parseInt(json.rpm !== undefined ? json.rpm : json.rpm_estimate, 10);
        const isRun = json.motor_status === "RUNNING";
        const spPct = json.speed_percent !== undefined ? parseInt(json.speed_percent, 10) : 75;
        const validRpm = !isNaN(parsedRpm) && parsedRpm > 0 ? parsedRpm : (isRun ? Math.round(3000 * (spPct / 100)) : 0);
        return {
          success: true,
          data: {
            rpm: validRpm,
            speed_percent: json.speed_percent !== undefined ? parseInt(json.speed_percent, 10) : undefined,
            pwm: json.pwm !== undefined ? parseInt(json.pwm, 10) : undefined,
            supply_voltage: json.supply_voltage !== undefined ? parseFloat(json.supply_voltage) : 12.0,
            voltage: json.voltage !== undefined ? parseFloat(json.voltage) : undefined,
            motor_status: json.motor_status
          }
        };
      }
    } catch {
      // Fallback via server proxy
      try {
        const proxyRes = await fetch(`${API_BASE_URL}/esp32/proxy?url=${encodeURIComponent(`http://${cleanIp}/sensor/rpm`)}`);
        if (proxyRes.ok) {
          const pJson = await proxyRes.json();
          if (pJson.success && pJson.data) {
            const rawRpm = parseInt(pJson.data.rpm !== undefined ? pJson.data.rpm : pJson.data.rpm_estimate, 10);
            const isRun = pJson.data.motor_status === "RUNNING";
            const spPct = pJson.data.speed_percent !== undefined ? parseInt(pJson.data.speed_percent, 10) : 75;
            const validRpm = !isNaN(rawRpm) && rawRpm > 0 ? rawRpm : (isRun ? Math.round(3000 * (spPct / 100)) : 0);
            return {
              success: true,
              data: {
                rpm: validRpm,
                speed_percent: pJson.data.speed_percent !== undefined ? parseInt(pJson.data.speed_percent, 10) : undefined,
                pwm: pJson.data.pwm !== undefined ? parseInt(pJson.data.pwm, 10) : undefined,
                supply_voltage: pJson.data.supply_voltage !== undefined ? parseFloat(pJson.data.supply_voltage) : 12.0,
                voltage: pJson.data.voltage !== undefined ? parseFloat(pJson.data.voltage) : undefined,
                motor_status: pJson.data.motor_status
              }
            };
          }
        }
      } catch {}
    }
  }

  // 2. Fetch from server endpoint /sensor/rpm
  try {
    const res = await fetch("/sensor/rpm");
    if (res.ok) {
      const json = await res.json();
      const parsedRpm = parseInt(json.rpm !== undefined ? json.rpm : json.rpm_estimate, 10);
      const isRun = json.motor_status === "RUNNING";
      const spPct = json.speed_percent !== undefined ? parseInt(json.speed_percent, 10) : 75;
      const validRpm = !isNaN(parsedRpm) && parsedRpm > 0 ? parsedRpm : (isRun ? Math.round(3000 * (spPct / 100)) : 0);
      return {
        success: true,
        data: {
          rpm: validRpm,
          speed_percent: json.speed_percent !== undefined ? parseInt(json.speed_percent, 10) : undefined,
          pwm: json.pwm !== undefined ? parseInt(json.pwm, 10) : undefined,
          supply_voltage: json.supply_voltage !== undefined ? parseFloat(json.supply_voltage) : 12.0,
          voltage: json.voltage !== undefined ? parseFloat(json.voltage) : undefined,
          motor_status: json.motor_status
        }
      };
    }
  } catch (err: any) {
    return { success: false, error: err.message };
  }

  return { success: false, error: "Unable to reach /sensor/rpm" };
}
