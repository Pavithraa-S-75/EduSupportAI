# 🎓 EduSupport AI

### AI-Powered Student Support & Dropout Risk Prediction System

EduSupport AI is a web-based demonstration platform designed to manage synthetic student records, review estimated dropout-risk indicators, and coordinate student support activities.

> ⚠️ **Synthetic Data Disclaimer**
>
> This project uses 100% synthetic data for student records, model training, and evaluation. Predictions are experimental decision-support estimates, not diagnoses or validated indicators for real-world student decisions.
>
> **Do not enter or import real student information.**

---

## ✨ Key Features

- **Role-Based Access Control:** Separate dashboards and backend permissions for Admin, Faculty, Counsellor, and Student roles.
- **Student Records:** Create, search, and manage synthetic student profiles.
- **Dropout Risk Estimates:** Generate ML-based risk indicators using attendance, grade, and engagement metrics.
- **Model Evaluation:** Compare Logistic Regression and Random Forest performance using a held-out synthetic test set.
- **Support Case Management:** Track counselling cases, interventions, progress notes, and follow-ups.
- **CSV Export:** Export permitted synthetic student and progress data.

---

## 🛠️ Technology Stack

| Component | Technology |
|---|---|
| Frontend | React 18, Vite |
| Backend | Node.js, Express |
| Authentication | bcrypt, Signed HttpOnly Cookies |
| ML Service | Python 3.10+, scikit-learn |
| Training Dataset | 2,400 Synthetic Samples |
| Storage | Local JSON Files |
| Database | No external database required |

---

## 🏗️ System Architecture

The application follows a three-service architecture consisting of a React frontend, an Express backend, and a Python-based Machine Learning service.

```text
              React + Vite Frontend
                       |
                       | API Requests
                       v
                 Express Backend
                       |
             +---------+---------+
             |                   |
             v                   v
        JSON Storage       Python ML Service
             |                   |
       Student Records     scikit-learn Models
       Support Cases             |
                                 v
                         Risk Prediction

markdown

## Architecture Components

- **Frontend:** Provides the user interface and role-specific dashboards.
- **Backend:** Handles API requests, authentication, authorization, and business logic.
- **JSON Storage:** Stores synthetic student records and support case information.
- **ML Service:** Processes prediction requests using scikit-learn models and returns estimated dropout-risk indicators.

---

## 🚀 Getting Started

Follow these instructions to set up and run the project on Windows using PowerShell.

### Prerequisites

| Requirement | Version |
|---|---|
| Node.js | v20 or later |
| npm | Included with Node.js |
| Python | 3.10 or later |
| pip | Python package installer |

### 1. Install Dependencies

Open PowerShell in the project root directory.

```powershell
# Install root, backend, and frontend dependencies
npm install
npm --prefix backend install
npm --prefix frontend install

# Create Python virtual environment
py -3 -m venv ml-service\.venv

# Install Python ML dependencies
ml-service\.venv\Scripts\python.exe -m pip install -r ml-service\requirements.txt

2. Configure Environment Variables

Copy the example environment file:

powershell

Copy-Item .env.example backend\.env

Open backend\.env and configure the following variables:

Variable | Description
JWT_SECRET | Random secret containing at least 32 characters
ADMIN_NAME | Display name for the initial Admin account
ADMIN_EMAIL | Admin login email address
ADMIN_PASSWORD | Strong Admin password (16+ characters)

Generate a secure JWT secret:

powershell

py -3 -c "import secrets; print(secrets.token_urlsafe(48))"

🔒 Security Note: Never commit your backend\.env file or expose your environment secrets publicly.

3. Run the Application

Start all three services concurrently from the project root:

powershell

npm run dev

Alternatively, start each service separately using three PowerShell terminals.

Terminal 1 – Python ML Service

powershell

ml-service\.venv\Scripts\python.exe ml-service\app\server.py

Service URL: http://127.0.0.1:8000 (http://127.0.0.1:8000?utm_source=chatgpt.com)

Terminal 2 – Express Backend

powershell

npm --prefix backend run dev

Service URL: http://127.0.0.1:3001 (http://127.0.0.1:3001?utm_source=chatgpt.com)

Terminal 3 – React Frontend

powershell

npm --prefix frontend run dev

Application URL: http://localhost:5173 (http://localhost:5173?utm_source=chatgpt.com)

🧑‍💻 Optional: Seed Development Demo Accounts

Demo accounts can optionally be generated for testing different user roles.

1. Add DEMO_PASSWORD (12+ characters) to backend\.env.
2. Ensure the Python ML service and Express backend are running.
3. Execute the following command from the project root:

powershell

npm --prefix backend run seed:demo

Generated demo accounts:

Role | Email
Student | student.demo@example.test
Faculty | faculty.demo@example.test
Counsellor | counsellor.demo@example.test

All accounts use your configured DEMO_PASSWORD.

🧪 Testing & Production Build

Backend Tests

powershell

npm --prefix backend test

ML Service Tests

powershell

ml-service\.venv\Scripts\python.exe -m unittest discover -s ml-service\tests -v

Frontend Tests

powershell

npm --prefix frontend test

Build Frontend for Production

powershell

npm --prefix frontend run build

The production build will be generated in:

text

frontend/
└── dist/

🗺️ Future Roadmap

- Validation on properly governed, anonymized real-world datasets.
- Model explainability using feature importance and SHAP indicators.
- Personalized intervention recommendations and staff notifications.
- Time-series analysis of longitudinal student engagement.

📌 Project Information

EduSupport AI is an academic demonstration project focused on exploring the application of Artificial Intelligence and Machine Learning in student support and dropout-risk estimation.

Disclaimer: All student records and predictions are synthetic and experimental. The system is not intended for making real-world educational decisions.




