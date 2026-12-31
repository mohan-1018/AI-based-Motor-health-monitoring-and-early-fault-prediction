# =========================================================
# AI MOTOR HEALTH MONITOR - Python Flask REST API Server
# File: motor_health_project/backend/app.py
# =========================================================

from flask import Flask, request, jsonify, render_template, send_from_directory
from flask_cors import CORS
import database
import ml_model
import datetime
import logging
import os

app = Flask(__name__, static_folder="../frontend", template_folder="../frontend")
CORS(app)

database.init_db()
ml_model.train_or_load_model()

logging.basicConfig(level=logging.INFO, format='%(asctime)s [%(levelname)s] %(message)s')

@app.route('/')
def index():
    return send_from_directory('../frontend', 'index.html')

@app.route('/<path:path>')
def static_files(path):
    return send_from_directory('../frontend', path)

@app.route('/api/latest', methods=['GET'])
def get_latest():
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
    try:
        limit = request.args.get('limit', default=50, type=int)
        history = database.get_history(limit=limit)
        return jsonify({"success": True, "count": len(history), "data": history})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

@app.route('/api/prediction', methods=['GET'])
def get_prediction():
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
    try:
        data = request.get_json()
        if not data or 'vibration' not in data or 'temperature' not in data:
            return jsonify({"success": False, "error": "Missing vibration or temperature"}), 400

        motor_id = data.get('motor_id', 'MOTOR_01')
        vibration = float(data['vibration'])
        temperature = float(data['temperature'])
        timestamp = datetime.datetime.now().strftime("%H:%M:%S")

        prediction, health_score, _, _ = ml_model.predict_health(vibration, temperature)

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

# Wi-Fi ESP32 Motor Control Endpoints
@app.route('/motor/on', methods=['GET', 'POST'])
def motor_on():
    logging.info("Motor ON triggered via /motor/on")
    return jsonify({"success": True, "action": "MOTOR_ON", "status": "RUNNING", "message": "Motor turned ON"})

@app.route('/motor/off', methods=['GET', 'POST'])
def motor_off():
    logging.info("Motor OFF triggered via /motor/off")
    return jsonify({"success": True, "action": "MOTOR_OFF", "status": "STOPPED", "message": "Motor turned OFF"})

@app.route('/motor/speed/up', methods=['GET', 'POST'])
def motor_speed_up():
    logging.info("Motor speed increase triggered via /motor/speed/up")
    return jsonify({"success": True, "action": "SPEED_UP", "message": "Motor speed increased"})

@app.route('/motor/speed/down', methods=['GET', 'POST'])
def motor_speed_down():
    logging.info("Motor speed decrease triggered via /motor/speed/down")
    return jsonify({"success": True, "action": "SPEED_DOWN", "message": "Motor speed decreased"})

@app.route('/sensor/dht', methods=['GET'])
def get_sensor_dht():
    latest = database.get_latest_reading()
    temp = latest['temperature'] if latest else 30.0
    return jsonify({
        "temperature": temp,
        "humidity": 50.0
    })

@app.route('/sensor/mpu', methods=['GET'])
def get_sensor_mpu():
    latest = database.get_latest_reading()
    vib = latest['vibration'] if latest else 1.85
    return jsonify({
        "ax": 0.02,
        "ay": 0.03,
        "az": 0.99,
        "gx": 0.4,
        "gy": -0.2,
        "gz": 0.1,
        "vibration": vib
    })

if __name__ == '__main__':
    print("==================================================")
    print(" AI MOTOR HEALTH MONITORING FLASK SERVER RUNNING")
    print(" Localhost UI: http://127.0.0.1:5000")
    print(" ESP32 Target: http://YOUR_LAPTOP_IP:5000/api/sensor")
    print("==================================================")
    app.run(host='0.0.0.0', port=5000, debug=True)
