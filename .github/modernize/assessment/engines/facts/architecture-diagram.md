# Architecture Diagram

InterviewIQ is a browser-based interview preparation and recruiter workflow application. The React client communicates with a Django REST API that applies role and ownership controls, persists application records in MongoDB, and optionally connects to AI, email, and private media services.

## Application Architecture

<!-- mermaid-checked: no \n, no em-dash/en-dash, no {} in labels, subgraphs are id["label"], arrows are -->|"label"|, all subgraphs closed by end, ids unique -->
```mermaid
flowchart TD
    subgraph UserLayer["User Layer"]
        Browser["Candidate and recruiter browser"]
    end
    subgraph FrontendLayer["Frontend Layer"]
        Spa["React and TypeScript web client"]
        Build["Vite static build"]
    end
    subgraph BackendLayer["Backend Layer"]
        Api["Django REST API"]
        Auth["Session authentication and CSRF"]
        Domain["Candidate and recruiter workflows"]
        AiFeature["Consent-based AI features"]
        MediaFeature["Private media handling"]
    end
    subgraph DataLayer["Data Layer"]
        Mongo[("MongoDB Atlas")]
        MediaStore[("Private local or S3 storage")]
    end
    subgraph ExternalLayer["External Services"]
        AiProvider["OpenAI-compatible AI provider"]
        Smtp["SMTP email provider"]
        Scanner["ClamAV media scanner"]
    end

    Browser -->|"loads"| Build
    Build -->|"renders"| Spa
    Spa -->|"HTTPS JSON and session cookies"| Api
    Api -->|"applies"| Auth
    Api -->|"routes requests to"| Domain
    Domain -->|"reads and writes"| Mongo
    Domain -->|"optional requests"| AiFeature
    AiFeature -->|"structured completion"| AiProvider
    Domain -->|"password recovery email"| Smtp
    Domain -->|"consented media uploads"| MediaFeature
    MediaFeature -->|"private files and metadata"| MediaStore
    MediaFeature -.->|"optional malware scan"| Scanner
```

### Technology Stack Summary

| Layer | Technology | Version | Purpose |
|---|---|---|---|
| Browser UI | React | 19.x in package manifest | Candidate and recruiter workspaces |
| UI language | TypeScript | 7.x in package manifest | Typed UI, API payloads, and application state |
| Frontend build | Vite | 8.x in package manifest | Development server and static production bundle |
| Backend framework | Django | 6.1.3 | Configuration, session handling, and application runtime |
| REST API | Django REST Framework | 3.18.3 | Versioned JSON endpoints and validation |
| Production database adapter | django-mongodb-backend | 6.1.0 | Django persistence on MongoDB |
| Test database | SQLite in memory | Django test configuration | Isolated automated tests |
| Media storage | Django file storage or S3 | Environment configured | Private recording storage |
| Optional AI | OpenAI-compatible chat completions | Environment configured | Draft interview questions, feedback, and resume assistance |
| Optional mail | SMTP | Environment configured | Password reset delivery |
| Optional media scanning | ClamAV daemon | Environment configured | Malware scanning for uploaded recordings |

### Data Storage & External Services

MongoDB stores user, interview, session, scorecard, privacy, and audit records through the official Django MongoDB backend. The test profile uses in-memory SQLite rather than Atlas. Interview recordings are stored outside MongoDB, using private local storage in development or private S3 storage in production; MongoDB stores bounded metadata and private storage keys. AI, SMTP, S3, and ClamAV are optional integrations controlled by backend configuration. The application does not claim that production integrations have been verified by the local test suite.

### Key Architectural Decisions

- The React client calls a versioned Django REST API; server-side role checks and ownership filtering protect workflows independently of client navigation.
- Session authentication uses CSRF-protected state-changing requests and same-site cookies.
- AI output is treated as an untrusted draft and schema-validated. Candidate feedback and resume analysis require explicit consent.
- Recordings are kept outside the database and served through authenticated endpoints rather than public media URLs.

## Component Relationships

<!-- mermaid-checked: no \n, no em-dash/en-dash, no {} in labels, subgraphs are id["label"], arrows are -->|"label"|, all subgraphs closed by end, ids unique -->
```mermaid
flowchart LR
    subgraph PresentationLayer["Presentation"]
        cCandidateUi["Candidate workspace pages"]
        cRecruiterUi["Recruiter workspace pages"]
        cApiClient["API client and CSRF handling"]
    end
    subgraph ApiLayer["API and Workflows"]
        cAuthViews["Authentication and reset views"]
        cCandidateViews["Candidate profile and session views"]
        cRecruiterViews["Recruiter interview and scorecard views"]
        cAiViews["AI assistance views"]
        cMediaViews["Recording upload and playback views"]
    end
    subgraph ValidationLayer["Validation and Access Control"]
        cSerializers["Request and response serializers"]
        cPermissions["Role and ownership permissions"]
        cSecurity["Security and rate-limit helpers"]
    end
    subgraph PersistenceLayer["Persistence"]
        cModels["Django models"]
        cAudit["Audit events"]
    end

    cCandidateUi -->|"requests"| cApiClient
    cRecruiterUi -->|"requests"| cApiClient
    cApiClient -->|"versioned JSON calls"| cAuthViews
    cApiClient -->|"versioned JSON calls"| cCandidateViews
    cApiClient -->|"versioned JSON calls"| cRecruiterViews
    cApiClient -->|"consented requests"| cAiViews
    cApiClient -->|"authenticated media calls"| cMediaViews
    cAuthViews -->|"validates"| cSerializers
    cCandidateViews -->|"validates"| cSerializers
    cRecruiterViews -->|"validates"| cSerializers
    cAiViews -->|"validates provider output"| cSerializers
    cMediaViews -->|"validates uploads"| cSerializers
    cPermissions -.->|"protects"| cCandidateViews
    cPermissions -.->|"protects"| cRecruiterViews
    cSecurity -.->|"supports"| cAuthViews
    cSecurity -.->|"supports"| cMediaViews
    cAuthViews -->|"persists account events"| cModels
    cCandidateViews -->|"persists candidate data"| cModels
    cRecruiterViews -->|"persists recruiter data"| cModels
    cAiViews -->|"records requests"| cAudit
    cModels -->|"includes"| cAudit
```

### Component Inventory

| Component | Layer | Type | Responsibility |
|---|---|---|---|
| Candidate workspace | Presentation | React pages | Candidate setup, practice, reports, privacy, and resume review |
| Recruiter workspace | Presentation | React pages | Interviews, candidate assignment, questions, templates, scorecards, and analytics |
| API client | Presentation | TypeScript service | JSON requests, session credentials, and CSRF token handling |
| Authentication views | API | Django REST views | Registration, login, logout, profile, and password recovery |
| Candidate views | API | Django REST views | Setup, privacy, stories, assignments, sessions, and candidate reports |
| Recruiter views | API | Django REST views | Interviews, opt-in candidate search, sessions, templates, and scorecards |
| AI views | API | Django REST views | Question generation, simplification, consented feedback, and resume analysis |
| Media views | API | Django REST views | Validate, scan, store, complete, and authorize recording access |
| Serializers | Validation | DRF serializers | Validate payloads, enforce bounds, and shape API responses |
| Permissions | Access control | DRF permission classes | Enforce candidate and verified-recruiter role access |
| Security helpers | Cross-cutting | Python utilities | Token digests, OTP generation, rate limits, and client identity |
| Django models | Data access | ORM models | Define application records and persistence relationships |
| Audit events | Cross-cutting data | Django model | Record account and AI workflow events |
