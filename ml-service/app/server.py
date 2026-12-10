import json
import os
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import confusion_matrix, f1_score, precision_score, recall_score, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

SEED = 731
FEATURES = ["attendance", "grade", "engagement"]
LABEL = "Synthetic Data Evaluation — Not Validated on Real Student Data."
_lock = threading.Lock()
_cache = None


def dataset():
    rng = np.random.RandomState(SEED)
    attendance = rng.uniform(35, 100, 2400)
    grade = rng.uniform(35, 100, 2400)
    engagement = rng.uniform(0, 10, 2400)
    latent = 0.055 * (75 - attendance) + 0.035 * (70 - grade) + 0.42 * (4.5 - engagement) + rng.normal(0, 1.4, 2400)
    dropout = (latent > np.median(latent)).astype(int)
    x = np.column_stack([attendance, grade, engagement])
    return x, dropout


def train():
    x, y = dataset()
    x_train_validation, x_test, y_train_validation, y_test = train_test_split(
        x, y, test_size=0.2, random_state=SEED, stratify=y
    )
    x_train, x_validation, y_train, y_validation = train_test_split(
        x_train_validation, y_train_validation, test_size=0.2, random_state=SEED + 1, stratify=y_train_validation
    )
    factories = {
        "logistic_regression": lambda: Pipeline([
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
            ("model", LogisticRegression(max_iter=1000, random_state=SEED)),
        ]),
        "random_forest": lambda: Pipeline([
            ("imputer", SimpleImputer(strategy="median")),
            ("model", RandomForestClassifier(n_estimators=120, max_depth=8, random_state=SEED, n_jobs=1)),
        ]),
    }
    fitted, validation_scores = {}, {}
    for name, factory in factories.items():
        model = factory().fit(x_train, y_train)
        validation_scores[name] = f1_score(y_validation, model.predict(x_validation), zero_division=0)
        fitted[name] = model
    comparisons = {}
    for name, model in fitted.items():
        predicted = model.predict(x_test)
        probabilities = model.predict_proba(x_test)[:, 1]
        comparisons[name] = {
            "precision": round(float(precision_score(y_test, predicted, zero_division=0)), 4),
            "recall": round(float(recall_score(y_test, predicted, zero_division=0)), 4),
            "f1": round(float(f1_score(y_test, predicted, zero_division=0)), 4),
            "rocAuc": round(float(roc_auc_score(y_test, probabilities)), 4),
            "confusionMatrix": confusion_matrix(y_test, predicted, labels=[0, 1]).tolist(),
            "testRecords": int(len(y_test)),
        }
    selected = max(validation_scores, key=validation_scores.get)
    return {
        "models": fitted,
        "selected": selected,
        "comparisons": comparisons,
        "splits": {"train": len(y_train), "validation": len(y_validation), "test": len(y_test)},
    }


def evaluation():
    global _cache
    with _lock:
        if _cache is None:
            _cache = train()
        cache = _cache
    return {
        "evaluationLabel": LABEL,
        "seed": SEED,
        "methodology": "Generated synthetic records are split into train, validation, and held-out test partitions. Preprocessing is fitted within each training-only pipeline. The validation F1 selects a model; reported comparisons are computed on the held-out test set.",
        "splits": cache["splits"],
        "models": cache["comparisons"],
        "selectedByValidationF1": cache["selected"],
    }


def validate_features(payload):
    if not isinstance(payload, dict) or set(payload) != set(FEATURES):
        raise ValueError("features must contain exactly attendance, grade, and engagement")
    values = []
    for key, low, high in [("attendance", 0, 100), ("grade", 0, 100), ("engagement", 0, 10)]:
        value = payload[key]
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not np.isfinite(value) or not low <= value <= high:
            raise ValueError(f"{key} must be a finite number between {low} and {high}")
        values.append(float(value))
    return np.array([values])


def predict(payload):
    features = validate_features(payload.get("features"))
    result = evaluation()
    requested = payload.get("model", result["selectedByValidationF1"])
    if requested not in ("logistic_regression", "random_forest"):
        raise ValueError("model must be logistic_regression or random_forest")
    model = _cache["models"][requested]
    probability = float(model.predict_proba(features)[0, 1])
    risk = "high" if probability >= 0.7 else "medium" if probability >= 0.4 else "low"
    if requested == "random_forest":
        importances = model.named_steps["model"].feature_importances_
    else:
        importances = np.abs(model.named_steps["model"].coef_[0])
    factors = [
        {"feature": FEATURES[index], "importance": round(float(importances[index]), 4), "scope": "global model importance; not an individual causal explanation"}
        for index in np.argsort(importances)[::-1]
    ]
    return {
        "model": requested,
        "probability": round(probability, 4),
        "risk": risk,
        "factors": factors,
        "evaluationLabel": LABEL,
        "limitations": "This model is trained and evaluated only on generated synthetic data. Scores are not validated for real students and must not be used to make consequential decisions.",
    }


class Handler(BaseHTTPRequestHandler):
    def _respond(self, status, body):
        encoded = json.dumps(body).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(encoded)))
        self.end_headers()
        self.wfile.write(encoded)

    def do_GET(self):
        if self.path == "/health":
            return self._respond(200, {"status": "ok"})
        return self._respond(404, {"error": "Not found"})

    def do_POST(self):
        if self.path not in ("/predict", "/evaluate"):
            return self._respond(404, {"error": "Not found"})
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length > 16384:
                raise ValueError("Request body is too large")
            payload = json.loads(self.rfile.read(length))
            if not isinstance(payload, dict):
                raise ValueError("Request body must be a JSON object")
            result = predict(payload) if self.path == "/predict" else evaluation()
            return self._respond(200, result)
        except (ValueError, json.JSONDecodeError) as error:
            return self._respond(400, {"error": str(error)})
        except Exception:
            return self._respond(500, {"error": "Model operation failed"})

    def log_message(self, fmt, *args):
        pass


if __name__ == "__main__":
    host = os.environ.get("ML_HOST", "127.0.0.1")
    port = int(os.environ.get("ML_PORT", "8000"))
    ThreadingHTTPServer((host, port), Handler).serve_forever()
