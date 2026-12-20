# InterviewIQ backend

Django REST Framework API for InterviewIQ. The production database configuration uses MongoDB's official Django backend (`django-mongodb-backend`), not a third-party relational ORM adapter. Django's admin, auth, and content-types apps use MongoDB-specific `ObjectIdAutoField` configurations and migrations. The test configuration uses isolated in-memory SQLite and does not require Atlas.

## Local setup (PowerShell)

From the project root:

```powershell
cd Backend
Copy-Item .env.example .env
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

Edit `Backend\.env` locally. Never commit it or put real credentials in `.env.example`.

Configure Atlas:

1. Create a MongoDB Atlas cluster and a database user with only the permissions needed by the application.
2. Restrict Atlas network access to the application host or development IP; do not use an unrestricted production allowlist.
3. Set `MONGODB_URI` to the Atlas connection URI and `MONGODB_NAME` to the application database name.
4. Set a long, unique `DJANGO_SECRET_KEY`, `DJANGO_DEBUG=false`, and an appropriate `DJANGO_ALLOWED_HOSTS` before deploying.

Use an Atlas deployment with transaction support. The MongoDB backend does not provide Django's relational `transaction.atomic()` behavior; recruiter-invitation registration explicitly uses the backend transaction helper to keep invitation redemption and account creation together.

Apply database migrations and run the API:

```powershell
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000
```

The development health endpoint is `http://127.0.0.1:8000/api/v1/health/`.

## Email and password recovery

For local development, real email delivery uses `EMAIL_ENABLED=true` and `EMAIL_BACKEND=smtp`, with `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USE_TLS` or `EMAIL_USE_SSL`, and `DEFAULT_FROM_EMAIL` configured. For Gmail, use `smtp.gmail.com`, port `587`, TLS enabled, SSL disabled, and a Google app password (not the account password); set `DEFAULT_FROM_EMAIL` to the authenticated Gmail address or leave it empty to use `EMAIL_HOST_USER`. Put the app password only in the untracked local `.env` or a production secret manager; never paste credentials into chat or commit them. Until required SMTP settings are present, password-reset requests return a service-configuration error without consuming rate-limit quota. `EMAIL_BACKEND=console` is an alternative for local development only and prints the OTP in the backend terminal; it is rejected when debug mode is disabled. With configured delivery, account lookup and delivery failures use a generic accepted response to avoid account enumeration.

The server creates cryptographically random OTPs, stores only a keyed digest, enforces five-minute expiry, five verification attempts, a 60-second resend cooldown, and email/IP rate limits. A successful verification creates a short-lived one-use reset challenge. Passwords use Argon2 first, and Django password validators run during registration and reset. Changing the password invalidates existing authenticated sessions.

Recruiter signup is invitation-only. Create an invitation from a configured backend environment:

```powershell
.\.venv\Scripts\python.exe manage.py create_recruiter_invite --days 7
```

The command prints the invitation code once. Deliver it securely to the intended recruiter; the database stores only its protected digest.

## AI provider

AI is optional. Configure `AI_API_KEY`, `AI_BASE_URL`, and `AI_MODEL` for an OpenAI-compatible chat-completions provider. For Google Gemini's OpenAI-compatible endpoint, use `https://generativelanguage.googleapis.com/v1beta/openai/` as `AI_BASE_URL`, and set `AI_MODEL` to a model enabled for your Google AI project. To try several models in order, set `AI_MODELS` to a comma-separated list, for example `gemini-2.5-flash,gemini-2.5-flash-lite`. `AI_MODEL` remains the first-model default when `AI_MODELS` is omitted. Keep the key only in the local `.env` or a deployment secret manager; the Colab script's interactive key prompt and hard-coded model candidates are not used by this application. A transient HTTP 503 is retried once. HTTP 429, 408, 500/502/503/504, connection failures, and timeouts move to the next configured model. For Google Gemini, the default fallback model is `gemini-3.5-flash-lite` (override with `AI_FALLBACK_MODEL`, or set it empty to disable fallback). The fallback timeout is bounded by `AI_FALLBACK_TIMEOUT_SECONDS` (45 seconds by default). Continuing failures return an explicit service error rather than fabricated output. Resume analysis, question generation, and practice feedback allow up to 120 seconds by default (`AI_RESUME_TIMEOUT_SECONDS`, `AI_QUESTION_TIMEOUT_SECONDS`, and `AI_FEEDBACK_TIMEOUT_SECONDS`); other AI requests use `AI_TIMEOUT_SECONDS` and default to 30 seconds. Timeout logs include only the request payload byte count and timeout, never prompt or resume contents. Candidate practice-question generation requires explicit consent and sends only the selected role, experience, practice categories, language, and optional job description; the setup resume filename, resume file, and candidate answers are not sent. The endpoints return draft questions, question simplifications, consent-based practice feedback, or consent-based resume analysis only; they do not rank candidates or make hiring decisions. Email addresses and common phone-number formats are redacted from prompt text before sending. Avoid including other identifying data. Responses are schema-validated before returning to the client.

## API map

All REST endpoints are versioned under `/api/v1/`.

