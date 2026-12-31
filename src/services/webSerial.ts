/**
 * Web Serial API Service for Direct ESP32 USB Connection
 * Allows the browser (Chrome, Edge, Opera) to communicate directly with
 * the ESP32 microcontroller over USB (115200 baud) without Wi-Fi,
 * CORS, Mixed-Content, or Cloud Authentication restrictions.
 */

export interface SerialTelemetryData {
  temperature?: number;
  humidity?: number;
  vibration?: number;
  ax?: number;
  ay?: number;
  az?: number;
  gx?: number;
  gy?: number;
  gz?: number;
  status?: string;
  source?: string;
}

type TelemetryCallback = (data: SerialTelemetryData) => void;
type StatusCallback = (status: "disconnected" | "connecting" | "connected" | "error", message?: string) => void;
type RawLogCallback = (log: string) => void;

class WebSerialManager {
  private port: any = null;
  private reader: any = null;
  private writer: any = null;
  private isReading = false;
  private telemetryCallbacks: Set<TelemetryCallback> = new Set();
  private statusCallbacks: Set<StatusCallback> = new Set();
  private logCallbacks: Set<RawLogCallback> = new Set();
  private status: "disconnected" | "connecting" | "connected" | "error" = "disconnected";

  public isSupported(): boolean {
    return typeof navigator !== "undefined" && "serial" in navigator;
  }

  public getStatus() {
    return this.status;
  }

  public onTelemetry(cb: TelemetryCallback) {
    this.telemetryCallbacks.add(cb);
    return () => this.telemetryCallbacks.delete(cb);
  }

  public onStatus(cb: StatusCallback) {
    this.statusCallbacks.add(cb);
    cb(this.status);
    return () => this.statusCallbacks.delete(cb);
  }

  public onLog(cb: RawLogCallback) {
    this.logCallbacks.add(cb);
    return () => this.logCallbacks.delete(cb);
  }

  private notifyStatus(status: "disconnected" | "connecting" | "connected" | "error", message?: string) {
    this.status = status;
    this.statusCallbacks.forEach((cb) => cb(status, message));
  }

  private notifyLog(line: string) {
    this.logCallbacks.forEach((cb) => cb(line));
  }

  public async connect(baudRate: number = 115200): Promise<boolean> {
    if (!this.isSupported()) {
      this.notifyStatus("error", "Web Serial API is not supported in this browser. Please use Google Chrome, Microsoft Edge, or Opera.");
      return false;
    }

    try {
      this.notifyStatus("connecting", "Requesting USB Serial port...");
      // Prompt user to select port
      this.port = await (navigator as any).serial.requestPort();
      await this.port.open({ baudRate });

      this.notifyStatus("connected", `Connected via USB Serial (${baudRate} baud)`);
      this.notifyLog(`[SYSTEM] USB Serial Port opened successfully at ${baudRate} baud.`);

      this.startReading();
      return true;
    } catch (err: any) {
      if (err.name === "NotFoundError") {
        this.notifyStatus("disconnected", "No port selected.");
      } else {
        this.notifyStatus("error", err.message || "Failed to open serial port.");
      }
      return false;
    }
  }

  public async disconnect(): Promise<void> {
    this.isReading = false;
    try {
      if (this.reader) {
        await this.reader.cancel();
        this.reader = null;
      }
      if (this.writer) {
        await this.writer.close();
        this.writer = null;
      }
      if (this.port) {
        await this.port.close();
        this.port = null;
      }
    } catch (err) {
      console.warn("Error closing serial port:", err);
    }
    this.notifyStatus("disconnected", "USB Serial disconnected.");
    this.notifyLog("[SYSTEM] USB Serial port closed.");
  }

  public async sendCommand(cmd: string): Promise<boolean> {
    if (!this.port || this.status !== "connected") {
      return false;
    }

    try {
      const textEncoder = new TextEncoderStream();
      const writableStreamClosed = textEncoder.readable.pipeTo(this.port.writable);
      const writer = textEncoder.writable.getWriter();
      await writer.write(cmd + "\n");
      writer.releaseLock();
      this.notifyLog(`[COMMAND SENT] 👉 ${cmd}`);
      return true;
    } catch (err: any) {
      this.notifyLog(`[ERROR SENDING COMMAND] ${err.message}`);
      return false;
    }
  }

  private async startReading() {
    if (!this.port || !this.port.readable) return;
    this.isReading = true;

    try {
      const textDecoder = new TextDecoderStream();
      this.port.readable.pipeTo(textDecoder.writable);
      this.reader = textDecoder.readable.getReader();

      let buffer = "";

      while (this.isReading) {
        const { value, done } = await this.reader.read();
        if (done) break;
        if (value) {
          buffer += value;
          const lines = buffer.split("\n");
          // Keep the last incomplete fragment in buffer
          buffer = lines.pop() || "";

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            this.notifyLog(trimmed);
            this.parseLine(trimmed);
          }
        }
      }
    } catch (err: any) {
      if (this.isReading) {
        console.warn("Serial read error:", err);
        this.notifyStatus("error", err.message || "Serial communication dropped.");
      }
    } finally {
      this.isReading = false;
    }
  }

  private parseLine(line: string) {
    // 1. Check for explicit JSON marker: TELEMETRY_JSON: {...}
    if (line.includes("TELEMETRY_JSON:")) {
      try {
        const jsonPart = line.substring(line.indexOf("TELEMETRY_JSON:") + 15).trim();
        const data = JSON.parse(jsonPart);
        this.telemetryCallbacks.forEach((cb) => cb({ ...data, source: "ESP32 (USB Serial)" }));
        return;
      } catch (e) {
        // Fallthrough
      }
    }

    // 2. Check for raw JSON format: {"motor_id": ...}
    if (line.startsWith("{") && line.endsWith("}")) {
      try {
        const data = JSON.parse(line);
        if (data.temperature !== undefined || data.vibration !== undefined) {
          this.telemetryCallbacks.forEach((cb) => cb({ ...data, source: "ESP32 (USB Serial)" }));
          return;
        }
      } catch (e) {
        // Fallthrough
      }
    }

    // 3. Fallback: Parse human-readable Serial.print diagnostics from the sketch:
    // "🌡️ Temp: 32.5 °C | 💧 Humidity: 54.0 %"
    // "⚡ Vibration: 1.45 mm/s RMS (ISO 10816)"
    if (line.includes("Temp:") && line.includes("Humidity:")) {
      const tempMatch = line.match(/Temp:\s*([\d.]+)/i);
      const humMatch = line.match(/Humidity:\s*([\d.]+)/i);
      if (tempMatch || humMatch) {
        const payload: SerialTelemetryData = {
          temperature: tempMatch ? parseFloat(tempMatch[1]) : undefined,
          humidity: humMatch ? parseFloat(humMatch[1]) : undefined,
          source: "ESP32 (USB Serial)"
        };
        this.telemetryCallbacks.forEach((cb) => cb(payload));
      }
    } else if (line.includes("Vibration:") && line.includes("mm/s")) {
      const vibMatch = line.match(/Vibration:\s*([\d.]+)/i);
      if (vibMatch) {
        this.telemetryCallbacks.forEach((cb) =>
          cb({ vibration: parseFloat(vibMatch[1]), source: "ESP32 (USB Serial)" })
        );
      }
    }
  }
}

export const webSerial = new WebSerialManager();
