🎓 EduSupport AI

AI-Powered Student Support & Dropout Risk Prediction System
EduSupport AI is a web-based demonstration platform for managing synthetic student records, reviewing estimated dropout-risk indicators, and coordinating student support activities.
⚠️ Synthetic Data Disclaimer: This project uses 100% synthetic data for records, model training, and evaluation. Predictions are experimental decision-support estimates—not diagnoses or validated indicators for real-world student decisions. Do not enter or import real student information.

✨ Key Features

• 🔐 Role-Based Access Control: Separate dashboards and backend permissions for Admin, Faculty, Counsellor, and Student roles.
• 📋 Student Records: Create, search, and manage synthetic student profiles.
• 📊 Dropout Risk Estimates: Generate ML-based risk indicators using attendance, grade, and engagement metrics.
• 🧪 Model Evaluation: Inspect performance metrics (Logistic Regression vs. Random Forest) evaluated on a held-out synthetic test set.
• 🤝 Support Case Management: Track counselling cases, interventions, progress notes, and follow-ups.
• 📤 CSV Export: Export permitted synthetic student and progress data.

🛠️ Tech Stack & Architecture


Layer	Technologies
Frontend
	React 18, Vite
Backend
	Node.js, Express, bcrypt, Signed HttpOnly Cookies
ML Service
	Python 3.10+, scikit-learn (2,400 synthetic samples)
Storage
	Local JSON files (no external database required)

text
React + Vite Frontend
        │ (/api requests)
        ▼
 Express Backend ──────► JSON File Storage
        │
        ▼
 Python ML Service ────► scikit-learn Models
Use code with caution.

🚀 Getting Started (Windows PowerShell)


Prerequisites

• Node.js v20+ & npm
• Python 3.10+ & pip

1. Install Dependencies

powershell
# Install root, backend, and frontend packages
npm install
npm --prefix backend install
npm --prefix frontend install

# Create Python virtual environment & install ML dependencies
py -3 -m venv ml-service\.venv
ml-service\.venv\Scripts\python.exe -m pip install -r ml-service\requirements.txt
Use code with caution.

2. Configure Environment Variables

Copy the example file and open backend\.env:
powershell
Copy-Item .env.example backend\.env
Use code with caution.
Set the following required values in backend\.env (never commit this file):
• JWT_SECRET: A random secret (32+ chars). Generate one with:powershell
py -3 -c "import secrets; print(secrets.token_urlsafe(48))"
Use code with caution.
• ADMIN_NAME: Display name for the initial Admin account.
• ADMIN_EMAIL: Admin login email.
• ADMIN_PASSWORD: Strong Admin password (16+ chars).

3. Run the Application

Start all three services concurrently from the project root:
powershell
npm run dev
Use code with caution.
Alternatively, run each service in a separate terminal:
powershell
# Terminal 1: Python ML Service (http://127.0.0.1:8000)
ml-service\.venv\Scripts\python.exe ml-service\app\server.py

# Terminal 2: Express Backend (http://127.0.0.1:3001)
npm --prefix backend run dev

# Terminal 3: React Frontend (http://localhost:5173)
npm --prefix frontend run dev
Use code with caution.

🧑‍💻 Optional: Seed Development Demo Accounts

1. Add DEMO_PASSWORD (12+ chars) to backend\.env.
2. Ensure the ML service and Express backend are running.
3. Run the seeder from the project root:powershell
npm --prefix backend run seed:demo
Use code with caution.
Generated Demo Accounts (uses your configured DEMO_PASSWORD):
• Student: student.demo@example.test
• Faculty: faculty.demo@example.test
• Counsellor: counsellor.demo@example.test

🧪 Testing & Production Build

powershell
# Run test suites
npm --prefix backend test
ml-service\.venv\Scripts\python.exe -m unittest discover -s ml-service\tests -v
npm --prefix frontend test

# Build frontend for production (outputs to frontend/dist)
npm --prefix frontend run build
Use code with caution.

🗺️ Future Roadmap

• Validation on properly governed, anonymized real-world datasets
• Model explainability (e.g., feature importance / SHAP indicators)
• Personalized intervention recommendations & staff notifications
• Time-series analysis of longitudinal student engagement