| Area | Endpoints |
| --- | --- |
| Session/auth | `GET auth/csrf/`, `POST auth/register/`, `POST auth/login/`, `POST auth/logout/`, `GET/PATCH auth/me/` |
| Password reset | `POST auth/password-reset/request/`, `POST auth/password-reset/verify/`, `POST auth/password-reset/confirm/` |
| Candidate | `GET candidate/overview/`, `GET/PUT candidate/setup/`, `GET/PATCH candidate/privacy/`, `POST candidate/resume/analyze/` (consented, in-memory PDF/DOCX extraction and draft AI analysis), `POST candidate/practice/questions/generate/` (consented role-specific draft questions), `GET candidate/assignments/`, `GET/POST candidate/stories/`, story detail, candidate-owned interview session endpoints, and start/pause/resume controls |
| Interview media | `POST candidate/interviews/{session_id}/recording/{chunk_index}/` uploads an ordered segment of one continuous session recording; `POST .../recording/complete/` finalizes it; authenticated `GET .../recording/` streams it to the candidate or assigned recruiter. The per-answer media endpoint remains supported for existing sessions. |
| Recruiter | Overview, recruiter-owned interviews, opt-in exact-email candidate lookup and assigned candidates, recruiter sessions, questions, templates, and human-reviewed scorecards |
| AI assistance | Recruiter question generation; question simplification; candidate feedback with explicit consent |
| API description | `GET /api/v1/schema/` and interactive docs at `/api/v1/docs/` |

Session authentication is cookie-based. Mutating requests require a CSRF token from `GET /api/v1/auth/csrf/` in `X-CSRFToken`. CORS and trusted origins are restricted to `FRONTEND_ORIGINS`; deploy the UI and API on a same-site HTTPS origin where possible. Role checks and recruiter ownership filters are enforced by the API, independent of frontend navigation. Recruiter scorecards require evidence notes and an explicitly recruiter-entered outcome before submission; candidate reports expose that outcome only after the assigned interview is completed and the scorecard is submitted. Practice sessions have no hiring outcome. AI does not choose, rank, or recommend candidate outcomes.

## Interview voice and recordings

Interview questions are asked one at a time using browser speech synthesis; this is not an external AI voice provider and falls back to displayed question text when unsupported. After the candidate finishes an answer, the room saves that transcript and asks the next prepared question. With explicit consent, audio-only or audio/video modes use one continuous session recording that is uploaded in ordered segments without restarting between questions. Audio/video is not automatically transcribed or evaluated. Recruiters can play completed recordings only for interviews they own; appearance, voice characteristics, and accent must not be used for scoring. The session timer starts with the interview, pauses/resumes with it, and ends the session at its configured duration.

Each recording segment is capped at 25 MiB and the total session recording at 250 MiB. Segments are checked against supported WebM, MP4, Ogg, or WAV formats, rate-limited per account and IP, security-scanned, and stored outside MongoDB. MongoDB holds only private storage keys and bounded session metadata. Files are served through authenticated endpoints, not public media URLs. Local storage is enabled only for development or isolated tests. For production, configure `MEDIA_STORAGE_BACKEND=s3`, a private bucket in `MEDIA_STORAGE_BUCKET`, and `MEDIA_STORAGE_REGION`; use the deployment's least-privilege AWS role/credentials, block public bucket access, and retain the configured server-side encryption. Production uploads also require a reachable ClamAV daemon (`MEDIA_SCAN_ENABLED=true`, `MEDIA_SCAN_HOST`, `MEDIA_SCAN_PORT`); if secure storage or scanning is unavailable, the upload API fails explicitly instead of accepting an unscanned file. Define a retention period and matching S3 lifecycle/cleanup policy before production. Do not mount the development media directory as a public web directory.

## Tests and checks

Resume analysis accepts PDF and DOCX files up to 5 MiB and extracts text in memory (maximum 30 PDF pages and 40,000 extracted characters). The endpoint requires an authenticated candidate and explicit consent; the resume text and optional job description are sent to the configured AI provider. The uploaded file is not persisted by the application. Provider retention policies still apply. The result is a draft for the candidate to review, not a verified profile, score, or hiring recommendation. Legacy DOC files and image-only/scanned PDFs are not supported.

The test settings use only in-memory SQLite, local email capture, and disposable test records:

```powershell
$env:DJANGO_TESTING = "1"
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe manage.py check --settings=config.test_settings
.\.venv\Scripts\python.exe manage.py spectacular --validate --settings=config.test_settings
$env:DJANGO_SECRET_KEY = "local-check-only"
.\.venv\Scripts\python.exe manage.py check
.\.venv\Scripts\python.exe manage.py makemigrations --check --dry-run
```

MongoDB Atlas, external SMTP delivery, AI provider credentials, production S3 storage, and a ClamAV daemon are not required or verified by these tests. The frontend connects auth/profile, password recovery, candidate setup/privacy/stories, consented candidate resume analysis and practice-question generation, candidate practice sessions, text and optional consented audio/video answers, recruiter interviews/candidate assignment, question libraries/templates, scorecards, optional AI assistance, and account-scoped dashboard/analytics data. Candidate setup stores a filename only; resume extraction is available separately in the resume analyzer. Candidate invitation/onboarding email and code execution are not implemented. Production readiness still requires configuring and verifying Atlas, SMTP, S3 and malware scanning, AI provider credentials (if used), HTTPS/domain, deployment secrets, and operational monitoring in the target environment.
