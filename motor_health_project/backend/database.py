# =========================================================
# AI MOTOR HEALTH MONITOR - SQLite Database Handler
# File: motor_health_project/backend/database.py
# =========================================================

import sqlite3
import os

DB_PATH = os.path.join(os.path.dirname(__file__), '../database/motor.db')

def get_db_connection():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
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
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute('SELECT * FROM sensor_data ORDER BY id DESC LIMIT 1')
    row = cursor.fetchone()
    conn.close()
    if row:
        return dict(row)
    return None

def get_history(limit=50):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute('SELECT * FROM (SELECT * FROM sensor_data ORDER BY id DESC LIMIT ?) ORDER BY id ASC', (limit,))
    rows = cursor.fetchall()
    conn.close()
    return [dict(r) for r in rows]

def check_connection():
    try:
        conn = get_db_connection()
        conn.close()
        return True
    except Exception:
        return False
