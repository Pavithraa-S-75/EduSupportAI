# EduSupport AI

EduSupport AI is a synthetic-data-only student support demonstration. The workspace was empty at migration start, so this repository provides the application structure and implementation directly.

> **Synthetic Data Evaluation — Not Validated on Real Student Data.** Every generated record and model experiment is synthetic. Predictions are not diagnoses and must not be used to make consequential decisions.

## Architecture

- `frontend/`: React 18 + Vite responsive workspace. The browser communicates only with the Express `/api` routes.
- `backend/`: Express 4 API with middleware, routes, controllers, services, bcrypt password hashes, HttpOnly JWT cookie sessions and JSON-file persistence.
- `backend/data/`: JSON arrays created on first write for users, students, predictions, counselling cases, interventions, progress and audit events. Configure a different directory with `EDUSUPPORT_DATA_DIR`.
- `ml-service/`: Python standard-library HTTP server bound to `127.0.0.1`, with scikit-learn synthetic generation, train/validation/test comparison, and prediction.

Application records are not stored in a database. Model training is reproducible (seed 731); the generator contains 2,400 synthetic examples, split into training, validation and held-out test partitions. Imputation and scaling are part of each pipeline and are fitted on training records only. Validation F1 selects the displayed default model; precision, recall, F1, ROC-AUC and confusion matrices are computed on the held-out synthetic test split. The included generated labels and feature relations are illustrative and do not validate real-world performance or causality.

## Prerequisites

- Node.js 20 or newer and npm
- Python 3.10+ with pip (Windows Python Launcher `py -3` is supported)

## Install and configure (Windows PowerShell)

From the project root:

```powershell
npm install
Push-Location backend
npm install
Pop-Location
Push-Location frontend
npm install
Pop-Location
py -3 -m venv ml-service\.venv
ml-service\.venv\Scripts\python.exe -m pip install -r ml-service\requirements.txt
Copy-Item .env.example backend\.env
```

Edit `backend\.env` and provide a unique random `JWT_SECRET` of at least 32 characters. For example, create one without printing it into application logs:

```powershell
@'
from secrets import token_urlsafe
print(token_urlsafe(48))
'@ | py -3 -
```

Set the printed value as `JWT_SECRET` in `backend\.env`. Configure `ADMIN_NAME`, `ADMIN_EMAIL`, and a strong `ADMIN_PASSWORD` (at least 16 characters) in that file before the first backend start. The first startup creates the Admin with a bcrypt hash; later starts preserve its account and password. Production startup fails if the Admin configuration is missing or invalid. Do not expose these values to Vite or commit `.env`.

Start each service in its own PowerShell terminal from the root:

```powershell
ml-service\.venv\Scripts\python.exe ml-service\app\server.py
```

```powershell
npm --prefix backend run dev
```

```powershell
npm --prefix frontend run dev
```

Alternatively, `npm run dev` starts all three with `concurrently` and stops the other services if one exits. The API binds to `127.0.0.1:3001`, ML service to `127.0.0.1:8000`, and Vite to its development default `localhost:5173`. Set `HOST`, `PORT`, `FRONTEND_ORIGIN`, `ML_SERVICE_URL`, and `ML_SERVICE_TIMEOUT_MS` in the backend environment as needed. For a production reverse-proxy deployment, configure the proxy-facing `HOST` and exact frontend origin explicitly; keep the Python service on localhost. Python supports `ML_HOST` and `ML_PORT`.

### Synthetic demo accounts

Demo roles are never created in production and are not available from public registration. To seed Student, Faculty and Counsellor accounts in a development environment:

1. Set `DEMO_PASSWORD` to a unique password of at least 12 characters in `backend\.env`.
2. Start the Python ML service and Express backend, then run `npm --prefix backend run seed:demo` in another terminal. The script provisions an Admin as well if the `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` values are configured.

The demo emails are `student.demo@example.test`, `faculty.demo@example.test` and `counsellor.demo@example.test`; all three use the configured development-only password. The seeder creates a reproducible 24-student synthetic roster, assigns it to demo Faculty and Counsellor accounts, and asks the running ML service to compute actual prediction records for the roster. These predictions are labelled as demo-generated and are idempotently added only once per roster student. If ML is unavailable, the script reports failure; it does not fabricate prediction history. The seeder does not print passwords. Public signup creates only Student accounts.

For an Admin sign-in, use the `ADMIN_EMAIL` and `ADMIN_PASSWORD` configured in `backend\.env`; there are no built-in Admin credentials. Backend startup provisions that Admin once and preserves the password on later starts. After signing in, open **Risk Analysis** to review the saved synthetic prediction records and **Model Evaluation** to inspect computed synthetic-only test metrics. The Student, Faculty, and Counsellor demo passwords are separate from the Admin password and are controlled by `DEMO_PASSWORD`.

