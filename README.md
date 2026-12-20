# InterviewIQ

InterviewIQ is an AI-assisted interview preparation and recruitment platform with separate candidate and recruiter workspaces. It combines a React frontend with a Django REST API.

AI features provide optional, consent-based drafts for interview preparation. Recruiter evaluations and outcomes are entered by people; the application does not make automated hiring decisions.

## Features

### Candidate workspace

- Create an account, manage a profile, and prepare role-specific practice questions.
- Organize behavioral interview examples with STAR stories.
- Practice interviews with text answers and browser speech features.
- Use optional, consent-based resume analysis and practice feedback.
- Review interview reports and, where enabled and consented, private session recordings.

### Recruiter workspace

- Create interviews and assign candidates who have enabled discoverability.
- Manage question libraries and reusable interview templates.
- Review interview sessions and submit evidence-based scorecards.
- View recruiter-owned interviews and account-scoped analytics.

## Technology

| Component | Technologies |
| --- | --- |
| Frontend | React, TypeScript, Vite |
| Backend | Python, Django, Django REST Framework |
| Database | MongoDB using `django-mongodb-backend` |
| Testing | Pytest with isolated in-memory SQLite settings |

## Run locally (Windows / PowerShell)

### Prerequisites

- Python and Node.js/npm versions compatible with the pinned project dependencies.
- MongoDB running locally or an accessible MongoDB deployment.

### 1. Configure and start the backend

From the project root:

```powershell
Set-Location Backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

Create `Backend\.env` locally. There is no checked-in `.env.example`. For local development, configure values such as:

```dotenv
DJANGO_DEBUG=true
DJANGO_SECRET_KEY=replace-with-a-unique-local-development-key
MONGODB_URI=mongodb://127.0.0.1:27017
MONGODB_NAME=interviewiq
FRONTEND_ORIGINS=http://127.0.0.1:5173,http://localhost:5173
```

These are development examples only. Keep real credentials out of source control; never use the example secret in production. Start MongoDB, then run:

```powershell
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000
```

The API health endpoint is `http://127.0.0.1:8000/api/v1/health/`.

### 2. Start the frontend

In a second terminal, from the project root:

```powershell
Set-Location Frontend
npm.cmd ci
npm.cmd run dev
```

Open the local URL printed by Vite (normally `http://127.0.0.1:5173`). Vite proxies `/api` requests to the backend. Keep the frontend and API on the same local origin so session cookies and CSRF protection work.

## Tests and checks

Backend tests use isolated in-memory SQLite and do not require MongoDB Atlas:

```powershell
Set-Location Backend
$env:DJANGO_TESTING = "1"
.\.venv\Scripts\python.exe -m pytest -q
```

Frontend checks:

```powershell
Set-Location Frontend
npm.cmd run build
npm.cmd run lint
```

## Configuration and privacy

- Session authentication uses cookies and CSRF protection.
- AI features are optional. Resume analysis and candidate practice feedback require explicit consent; provider retention policies may apply.
- Interview recordings require consent and are served through authenticated endpoints. Production storage and malware scanning must be configured before accepting production uploads.
- Production deployments require appropriately restricted database access, HTTPS, secure secrets, and configuration for any email, AI, and media services in use.

## Documentation

- [Backend setup, API, configuration, and security details](Backend/README.md)
- [Frontend flows, limitations, and validation](Frontend/README.md)
- [Full project documentation](PROJECT_DOCUMENTATION.md)
