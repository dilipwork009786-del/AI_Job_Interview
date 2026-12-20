# InterviewIQ – Project Documentation

**Project:** AI-Assisted Interview Preparation and Recruitment Platform  
**Document type:** Software and project documentation  
**Version:** 1.0  
**Prepared:** 23 November 2026

## Table of Contents

1. [Introduction to the Project](#1-introduction-to-the-project)
   1. [Overview of Problem Statements](#11-overview-of-problem-statements)
   2. [Objectives and Goals](#12-objectives-and-goals)
   3. [Scope of the Document](#13-scope-of-the-document)
2. [About the Data](#2-about-the-data)
   1. [Data Types](#21-data-types)
   2. [Data Volume and Size](#22-data-volume-and-size)
   3. [Data Categories](#23-data-categories)
   4. [Data Source](#24-data-source)
3. [Preprocessing the Dataset](#3-preprocessing-the-dataset)
   1. [Data Cleaning, Annotation, and Augmentation](#31-data-cleaning-annotation-and-augmentation)
   2. [Data Transformation and Feature Engineering](#32-data-transformation-and-feature-engineering)
   3. [Converting Data into Model-Compatible Formats](#33-converting-data-into-model-compatible-format)
   4. [Normalization, Resizing, and Rescaling](#34-normalization-resizing-and-rescaling)
   5. [Splitting Data into Training, Validation, and Test Sets](#35-splitting-data-into-training-validation-and-test-sets)
4. [Implementation of the Model and Application](#4-implementation-of-the-model-and-application)
   1. [Selection of Technologies and Algorithms](#41-selection-of-technologies-and-algorithms)
   2. [System Architecture and Design](#42-system-architecture-and-design)
   3. [Training and Generation Workflow](#43-training-and-generation-workflow)
   4. [Optimization Techniques and Configuration](#44-optimization-techniques-and-hyperparameter-configuration)
5. [Performance Measures and Results](#5-performance-measures-and-results)
   1. [Evaluation Metrics](#51-evaluation-metrics)
   2. [Comparison of Implemented Features](#52-comparison-of-implemented-features)
   3. [Visualization of Results](#53-visualization-of-results)
   4. [Error Analysis](#54-error-analysis)
   5. [Summary of Findings](#55-summary-of-findings)
6. [Conclusion](#6-conclusion)
   1. [Key Insights and Learnings](#61-key-insights-and-learnings)
   2. [Limitations](#62-limitations)
   3. [Future Scope and Improvements](#63-future-scope-and-improvements)
7. [Bibliography](#7-bibliography)

---

# 1. Introduction to the Project

## 1.1 Overview of Problem Statements

Candidates often find it difficult to prepare consistently for interviews. Common problems include a lack of structured role-specific questions, limited feedback, difficulty organizing experience stories, and uncertainty about interview formats. Recruiters, meanwhile, need repeatable interview structures, candidate-specific assignments, question libraries, evidence-based scorecards, and secure interview records.

InterviewIQ addresses these problems with two role-based workspaces:

- **Candidate workspace:** setup, role-specific practice questions, text/voice interview sessions, STAR experience stories, resume analysis, accessibility settings, recordings, and performance reports.
- **Recruiter workspace:** interview creation, candidate assignment, question libraries and templates, session monitoring, human-reviewed scorecards, and account-scoped analytics.

The system is not an automated hiring-decision system. AI responses are draft preparation material. Recruiter outcomes are entered explicitly by a human reviewer and supported with evidence notes.

## 1.2 Objectives and Goals

1. Provide a responsive React interface for candidates and recruiters.
2. Support secure registration, login, logout, profile management, and password recovery.
3. Restrict recruiter registration to a valid one-time invitation.
4. Allow candidates to configure role, experience, language, mode, duration, topics, and question count.
5. Generate role-specific practice questions through an OpenAI-compatible AI provider.
6. Allow text, voice-assisted, and consent-based audio/video interview sessions.
7. Support secure, private recording storage and authenticated playback.
8. Preserve recruiter ownership and candidate privacy through role and object-level authorization.
9. Provide structured evidence notes and explicit recruiter decisions.
10. Return schema-validated, draft-only AI analysis.

## 1.3 Scope of the Document

This document describes the implemented system, data, processing, architecture, testing, security, limitations, and future work. It covers the React frontend and Django REST backend. The project may use a third-party AI provider, MongoDB or test SQLite, SMTP email, local/S3 media storage, and ClamAV; these services are configured separately and are not required for the isolated test suite.

The system does **not** train a custom machine-learning model, perform automatic hiring decisions, automatically transcribe recordings, evaluate appearance or voice characteristics, or execute candidate code.

# 2. About the Data

## 2.1 Data Types

| Data | Format | Purpose |
|---|---|---|
| Account data | Email, name, role, password hash | Authentication and authorization |
| Candidate setup | Strings, lists, Boolean values, integers | Interview preferences |
| STAR stories | Rich text fields | Behavioral interview preparation |
| Questions | Text, category, difficulty | Practice and structured interviews |
| Interview sessions | JSON, timestamps, status | Session state, timer, answers |
| Answers | Text, optional media metadata | Candidate responses |
| Resume text | Extracted PDF/DOCX text | Consent-based AI draft analysis |
| Interview recordings | WebM, MP4, Ogg, or WAV chunks | Private recording playback |
| Scorecard data | Ratings, observations, selected/rejected/on-hold outcome | Human evaluation evidence |
| Password reset data | Digested OTPs and short-lived challenges | Account recovery |

## 2.2 Data Volume and Size

No production dataset size is assumed because the application has not been deployed with a fixed user population. The implementation has explicit limits:

- Resume file: maximum 5 MiB.
- PDF extraction: maximum 30 pages and 40,000 characters.
- Recording segment: maximum 25 MiB.
- Recording per session: maximum 250 MiB.
- One media upload chunk index is sequentially managed by the API.
- Question text: maximum 2,000 characters.
- Answer text: maximum 8,000 characters.
- Candidate setup: 1–30 questions and 5–120 minutes.
- Practice categories: maximum 10 entries of 64 characters each.

## 2.3 Data Categories

Data is categorized according to owner and sensitivity:

1. **Identity and access data:** email, name, role, password digest, invitation digest.
2. **Candidate content:** setup preferences, resumes, answers, stories, recordings, and consent.
3. **Recruiter content:** interviews, questions, templates, ownership, and scorecards.
4. **Operational data:** timestamps, status values, rate-limit records, audit events, session state.
5. **External AI input:** redacted role, experience, categories, language, and optional job description or resume text.

Email addresses and common phone-number formats are redacted before text is sent to an AI provider. Other personal identifiers should not be included in job descriptions or resume content.

## 2.4 Data Source

Operational data is entered directly by users or generated by application workflows:

- Candidate registration and setup.
- Recruiter interview configuration.
- Browser speech synthesis and browser speech-to-text.
- Browser MediaRecorder for consent-based audio/video.
- Optional PDF/DOCX text extraction.
- OpenAI-compatible AI provider responses.
- Human recruiter scorecards.

MongoDB is the production database backend. In-memory SQLite is used for isolated tests. Local private storage is used for development; S3 private storage is intended for production.

# 3. Preprocessing the Dataset

## 3.1 Data Cleaning, Annotation, and Augmentation

### Account and API data

- Email addresses are normalized to lowercase and trimmed.
- Passwords are validated for length, similarity, common values, and numeric content.
- Serializer validation rejects unsupported languages, interview modes, out-of-range durations, and malformed lists.
- API responses use bounded fields and an explicit error format.

### Resume data

- PDF and DOCX file types are validated.
- PDFs and DOCX documents are parsed only in memory.
- Extracted text is limited to 30 pages and 40,000 characters.
- Legacy DOC files and image-only/scanned PDFs are not supported.
- Uploaded resume files are not retained by the application.

### AI input

- Email addresses and common phone-number formats are redacted.
- AI prompts are limited to a selected subset of fields.
- AI responses are validated against JSON schemas.
- Invalid or incomplete provider responses are reported as service errors rather than returned as facts.

### Interview media

- MIME/extension metadata is checked against supported formats.
- Chunk size is bounded.
- Each recording chunk is associated with a sequential chunk index.
- ClamAV scanning is required for production S3 uploads.
- Audio-only or audio/video recordings are not labeled as transcriptions or evaluated automatically.

Traditional training-dataset annotation and image augmentation are not applicable. The project does not collect labeled image data or train a vision model.

## 3.2 Data Transformation and Feature Engineering

Candidate setup and practice fields are represented as JSON-compatible structures. Interview questions are stored with text, category, and difficulty. Interview sessions maintain:

- Saved setup.
- Ordered questions.
- Ordered answers.
- Interview mode and language.
- Start, pause, resume, and completion timestamps.
- Recording chunk metadata.
- Session status.

The AI provider receives structured preparation fields and returns structured text fields such as summaries, skill lists, highlights, and matched/missing requirements. Session and dashboard views derive completed and in-progress counts from persisted status values rather than duplicating those counts in separate counters.

## 3.3 Converting Data into Model-Compatible Format

The application does not run a custom model locally. An OpenAI-compatible chat-completions API receives UTF-8 JSON containing a system instruction and a user prompt. The backend sends only consented and approved fields. Provider output is parsed as JSON and checked against the expected structure before it is returned to the frontend.

Browser media is converted by `MediaRecorder` into ordered WebM, MP4, Ogg, or WAV data chunks. The backend stores private media using the configured file or S3 backend and stores only metadata and storage keys in MongoDB.

## 3.4 Normalization, Resizing, and Rescaling

Interview text is normalized by trimming or schema validation rather than lowercasing all content. Numeric fields such as session duration and question count are range-checked. Time is stored using Django timezone support and UTC display behavior.

Browser UI elements are responsive and do not require image resizing for the AI workflow. Recording data is capped rather than resized or transcoded, and no image preprocessing pipeline is implemented.

## 3.5 Splitting Data into Training, Validation, and Test Sets

This project does not train a custom model, so no model training/validation/test split is created. The project uses the following verification stages instead:

| Stage | Data or method | Purpose |
|---|---|---|
| Test | Pytest and Django test settings | Isolated backend behavior |
| Validation | Serializer and provider schema checks | Reject invalid input |
| Manual integration | React workspace and API | User workflow verification |
| Production | External Atlas, SMTP, S3, ClamAV, AI provider | Deployment readiness |

The test database is disposable in-memory SQLite. Tests cover authentication, invitations, CSRF, password reset, authorization, media metadata, provider behavior, and API workflows.

# 4. Implementation of the Model and Application

## 4.1 Selection of Technologies and Algorithms

| Component | Technology | Reason |
|---|---|---|
| Frontend | React 19, TypeScript, Vite | Component-based responsive UI and fast development |
| UI icons | Lucide React | Consistent accessible interface icons |
| Routing | React Router | Candidate/recruiter page navigation |
| Backend | Django 6 and Django REST Framework | Secure API, authentication, and serializers |
| Production database | MongoDB through django-mongodb-backend | Document database support |
| Test database | SQLite in-memory | Isolated repeatable tests |
| Passwords | Argon2 | Strong password hashing |
| API documentation | drf-spectacular and Swagger | OpenAPI schema and interactive docs |
| AI integration | OpenAI-compatible chat completions | Provider-compatible text generation |
| Object storage | Django storage / S3 | Private media storage |
| Media scan | ClamAV | Malware inspection before retention |
| Tests | Pytest and pytest-django | Backend testing |
| Lint/build | Oxlint and TypeScript/Vite | Frontend validation |

The AI implementation uses provider-hosted language models. It does not implement a custom neural network. Selection and fallback are configured with model lists and bounded provider timeouts.

## 4.2 System Architecture and Design

```text
Browser UI
  - React routes
  - Authentication state
  - Candidate and recruiter workspaces
  - Browser speech and MediaRecorder
          |
          | Cookie-authenticated REST API + CSRF
          v
Django REST API
  - Authentication and permissions
  - Candidate/recruiter serializers
  - Interview session workflow
  - Resume parsing
  - Recording upload and streaming
          |
          +--> MongoDB / SQLite
          +--> Private local or S3 storage
          +--> SMTP provider
          +--> ClamAV
          +--> OpenAI-compatible AI provider
```

Core models include `User`, `CandidateSetup`, `Story`, `InterviewQuestion`, `InterviewTemplate`, `Interview`, `InterviewSession`, `Scorecard`, recruiter invitations, password-reset records, audit events, and media metadata.

### Authentication and authorization

- Cookie-based Django sessions.
- CSRF token for mutations.
- Candidate-only and recruiter-only permissions.
- Recruiter ownership filters.
- One-time recruiter invitations.
- Password reset OTP digest, expiry, cooldown, and attempt limits.
- Private media access for the candidate and assigned recruiter.

## 4.3 Training and Generation Workflow

There is no application-level model training step. The runtime workflow is:

1. The candidate or recruiter submits an approved request.
2. The backend validates permissions and request fields.
3. Sensitive or unnecessary fields are removed or redacted.
4. A system prompt and structured user prompt are sent to the configured provider.
5. A primary model may be retried and fallback models may be tried.
6. The response is parsed and schema-validated.
7. The frontend displays it as draft content.

Example tasks include role-specific practice-question generation, question simplification, candidate feedback, recruiter question drafts, and resume analysis.

## 4.4 Optimization Techniques and Hyperparameter Configuration

The system optimizes reliability and bounded provider cost through:

- AI model lists with ordered fallback.
- Separate timeout settings for question, feedback, and resume analysis.
- Short fallback timeout for secondary models.
- One retry for transient HTTP 503 responses.
- Explicit handling of 408, 429, 500, 502, 503, 504, connection errors, and timeouts.
- Response schema validation.
- Resume text and prompt size limits.
- Recording chunk and session size limits.
- Login, password reset, and media upload rate limits.
- Minimum password and API field validation.
- Debounced visual loading state and account-scoped API requests.

The configured timeout values are environment variables. They should be tuned using provider latency and deployment constraints rather than hard-coded for every environment.

# 5. Performance Measures and Results

## 5.1 Evaluation Metrics

For this project, evaluation is divided into software, security, provider, and user-workflow measures.

| Measure | Implementation | Interpretation |
|---|---|---|
| Build success | Frontend `npm run build` | Compiles TypeScript and produces a Vite bundle |
| API test pass rate | Pytest suite | Correctness of backend workflows |
| Authentication | Login/logout/profile tests | Session and access behavior |
| Authorization | Candidate/recruiter permission tests | Prevents cross-role access |
| CSRF | Mutating endpoint tests | Blocks invalid cross-site mutations |
| AI reliability | HTTP mocks and fallback tests | Provider failure behavior |
| Media limits | Serializer and upload tests | Prevent oversized or unsupported uploads |
| Password security | Hash and reset tests | Protects credentials and recovery |
| Resume safety | PDF/DOCX parser tests | Validates supported and bounded input |

Traditional ML metrics—accuracy, precision, recall, F1-score, and confusion matrices—are not valid unless the project trains a classification or recommendation model. InterviewIQ's current AI feature generates text and does not output labels. Recording appearance and voice must not be scored.

## 5.2 Comparison of Implemented Features

| Approach/feature | Benefit | Limitation |
|---|---|---|
| Text-based interview | Accessible and works without media permissions | Less realistic for spoken interviews |
| Browser voice-assisted text | Spoken questions and typed answers | Speech-provider support varies |
| Audio recording | Preserves answers for human review | Requires consent and secure storage |
| Video recording | Supports visual demonstrations | Higher bandwidth and privacy risk |
| External AI question generation | Fast drafts tailored to setup | Requires network/provider and can hallucinate |
| Human scorecards | Evidence-based and accountable | Subjective without standardized rubrics |
| Static question bank | Predictable and reproducible | Less personalized |
| Third-party AI provider | Current capabilities without local model hosting | Cost, latency, and provider policy |

The implemented system combines structured inputs, optional AI generation, and human review.

## 5.3 Visualization of Results

The frontend dashboards present:

- Candidate interview, completed, and in-progress counts.
- Recruiter total, draft, and published interview counts.
- Candidate list and assignment status.
- Interview and scorecard status.
- Saved answers and recruiter outcome reports.
- Browser print/PDF export through the print dialog.

For academic reporting, screenshots should be captured for the landing page, candidate setup, practice session, recruiter interview creation, scorecard, and report pages. Training or loss curves and a confusion matrix are not applicable because no custom model is trained.

## 5.4 Error Analysis

Key failure categories and handling strategies are:

| Error | Expected behavior | Remaining risk |
|---|---|---|
| Invalid login credentials | Generic 400 error | Brute-force attempts must remain rate-limited |
| Invalid CSRF token | Safe JSON 403 response | Session must be refreshed after expiry |
| Unauthorized role/object access | 403 or object-not-found response | Maintain ownership checks as endpoints grow |
| AI provider timeout | Explicit service error or fallback | No fallback if all configured models fail |
| Unsupported resume format | 400 or explicit validation error | Scanned PDFs cannot extract text |
| Recording too large | 413 or explicit upload error | Poor network may create incomplete chunks |
| Malware scan unavailable | Upload fails explicitly in production | Local development storage must not be used in production |
| Media refresh/reopen | Incomplete recording is marked clearly | Browser stream cannot be restored |
| Email delivery failure | Generic account-recovery response | Credentials and SMTP require operational monitoring |

During validation, the frontend TypeScript/Vite build passed. The backend suite produced 46 passing tests and 1 failure in the AI fallback test because the test did not isolate `AI_MODELS` from the local `.env` configuration. It is not a provider-network failure. The test should explicitly override `AI_MODELS` to isolate it from local model settings.

## 5.5 Summary of Findings

The implemented project demonstrates a complete role-based interview preparation workflow. It has a connected frontend and backend, secure session authentication, MongoDB support, AI assistance with consent and redaction, private recording handling, and human-reviewed recruitment outcomes.

The implementation should not be described as a trained AI interview evaluator. Its AI features generate draft questions and preparation analysis, while recruiter decisions remain with authorized human reviewers.

# 6. Conclusion

## 6.1 Key Insights and Learnings

- Role-based authorization is more important than hiding recruiter/candidate UI routes.
- AI output must be framed as draft content and validated structurally.
- Consent, redaction, and data minimization are essential for resume and interview media.
- Cookie authentication needs explicit CSRF and origin configuration.
- MongoDB support requires database-specific migrations and transaction handling.
- Recording workflows need chunk limits, malware scanning, private storage, and clear incomplete-state handling.
- Browser speech and media capabilities vary, so text fallbacks are necessary.
- Test isolation must prevent local `.env` AI and service settings from affecting unit tests.

## 6.2 Limitations

1. No custom machine-learning model is trained or evaluated.
2. AI responses may hallucinate or misinterpret incomplete resume/job text.
3. Browser speech-to-text depends on provider and browser support.
4. Speech synthesis is browser-based rather than a dedicated external voice service.
5. Resume setup stores only a filename; resume extraction is separate.
6. Legacy DOC files and image-only PDFs are unsupported.
7. The code editor is preview-only and does not execute code.
8. Live adaptive follow-up questions are not connected.
9. Candidate invitation/onboarding email is not implemented.
10. Production Atlas, SMTP, S3, ClamAV, and AI providers require separate setup and verification.
11. No large-scale accessibility, usability, or production performance study is included.
12. The current test suite should be fixed for complete environment isolation.

## 6.3 Future Scope and Improvements

1. Add an isolated AI test setting and make all fallback tests environment-independent.
2. Add media transcription with explicit consent and clear processing labels.
3. Use rubrics and calibration training for human evaluators.
4. Add analytics for practice progress without ranking candidates.
5. Implement live adaptive follow-up questions within a safety boundary.
6. Add an email-based candidate onboarding workflow.
7. Support secure code execution in isolated containers.
8. Add S3 lifecycle policies and recording retention automation.
9. Add observability, structured audit-log review, and alerting.
10. Run WCAG-based accessibility testing and browser compatibility testing.
11. Add load testing, database indexes, and provider retry benchmarks.
12. If custom AI prediction is introduced, document datasets, consent, splits, labels, metrics, bias testing, and human oversight.

# 7. Bibliography

## 7.1 References to Research Papers and Technical Standards

1. Vaswani, A., Shazeer, N., Parmar, N., et al. “Attention Is All You Need.” *Advances in Neural Information Processing Systems*, 2017.
2. Radford, A., Narasimhan, K., Salimans, T., and Sutskever, I. “Improving Language Understanding by Generative Pre-Training.” 2018.
3. Devlin, J., Chang, M.-W., Lee, K., and Toutanova, K. “BERT: Pre-training of Deep Bidirectional Transformers for Language Understanding.” NAACL-HLT, 2019.
4. OWASP Foundation. “OWASP Application Security Verification Standard.” https://owasp.org/www-project-application-security-verification-standard/
5. OWASP Foundation. “OWASP Top Ten Web Application Security Risks.” https://owasp.org/www-project-top-ten/
6. NIST. “AI Risk Management Framework.” https://www.nist.gov/itl/ai-risk-management-framework
7. W3C. “Web Content Accessibility Guidelines (WCAG) 2.2.” https://www.w3.org/TR/WCAG22/

## 7.2 Links to Data Sources and External Services

1. MongoDB Atlas: https://www.mongodb.com/atlas
2. MongoDB Django documentation: https://www.mongodb.com/docs/languages/python/django-mongodb/
3. OpenAI-compatible API documentation: https://platform.openai.com/docs
4. Google Gemini API: https://ai.google.dev/gemini-api/docs
5. AWS S3 documentation: https://docs.aws.amazon.com/s3/
6. ClamAV documentation: https://docs.clamav.net/

## 7.3 Documentation for Libraries and Tools Used

1. Django: https://docs.djangoproject.com/
2. Django REST Framework: https://www.django-rest-framework.org/
3. django-mongodb-backend: https://pypi.org/project/django-mongodb-backend/
4. drf-spectacular: https://drf-spectacular.readthedocs.io/
5. React: https://react.dev/
6. React Router: https://reactrouter.dev/
7. TypeScript: https://www.typescriptlang.org/docs/
8. Vite: https://vite.dev/
9. Lucide React: https://lucide.dev/
10. Pytest: https://docs.pytest.org/
11. pytest-django: https://pytest-django.readthedocs.io/
12. Argon2: https://argon2-cffi.readthedocs.io/
13. django-storages: https://django-storages.readthedocs.io/
14. PyPDF: https://pypdf.readthedocs.io/
15. python-docx: https://python-docx.readthedocs.io/
16. MDN MediaRecorder API: https://developer.mozilla.org/docs/Web/API/MediaRecorder
17. MDN Web Speech API: https://developer.mozilla.org/docs/Web/API/Web_Speech_API

---

## Appendix A — Setup Summary

### Backend

```powershell
cd Backend
Copy-Item .env.example .env
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000
```

The API health endpoint is `http://127.0.0.1:8000/api/v1/health/`. Interactive API documentation is available at `/api/v1/docs/`.

### Frontend

```powershell
cd Frontend
npm.cmd install
npm.cmd run dev
```

The frontend runs at the Vite development origin, normally `http://127.0.0.1:5173`.

## Appendix B — Validation Commands

```powershell
# Frontend
cd Frontend
npm.cmd run build
npm.cmd run lint

# Backend isolated tests
cd Backend
$env:DJANGO_TESTING = "1"
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe manage.py check --settings=config.test_settings
.\.venv\Scripts\python.exe manage.py spectacular --validate --settings=config.test_settings
```

The implementation's frontend build was successful. Backend test validation recorded 46 passing tests and 1 environment-sensitive fallback test failure at the time of report preparation.
