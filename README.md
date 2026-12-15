
# 🎓 EduSupport AI

### AI-Powered Student Support & Dropout Risk Prediction System

EduSupport AI is a web-based platform for managing synthetic student records, estimating dropout-risk indicators, and coordinating student support activities.

> ⚠️ **Synthetic Data Disclaimer**
>
> This project uses 100% synthetic data for student records, model training, and evaluation. Predictions are experimental decision-support estimates, not validated indicators for real-world decisions.
>
> **Do not enter or import real student information.**

---

## ✨ Key Features

- **Role-Based Access:** Separate dashboards and permissions for Admin, Faculty, Counsellor, and Student roles.
- **Student Management:** Create, search, and manage synthetic student records.
- **Risk Estimation:** Generate ML-based dropout-risk indicators using attendance, grades, and engagement.
- **Model Evaluation:** Compare Logistic Regression and Random Forest models.
- **Support Management:** Track counselling cases, interventions, and progress.
- **CSV Export:** Export permitted synthetic student and progress data.

---

## 🛠️ Technology Stack

| Component | Technology |
|---|---|
| Frontend | React 18, Vite |
| Backend | Node.js, Express |
| Authentication | bcrypt, Signed HttpOnly Cookies |
| ML Service | Python, scikit-learn |
| Training Data | 2,400 Synthetic Samples |
| Storage | Local JSON Files |

---

## 🏗️ System Architecture

EduSupport AI uses three services: React frontend, Express backend, and Python ML service.

```text
           React + Vite Frontend
                    |
                    v
              Express Backend
                    |
          +---------+---------+
          |                   |
          v                   v
     JSON Storage        Python ML Service
          |                   |
    Student Records      ML Predictions
    Support Cases
```

---

## 🚀 Getting Started

### Prerequisites

- Node.js v20 or later
- Python 3.10 or later
- npm and pip

### 1. Install Dependencies

Run from the project root in PowerShell:

```powershell
npm install
npm --prefix backend install
npm --prefix frontend install

py -3 -m venv ml-service\.venv

ml-service\.venv\Scripts\python.exe -m pip install -r ml-service\requirements.txt
```

### 2. Configure Environment Variables

Copy the example environment file:

```powershell
Copy-Item .env.example backend\.env
```

Configure these variables in `backend\.env`:

| Variable | Description |
|---|---|
| JWT_SECRET | Random secret (32+ characters) |
| ADMIN_NAME | Initial Admin display name |
| ADMIN_EMAIL | Admin login email |
| ADMIN_PASSWORD | Strong Admin password (16+ characters) |

Generate a secure JWT secret:

```powershell
py -3 -c "import secrets; print(secrets.token_urlsafe(48))"
```

**Security:** Never commit `backend\.env` or expose environment secrets publicly.

### 3. Run the Application

Start all services from the project root:

```powershell
npm run dev
```

Alternatively, use three separate PowerShell terminals:

**Python ML Service**

```powershell
ml-service\.venv\Scripts\python.exe ml-service\app\server.py
```

**Express Backend**

```powershell
npm --prefix backend run dev
```

**React Frontend**

```powershell
npm --prefix frontend run dev
```

Open the application at:

**http://localhost:5173**

Service URLs:
- ML Service: `http://127.0.0.1:8000`
- Backend: `http://127.0.0.1:3001`

---

## 🧪 Testing

Run the following commands from the project root:

**Backend**

```powershell
npm --prefix backend test
```

**ML Service**

```powershell
ml-service\.venv\Scripts\python.exe -m unittest discover -s ml-service\tests -v
```

**Frontend**

```powershell
npm --prefix frontend test
```

---

## 🗺️ Future Roadmap

- Validation using governed, anonymized real-world datasets.
- Explainable AI using feature importance and SHAP.
- Personalized support recommendations and time-series analysis.

---