## API overview

All application endpoints are under `/api`; JSON errors have `{ "error": "..." }`. Authenticated calls use the HttpOnly `edusupport_session` cookie and same-origin credentials.

| Method and route | Access | Purpose |
| --- | --- | --- |
| `GET /health` | Public | Express readiness check |
| `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `PATCH /auth/profile` | Public/authenticated | Student signup, sign-in, sign-out, current account and name/email profile edits |
| `GET /students?search=`, `GET /students/:id` | Authenticated, assignment/ownership checked | List/search and read permitted student profiles |
| `POST /students`, `PATCH /students/:id`, `DELETE /students/:id` | Admin; a Student can edit only their own name/email | Manage synthetic student profiles |
| `POST /students/generate` | Admin | Generate reproducible synthetic profiles from `{ "count": 24, "seed": 731 }`; repeated seed runs do not duplicate IDs |
| `GET /students/export.csv`, `POST /students/import.csv` | Admin/Faculty export; Admin import | CSV export; import requires synthetic=true in every row |
| `POST /predictions`, `GET /predictions`, `GET /risk-summary` | Admin/Faculty create; assigned staff read | Persist actual synthetic prediction requests and risk summaries |
| `GET /model-evaluation` | Admin | Actual ML held-out synthetic test metrics |
| `GET/POST /counselling-cases`, `PATCH /counselling-cases/:id` | Assigned access; Admin/assigned Counsellor manages cases | Support cases and status updates |
| `GET/POST /counselling-cases/:id/interventions` | Restricted to Admin or assigned Counsellor | Dated intervention notes and optional follow-up |
| `GET/POST /students/:id/progress` | Own/assigned student read; authorized staff writes | Actual dated observations and milestones |
| `GET /students/:id/report.csv` | Own/assigned student access | CSV containing the synthetic profile and saved progress observations only |
| `GET /reports/summary` | Admin/Faculty (assigned scope) | Aggregate saved-record counts |
| `GET /admin/users`, `PATCH /admin/users/:id/role`, `PATCH /admin/users/:id/assignments` | Admin | Assign non-Admin roles and staff student access |

Internal ML API, bound to localhost: `GET /health`, `POST /predict` with `{ "features": { "attendance": 0-100, "grade": 0-100, "engagement": 0-10 }, "model": "logistic_regression" | "random_forest" }` (model optional), and `POST /evaluate`. Express applies a configurable timeout and returns clear service errors. The prediction response includes model, probability, risk category, global model-importance factors and limitations.

## Storage, synthetic data and privacy

- Persistence: atomic JSON-file replacement, input shape checks and serialized in-process updates. Malformed collection JSON is moved to a timestamped `.corrupt-*` file and surfaced as an error instead of silently reset.
- The app seeds no fabricated prediction, counselling, progress or evaluation history. New displayed histories come from saved user/API actions. The explicitly invoked development demo seeder creates demo accounts and a synthetic roster; it saves prediction history only after obtaining computed results from the ML service.
- Passwords are bcrypt-hashed. Session tokens are signed using `JWT_SECRET`, delivered in HttpOnly, SameSite=Strict cookies, and expire after eight hours. Login/signup are rate limited.
- Counselling interventions are restricted to Admins and assigned Counsellors. API permissions are enforced server-side, not based on UI navigation.
- Student Overview and My progress pages show only their own profile, open support statuses, and saved progress observations. The **Download report** action exports the profile and saved observations; it does not fill in missing history.
- Do not enter real student information into this demonstration. Do not import real-world datasets. CSV import is limited to records explicitly marked synthetic.
- Back up JSON files before manual edits. To reset development data, stop Express and remove only the generated JSON files in `backend\data`; do not delete source, environment configuration or model code. Demo seeding can then be run again.

## Tests and build

```powershell
npm --prefix backend test
ml-service\.venv\Scripts\python.exe -m unittest discover -s ml-service\tests -v
npm --prefix frontend test
npm --prefix frontend run build
```

Root shortcuts: `npm test` runs backend tests; `npm run build` produces the Vite production build in `frontend/dist`.

## Troubleshooting

- **ML service unavailable / timeout:** Start the Python service and verify `http://127.0.0.1:8000/health`; check `ML_SERVICE_URL` and `ML_SERVICE_TIMEOUT_MS`.
- **Authentication unavailable:** Set a sufficiently long `JWT_SECRET`; ensure Admin provisioning values are present before production startup.
- **No assigned student records:** Sign in as Admin and call the assignments API with the staff user ID and the permitted student IDs.
- **Missing Python packages:** Run `ml-service\.venv\Scripts\python.exe -m pip install -r ml-service\requirements.txt` in the project virtual environment.
- **Demo sign-in unavailable:** Run the development seeder with `DEMO_PASSWORD` configured. Demo credentials must never be used in production.
