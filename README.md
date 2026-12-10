EduSupport AI

AI-Powered Student Support and Dropout Risk Prediction System

EduSupport AI is a web-based demonstration platform for managing
synthetic student records, reviewing estimated dropout-risk indicators,
and coordinating student support activities. It combines a React
frontend, an Express API, and a Python machine-learning service.
Synthetic Data Evaluation --- Not Validated on Real Student Data.

This project uses synthetic data for its records, model training,
evaluation, and demonstrations. Its predictions are experimental
decision-support estimates---not diagnoses, proof of a student's
circumstances, or a basis for consequential decisions. The system has
not been validated using real student data.

Features
- Role-based access: Separate experiences for Admin, Faculty,
  Counsellor, and Student users.
- Student records: Create, view, search, and manage synthetic
  student profiles according to account permissions.
- Risk estimates: Generate model-based estimates using attendance,
  grade, and engagement inputs.
- Model evaluation: Review evaluation metrics calculated using a
  held-out synthetic test set.
- Student support: Manage counselling cases, interventions,
  progress observations, and follow-up information.
- Reports: Export permitted synthetic student and progress
  information as CSV.
- Access controls: Enforce role and student-assignment permissions
  in the backend.

Technology stack

  Layer                               Technologies
  Frontend                            React 18, Vite

  Backend                             Node.js, Express

  Machine learning                    Python, scikit-learn

  Data storage                        JSON files
  
  
Authentication bcrypt password hashing, signed HttpOnly cookie sessions

Architecture

React + Vite frontend
        |
        | /api requests
        v
Express backend
   |          |
   |          +---- JSON-file storage
   |
   +--------------- Python ML service
                         |
                         +---- scikit-learn models

The frontend communicates with the Express backend. The backend handles
authentication, authorization, application operations, and JSON-file
persistence. It sends prediction and evaluation requests to the local
Python machine-learning service.

Machine-learning approach

The machine-learning service trains and compares Logistic Regression and
Random Forest models using a generated dataset of 2,400 synthetic
examples. The data is split into training, validation, and held-out test
partitions. Validation F1 is used to select the displayed default model;
evaluation metrics are calculated on the held-out synthetic test
partition.

The generated data and feature relationships are illustrative. Reported
metrics describe performance on this synthetic test data only; they do
not establish real-world accuracy, causality, or suitability for
student-level decisions.

Requirements
- Node.js 20 or newer
- npm
- Python 3.10 or newer
- pip
The setup commands below are written for Windows PowerShell.

Installation and setup

1. Install Node.js dependencies
Run these commands from the project root:
npm install
Push-Location backend
npm install
Pop-Location
Push-Location frontend
npm install
Pop-Location

2. Create the Python environment
py -3 -m venv ml-service\.venv
ml-service\.venv\Scripts\python.exe -m pip install -r ml-service\requirements.txt

3. Configure environment variables
Copy the example environment file:
Copy-Item .env.example backend\.env
Open backend\.env and set the following values:
- JWT_SECRET: a unique, randomly generated secret of at least 32
  characters.
- ADMIN_NAME: the name for the initial Admin account.
- ADMIN_EMAIL: the Admin sign-in email.
- ADMIN_PASSWORD: a strong, unique Admin password of at least 16
  characters.
Generate a random secret with:
py -3 -c "import secrets; print(secrets.token_urlsafe(48))"
Copy the generated value into JWT_SECRET. Keep backend\.env private.
Never commit it, publish its contents, or place secrets in frontend
environment variables.

The initial Admin account is provisioned from these values on first
startup. Once created, its account and password are preserved on later
starts; changing the environment password does not automatically reset
an existing Admin account.

4. Start the application
You can start all three services together from the project root:
npm run dev
Alternatively, start each service in a separate terminal from the
project root:

Terminal 1 --- Machine-learning service
ml-service\.venv\Scripts\python.exe ml-service\app\server.py
Terminal 2 --- Backend
npm --prefix backend run dev
Terminal 3 --- Frontend
npm --prefix frontend run dev
When running with the default development configuration:
- Frontend: http://localhost:5173
- Backend: http://127.0.0.1:3001
- Machine-learning service: http://127.0.0.1:8000
Open the frontend address in your browser.
Development demo accounts
Optional synthetic demo accounts can be created for local development.

They are not created through public registration and must not be used in
production.
1. Add a unique DEMO_PASSWORD of at least 12 characters to
   backend\.env.
2. Start the Python machine-learning service and the Express backend.
3. In another terminal, run:
npm --prefix backend run seed:demo
The seeder creates synthetic Student, Faculty, and Counsellor accounts
and a synthetic student roster. It uses the configured development-only
password for these demo accounts. The Admin account is configured
separately through ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD.

Demo email addresses:
- student.demo@example.test
- faculty.demo@example.test
- counsellor.demo@example.test
These are example-only addresses. The demo password is the value you
configured as DEMO_PASSWORD; no default password is provided.
Testing and production build
Run the tests and build commands from the project root:
npm --prefix backend test
ml-service\.venv\Scripts\python.exe -m unittest discover -s ml-service\tests -v
npm --prefix frontend test
npm --prefix frontend run build
The frontend production build is generated in frontend/dist.


Data, privacy, and security notes
- The application uses JSON files for persistence; it does not use a
  database.
- Student records and machine-learning examples in this demonstration
  are synthetic.
- Do not enter real student information or import real-world student
  datasets.
- CSV imports are intended for records explicitly marked as synthetic.
- Passwords are hashed, and authenticated sessions use signed HttpOnly
  cookies.
- Role and student-assignment permissions are checked by the backend.
- Counselling information is restricted to authorized users.
- Keep environment files and generated application data private. Back
  up data before making manual changes.

Limitations

This is an educational and demonstration project. The model has not been
validated on real student data, and synthetic evaluation results must
not be interpreted as evidence of real-world predictive performance.
Risk categories and probabilities should not be treated as definitive
judgments about any student.

Future enhancements

Potential future work includes authorized validation using appropriately
governed and anonymized data, additional model comparisons,
explainability improvements, personalized support recommendations, staff
notifications, and time-aware analysis based on suitable historical
records.
