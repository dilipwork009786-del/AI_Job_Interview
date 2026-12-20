# InterviewIQ frontend

Responsive React + TypeScript candidate and recruiter workspace, built with Vite and connected to the versioned Django API.

## Run locally

Start the backend first and configure its environment as described in [Backend/README.md](../Backend/README.md). Then start the frontend:

```powershell
cd Frontend
npm.cmd install
npm.cmd run dev
```

Vite proxies `/api` requests to `http://127.0.0.1:8000`. Keep the browser and API on this same origin during local development so session cookies and CSRF protection work.

## Connected flows

- Registration and sign-in use the Django API and session cookies. Recruiter registration requires a one-time invitation.
- Sign-out invalidates the current server session.
- Password recovery requests and verifies server-generated email OTPs, then submits a one-time reset challenge. Codes are never displayed in the UI.
- Signed-in users can update their profile. Candidates can save setup preferences, opt in/out of recruiter discovery, and manage STAR stories.
- Candidates can create and resume interview sessions, hear one question at a time through browser speech synthesis, answer by typing or consent-based English browser speech-to-text, and advance with “I’m done with my answer.” Session timers include pause/resume and automatically finish at the configured limit.
- Audio-only and audio/video modes can capture one consented recording across the entire session. MediaRecorder remains active across question changes while segments upload in order; candidates and the assigned recruiter can play a completed session recording in their reports.
- Recruiters can create and update interviews, assign candidates who enabled discoverability, manage a question library and templates, view assigned sessions, and draft/submit human-reviewed scorecards with a recruiter-entered outcome and evidence notes. Candidates see that outcome only after the interview is completed and the recruiter submits the scorecard; practice sessions have no selection decision. Reports can be saved as PDFs.
- Candidate/recruiter dashboards and analytics use account-scoped API data. Candidates can explicitly consent to AI-generated, role-specific practice-question drafts during setup; only the role, experience, selected topics, language, and optional job description are sent. Recruiters can also generate interview-question drafts. Question simplification is optional, and provider errors are reported rather than replaced with fabricated results.
- Candidates can explicitly consent to send PDF/DOCX resume text and an optional job description to the configured AI provider for draft interview-preparation analysis. On transient provider failures, the backend may use its configured backup model at the same provider. Files are parsed in memory and not saved by the application; provider retention policies may apply. Analysis is not a hiring score or decision and must be reviewed by the candidate.

## Preview-only flows and limitations

Candidate setup stores a filename only; that selected file is not uploaded from setup or included in AI question-generation requests. Resume extraction is available separately in the consent-based resume analyzer. It accepts PDF/DOCX files up to 5 MiB (no legacy DOC files or image-only/scanned PDFs). The optional code editor does not execute code. Spoken prompts use browser speech synthesis, not an external AI voice provider. Speech-to-text depends on browser support and may be processed by the browser's speech provider; candidates must consent and can review/edit the transcript before saving. Continuous audio/video is not automatically transcribed or evaluated. The browser warns before a refresh during an active session; if the page is nevertheless reopened, the current capture cannot resume as the same media stream, and an incomplete recording is clearly marked rather than presented as complete. PDF export uses the browser print dialog; choose “Save as PDF.” Candidate reports show saved answers, optional practice feedback, and—only for completed assigned interviews with a submitted scorecard—the recruiter's human-entered outcome. Recruiter reports contain interviews owned by that recruiter and their human-entered scorecard. The interviewer reads the question set saved with the session; adaptive live follow-up generation is not connected. Candidate accounts must exist before a recruiter can assign them; there is no candidate invitation/onboarding email workflow.

The UI/API integration has been validated against isolated SQLite test data and local file storage, not a production deployment. Atlas persistence, SMTP delivery, AI provider behavior, production S3 storage and malware scanning, domain/HTTPS, and production secrets must be configured and verified in the target environment before calling the application production-ready. See [Backend/README.md](../Backend/README.md) for the security design, API map, and setup.

## Validation

Run `npm.cmd run build` for a TypeScript check and production bundle, and `npm.cmd run lint` for Oxlint.
