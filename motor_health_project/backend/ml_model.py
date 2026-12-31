# =========================================================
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

def generate_synthetic_dataset(num_samples=1200):
    np.random.seed(42)
    data = []

    for _ in range(num_samples // 3):
        v = np.random.uniform(0.5, 8.0)
        t = np.random.uniform(25.0, 44.0)
        data.append([v, t, "Healthy"])

    for _ in range(num_samples // 3):
        v = np.random.uniform(8.01, 12.0)
        t = np.random.uniform(45.0, 64.0)
        data.append([v, t, "Early Warning"])

    for _ in range(num_samples // 3):
        v = np.random.uniform(12.01, 22.0)
        t = np.random.uniform(65.0, 90.0)
        data.append([v, t, "Fault Detected"])

    df = pd.DataFrame(data, columns=['vibration', 'temperature', 'label'])
    return df

def train_or_load_model():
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
    global _model_instance
    if _model_instance is None:
        _model_instance = train_or_load_model()

    features = np.array([[vibration, temperature]])
    prediction = _model_instance.predict(features)[0]
    probs = _model_instance.predict_proba(features)[0]
    confidence = float(np.max(probs))

    if prediction == "Healthy":
        score = max(90, int(100 - (vibration / 8.0) * 7 - (temperature / 45.0) * 3))
        explanation = f"Vibration ({vibration:.2f} mm/s) and Temperature ({temperature:.1f} °C) are within safe operating bounds."
    elif prediction == "Early Warning":
        score = max(60, min(88, int(88 - ((vibration - 8.0) / 4.0) * 25 - ((temperature - 45) / 20) * 10)))
        explanation = f"Elevated telemetry detected. Inspection recommended before bearing wear worsens."
    else:
        score = max(15, int(55 - (vibration - 12.0) * 4 - (temperature - 65) * 1.2))
        explanation = f"Critical mechanical imbalance or thermal overload detected! Immediate maintenance required."

    return prediction, score, confidence, explanation

def is_model_ready():
    return _model_instance is not None or os.path.exists(MODEL_PATH)
