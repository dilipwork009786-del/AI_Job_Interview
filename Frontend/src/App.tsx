import { createContext, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  BarChart3,
  Bell,
  BriefcaseBusiness,
  CalendarDays,
  Captions,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Eye,
  Headphones,
  Clock3,
  Code2,
  FileText,
  Filter,
  LayoutDashboard,
  ListChecks,
  LockKeyhole,
  Languages,
  Menu,
  Mic,
  MoreHorizontal,
  Plus,
  Pause,
  Play,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Star,
  Target,
  Users,
  Video,
  Volume2,
  WifiOff,
  X,
  type LucideIcon,
} from 'lucide-react'
import {
  BrowserRouter,
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom'
import './App.css'
import {
  apiRequest,
  ApiError,
  type ApiUser,
  type CandidateOverviewData,
  type CandidateSetupPayload,
  type InterviewRecord,
  type InterviewSessionRecord,
  type InterviewTemplateRecord,
  type QuestionRecord,
  type RecruiterOverviewData,
  type ResumeAnalysisRecord,
  type ScorecardRecord,
} from './api'

type Role = 'candidate' | 'recruiter'
type NavItem = { label: string; path: string; icon: LucideIcon }
type AuthContextValue = { user: ApiUser | null; setUser: (user: ApiUser | null) => void; loading: boolean }
type InterviewDraftQuestion = { text: string; category: string; difficulty: string }
type BrowserSpeechRecognitionResult = ArrayLike<{ transcript: string }> & { isFinal: boolean }
type BrowserSpeechRecognitionEvent = Event & {
  resultIndex: number
  results: ArrayLike<BrowserSpeechRecognitionResult>
}
type BrowserSpeechRecognitionErrorEvent = Event & { error: string }
type BrowserSpeechRecognition = EventTarget & {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}
type BrowserSpeechRecognitionWindow = Window & {
  SpeechRecognition?: new () => BrowserSpeechRecognition
  webkitSpeechRecognition?: new () => BrowserSpeechRecognition
}

const AuthContext = createContext<AuthContextValue | null>(null)

function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('Authentication context is unavailable.')
  return context
}

function useApiResource<T>(path: string) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    apiRequest<T>(path)
      .then((result) => { if (active) setData(result) })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof ApiError ? reason.message : 'Could not load data from the server.')
      })
    return () => { active = false }
  }, [path])
  return { data, error, loading: data === undefined && !error }
}

function DataState({ loading, error }: { loading: boolean; error: string }) {
  if (loading) return <p className="settings-local-note" role="status">Loading your saved data…</p>
  if (error) return <p className="inline-error" role="alert">{error}</p>
  return null
}

const candidateNav: NavItem[] = [
  { label: 'Overview', path: 'overview', icon: LayoutDashboard },
  { label: 'Prepare for interview', path: 'setup', icon: Sparkles },
  { label: 'My interviews', path: 'interviews', icon: CalendarDays },
  { label: 'Question practice', path: 'practice', icon: ListChecks },
  { label: 'My performance', path: 'performance', icon: BarChart3 },
  { label: 'Learning roadmap', path: 'roadmap', icon: Target },
  { label: 'Resume analyzer', path: 'resume-analyzer', icon: FileText },
  { label: 'Experience story bank', path: 'story-bank', icon: Star },
  { label: 'Accessibility & settings', path: 'settings', icon: Settings },
]

const recruiterNav: NavItem[] = [
  { label: 'Overview', path: 'overview', icon: LayoutDashboard },
  { label: 'Create interview', path: 'create', icon: Plus },
  { label: 'Interview sessions', path: 'sessions', icon: CalendarDays },
  { label: 'Candidates', path: 'candidates', icon: Users },
  { label: 'Question library', path: 'questions', icon: ListChecks },
  { label: 'Evaluation & scorecards', path: 'scorecards', icon: Target },
  { label: 'Analytics', path: 'analytics', icon: BarChart3 },
  { label: 'Templates', path: 'templates', icon: FileText },
  { label: 'Settings', path: 'settings', icon: Settings },
]

type InterviewModeId = 'video-audio' | 'audio-only' | 'camera-only' | 'text' | 'voice-text' | 'audio-response'

const interviewModes: { id: InterviewModeId; title: string; description: string; devices: string; accessibility: string; icon: LucideIcon }[] = [
  { id: 'video-audio', title: 'Video + audio', description: 'Speak with camera and microphone on.', devices: 'Camera, microphone and speakers', accessibility: 'Question text and keyboard controls. Visual appearance is never scored.', icon: Video },
  { id: 'audio-only', title: 'Audio-only', description: 'Hear questions and answer by voice.', devices: 'Microphone and speakers; no camera', accessibility: 'Question text stays visible; repeat and slow playback.', icon: Headphones },
  { id: 'camera-only', title: 'Camera-only visual session', description: 'Record a silent visual demonstration.', devices: 'Camera only; microphone is off', accessibility: 'Optional presentation activity, not a spoken interview. Appearance is never scored.', icon: Eye },
  { id: 'text', title: 'Text-based', description: 'Read questions and type your answers.', devices: 'No camera or microphone', accessibility: 'Works without media permissions. Draft stays in this tab only.', icon: FileText },
  { id: 'voice-text', title: 'Voice-assisted text', description: 'Read and type while questions are read aloud.', devices: 'Speakers; no camera or microphone', accessibility: 'Replay spoken instructions and follow visible text.', icon: Volume2 },
  { id: 'audio-response', title: 'Audio response + text questions', description: 'Read questions and respond with your microphone.', devices: 'Microphone and speakers; no camera', accessibility: 'Text stays visible; recording needs your separate consent.', icon: Mic },
]

const supportedLanguages = [
  { code: 'en-US', label: 'English' },
  { code: 'hi-IN', label: 'Hindi' },
  { code: 'gu-IN', label: 'Gujarati' },
]

function App() {
  const [user, setUser] = useState<ApiUser | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  useEffect(() => applyAccessibilityPreferences(readAccessibilityPreferences()), [])
  useEffect(() => {
    let active = true
    apiRequest<ApiUser>('/auth/me/')
      .then((currentUser) => {
        if (active) setUser(currentUser)
      })
      .catch((error: unknown) => {
        if (!(error instanceof ApiError && [401, 403].includes(error.status))) {
          console.warn('Could not restore the InterviewIQ session.', error)
        }
      })
      .finally(() => { if (active) setAuthLoading(false) })
    return () => { active = false }
  }, [])
  return (
    <BrowserRouter>
      <AuthContext.Provider value={{ user, setUser, loading: authLoading }}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route path="/register" element={<AuthPage mode="register" />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<Navigate to="/forgot-password" replace />} />
          <Route path="/app/:role/*" element={<Workspace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthContext.Provider>
    </BrowserRouter>
  )
}

function Brand({ compact = false }: { compact?: boolean }) {
  const mark = <span className="brand-mark"><AudioLines size={19} strokeWidth={2.5} /></span>
  if (compact) return <span className="brand brand-compact" aria-hidden="true">{mark}</span>
  return (
    <Link className={`brand ${compact ? 'brand-compact' : ''}`} to="/">
      {mark}
      <span>interview<span className="brand-iq">IQ</span></span>
    </Link>
  )
}

function LandingPage() {
  return (
    <div className="landing">
      <header className="site-header">
        <Brand />
        <nav className="site-nav" aria-label="Main navigation">
          <a href="#candidates">For candidates</a>
          <a href="#interviewers">For interviewers</a>
          <a href="#features">Features</a>
          <a href="#how-it-works">How it works</a>
        </nav>
        <div className="header-actions">
          <Link className="button button-quiet" to="/login">Log in</Link>
          <Link className="button button-primary button-small" to="/register">Get started <ArrowRight size={15} /></Link>
        </div>
      </header>

      <main>
        <section className="hero-section">
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-dot" /> A more thoughtful way to interview</div>
            <h1>Your next interview.<br /><span>Your best performance.</span></h1>
            <p>Prepare confidently, practice with structured interview workflows, and help teams review relevant evidence with human judgment.</p>
            <div className="hero-actions">
              <Link className="button button-primary" to="/app/candidate/overview">Start practicing <ArrowRight size={17} /></Link>
              <a className="button button-secondary" href="#features">Explore the platform</a>
            </div>
            <div className="hero-proof"><div className="avatar-stack"><span>JL</span><span>PS</span><span>AK</span><span>+</span></div><div><strong>Built for better conversations</strong><small>Practice with purpose. Interview with clarity.</small></div></div>
          </div>
          <div className="hero-visual" aria-label="Preview of the InterviewIQ dashboard">
            <img className="hero-illustration" src="/hero-illustration.png" alt="" aria-hidden="true" />
            <div className="preview-window">
              <div className="preview-top"><span className="preview-dot" /><span className="preview-dot" /><span className="preview-dot" /><span className="preview-label">Your preparation overview <em>DEMO DATA</em></span><span className="preview-avatar">AM</span></div>
              <div className="preview-body">
                <div className="preview-greeting"><div><small>MONDAY, NOVEMBER 16</small><h3>Good morning, Alex <span>✦</span></h3><p>You’re building great momentum. Keep it up.</p></div><div className="readiness-ring"><strong>78</strong><small>ready</small></div></div>
                <div className="preview-stats"><div><small>MOCK INTERVIEWS</small><strong>12</strong><span className="positive">↑ 3 this month</span></div><div><small>AVG. PERFORMANCE</small><strong>84<span className="stat-unit">/100</span></strong><span className="positive">↑ 8 points</span></div><div><small>PRACTICE HOURS</small><strong>6.5<span className="stat-unit">h</span></strong><span>Across 4 weeks</span></div></div>
                <div className="preview-lower"><div className="preview-chart"><div className="preview-title">Performance over time <span>Last 6 weeks⌄</span></div><svg viewBox="0 0 360 105" role="img" aria-label="Sample performance trend line"><path d="M0 85 C28 80 38 63 68 70 S108 54 135 61 S171 34 202 45 S242 30 270 34 S316 12 360 17" fill="none" stroke="#5b5feF" strokeWidth="3" strokeLinecap="round" /><path d="M0 85 C28 80 38 63 68 70 S108 54 135 61 S171 34 202 45 S242 30 270 34 S316 12 360 17 L360 105 L0 105Z" fill="url(#chartFill)" /><defs><linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#5b5fef" stopOpacity=".14" /><stop offset="1" stopColor="#5b5fef" stopOpacity="0" /></linearGradient></defs></svg><div className="chart-labels"><span>Oct 5</span><span>Oct 19</span><span>Nov 2</span><span>Nov 16</span></div></div><div className="preview-next"><div className="preview-title">Next up</div><div className="next-card-icon"><BriefcaseBusiness size={16} /></div><strong>Frontend Engineer</strong><small>Practice interview · 20 min</small><span className="next-link">Continue practice <ArrowRight size={13} /></span></div></div>
                <div className="preview-note"><Sparkles size={15} /><span><strong>Your communication score is up 12%.</strong> Try a behavioral round to keep your progress going.</span></div>
              </div>
            </div>
            <div className="floating-badge badge-one"><span className="badge-icon teal"><Check size={16} /></span><span><strong>Thoughtful feedback</strong><small>Grounded in your answers</small></span></div>
            <div className="floating-badge badge-two"><span className="badge-icon purple"><Target size={16} /></span><span><strong>Readiness map</strong><small>Know what to practice next</small></span></div>
          </div>
        </section>

        <section className="trust-strip"><span>DESIGNED FOR PEOPLE WHO CARE ABOUT BETTER INTERVIEWS</span><div><span>Talent teams</span><span>Growing teams</span><span>Career builders</span><span>Interview coaches</span></div></section>
        <section className="section-block" id="features">
          <div className="section-heading"><span className="eyebrow">One platform, two perspectives</span><h2>Make every interview<br />a little more human.</h2><p>From first practice to final scorecard, InterviewIQ helps people show up prepared and teams make considered decisions.</p></div>
          <div className="feature-grid">
            <FeatureCard icon={Sparkles} color="purple" title="Role-focused practice" text="Practice role-specific conversations at your own pace and reflect on your own answers." />
            <FeatureCard icon={Target} color="teal" title="A clear path to readiness" text="See strengths and practice opportunities across the skills that matter for your next role." />
            <FeatureCard icon={Users} color="blue" title="Structured evaluation" text="Give interviewers a shared framework, useful evidence and room for their human judgment." />
            <FeatureCard icon={BarChart3} color="orange" title="Feedback you can act on" text="Turn interview notes into explainable, specific next steps—not an opaque score." />
          </div>
        </section>
        <section className="split-section candidate-story" id="candidates"><div className="story-visual"><div className="readiness-card"><span className="card-overline">YOUR READINESS MAP · SAMPLE</span><div className="readiness-score"><span>Interview readiness</span><strong>78<small>/100</small></strong></div><div className="skill-bars"><SkillBar label="Technical knowledge" score={72} /><SkillBar label="Problem solving" score={76} /><SkillBar label="Communication" score={88} /><SkillBar label="Answer relevance" score={82} /><SkillBar label="Answer completeness" score={75} /><SkillBar label="Reasoning" score={79} /></div><div className="practice-hint"><Sparkles size={15} /><span><strong>Your next step</strong>Practice structuring project stories with STAR.</span><ArrowRight size={15} /></div></div></div><div className="split-copy"><span className="eyebrow">For candidates</span><h2>Practice that feels like progress.</h2><p>Build confidence through realistic, low-pressure practice. Understand what’s working, save your real stories and take the next step with a plan.</p><ul className="check-list"><li><CheckCircle2 size={17} /> Role-specific mock interviews</li><li><CheckCircle2 size={17} /> A personal experience story bank</li><li><CheckCircle2 size={17} /> Clear, answer-based feedback</li></ul><Link className="text-link" to="/app/candidate/overview">Explore candidate workspace <ArrowRight size={16} /></Link></div></section>
        <section className="split-section interviewer-story" id="interviewers"><div className="split-copy"><span className="eyebrow">For interviewers</span><h2>Structure the process.<br />Keep people in it.</h2><p>Give every candidate a consistent, thoughtful experience and help interviewers focus on relevant evidence—not guesswork.</p><ul className="check-list"><li><CheckCircle2 size={17} /> Collaborative interview plans</li><li><CheckCircle2 size={17} /> Competency coverage at a glance</li><li><CheckCircle2 size={17} /> Human-led, evidence-based scorecards</li></ul><Link className="text-link" to="/app/recruiter/overview">Explore interviewer workspace <ArrowRight size={16} /></Link></div><div className="coverage-card"><div className="coverage-header"><div><span className="card-overline">INTERVIEW COVERAGE</span><h3>Frontend Engineer · Round 2</h3></div><span className="live-tag"><span /> In progress</span></div><div className="coverage-progress"><div><span>Competencies covered</span><strong>3 of 5</strong></div><div className="progress-track"><span style={{ width: '60%' }} /></div></div><div className="coverage-row"><span className="coverage-check"><Check size={14} /></span><div><strong>Technical fundamentals</strong><small>Covered · 2 questions</small></div><span className="coverage-done">Covered</span></div><div className="coverage-row"><span className="coverage-check"><Check size={14} /></span><div><strong>Problem solving</strong><small>Covered · 1 question</small></div><span className="coverage-done">Covered</span></div><div className="coverage-row"><span className="coverage-pending" /><div><strong>Collaboration</strong><small>Not yet covered</small></div><button type="button" className="tiny-button">Suggest</button></div><div className="coverage-suggestion"><Sparkles size={15} /><span><strong>Suggested follow-up</strong> “How did you bring the team along?”</span></div></div></section>
        <section className="quote-section" id="how-it-works"><span className="quote-mark">“</span><blockquote>Good interviews aren’t just better questions. They’re better conversations—with room to think, learn and be understood.</blockquote><span className="quote-caption">A more thoughtful approach to hiring</span></section>
        <section className="cta-section"><div><span className="eyebrow">Take the next step</span><h2>Better interviews start<br />with a little preparation.</h2><p>Explore the workspace and see how a more considered interview process feels.</p></div><div className="cta-actions"><Link className="button button-white" to="/app/candidate/overview">Open candidate demo <ArrowRight size={16} /></Link><Link className="button button-outline-light" to="/app/recruiter/overview">Open recruiter demo</Link></div></section>
      </main>
      <footer className="site-footer"><Brand /><span>Thoughtful interviews. Better decisions.</span><div><a href="#features">Features</a><Link to="/login">Log in</Link><a href="#how-it-works">About</a></div><small>© 2026 InterviewIQ · Preview UI with connected account, recovery and selected data workflows</small></footer>
    </div>
  )
}

function FeatureCard({ icon: Icon, color, title, text }: { icon: LucideIcon; color: string; title: string; text: string }) {
  return <article className="feature-card"><div className={`feature-icon ${color}`}><Icon size={20} /></div><h3>{title}</h3><p>{text}</p><ArrowUpRight size={16} className="feature-arrow" /></article>
}

function HelpAssistant({ onClose }: { onClose: () => void }) {
  const [answer, setAnswer] = useState('')
  const topics = [
    ['How do I start?', 'Open Prepare for interview, choose your role and interview preferences, then review the device check before starting.'],
    ['Is a camera required?', 'No. Select text-based or audio-only mode before starting. Camera-only is a silent visual activity, not a spoken interview.'],
    ['What if my microphone does not work?', 'Choose a mode that does not need a microphone, or check your browser permission settings. You can also submit a text answer.'],
    ['Is my interview recorded?', 'No recording starts without your per-answer consent. Saved recordings are available only to you and the recruiter assigned to that interview.'],
  ]
  function readAnswer(text: string) {
    setAnswer(text)
    if (!('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(text))
  }
  return <section className="support-panel" aria-label="Help and support">
    <div className="support-panel-heading"><div><strong>How can we help?</strong><small>Choose a question to see a short guide.</small></div><button className="icon-button" aria-label="Close help" onClick={onClose}><X size={17} /></button></div>
    <div className="support-topic-list">{topics.map(([question, text]) => <button key={question} type="button" onClick={() => readAnswer(text)}>{question}<ChevronRight size={15} /></button>)}</div>
    {answer && <div className="support-answer" role="status"><p>{answer}</p><button className="text-link text-link-small" onClick={() => readAnswer(answer)}><Volume2 size={14} /> Read aloud</button></div>}
    <p className="support-demo-note">Guides are built into this demo; AI support and human escalation are not connected.</p>
  </section>
}

function LearningRoadmap({ base }: { base: string }) {
  return <><PageHeading eyebrow="CANDIDATE WORKSPACE · LEARNING" title="Your learning roadmap" description="A sample plan to help you organize your next practice steps." action={<Link className="button button-primary" to={`${base}/practice`}><Sparkles size={15} /> Practice a question</Link>} /><div className="demo-callout"><ShieldCheck size={16} /><span><strong>Example roadmap.</strong> It is not generated from your interview history or actual evaluation results.</span></div><div className="roadmap-list">{[['1', 'Build a clear project story', 'Practice describing the situation, your role, the action you took and the real outcome.', '10 minutes'], ['2', 'Explain a technical trade-off', 'Pick a real project decision and explain the options and constraints you considered.', '15 minutes'], ['3', 'Review and repeat', 'Use your own notes to choose one area to revisit in a future practice session.', '5 minutes']].map(([step, title, description, duration]) => <article className="panel roadmap-item" key={step}><span className="roadmap-step">{step}</span><div><h2>{title}</h2><p>{description}</p><small><Clock3 size={13} /> {duration} · Suggested sample activity</small></div><Link className="text-link text-link-small" to={`${base}/practice`}>Open practice <ArrowRight size={14} /></Link></article>)}</div></>
}

function ResumeAnalyzer() {
  const [resumeFile, setResumeFile] = useState<File | null>(null)
  const [jobDescription, setJobDescription] = useState('')
  const [consent, setConsent] = useState(false)
  const [notice, setNotice] = useState('')
  const [analysis, setAnalysis] = useState<ResumeAnalysisRecord | null>(null)
  const [busy, setBusy] = useState(false)

  async function analyzeResume(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setNotice('')
    setAnalysis(null)
    if (!resumeFile) {
      setNotice('Choose a PDF or DOCX resume to continue.')
      return
    }
    if (!consent) {
      setNotice('Consent is required before sending resume text to the configured AI provider.')
      return
    }

    const body = new FormData()
    body.set('resume', resumeFile)
    body.set('job_description', jobDescription.trim())
    body.set('consent', 'true')
    setBusy(true)
    try {
      const result = await apiRequest<ResumeAnalysisRecord>('/candidate/resume/analyze/', { method: 'POST', body })
      setAnalysis(result)
      setNotice('Analysis complete. Review every detail and correct anything that does not match your experience.')
    } catch (error) {
      setNotice(error instanceof ApiError ? error.message : 'Resume analysis is unavailable. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return <><PageHeading eyebrow="CANDIDATE WORKSPACE · PREPARATION" title="Resume analyzer" description="Review the information you want to use when preparing for an interview." /><div className="resume-layout"><section className="panel resume-panel"><PanelTitle title="Choose a resume" subtitle="Your file is processed in memory and is not saved by InterviewIQ." /><form onSubmit={(event) => void analyzeResume(event)}><label className="resume-upload"><FileText size={23} /><strong>{resumeFile?.name || 'Select a resume file'}</strong><span>PDF or DOCX · up to 5 MB</span><input type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(event) => { setResumeFile(event.target.files?.[0] ?? null); setConsent(false); setAnalysis(null); setNotice('') }} /></label><label className="form-stack resume-description">Job description to compare (optional)<textarea rows={6} maxLength={10000} value={jobDescription} onChange={(event) => { setJobDescription(event.target.value); setConsent(false); setAnalysis(null); setNotice('') }} placeholder="Paste the role description here…" /></label><label className="consent-checkbox resume-consent"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} /><span>I consent to send the resume text and any job description above to the configured AI provider, which may use a backup model if needed, for interview-preparation analysis. InterviewIQ does not save the uploaded file; the provider's data-retention policy may apply.</span></label><button className="button button-primary" type="submit" disabled={busy || !resumeFile || !consent}>{busy ? 'Analyzing resume…' : <>Review resume details <ArrowRight size={15} /></>}</button></form>{notice && <p className={analysis ? 'inline-success' : 'inline-error'} role="status">{notice}</p>}{analysis && <section className="resume-results" aria-label="Resume analysis results"><h2>Review your extracted details</h2><p>{analysis.summary}</p><h3>Skills found</h3>{analysis.skills.length ? <ul>{analysis.skills.map((skill, index) => <li key={`${index}-${skill}`}>{skill}</li>)}</ul> : <p>No skills were identified. Check the resume text and try again.</p>}<h3>Experience highlights</h3>{analysis.experience_highlights.length ? <ul>{analysis.experience_highlights.map((highlight, index) => <li key={`${index}-${highlight}`}>{highlight}</li>)}</ul> : <p>No experience highlights were identified.</p>}{jobDescription.trim() && <><h3>Job description comparison</h3><strong>Requirements supported by your resume</strong>{analysis.job_match.matched_requirements.length ? <ul>{analysis.job_match.matched_requirements.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul> : <p>No supported matches were identified.</p>}<strong>Missing or unclear requirements</strong>{analysis.job_match.missing_or_unclear_requirements.length ? <ul>{analysis.job_match.missing_or_unclear_requirements.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul> : <p>No missing or unclear requirements were identified.</p>}</>}</section>}</section><aside className="panel resume-aside"><div className="aside-icon"><ShieldCheck size={18} /></div><h2>Your review comes first</h2><p>AI-extracted skills and experience are drafts, not verified facts. Confirm every detail before using it.</p><div className="privacy-item"><span><CheckCircle2 size={16} /></span><div><strong>No hiring decisions</strong><p>This analysis does not score or rank candidates. Only your own verified information belongs in your interview stories.</p></div></div></aside></div></>
}

function TemplateLibrary() {
  const resource = useApiResource<InterviewTemplateRecord[]>('/recruiter/templates/')
  const [templates, setTemplates] = useState<InterviewTemplateRecord[]>([])
  const [title, setTitle] = useState('')
  const [roleTitle, setRoleTitle] = useState('')
  const [description, setDescription] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  useEffect(() => { if (resource.data) setTemplates(resource.data) }, [resource.data])
  async function saveTemplate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setNotice('')
    setBusy(true)
    try {
      const saved = await apiRequest<InterviewTemplateRecord>('/recruiter/templates/', {
        method: 'POST',
        body: { title: title.trim(), role_title: roleTitle.trim(), description: description.trim(), interview_type: 'structured', questions: [] },
      })
      setTemplates((items) => [saved, ...items])
      setTitle('')
      setRoleTitle('')
      setDescription('')
      setNotice('Template saved to your recruiter account.')
    } catch (error) {
      setNotice(error instanceof ApiError ? error.message : 'The template could not be saved.')
    } finally {
      setBusy(false)
    }
  }
  return <>
    <PageHeading eyebrow="RECRUITER WORKSPACE · INTERVIEW DESIGN" title="Interview templates" description="Save reusable interview outlines to your recruiter account." />
    <DataState loading={resource.loading} error={resource.error} />
    <div className="library-layout">
      <section className="panel">
        <PanelTitle title="Create a template" subtitle="Templates are private to your recruiter account until used." />
        <form className="form-stack" onSubmit={(event) => void saveTemplate(event)}>
          <label>Template name<input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} required /></label>
          <label>Role title<input value={roleTitle} onChange={(event) => setRoleTitle(event.target.value)} maxLength={120} required /></label>
          <label>Description<textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={500} rows={3} /></label>
          <button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save template'}</button>
        </form>
        {notice && <p className={notice.includes('could not') ? 'inline-error' : 'inline-success'} role="status">{notice}</p>}
      </section>
      <section>
        <h2>Your templates</h2>
        {templates.length ? <div className="template-grid">{templates.map((template, index) => <article className="panel template-card" key={template.id}>
          <span className={`feature-icon ${['purple', 'teal', 'blue'][index % 3]}`}><FileText size={19} /></span>
          <h2>{template.title}</h2>
          <p>{template.description || template.role_title}</p>
          <small>{template.questions.length} saved questions · {template.role_title}</small>
          <button className="button button-secondary" onClick={() => navigate(`/app/recruiter/create?template=${template.id}`)}>Use in interview</button>
        </article>)}</div> : !resource.loading && <div className="panel empty-state"><FileText size={22} /><strong>No saved templates</strong><span>Save an outline to reuse it when creating an interview.</span></div>}
      </section>
    </div>
  </>
}

function SkillBar({ label, score }: { label: string; score: number }) {
  return <div className="skill-bar-row"><div><span>{label}</span><strong>{score}%</strong></div><div className="progress-track"><span style={{ width: `${score}%` }} /></div></div>
}

function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { setUser } = useAuth()
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [role, setRole] = useState<ApiUser['role']>('candidate')
  const isRegister = mode === 'register'
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setNotice('')
    setBusy(true)
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email') ?? '').trim().toLowerCase()
    const password = String(form.get('password') ?? '')
    try {
      const user = await apiRequest<ApiUser>(isRegister ? '/auth/register/' : '/auth/login/', {
        method: 'POST',
        body: isRegister ? {
          email,
          password,
          full_name: String(form.get('name') ?? '').trim(),
          role,
          ...(role === 'recruiter' ? { recruiter_invite_code: String(form.get('recruiter_invite_code') ?? '').trim() } : {}),
        } : { email, password },
      })
      setUser(user)
      const state = location.state as { from?: unknown } | null
      const allowedPrefix = `/app/${user.role}/`
      const requestedPath = typeof state?.from === 'string' && state.from.startsWith(allowedPrefix) ? state.from : `${allowedPrefix}overview`
      navigate(requestedPath, { replace: true })
    } catch (error) {
      setNotice(error instanceof ApiError ? error.message : 'Could not connect to InterviewIQ. Check that the backend is running and try again.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="auth-page">
      <header className="site-header"><Brand /><Link className="button button-quiet" to="/">Back to home</Link></header>
      <main className="auth-card">
        <div className="auth-icon"><LockKeyhole size={21} /></div>
        <span className="eyebrow">WELCOME TO INTERVIEWIQ</span>
        <h1>{isRegister ? 'Create your account' : 'Welcome back'}</h1>
        <p>{isRegister ? 'Create a secure account to continue to your workspace.' : 'Sign in to continue to your workspace.'}</p>
        <div className="demo-callout"><ShieldCheck size={17} /><span>Sign in to access the workspace tied to your account. Role permissions are enforced by the server.</span></div>
        <form onSubmit={submit} className="form-stack">
          {isRegister && <label>Your name<input name="name" autoComplete="name" required maxLength={150} placeholder="e.g. Alex Morgan" /></label>}
          <label>Email address<input name="email" type="email" autoComplete="email" required placeholder="you@company.com" /></label>
          <label>Password<input name="password" type="password" autoComplete={isRegister ? 'new-password' : 'current-password'} required minLength={isRegister ? 12 : 1} maxLength={128} placeholder={isRegister ? 'At least 12 characters' : 'Your password'} /></label>
          {!isRegister && <div className="auth-forgot-link"><Link to="/forgot-password">Forgot password?</Link></div>}
          {isRegister && <>
            <label>I’m here as<select name="role" value={role} onChange={(event) => setRole(event.target.value === 'recruiter' ? 'recruiter' : 'candidate')}><option value="candidate">Candidate</option><option value="recruiter">Interviewer / recruiter</option></select></label>
            {role === 'recruiter' && <label>Recruiter invitation code<input name="recruiter_invite_code" autoComplete="off" required placeholder="Enter your one-time invitation" /><small>Recruiter access requires a one-time invitation from an administrator.</small></label>}
          </>}
          <button type="submit" className="button button-primary button-full" disabled={busy}>{busy ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'} <ArrowRight size={16} /></button>
        </form>
        {notice && <p className="inline-error" role="alert">{notice}</p>}
        <p className="auth-switch">{isRegister ? 'Already have an account?' : 'New to InterviewIQ?'} <Link to={isRegister ? '/login' : '/register'}>{isRegister ? 'Log in' : 'Create an account'}</Link></p>
        <div className="auth-demo-links"><span>Recruiter registration requires a one-time invitation from an administrator.</span></div>
      </main>
      <footer className="auth-foot">Account workflows use secure server sessions. Email and optional AI services depend on deployment configuration.</footer>
    </div>
  )
}

function ForgotPasswordPage() {
  const [step, setStep] = useState<'email' | 'otp' | 'password' | 'complete'>('email')
  const [email, setEmail] = useState('')
  const [enteredOtp, setEnteredOtp] = useState('')
  const [resetToken, setResetToken] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const { setUser } = useAuth()

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setTimeout(() => setCooldown((value) => value - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [cooldown])

  async function sendOtp() {
    setNotice('')
    setBusy(true)
    try {
      await apiRequest<{ detail: string }>('/auth/password-reset/request/', {
        method: 'POST',
        body: { email: email.trim().toLowerCase() },
      })
      setEmail((value) => value.trim().toLowerCase())
      setEnteredOtp('')
      setCooldown(60)
      setStep('otp')
      setNotice('If an active account matches that email, password reset instructions will be sent if delivery is available.')
    } catch (error) {
      setNotice(error instanceof ApiError ? error.message : 'Could not connect to InterviewIQ. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function requestOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await sendOtp()
  }

  async function verifyOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setNotice('')
    setBusy(true)
    try {
      const result = await apiRequest<{ reset_token: string }>('/auth/password-reset/verify/', {
        method: 'POST',
        body: { email, otp: enteredOtp },
      })
      setResetToken(result.reset_token)
      setStep('password')
    } catch (error) {
      setNotice(error instanceof ApiError ? error.message : 'Could not verify the code. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (password !== confirmation) {
      setNotice('The passwords do not match. Check both fields and try again.')
      return
    }
    setNotice('')
    setBusy(true)
    try {
      await apiRequest('/auth/password-reset/confirm/', {
        method: 'POST',
        body: { reset_token: resetToken, new_password: password },
      })
      setPassword('')
      setConfirmation('')
      setEnteredOtp('')
      setResetToken('')
      setUser(null)
      setStep('complete')
    } catch (error) {
      setNotice(error instanceof ApiError ? error.message : 'Could not update your password. Please try again.')
    } finally {
      setBusy(false)
    }
  }
  const title = step === 'email' || step === 'otp' ? 'Forgot your password?' : step === 'password' ? 'Create a new password' : 'Password updated'
  return (
    <div className="auth-page">
      <header className="site-header"><Brand /><Link className="button button-quiet" to="/login"><ArrowLeft size={15} /> Back to sign in</Link></header>
      <main className="auth-card">
        <div className="auth-icon"><LockKeyhole size={21} /></div>
        <span className="eyebrow">ACCOUNT RECOVERY</span>
        <h1>{title}</h1>
        {step === 'email' && <>
          <p>Enter your email to request a one-time verification code.</p>
          <div className="demo-callout"><ShieldCheck size={17} /><span>We use the same response whether or not an account matches the address.</span></div>
          <form onSubmit={requestOtp} className="form-stack">
            <label>Email address<input name="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@company.com" /></label>
            <button type="submit" className="button button-primary button-full" disabled={busy}>{busy ? 'Sending…' : 'Send verification code'} <ArrowRight size={16} /></button>
          </form>
        </>}
        {step === 'otp' && <>
          <p>Enter the six-digit code sent to <strong>{email}</strong>.</p>
          <div className="demo-callout"><ShieldCheck size={17} /><span>The code expires in five minutes and can only be used once.</span></div>
          <form onSubmit={verifyOtp} className="form-stack">
            <label>6-digit verification code<input name="otp" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={enteredOtp} onChange={(event) => setEnteredOtp(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="Enter 6-digit code" /></label>
            <button type="submit" className="button button-primary button-full" disabled={busy}>{busy ? 'Verifying…' : 'Verify code'} <ArrowRight size={16} /></button>
          </form>
          <button type="button" className="text-link otp-resend" disabled={busy || cooldown > 0} onClick={() => void sendOtp()}>{cooldown > 0 ? `Resend available in ${cooldown}s` : 'Resend code'}</button>
        </>}
        {step === 'password' && <>
          <p>Choose a new password for <strong>{email}</strong>.</p>
          <div className="demo-callout"><ShieldCheck size={17} /><span>Use at least 12 characters. Your new password will replace the old one and invalidate existing sessions.</span></div>
          <form onSubmit={savePassword} className="form-stack">
            <label>New password<input name="new-password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 12 characters" /></label>
            <label>Confirm new password<input name="confirm-password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} placeholder="Enter your new password again" /></label>
            <button type="submit" className="button button-primary button-full" disabled={busy}>{busy ? 'Updating…' : 'Save new password'} <ArrowRight size={16} /></button>
          </form>
        </>}
        {step === 'complete' && <div className="password-reset-result" role="status"><strong>Your password has been updated.</strong><p>Sign in with your new password to continue.</p><Link className="button button-primary button-full" to="/login">Return to sign in <ArrowRight size={15} /></Link></div>}
        {notice && <p className={notice.startsWith('If an active account') ? 'inline-success' : 'inline-error'} role="status">{notice}</p>}
        {step !== 'complete' && <p className="auth-switch"><Link to="/login">Return to sign in</Link></p>}
      </main>
      <footer className="auth-foot">Verification codes are generated server-side, protected at rest and rate-limited.</footer>
    </div>
  )
}

function Workspace() {
  const { role: roleParam } = useParams()
  const role = roleParam === 'recruiter' ? 'recruiter' : roleParam === 'candidate' ? 'candidate' : null
  const location = useLocation()
  const { user, loading } = useAuth()
  if (loading) return <div className="auth-page"><p className="settings-local-note">Restoring your secure session…</p></div>
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (!role) return <Navigate to="/app/candidate/overview" replace />
  if (user.role !== role) return <Navigate to={`/app/${user.role}/overview`} replace />
  const base = `/app/${role}`
  const page = location.pathname.split('/')[3] || 'overview'
  if (role !== 'candidate' && ['device-check', 'interview-room', 'report'].includes(page)) {
    return <Navigate to={`/app/${role}/overview`} replace />
  }
  if (role === 'candidate' && ['interview-room', 'report'].includes(page) && !new URLSearchParams(location.search).has('session')) {
    return <Navigate to={`${base}/interviews`} replace />
  }
  if (page === 'interview-room') return <InterviewRoom />
  if (page === 'device-check') return <DeviceCheck />
  if (page === 'report') return <ReportPage />
  return <WorkspaceShell role={role} base={base} page={page} />
}

function WorkspaceShell({ role, base, page }: { role: Role; base: string; page: string }) {
  const navigate = useNavigate()
  const { user, setUser } = useAuth()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [accountNotice, setAccountNotice] = useState('')
  if (!user) return <Navigate to="/login" replace />
  const items = role === 'candidate' ? candidateNav : recruiterNav
  const searchResults = items.filter((item) => item.label.toLowerCase().includes(searchQuery.trim().toLowerCase()))
  const active = items.find((item) => item.path === page)
  const pageTitle = active?.label ?? 'Workspace'
  const displayName = user.full_name || user.email
  async function signOut() {
    setAccountNotice('')
    try {
      await apiRequest('/auth/logout/', { method: 'POST' })
      setUser(null)
      setProfileOpen(false)
      navigate('/login')
    } catch (error) {
      setAccountNotice(error instanceof ApiError ? error.message : 'Could not sign out. Please try again.')
    }
  }
  function closeSearch() {
    setSearchOpen(false)
    setSearchQuery('')
  }
  return <div className={`app-shell ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
    {mobileOpen && <button className="mobile-backdrop" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
    <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
      <div className="sidebar-brand"><Brand compact={sidebarCollapsed} /><button className="icon-button mobile-close" aria-label="Close navigation" onClick={() => setMobileOpen(false)}><X size={18} /></button></div>
      <div className="workspace-switch" title={sidebarCollapsed ? (role === 'candidate' ? 'Personal workspace' : 'Northstar Studio') : undefined}><span className={`workspace-avatar ${role}`}>{role === 'candidate' ? 'AM' : 'TB'}</span><span><strong>{role === 'candidate' ? 'Personal workspace' : 'Northstar Studio'}</strong><small>{role === 'candidate' ? 'Candidate' : 'Recruiter team'}</small></span><ChevronDown size={15} /></div>
      <nav className="side-nav" aria-label={`${role} navigation`}><span className="nav-section-label">WORKSPACE</span>{items.map((item) => <Link key={item.path} onClick={() => setMobileOpen(false)} className={`side-link ${item.path === page ? 'side-link-active' : ''}`} to={`${base}/${item.path}`} title={sidebarCollapsed ? item.label : undefined} aria-current={item.path === page ? 'page' : undefined}><item.icon size={17} /><span>{item.label}</span>{item.path === 'scorecards' && role === 'recruiter' && <b className="nav-count">3</b>}</Link>)}</nav>
      <div className="sidebar-bottom"><Link className="help-card" to={`${base}/settings`}><span className="help-icon"><CircleHelp size={17} /></span><span><strong>Need a hand?</strong><small>Visit the help center</small></span><ArrowUpRight size={14} /></Link><div className="sidebar-user"><span className={`user-avatar ${role}`}>{role === 'candidate' ? 'AM' : 'TB'}</span><span><strong>{displayName}</strong><small>{role === 'candidate' ? 'Free workspace' : 'Team admin'}</small></span><MoreHorizontal size={18} /></div></div>
    </aside>
    <div className="app-main">
      <header className="app-topbar"><button className="icon-button collapse-trigger" aria-label={sidebarCollapsed ? 'Expand navigation' : 'Collapse navigation'} title={sidebarCollapsed ? 'Expand navigation' : 'Collapse navigation'} onClick={() => setSidebarCollapsed((value) => !value)}><span className="collapse-icon">{sidebarCollapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}</span></button><button className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setMobileOpen(true)}><Menu size={19} /></button><div className="breadcrumbs"><span>{role === 'candidate' ? 'My workspace' : 'Recruiter workspace'}</span><ChevronRight size={14} /><strong>{pageTitle}</strong></div><div className="topbar-actions"><div className="role-switch"><span>Signed in as</span><strong>{role === 'candidate' ? 'Candidate' : 'Recruiter'}</strong></div><button className="icon-button search-trigger" aria-label="Search workspace pages" aria-expanded={searchOpen} aria-controls="workspace-search" onClick={() => setSearchOpen((value) => !value)}><Search size={17} /></button><button className="icon-button help-trigger" aria-label="Help and support" aria-expanded={helpOpen} onClick={() => setHelpOpen((value) => !value)}><CircleHelp size={18} /></button><div className="topbar-popover-wrap"><button className="icon-button notification-button" aria-label="Notifications" aria-expanded={notificationsOpen} onClick={() => { setNotificationsOpen((value) => !value); setProfileOpen(false) }}><Bell size={17} /><i /></button>{notificationsOpen && <div className="header-popover notification-popover" role="status"><strong>No notifications</strong><p>There are no new notifications for your account.</p></div>}</div><div className="topbar-popover-wrap"><button className={`top-user ${role}`} aria-label="Open profile menu" aria-expanded={profileOpen} onClick={() => { setProfileOpen((value) => !value); setNotificationsOpen(false) }}>{displayName.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</button>{profileOpen && <div className="header-popover profile-popover"><strong>{displayName}</strong><small>{user.email}</small><Link to={`${base}/settings`} onClick={() => setProfileOpen(false)}><Settings size={15} /> Settings</Link></div>}</div></div></header>
      <div className="session-banner"><span>Signed in as {user.full_name} · Account data is server-backed</span><button type="button" className="text-link text-link-small" onClick={() => void signOut()}>Sign out</button>{accountNotice && <span className="inline-error" role="alert">{accountNotice}</span>}</div>
      {helpOpen && <HelpAssistant onClose={() => setHelpOpen(false)} />}
      {searchOpen && <div className="search-overlay" id="workspace-search"><div className="search-input-row"><Search size={17} /><input autoFocus value={searchQuery} aria-label="Search workspace pages" onChange={(event) => setSearchQuery(event.target.value)} onKeyDown={(event) => { if (event.key === 'Escape') closeSearch() }} placeholder="Search workspace pages…" /><span>ESC</span><button aria-label="Close search" onClick={closeSearch}><X size={16} /></button></div>{searchQuery.trim() && <div className="search-results">{searchResults.length ? searchResults.map((item) => <Link key={item.path} to={`${base}/${item.path}`} onClick={closeSearch}><item.icon size={16} /><span>{item.label}</span><ArrowRight size={14} /></Link>) : <p>No matching pages in this workspace.</p>}</div>}</div>}
      <main className="workspace-content"><PageContent role={role} page={page} base={base} /></main>
    </div>
  </div>
}

function PageContent({ role, page, base }: { role: Role; page: string; base: string }) {
  const candidatePages = ['setup', 'interviews', 'practice', 'performance', 'story-bank', 'roadmap', 'resume-analyzer']
  const recruiterPages = ['create', 'sessions', 'candidates', 'questions', 'scorecards', 'analytics', 'templates']
  if (role === 'candidate' && recruiterPages.includes(page)) return <Navigate to={`${base}/overview`} replace />
  if (role === 'recruiter' && candidatePages.includes(page)) return <Navigate to={`${base}/overview`} replace />
  if (page === 'overview') return role === 'candidate' ? <CandidateOverview base={base} /> : <RecruiterOverview base={base} />
  if (page === 'setup') return <SetupWizard />
  if (page === 'create') return <CreateInterview />
  if (page === 'candidates') return <CandidatesPage />
  if (page === 'story-bank') return <StoryBank />
  if (page === 'scorecards') return <Scorecards />
  if (page === 'practice') return <PracticePage base={base} />
  if (page === 'interviews' || page === 'sessions') return <SessionsPage role={role} base={base} />
  if (page === 'performance' || page === 'analytics') return <AnalyticsPage role={role} />
  if (page === 'questions') return <QuestionLibrary />
  if (page === 'roadmap' && role === 'candidate') return <LearningRoadmap base={base} />
  if (page === 'resume-analyzer' && role === 'candidate') return <ResumeAnalyzer />
  if (page === 'templates' && role === 'recruiter') return <TemplateLibrary />
  return <SettingsPage />
}

function PageHeading({ eyebrow, title, description, action }: { eyebrow?: string; title: string; description?: string; action?: ReactNode }) {
  return <div className="page-heading"><div>{eyebrow && <span className="eyebrow">{eyebrow}</span>}<h1>{title}</h1>{description && <p>{description}</p>}</div>{action && <div className="heading-action">{action}</div>}</div>
}

function CandidateOverview({ base }: { base: string }) {
  const overview = useApiResource<CandidateOverviewData>('/candidate/overview/')
  const sessions = useApiResource<InterviewSessionRecord[]>('/candidate/interviews/')
  const recent = sessions.data?.slice(0, 5) ?? []
  return <>
    <PageHeading eyebrow="CANDIDATE WORKSPACE" title="Your practice overview" description="Your saved interview activity and current progress." action={<Link className="button button-primary" to={`${base}/setup`}><Plus size={16} /> Start an interview</Link>} />
    <DataState loading={overview.loading || sessions.loading} error={overview.error || sessions.error} />
    {overview.data && sessions.data && <>
      <div className="overview-metrics">
        <MetricCard title="Practice sessions" value={String(overview.data.interviews)} meta="Saved to your account" icon={Video} color="purple" />
        <MetricCard title="Completed" value={String(overview.data.completed)} meta="Sessions completed" icon={CheckCircle2} color="teal" />
        <MetricCard title="In progress" value={String(overview.data.in_progress)} meta="Resume when ready" icon={Clock3} color="blue" />
        <MetricCard title="Answers saved" value={String(sessions.data.reduce((count, item) => count + item.answers.length, 0))} meta="Your answer records" icon={ListChecks} color="orange" />
      </div>
      <div className="dashboard-grid lower-grid">
        <section className="panel recent-panel">
          <PanelTitle title="Recent interviews" subtitle="Your account's saved practice sessions" action={<Link className="text-link text-link-small" to={`${base}/interviews`}>View all <ArrowRight size={14} /></Link>} />
          {recent.length ? <div className="session-list">{recent.map((session, index) => <div className="session-row" key={session.id}>
            <span className={`session-icon ${['purple', 'teal', 'blue'][index % 3]}`}><Video size={17} /></span>
            <div className="session-name"><strong>{session.role_title}</strong><small>{session.interview_mode} · {session.answers.length} answers · {session.status.replace('_', ' ')}</small></div>
            <span className="session-date">{formatDate(session.started_at)}</span>
            <Link className="text-link text-link-small" to={session.status === 'completed' ? `/app/candidate/report?session=${session.id}` : `/app/candidate/interview-room?session=${session.id}`}>{session.status === 'completed' ? 'Report' : 'Continue'} <ArrowRight size={14} /></Link>
          </div>)}</div> : <div className="empty-state"><Video size={22} /><strong>No practice sessions yet</strong><span>Start a session to see your saved history here.</span></div>}
        </section>
        <section className="panel recommendation-panel">
          <PanelTitle title="Practice responsibly" subtitle="Your progress is based on your saved activity." />
          <div className="human-review-note"><ShieldCheck size={15} /> InterviewIQ does not assign hiring scores or decide who advances. Optional AI practice feedback is available only with your consent.</div>
          <Link className="story-shortcut" to={`${base}/story-bank`}><span className="story-shortcut-icon"><Star size={16} /></span><span><strong>Your experience story bank</strong><small>Save a real example to reuse in practice</small></span><ArrowRight size={15} /></Link>
        </section>
      </div>
    </>}
  </>
}

function RecruiterOverview({ base }: { base: string }) {
  const overview = useApiResource<RecruiterOverviewData>('/recruiter/overview/')
  const interviews = useApiResource<InterviewRecord[]>('/recruiter/interviews/')
  const sessions = useApiResource<InterviewSessionRecord[]>('/recruiter/sessions/')
  const scorecards = useApiResource<ScorecardRecord[]>('/recruiter/scorecards/')
  const pendingReviews = sessions.data?.filter((session) => session.status === 'completed' && !scorecards.data?.some((scorecard) => scorecard.interview_key === session.interview_id && scorecard.status === 'submitted')).length ?? 0
  return <>
    <PageHeading eyebrow="RECRUITER WORKSPACE" title="Interview operations" description="Live counts and interview records associated with your account." action={<Link className="button button-primary" to={`${base}/create`}><Plus size={16} /> Create interview</Link>} />
    <DataState loading={overview.loading || interviews.loading || sessions.loading || scorecards.loading} error={overview.error || interviews.error || sessions.error || scorecards.error} />
    {overview.data && interviews.data && sessions.data && scorecards.data && <>
      <div className="overview-metrics">
        <MetricCard title="Assigned candidates" value={String(overview.data.candidates)} meta="Across your interviews" icon={Users} color="purple" />
        <MetricCard title="Interview plans" value={String(overview.data.total_interviews)} meta={`${overview.data.published} published`} icon={CalendarDays} color="teal" />
        <MetricCard title="Drafts" value={String(overview.data.drafts)} meta="Not yet published" icon={FileText} color="blue" />
        <MetricCard title="Reviews pending" value={String(pendingReviews)} meta="Completed sessions" icon={Clock3} color="orange" />
      </div>
      <div className="dashboard-grid lower-grid">
        <section className="panel recent-panel">
          <PanelTitle title="Your interview plans" subtitle="Only plans owned by your account are shown." action={<Link className="text-link text-link-small" to={`${base}/sessions`}>View sessions <ArrowRight size={14} /></Link>} />
          {interviews.data.length ? <div className="session-list">{interviews.data.slice(0, 6).map((interview, index) => <div className="session-row" key={interview.id}>
            <span className={`session-icon ${['purple', 'teal', 'blue'][index % 3]}`}><BriefcaseBusiness size={17} /></span>
            <div className="session-name"><strong>{interview.title}</strong><small>{interview.role_title} · {interview.status.replace('_', ' ')}{interview.candidate ? ` · ${interview.candidate.full_name}` : ''}</small></div>
            <span className="session-date">{formatDate(interview.updated_at)}</span>
            <Link className="text-link text-link-small" to={`${base}/create?interview=${interview.id}`}>Open <ArrowRight size={14} /></Link>
          </div>)}</div> : <div className="empty-state"><BriefcaseBusiness size={22} /><strong>No interview plans yet</strong><span>Create a draft to start your interview workflow.</span></div>}
        </section>
        <section className="panel pending-panel">
          <PanelTitle title="Completed sessions for review" subtitle="Review candidate answers using human judgment." />
          {sessions.data.filter((session) => session.status === 'completed').slice(0, 5).map((session) => <div className="pending-card" key={session.id}>
            <span className="person-avatar purple-avatar">{session.candidate?.full_name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase() ?? 'C'}</span>
            <div><strong>{session.candidate?.full_name ?? 'Candidate'}</strong><small>{session.role_title} · {session.interview_title}</small><span className="pending-label"><Clock3 size={12} /> Human review required</span></div>
            <Link to={`${base}/scorecards?interview=${session.interview_id}`} className="tiny-button">Review</Link>
          </div>)}
          {!sessions.data.some((session) => session.status === 'completed') && <div className="empty-state"><CheckCircle2 size={22} /><strong>No completed sessions to review</strong><span>Completed assigned sessions will appear here.</span></div>}
          <div className="human-review-note"><ShieldCheck size={15} /> No candidate is automatically ranked or advanced.</div>
        </section>
      </div>
    </>}
  </>
}

function formatDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

function MetricCard({ title, value, suffix, meta, icon: Icon, color, trend }: { title: string; value: string; suffix?: string; meta: string; icon: LucideIcon; color: string; trend?: 'up' }) {
  return <article className="metric-card"><div className="metric-top"><span>{title}</span><span className={`metric-icon ${color}`}><Icon size={17} /></span></div><div className="metric-value">{value}<small>{suffix}</small></div><div className={`metric-meta ${trend ? 'metric-positive' : ''}`}>{trend && <ArrowUpRight size={13} />}{meta}</div></article>
}

function PanelTitle({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return <div className="panel-title"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{action}</div>
}

function SetupWizard() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [step, setStep] = useState(0)
  const [role, setRole] = useState('')
  const [experience, setExperience] = useState('')
  const [resumeName, setResumeName] = useState('')
  const [jobDescription, setJobDescription] = useState('')
  const [categories, setCategories] = useState<string[]>(['Technical', 'Behavioral'])
  const [mode, setMode] = useState<InterviewModeId>('text')
  const [modeTouched, setModeTouched] = useState(false)
  const [language, setLanguage] = useState('en-US')
  const [duration, setDuration] = useState('20 minutes')
  const [questionCount, setQuestionCount] = useState('5')
  const [warmup, setWarmup] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [practiceQuestionConsent, setPracticeQuestionConsent] = useState(false)
  const [generatingPracticeQuestions, setGeneratingPracticeQuestions] = useState(false)
  const [generatedPracticeQuestions, setGeneratedPracticeQuestions] = useState<InterviewDraftQuestion[]>([])
  const [practiceQuestionNotice, setPracticeQuestionNotice] = useState('')
  const steps = ['Job role', 'Experience', 'Resume', 'Job description', 'Categories', 'Interview mode', 'Language', 'Duration', 'Review']
  const roleOptions = ['Python Developer', 'Java Developer', 'Frontend Developer', 'Backend Developer', 'Full Stack Developer', 'Data Analyst', 'Data Scientist', 'Machine Learning Engineer', 'AI Engineer', 'Business Development', 'HR Executive', 'Software Tester', 'Digital Marketer']
  function invalidateGeneratedPracticeQuestions() {
    setPracticeQuestionConsent(false)
    setGeneratedPracticeQuestions([])
    setPracticeQuestionNotice('')
  }
  function next() {
    if (step === 0 && !role) return setError('Choose a role or enter a custom one to continue.')
    if (step === 1 && !experience) return setError('Choose your experience level to continue.')
    setError('')
    setStep((value) => Math.min(value + 1, steps.length - 1))
  }
  function chooseMode(nextMode: InterviewModeId) {
    if (modeTouched && nextMode !== mode && !window.confirm('Changing the interview mode changes which devices are needed. Do you want to switch modes?')) return
    setMode(nextMode)
    setModeTouched(true)
    setError('')
  }
  function continueToDeviceCheck(practiceQuestions?: InterviewDraftQuestion[]) {
    const query = new URLSearchParams({ mode, language, duration, warmup: String(warmup) })
    navigate(`/app/candidate/device-check?${query.toString()}`, { state: { practiceQuestions } })
  }
  async function generatePracticeQuestions() {
    if (!practiceQuestionConsent) {
      setError('Consent is required before sending your interview setup details to the configured AI provider.')
      return
    }
    if (!role.trim() || !categories.length) {
      setError('Choose a role and at least one practice area before generating questions.')
      return
    }
    setGeneratingPracticeQuestions(true)
    setGeneratedPracticeQuestions([])
    setPracticeQuestionNotice('')
    setError('')
    try {
      const result = await apiRequest<{ questions: InterviewDraftQuestion[]; draft_only: boolean }>('/candidate/practice/questions/generate/', {
        method: 'POST',
        body: {
          role_title: role.trim(),
          experience_level: experience,
          job_description: jobDescription.trim(),
          categories,
          question_count: Math.min(Number.parseInt(questionCount, 10), 8),
          language,
          consent: true,
        },
      })
      setGeneratedPracticeQuestions(result.questions)
      setPracticeQuestionNotice('AI-generated questions are a draft. Review them before starting your practice session.')
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'AI practice question generation is unavailable.')
    } finally {
      setGeneratingPracticeQuestions(false)
    }
  }
  async function startSetup() {
    if (user?.role !== 'candidate') {
      continueToDeviceCheck()
      return
    }
    const setup: CandidateSetupPayload = {
      role_title: role,
      experience,
      resume_name: resumeName,
      job_description: jobDescription,
      categories,
      interview_mode: mode,
      language,
      duration_minutes: Number.parseInt(duration, 10),
      question_count: Number.parseInt(questionCount, 10),
      warmup,
    }
    setSaving(true)
    setError('')
    try {
      await apiRequest('/candidate/setup/', { method: 'PUT', body: setup })
      continueToDeviceCheck(generatedPracticeQuestions.length ? generatedPracticeQuestions : undefined)
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'Your preferences could not be saved. Please try again or continue without saving.')
    } finally {
      setSaving(false)
    }
  }
  return <><PageHeading eyebrow="CANDIDATE WORKSPACE · INTERVIEW PREP" title="Set up your interview" description="Follow one step at a time. You can continue without sharing a resume or using a camera." /><div className="wizard-layout"><div className="wizard-main panel"><div className="wizard-progress" aria-label={`Step ${step + 1} of ${steps.length}`}>{steps.map((label, index) => <div key={label} className={`wizard-step ${index === step ? 'current' : ''} ${index < step ? 'complete' : ''}`} aria-current={index === step ? 'step' : undefined}><span>{index < step ? <Check size={13} /> : index + 1}</span><small>{label}</small></div>)}</div><div className="wizard-content">
      {step === 0 && <><span className="eyebrow">STEP 1 OF {steps.length}</span><h2>What role are you preparing for?</h2><p>Choose a role or enter your own. You can use sample questions or request optional AI-generated practice questions.</p><div className="role-grid">{roleOptions.map((item) => <button key={item} type="button" aria-pressed={role === item} onClick={() => { setRole(item); invalidateGeneratedPracticeQuestions(); setError('') }} className={`choice-card ${role === item ? 'choice-selected' : ''}`}>{item}{role === item && <CheckCircle2 size={16} />}</button>)}</div><label className="custom-role">Or enter a different role<input value={role && !roleOptions.includes(role) ? role : ''} onChange={(event) => { setRole(event.target.value); invalidateGeneratedPracticeQuestions(); setError('') }} placeholder="e.g. UX Researcher" /></label></>}
      {step === 1 && <><span className="eyebrow">STEP 2 OF {steps.length}</span><h2>How much experience do you have?</h2><p>Choose the level that best matches your experience.</p><div className="experience-options">{['Fresher', '0–1 years', '1–3 years', '3–5 years', '5+ years'].map((item) => <button type="button" key={item} aria-pressed={experience === item} onClick={() => { setExperience(item); invalidateGeneratedPracticeQuestions(); setError('') }} className={`experience-option ${experience === item ? 'choice-selected' : ''}`}><span><strong>{item}</strong><small>{item === 'Fresher' ? 'Starting your career' : 'Professional experience'}</small></span>{experience === item && <CheckCircle2 size={17} />}</button>)}</div></>}
      {step === 2 && <><span className="eyebrow">STEP 3 OF {steps.length}</span><h2>Add a resume, or continue without one</h2><p>This local demo does not upload, read or store your file.</p><label className="resume-upload"><FileText size={23} /><strong>{resumeName || 'Choose a resume (optional)'}</strong><span>PDF, DOC or DOCX</span><input type="file" accept=".pdf,.doc,.docx" onChange={(event) => setResumeName(event.target.files?.[0]?.name ?? '')} /></label>{resumeName && <button className="text-link text-link-small" onClick={() => setResumeName('')}>Remove selected filename</button>}</>}
      {step === 3 && <><span className="eyebrow">STEP 4 OF {steps.length}</span><h2>Add a job description (optional)</h2><p>Use a real description to guide your preparation. It stays in this page unless you opt in to AI question generation on the review step.</p><label className="form-stack">Job description<textarea rows={8} maxLength={8000} value={jobDescription} onChange={(event) => { setJobDescription(event.target.value); invalidateGeneratedPracticeQuestions() }} placeholder="Paste the role description here…" /></label><div className="consent-note"><ShieldCheck size={17} /><span>The description is sent to the configured AI provider only if you explicitly request generated questions and consent on the review step.</span></div></>}
      {step === 4 && <><span className="eyebrow">STEP 5 OF {steps.length}</span><h2>What would you like to practice?</h2><p>Choose one or more areas for your practice session.</p><div className="category-options">{['Technical', 'Behavioral', 'Problem solving', 'Communication', 'Role-specific skills'].map((item) => <label key={item}><input type="checkbox" checked={categories.includes(item)} onChange={(event) => { setCategories((current) => event.target.checked ? [...current, item] : current.filter((value) => value !== item)); invalidateGeneratedPracticeQuestions() }} />{item}</label>)}</div></>}
      {step === 5 && <><span className="eyebrow">STEP 6 OF {steps.length}</span><h2>How would you like to attend?</h2><p>Choose a mode that works for your devices and access needs. You can change it before the session starts.</p><div className="mode-selection-grid">{interviewModes.map(({ id, title, description, devices, accessibility, icon: Icon }) => <button type="button" key={id} className={`mode-selection-card ${mode === id ? 'mode-selected' : ''}`} aria-pressed={mode === id} onClick={() => chooseMode(id)}><span className="mode-card-icon"><Icon size={20} /></span><span className="mode-title">{title}</span><span className="mode-description">{description}</span><span className="mode-detail"><strong>Devices</strong>{devices}</span><span className="mode-detail"><strong>Accessibility</strong>{accessibility}</span><span className="mode-check">{mode === id && <CheckCircle2 size={18} />}</span></button>)}</div><div className="consent-note"><ShieldCheck size={17} /><span>Camera and microphone are requested only when the chosen mode needs them. No visual or facial scoring is used.</span></div></>}
      {step === 6 && <><span className="eyebrow">STEP 7 OF {steps.length}</span><h2>Choose your interview language</h2><p>Choose a language preference for future interview prompts and spoken playback.</p><div className="config-grid language-grid"><label><Languages size={16} /> Interview question language<select value={language} onChange={(event) => { setLanguage(event.target.value); invalidateGeneratedPracticeQuestions() }}>{supportedLanguages.map((item) => <option key={item.code} value={item.code}>{item.label}</option>)}</select></label><label><Captions size={16} /> Caption language<select value={language} onChange={(event) => { setLanguage(event.target.value); invalidateGeneratedPracticeQuestions() }}>{supportedLanguages.map((item) => <option key={item.code} value={item.code}>{item.label}</option>)}</select></label></div><div className="consent-note"><Languages size={17} /><span>Hindi and Gujarati are language preferences only in this preview. AI-generated practice questions use the selected language when the configured model supports it.</span></div></>}
      {step === 7 && <><span className="eyebrow">STEP 8 OF {steps.length}</span><h2>Choose your practice length</h2><p>Pick a comfortable duration and number of questions.</p><div className="config-grid"><label>Session duration<select value={duration} onChange={(event) => setDuration(event.target.value)}><option>10 minutes</option><option>20 minutes</option><option>30 minutes</option></select></label><label>Number of questions<select value={questionCount} onChange={(event) => { setQuestionCount(event.target.value); invalidateGeneratedPracticeQuestions() }}><option value="3">3 questions</option><option value="5">5 questions</option><option value="8">8 questions</option></select></label></div><label className="warmup-option"><input type="checkbox" checked={warmup} onChange={(event) => setWarmup(event.target.checked)} /><span><strong>Try an optional confidence warm-up</strong><small>Practice the controls and a sample introduction before the interview.</small></span></label></>}
      {step === 8 && <><span className="eyebrow">STEP 9 OF {steps.length}</span><h2>Review your interview setup</h2><p>Check your choices. You can go back to change anything before starting.</p><div className="summary-box"><span className="card-overline">YOUR SESSION</span><div><span>Role</span><strong>{role}</strong></div><div><span>Experience</span><strong>{experience}</strong></div><div><span>Resume</span><strong>{resumeName || 'Continue without a resume'}</strong></div><div><span>Practice areas</span><strong>{categories.join(', ') || 'None selected'}</strong></div><div><span>Interview mode</span><strong>{interviewModes.find((item) => item.id === mode)?.title}</strong></div><div><span>Language</span><strong>{supportedLanguages.find((item) => item.code === language)?.label}</strong></div><div><span>Duration & questions</span><strong>{duration} · {questionCount} questions</strong></div><small><ShieldCheck size={13} /> AI questions are optional drafts. This feature sends no resume or candidate answers.</small></div><label className="consent-checkbox"><input type="checkbox" checked={practiceQuestionConsent} onChange={(event) => { setPracticeQuestionConsent(event.target.checked); setGeneratedPracticeQuestions([]); setPracticeQuestionNotice(''); setError('') }} /><span>I consent to send my role, experience, selected practice areas, language, and optional job description to the configured AI provider to generate practice questions. My resume file and answers are not sent.</span></label><div className="generator-notice"><Sparkles size={16} /><span><strong>Optional AI practice questions</strong> Generated questions are drafts. Review them before using them in your practice session.</span><button className="button button-secondary button-small" type="button" disabled={generatingPracticeQuestions || !practiceQuestionConsent || !categories.length} onClick={() => void generatePracticeQuestions()}>{generatingPracticeQuestions ? 'Generating…' : 'Generate questions'}</button></div>{generatedPracticeQuestions.length > 0 && <div className="question-list" aria-label="Generated practice questions">{generatedPracticeQuestions.map((item, index) => <div className="question-editor" key={`${item.text}-${index}`}><span className="question-number">{index + 1}</span><div><strong>{item.text}</strong><small>{item.category} · {item.difficulty}</small></div></div>)}</div>}{practiceQuestionNotice && <p className="inline-success" role="status">{practiceQuestionNotice}</p>}</>}
      {error && <p className="inline-error" role="alert">{error}</p>}
      <div className="wizard-actions">{step > 0 ? <button className="button button-secondary" onClick={() => { setStep((value) => value - 1); setError('') }}><ArrowLeft size={15} /> Back</button> : <Link className="button button-secondary" to="/app/candidate/overview"><ArrowLeft size={15} /> Cancel</Link>}{step < steps.length - 1 ? <button className="button button-primary" onClick={next}>Continue <ArrowRight size={15} /></button> : <><button className="button button-primary" onClick={() => void startSetup()} disabled={saving}>{saving ? 'Saving…' : 'Check my devices'} <ArrowRight size={15} /></button>{error && user?.role === 'candidate' && <button className="button button-secondary" onClick={() => continueToDeviceCheck(generatedPracticeQuestions.length ? generatedPracticeQuestions : undefined)}>Continue without saving</button>}</>}</div>
    </div></div><aside className="wizard-aside panel"><div className="aside-icon"><Sparkles size={18} /></div><h3>One clear step at a time</h3><p>Take your time. You can skip the resume, use a text-only session, or ask for help whenever you need it.</p><div className="aside-divider" /><div className="aside-info"><ShieldCheck size={16} /><span><strong>Your privacy matters</strong><small>The selected resume file is not uploaded from setup. AI questions use setup details only after your consent.</small></span></div><div className="aside-info"><CircleHelp size={16} /><span><strong>Need a hand?</strong><small>Use Help in the workspace toolbar for quick guides.</small></span></div></aside></div></>
}

const practiceQuestionBank = [
  { category: 'Technical', text: 'Describe a technical decision you made and the trade-offs you considered.' },
  { category: 'Technical', text: 'How do you make a code change safe to deploy?' },
  { category: 'Technical', text: 'Explain a technical concept to someone unfamiliar with it.' },
  { category: 'Problem solving', text: 'How do you break down a problem you have not encountered before?' },
  { category: 'Problem solving', text: 'Describe a time you used evidence to choose between two approaches.' },
  { category: 'Behavioral', text: 'Tell me about a time you adapted to an unexpected change.' },
  { category: 'Behavioral', text: 'Describe a project where you had to coordinate with other people.' },
  { category: 'Behavioral', text: 'Tell me about a mistake and what you learned from it.' },
  { category: 'Communication', text: 'How do you make sure a project decision is understood by the team?' },
  { category: 'Communication', text: 'Describe a time you received feedback and how you used it.' },
  { category: 'Role-specific skills', text: 'Which skill is most important for your target role, and how have you applied it?' },
  { category: 'Role-specific skills', text: 'What would you want to learn first in this role and why?' },
]

function buildPracticeQuestions(setup: CandidateSetupPayload) {
  const selected = practiceQuestionBank.filter((question) => setup.categories.includes(question.category))
  const pool = [...selected, ...practiceQuestionBank.filter((question) => !selected.includes(question))]
  return pool.slice(0, Math.min(setup.question_count, pool.length)).map((question) => ({
    ...question,
    difficulty: setup.experience,
  }))
}

function isInterviewDraftQuestion(value: unknown): value is InterviewDraftQuestion {
  return typeof value === 'object'
    && value !== null
    && 'text' in value
    && typeof value.text === 'string'
    && 'category' in value
    && typeof value.category === 'string'
    && 'difficulty' in value
    && typeof value.difficulty === 'string'
}

function DeviceCheck() {
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const [practiceQuestions] = useState<InterviewDraftQuestion[]>(() => {
    const routeState = location.state as { practiceQuestions?: unknown } | null
    return Array.isArray(routeState?.practiceQuestions)
      ? routeState.practiceQuestions.filter(isInterviewDraftQuestion)
      : []
  })
  const assignmentId = searchParams.get('interview') ?? ''
  const assignmentResource = useApiResource<InterviewRecord[]>('/candidate/assignments/')
  const assignment = assignmentResource.data?.find((item) => item.id === assignmentId)
  const requestedMode = searchParams.get('mode')
  const [mode, setMode] = useState<InterviewModeId>(() => interviewModes.some((item) => item.id === requestedMode) ? requestedMode as InterviewModeId : 'text')
  const language = searchParams.get('language') ?? 'en-US'
  const duration = searchParams.get('duration') ?? '20 minutes'
  const warmupRequested = searchParams.get('warmup') === 'true'
  const streamRef = useRef<MediaStream | null>(null)
  const availableModes = assignment ? interviewModes.filter((item) => assignment.allowed_modes.includes(item.id)) : interviewModes
  const activeMode = availableModes.some((item) => item.id === mode) ? mode : availableModes[0]?.id ?? mode
  const needsCamera = activeMode === 'video-audio' || activeMode === 'camera-only'
  const needsMicrophone = activeMode === 'video-audio' || activeMode === 'audio-only' || activeMode === 'audio-response'
  const needsSpeakers = activeMode !== 'text' && activeMode !== 'camera-only'
  const [cameraStatus, setCameraStatus] = useState(() => needsCamera ? 'Not checked' : 'Not required')
  const [micStatus, setMicStatus] = useState(() => needsMicrophone ? 'Not checked' : 'Not required')
  const [audioStatus, setAudioStatus] = useState(() => needsSpeakers ? 'Not checked' : 'Not required')
  const [consent, setConsent] = useState(false)
  const [saveAnswersConsent, setSaveAnswersConsent] = useState(false)
  const [error, setError] = useState('')
  const [starting, setStarting] = useState(false)
  const [showWarmup, setShowWarmup] = useState(false)
  const [warmupAnswer, setWarmupAnswer] = useState('')
  const selectedMode = interviewModes.find((item) => item.id === activeMode) ?? interviewModes[3]
  const cameraStatusDisplay = needsCamera ? cameraStatus === 'Not required' ? 'Not checked' : cameraStatus : 'Not required'
  const micStatusDisplay = needsMicrophone ? micStatus === 'Not required' ? 'Not checked' : micStatus : 'Not required'
  const audioStatusDisplay = needsSpeakers ? audioStatus === 'Not required' ? 'Not checked' : audioStatus : 'Not required'
  useEffect(() => () => streamRef.current?.getTracks().forEach((track) => track.stop()), [])
  function changeMode(nextMode: InterviewModeId) {
    if (assignment && !assignment.allowed_modes.includes(nextMode)) {
      setError('That mode is not allowed for this assigned interview.')
      return
    }
    if (nextMode === activeMode || !window.confirm('Switch interview mode? This changes the device permissions needed before the session starts.')) return
    const nextNeedsCamera = nextMode === 'video-audio' || nextMode === 'camera-only'
    const nextNeedsMicrophone = nextMode === 'video-audio' || nextMode === 'audio-only' || nextMode === 'audio-response'
    const nextNeedsSpeakers = nextMode !== 'text' && nextMode !== 'camera-only'
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    setCameraStatus(nextNeedsCamera ? 'Not checked' : 'Not required')
    setMicStatus(nextNeedsMicrophone ? 'Not checked' : 'Not required')
    setAudioStatus(nextNeedsSpeakers ? 'Not checked' : 'Not required')
    setMode(nextMode)
    const updated = new URLSearchParams(searchParams)
    updated.set('mode', nextMode)
    setSearchParams(updated, { replace: true })
  }
  async function checkDevices() {
    setError('')
    if (!consent) {
      setError('Confirm the local device preview notice before checking camera and microphone.')
      return
    }
    if (!needsCamera && !needsMicrophone) {
      setCameraStatus('Not required')
      setMicStatus('Not required')
      return
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      if (needsCamera) setCameraStatus('Unavailable')
      if (needsMicrophone) setMicStatus('Unavailable')
      setError('This browser cannot check the selected media devices. Change to a mode that does not need them, or review browser support.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: needsMicrophone, video: needsCamera })
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = stream
      setCameraStatus(needsCamera ? 'Ready' : 'Not required')
      setMicStatus(needsMicrophone ? 'Ready' : 'Not required')
    } catch (reason) {
      if (needsCamera) setCameraStatus('Permission needed')
      if (needsMicrophone) setMicStatus('Permission needed')
      setError(reason instanceof Error ? `${reason.name}: Allow only the device permissions required by this mode, or choose another mode.` : 'Device access failed. Allow the required permission or choose another mode.')
    }
  }
  async function testAudioPlayback() {
    setError('')
    let context: AudioContext | undefined
    try {
      context = new AudioContext()
      await context.resume()
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      gain.gain.value = 0.06
      oscillator.connect(gain)
      gain.connect(context.destination)
      oscillator.start()
      oscillator.stop(context.currentTime + 0.18)
      await new Promise<void>((resolve) => { oscillator.onended = () => resolve() })
      setAudioStatus('Ready')
    } catch (reason) {
      setAudioStatus('Unavailable')
      setError(reason instanceof Error ? `${reason.name}: Audio playback test failed.` : 'Audio playback test failed.')
    } finally {
      await context?.close()
    }
  }
  function releaseDevices() {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    setCameraStatus('Not checked')
    setMicStatus('Not checked')
  }
  async function continueToRoom() {
    if (!saveAnswersConsent) {
      setError('Confirm that your typed answers will be saved to your account before starting.')
      return
    }
    if (assignmentId && !assignment) {
      setError(assignmentResource.error || 'This assigned interview is unavailable. Return to your interview list and try again.')
      return
    }
    if (assignment && !assignment.allowed_modes.includes(activeMode)) {
      setError('Choose an interview mode allowed by this assignment.')
      return
    }
    setStarting(true)
    setError('')
    try {
      const setup = await apiRequest<CandidateSetupPayload>('/candidate/setup/')
      const session = await apiRequest<InterviewSessionRecord>('/candidate/interviews/', {
        method: 'POST',
        body: {
          interview: assignment?.id,
          role_title: assignment?.role_title ?? setup.role_title,
          interview_mode: activeMode,
          language: assignment?.language ?? language,
          setup,
          questions: assignment?.questions ?? (practiceQuestions.length ? practiceQuestions : buildPracticeQuestions(setup)),
          answers: [],
        },
      })
      const query = new URLSearchParams({ session: session.id, mode: activeMode, language: assignment?.language ?? language, duration })
      navigate(`/app/candidate/interview-room?${query.toString()}`)
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'The practice session could not be started.')
    } finally {
      setStarting(false)
    }
  }
  const deviceCheckButton = needsCamera || needsMicrophone
  if (assignmentId) return <>
    <PageHeading eyebrow="CANDIDATE WORKSPACE · ASSIGNED INTERVIEW" title="Let's get ready" description={`${assignment?.title ?? 'Assigned interview'} · Selected mode: ${selectedMode.title}.`} action={<button className="button button-secondary" onClick={() => navigate('/app/candidate/interviews')}><ArrowLeft size={15} /> Back to interviews</button>} />
    <DataState loading={assignmentResource.loading} error={assignmentResource.error} />
    {!assignmentResource.loading && !assignment && !assignmentResource.error && <p className="inline-error" role="alert">This interview is no longer available to your account.</p>}
    {assignment && <div className="device-layout"><section className="panel device-panel">
      <div className="selected-mode-summary"><span className="mode-card-icon"><selectedMode.icon size={20} /></span><div><strong>{selectedMode.title}</strong><p>{selectedMode.description} {selectedMode.devices}.</p></div></div>
      <label className="device-mode-select">Allowed interview mode<select value={selectedMode.id} onChange={(event) => changeMode(event.target.value as InterviewModeId)}>{availableModes.map((item) => <option value={item.id} key={item.id}>{item.title}</option>)}</select></label>
      {needsCamera && <div className="device-preview"><div className="preview-placeholder"><Video size={28} /><strong>Camera preview</strong><span>Your preview appears here after you allow camera access.</span></div>{cameraStatus === 'Ready' && <video className="camera-video" autoPlay muted playsInline ref={(element) => { if (element && streamRef.current) element.srcObject = streamRef.current }} />}</div>}
      <div className="device-status-list"><DeviceStatus icon={Video} label="Camera" status={cameraStatusDisplay} /><DeviceStatus icon={Mic} label="Microphone" status={micStatusDisplay} /><DeviceStatus icon={AudioLines} label="Audio playback" status={audioStatusDisplay} /><DeviceStatus icon={ShieldCheck} label="Internet connection" status={navigator.onLine ? 'Connected' : 'Offline'} /></div>
      <div className="device-actions">{deviceCheckButton && <button className="button button-secondary" onClick={cameraStatus === 'Ready' || micStatus === 'Ready' ? releaseDevices : checkDevices}>{cameraStatus === 'Ready' || micStatus === 'Ready' ? 'Stop device preview' : 'Check required devices'}</button>}{needsSpeakers && <button className="button button-secondary" onClick={testAudioPlayback}>Test speakers</button>}<button className="button button-primary" disabled={starting || assignmentResource.loading} onClick={() => void continueToRoom()}>{starting ? 'Starting…' : 'Continue to interview'} <ArrowRight size={15} /></button></div>
      <label className="consent-checkbox"><input type="checkbox" checked={saveAnswersConsent} onChange={(event) => setSaveAnswersConsent(event.target.checked)} /><span>I understand my typed answers are saved to my InterviewIQ account. Audio/video answers require separate consent in the interview room.</span></label>
      {error && <p className="inline-error" role="alert">{error}</p>}
    </section><aside className="panel consent-panel"><div className="consent-icon"><ShieldCheck size={20} /></div><h2>Your privacy comes first</h2><p>Typed answers are stored in your account for interview history. Device previews stay in this browser. Recording requires separate consent in the interview room.</p><label className="consent-checkbox"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} /><span>I consent to local device preview only.</span></label></aside></div>}
  </>
  return <><PageHeading eyebrow="CANDIDATE WORKSPACE · DEVICE CHECK" title="Let's get ready" description={`Selected mode: ${selectedMode.title}. Only the required devices are checked.`} action={<button className="button button-secondary" onClick={() => navigate('/app/candidate/setup')}><ArrowLeft size={15} /> Change setup</button>} /><div className="device-layout"><section className="panel device-panel"><div className="selected-mode-summary"><span className="mode-card-icon"><selectedMode.icon size={20} /></span><div><strong>{selectedMode.title}</strong><p>{selectedMode.description} {selectedMode.devices}.</p></div><button className="text-link text-link-small" onClick={() => changeMode('text')}>Change mode</button></div><label className="device-mode-select">Or choose another mode<select value={mode} onChange={(event) => changeMode(event.target.value as InterviewModeId)}>{interviewModes.map((item) => <option value={item.id} key={item.id}>{item.title}</option>)}</select></label>{needsCamera && <div className="device-preview"><div className="preview-placeholder"><Video size={28} /><strong>Camera preview</strong><span>Your preview appears here after you allow camera access.</span></div>{cameraStatus === 'Ready' && <video className="camera-video" autoPlay muted playsInline ref={(element) => { if (element && streamRef.current) element.srcObject = streamRef.current }} />}</div>}{!needsCamera && <div className="device-preview device-preview-simple"><selectedMode.icon size={30} /><strong>{mode === 'text' ? 'No camera or microphone needed' : mode === 'voice-text' ? 'Speaker check only' : 'Camera is not required for this mode'}</strong><span>{selectedMode.accessibility}</span></div>}<div className="device-status-list"><DeviceStatus icon={Video} label="Camera" status={cameraStatus} /><DeviceStatus icon={Mic} label="Microphone" status={micStatus} /><DeviceStatus icon={AudioLines} label="Audio playback" status={audioStatus} /><DeviceStatus icon={ShieldCheck} label="Internet connection" status={navigator.onLine ? 'Connected' : 'Offline'} /></div><div className="device-actions">{deviceCheckButton && <button className="button button-secondary" onClick={cameraStatus === 'Ready' || micStatus === 'Ready' ? releaseDevices : checkDevices}>{cameraStatus === 'Ready' || micStatus === 'Ready' ? 'Stop device preview' : 'Check required devices'}</button>}{needsSpeakers && <button className="button button-secondary" onClick={testAudioPlayback}>Test speakers</button>}<button className="button button-primary" disabled={starting} onClick={() => void continueToRoom()}>{starting ? 'Starting…' : 'Continue to interview'} <ArrowRight size={15} /></button></div><label className="consent-checkbox"><input type="checkbox" checked={saveAnswersConsent} onChange={(event) => setSaveAnswersConsent(event.target.checked)} /><span>I understand my typed answers are saved to my InterviewIQ account. Audio/video answers require separate consent in the interview room.</span></label>{error && <p className="inline-error" role="alert">{error}</p>}{warmupRequested && <div className="warmup-card"><div className="warmup-card-heading"><div><span className="card-overline">OPTIONAL CONFIDENCE WARM-UP</span><h2>Practice the controls first</h2></div><button className="button button-secondary button-small" onClick={() => setShowWarmup((value) => !value)}>{showWarmup ? 'Hide warm-up' : 'Start warm-up'}</button></div>{showWarmup && <><p>Sample question: Tell me one thing you have learned recently and how you learned it.</p><textarea value={warmupAnswer} onChange={(event) => setWarmupAnswer(event.target.value)} aria-label="Warm-up answer" rows={3} placeholder="Try a short answer. It stays in this tab only." /><p className="settings-local-note">This practice round is local and is not scored.</p></>}</div>}</section><aside className="panel consent-panel"><div className="consent-icon"><ShieldCheck size={20} /></div><h2>Your privacy comes first</h2><p>Text answers are saved to your account. Audio/video is recorded only with separate consent in the interview room and can be played by you and the assigned recruiter. Appearance, voice and accent are not automatically evaluated.</p><label className="consent-checkbox"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} /><span>I consent to local {needsCamera && needsMicrophone ? 'camera and microphone' : needsCamera ? 'camera' : needsMicrophone ? 'microphone' : 'device'} preview only.</span></label><div className="consent-foot"><Headphones size={16} /><span>Camera is optional. You can change to audio-only or text-based mode before you begin.</span></div><button className="button button-secondary button-full" onClick={() => changeMode('text')}>Use text-based mode</button></aside></div></>
}

function DeviceStatus({ icon: Icon, label, status }: { icon: LucideIcon; label: string; status: string }) {
  return <div className="device-status"><Icon size={17} /><span>{label}</span><strong className={status === 'Ready' || status === 'Available' || status === 'Connected' ? 'status-ready' : ''}>{status}</strong></div>
}

function AnswerMediaPlayer({ src, mediaType, label }: { src: string; mediaType: 'audio' | 'video'; label: string }) {
  return <div className="answer-media">
    <strong>{label}</strong>
    {mediaType === 'video'
      ? <video controls preload="none" playsInline src={src} aria-label={`${label} video`} />
      : <audio controls preload="none" src={src} aria-label={`${label} audio`} />}
  </div>
}

function formatClock(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, '0')
  const seconds = (totalSeconds % 60).toString().padStart(2, '0')
  return `${minutes}:${seconds}`
}

function InterviewRoom() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const sessionId = searchParams.get('session') ?? ''
  const requestedMode = searchParams.get('mode')
  const [mode, setMode] = useState<InterviewModeId>(() => interviewModes.some((item) => item.id === requestedMode) ? requestedMode as InterviewModeId : 'text')
  const languageCode = searchParams.get('language') ?? 'en-US'
  const [session, setSession] = useState<InterviewSessionRecord>()
  const [loadError, setLoadError] = useState('')
  const [questionIndex, setQuestionIndex] = useState(0)
  const [saving, setSaving] = useState(false)
  const needsMicrophone = mode === 'video-audio' || mode === 'audio-only' || mode === 'audio-response'
  const needsCamera = mode === 'video-audio' || mode === 'camera-only'
  const recordsSession = mode === 'video-audio' || mode === 'audio-only' || mode === 'audio-response'
  const streamRef = useRef<MediaStream | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const speechRecognitionRef = useRef<BrowserSpeechRecognition | null>(null)
  const recordingChunksRef = useRef<Blob[]>([])
  const uploadedChunkCountRef = useRef(0)
  const recordingUploadQueueRef = useRef<Promise<void>>(Promise.resolve())
  const recordingMimeTypeRef = useRef('')
  const recordingMediaTypeRef = useRef<'audio' | 'video'>('audio')
  const recorderStartedAtRef = useRef(0)
  const cameraRef = useRef<MediaStream | null>(null)
  const [cameraActive, setCameraActive] = useState(false)
  const [recording, setRecording] = useState(false)
  const [recordingInterrupted, setRecordingInterrupted] = useState(false)
  const [paused, setPaused] = useState(false)
  const [consent, setConsent] = useState(false)
  const [speechConsent, setSpeechConsent] = useState(false)
  const speechConsentRef = useRef(false)
  const [transcribing, setTranscribing] = useState(false)
  const [answer, setAnswer] = useState('')
  const answerRef = useRef('')
  const [uploadedRecordingChunks, setUploadedRecordingChunks] = useState(0)
  const [now, setNow] = useState(0)
  const [interviewerSpeaking, setInterviewerSpeaking] = useState(false)
  const endingAnswerRef = useRef(false)
  const finishInProgressRef = useRef(false)
  const timeLimitHandledRef = useRef(false)
  const interviewStartedRef = useRef(false)
  const finishInterviewRef = useRef<(timeExpired?: boolean) => void>(() => undefined)
  const recognitionStopResolverRef = useRef<(() => void) | null>(null)
  const [codeLanguage, setCodeLanguage] = useState('JavaScript')
  const [code, setCode] = useState('// Write your solution here')
  const [status, setStatus] = useState('')
  const [recordError, setRecordError] = useState('')
  const [simplifiedQuestion, setSimplifiedQuestion] = useState('')
  const [simplifying, setSimplifying] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [isOnline, setIsOnline] = useState(navigator.onLine)
  const [speechRate, setSpeechRate] = useState('0.9')
  useEffect(() => {
    let active = true
    apiRequest<InterviewSessionRecord>(`/candidate/interviews/${sessionId}/`)
      .then((loaded) => {
        if (!active) return
        setSession(loaded)
        if (interviewModes.some((item) => item.id === loaded.interview_mode)) setMode(loaded.interview_mode as InterviewModeId)
        const index = Math.min(loaded.answers.length, Math.max(loaded.questions.length - 1, 0))
        setQuestionIndex(index)
        setAnswer(loaded.answers[index]?.answer ?? '')
        answerRef.current = loaded.answers[index]?.answer ?? ''
        setPaused(Boolean(loaded.paused_at))
        interviewStartedRef.current = loaded.has_started
        if (loaded.has_started && !loaded.paused_at && loaded.status === 'in_progress') setNow(Date.now())
        const loadedModeRecordsSession = ['video-audio', 'audio-only', 'audio-response'].includes(loaded.interview_mode)
        if (loaded.has_started && loadedModeRecordsSession && !loaded.recording?.complete) {
          setRecordingInterrupted(true)
          setRecordError('This interview was reopened after recording started. Its saved recording cannot be resumed as one continuous file; finish the interview to keep your saved answers and uploaded segments.')
        }
      })
      .catch((reason: unknown) => {
        if (active) setLoadError(reason instanceof ApiError ? reason.message : 'The interview session could not be loaded.')
      })
    return () => { active = false }
  }, [sessionId])
  useEffect(() => () => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop()
    speechRecognitionRef.current?.abort()
    streamRef.current?.getTracks().forEach((track) => track.stop())
    cameraRef.current?.getTracks().forEach((track) => track.stop())
    window.speechSynthesis?.cancel()
  }, [])
  useEffect(() => {
    const handleOnline = () => setIsOnline(true)
    const handleOffline = () => setIsOnline(false)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])
  useEffect(() => {
    if (!session?.has_started || session.status !== 'in_progress' || session.paused_at) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [session?.has_started, session?.paused_at, session?.started_at, session?.status])
  useEffect(() => {
    if (!session?.has_started || session.status !== 'in_progress' || session.paused_at || saving || timeLimitHandledRef.current) return
    const elapsed = Math.floor((now - new Date(session.started_at).getTime()) / 1000) - session.paused_duration_seconds
    if (elapsed >= session.duration_minutes * 60) {
      timeLimitHandledRef.current = true
      finishInterviewRef.current(true)
    }
  }, [now, saving, session])
  useEffect(() => {
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      if (!session?.has_started || session.status !== 'in_progress') return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warnBeforeLeaving)
    return () => window.removeEventListener('beforeunload', warnBeforeLeaving)
  }, [session?.has_started, session?.status])
  async function changeMode(nextMode: InterviewModeId) {
    if (nextMode === mode) return
    if (session?.has_started) {
      setRecordError('The interview mode cannot be changed after the interview has started.')
      return
    }
    const next = interviewModes.find((item) => item.id === nextMode)
    if (!next || !session || !window.confirm(`Switch to ${next.title}? Device permissions change, and any unsubmitted recording will be discarded.`)) return
    setSaving(true)
    try {
      const updatedSession = await apiRequest<InterviewSessionRecord>(`/candidate/interviews/${session.id}/`, {
        method: 'PATCH',
        body: { answers: session.answers, status: session.status, interview_mode: nextMode },
      })
      setSession(updatedSession)
    } catch (reason) {
      setRecordError(reason instanceof ApiError ? reason.message : 'The interview mode could not be changed.')
      setSaving(false)
      return
    }
    if (recorderRef.current?.state === 'recording' || recorderRef.current?.state === 'paused') recorderRef.current.stop()
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    cameraRef.current?.getTracks().forEach((track) => track.stop())
    cameraRef.current = null
    setRecording(false)
    setCameraActive(false)
    setConsent(false)
    setMode(nextMode)
    const updated = new URLSearchParams(searchParams)
    updated.set('mode', nextMode)
    setSearchParams(updated, { replace: true })
    setStatus(`Mode changed to ${next.title}.`)
    setSaving(false)
  }
  function speakQuestion(text = question) {
    if (!('speechSynthesis' in window)) {
      setStatus('Spoken playback is not supported in this browser. The question text remains available below.')
      return
    }
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    const languageTags: Record<string, string> = { English: 'en-US', Hindi: 'hi-IN', Gujarati: 'gu-IN' }
    utterance.lang = /^[a-z]{2,3}(?:-[A-Z]{2})?$/.test(languageCode)
      ? languageCode
      : languageTags[languageCode] ?? languageTags[session?.language ?? 'English'] ?? navigator.language ?? 'en-US'
    utterance.rate = Number(speechRate)
    setInterviewerSpeaking(true)
    utterance.onend = () => {
      setInterviewerSpeaking(false)
      setStatus('Your turn. Take your time, then tell the interviewer when you are finished.')
      if (speechConsentRef.current && needsMicrophone) window.setTimeout(() => startSpeechRecognition(), 250)
    }
    utterance.onerror = () => {
      setInterviewerSpeaking(false)
      setStatus('Question playback could not start. The question text remains available.')
    }
    window.speechSynthesis.speak(utterance)
    setStatus('Your AI interviewer is asking the question.')
  }
  async function simplifyCurrentQuestion() {
    if (!question) return
    setSimplifying(true)
    setRecordError('')
    try {
      const result = await apiRequest<{ simplified_question: string; draft_only: boolean }>('/ai/simplify/', {
        method: 'POST',
        body: { question },
      })
      setSimplifiedQuestion(result.simplified_question)
    } catch (reason) {
      setRecordError(reason instanceof ApiError ? reason.message : 'Question simplification is unavailable.')
    } finally {
      setSimplifying(false)
    }
  }
  async function saveAnswerAndContinue(skip = false) {
    if (!session || saving) return
    if (transcribing) await stopSpeechRecognition()
    const currentAnswer = answerRef.current.trim()
    if (!currentAnswer && !skip && mode !== 'camera-only') {
      setRecordError('Share an answer or choose “Skip question” to continue.')
      return
    }
    if (!isOnline) {
      setRecordError('You are offline. Reconnect before saving this answer.')
      return
    }
    if (questionIndex >= session.questions.length - 1) {
      await finishInterview()
      return
    }
    const answers = [...session.answers]
    const answerRecord = { ...(answers[questionIndex] ?? {}), question, answer: currentAnswer }
    if (questionIndex < answers.length) answers[questionIndex] = answerRecord
    else answers.push(answerRecord)
    setSaving(true)
    setRecordError('')
    try {
      const updated = await apiRequest<InterviewSessionRecord>(`/candidate/interviews/${session.id}/`, {
        method: 'PATCH',
        body: { answers, status: 'in_progress' },
      })
      setSession(updated)
      const nextIndex = questionIndex + 1
      const nextQuestion = updated.questions[nextIndex]?.text ?? ''
      setQuestionIndex(nextIndex)
      setAnswer('')
      answerRef.current = ''
      setSimplifiedQuestion('')
      endingAnswerRef.current = false
      setStatus(`Answer saved. Your interviewer is preparing question ${nextIndex + 1}.`)
      window.setTimeout(() => speakQuestion(nextQuestion), 300)
    } catch (reason) {
      setRecordError(reason instanceof ApiError ? reason.message : 'Your answer could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  async function uploadRecordingChunk(index: number) {
    const blob = recordingChunksRef.current[index]
    if (!session || !blob) return
    const mimeType = recordingMimeTypeRef.current
    const contentType = mimeType.split(';', 1)[0]
    const extension = contentType.includes('mp4') ? 'mp4' : contentType.includes('ogg') ? 'ogg' : contentType.includes('wav') ? 'wav' : 'webm'
    const file = blob.type === mimeType ? blob : new Blob([blob], { type: mimeType })
    const formData = new FormData()
    formData.append('file', file, `interview-${index}.${extension}`)
    const updated = await apiRequest<InterviewSessionRecord>(
      `/candidate/interviews/${session.id}/recording/${index}/`,
      { method: 'POST', body: formData },
    )
    uploadedChunkCountRef.current = index + 1
    setUploadedRecordingChunks(index + 1)
    setSession(updated)
  }

  function queueRecordingChunk(blob: Blob) {
    if (!blob.size) return
    recordingChunksRef.current.push(blob)
    recordingUploadQueueRef.current = recordingUploadQueueRef.current.then(async () => {
      while (uploadedChunkCountRef.current < recordingChunksRef.current.length) {
        await uploadRecordingChunk(uploadedChunkCountRef.current)
      }
    }).catch((reason: unknown) => {
      setRecordError(reason instanceof ApiError ? reason.message : 'A recording segment could not upload. It will be retried when you finish the interview.')
    })
  }

  async function flushRecordingChunks() {
    await recordingUploadQueueRef.current
    while (uploadedChunkCountRef.current < recordingChunksRef.current.length) {
      await uploadRecordingChunk(uploadedChunkCountRef.current)
    }
  }

  async function startContinuousRecording() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      throw new Error('This browser does not support continuous audio/video recording. Choose a text-based interview mode.')
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: needsCamera ? { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 20, max: 24 } } : false,
    })
    streamRef.current = stream
    recordingMediaTypeRef.current = needsCamera ? 'video' : 'audio'
    const preferredTypes = needsCamera
      ? ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']
      : ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']
    const mimeType = preferredTypes.find((type) => MediaRecorder.isTypeSupported(type))
    const options: MediaRecorderOptions = {
      audioBitsPerSecond: 64_000,
      ...(needsCamera ? { videoBitsPerSecond: 500_000 } : {}),
      ...(mimeType ? { mimeType } : {}),
    }
    const recorder = new MediaRecorder(stream, options)
    recordingMimeTypeRef.current = recorder.mimeType || mimeType || (needsCamera ? 'video/webm' : 'audio/webm')
    recordingChunksRef.current = []
    uploadedChunkCountRef.current = 0
    recordingUploadQueueRef.current = Promise.resolve()
    recorderStartedAtRef.current = Date.now()
    recorder.ondataavailable = (event) => queueRecordingChunk(event.data)
    recorder.onstop = () => {
      stream.getTracks().forEach((track) => track.stop())
      streamRef.current = null
      setRecording(false)
      setCameraActive(false)
    }
    recorderRef.current = recorder
    recorder.start(10_000)
    setRecording(true)
    setCameraActive(needsCamera)
    setStatus('One continuous recording is active for this interview. It uploads in secure segments and does not restart between questions.')
  }

  async function finishContinuousRecording() {
    const recorder = recorderRef.current
    if (recorder && recorder.state !== 'inactive') {
      await new Promise<void>((resolve) => {
        recorder.addEventListener('stop', () => resolve(), { once: true })
        recorder.stop()
      })
    }
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    setRecording(false)
    if (!session || session.recording?.complete || !recordingChunksRef.current.length) return
    await flushRecordingChunks()
    const updated = await apiRequest<InterviewSessionRecord>(
      `/candidate/interviews/${session.id}/recording/complete/`,
      {
        method: 'POST',
        body: {
          duration_ms: Math.max(
            1,
            Date.now() - recorderStartedAtRef.current
              - session.paused_duration_seconds * 1000
              - (session.paused_at ? Date.now() - Date.parse(session.paused_at) : 0),
          ),
        },
      },
    )
    setSession(updated)
  }

  async function finishInterview(timeExpired = false) {
    if (!session || saving || finishInProgressRef.current) return
    finishInProgressRef.current = true
    await stopSpeechRecognition()
    const answers = [...session.answers]
    const currentAnswer = answerRef.current.trim()
    const answerRecord = { ...(answers[questionIndex] ?? {}), question, answer: currentAnswer }
    if (questionIndex < answers.length) answers[questionIndex] = answerRecord
    else answers.push(answerRecord)
    setSaving(true)
    setRecordError('')
    if (timeExpired) setStatus('Time limit reached. Saving your current answer and the continuous recording…')
    try {
      if (recordsSession && (recorderRef.current || recordingChunksRef.current.length)) {
        try {
          await finishContinuousRecording()
        } catch (reason) {
          const detail = reason instanceof ApiError ? reason.message : 'The continuous recording could not be fully uploaded.'
          setRecordError(`${detail} Your saved transcript will still be completed; the report will mark the recording as incomplete.`)
        }
      }
      const updated = await apiRequest<InterviewSessionRecord>(`/candidate/interviews/${session.id}/`, {
        method: 'PATCH',
        body: { answers, status: 'completed' },
      })
      setSession(updated)
      if (recordsSession && recordingChunksRef.current.length && !updated.recording?.complete) {
        setRecordError('The interview is complete, but the continuous recording is incomplete. Your saved answers remain available in this report.')
      }
      navigate(`/app/candidate/report?session=${session.id}`)
    } catch (reason) {
      setRecordError(reason instanceof ApiError ? reason.message : 'The interview could not be completed. Your saved answers are still available; retry when you are online.')
    } finally {
      setSaving(false)
      finishInProgressRef.current = false
    }
  }
  useEffect(() => {
    finishInterviewRef.current = (timeExpired = false) => { void finishInterview(timeExpired) }
  })

  async function startInterview() {
    if (!session || saving || session.has_started) return
    if (!isOnline) {
      setRecordError('Reconnect to the internet before starting your interview.')
      return
    }
    if ((recordsSession || mode === 'camera-only') && !consent) {
      setRecordError(recordsSession
        ? 'Confirm consent to the continuous recording before the interview starts.'
        : 'Confirm consent to the local camera preview before the interview starts.')
      return
    }
    setRecordError('')
    try {
      if (recordsSession) {
        if (session.recording?.chunk_count) throw new Error('This session already has an incomplete recording and cannot be restarted as one continuous file.')
        await startContinuousRecording()
      } else if (mode === 'camera-only') {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser does not support camera preview.')
        cameraRef.current = await navigator.mediaDevices.getUserMedia({ audio: false, video: true })
        setCameraActive(true)
      }
      const updated = await apiRequest<InterviewSessionRecord>(`/candidate/interviews/${session.id}/control/`, {
        method: 'POST',
        body: { action: 'start' },
      })
      interviewStartedRef.current = true
      setRecordingInterrupted(false)
      setSession(updated)
      setNow(Date.parse(updated.started_at))
      setStatus('Interview started. Listen to the question, then tell the interviewer when your answer is complete.')
      speakQuestion(question)
    } catch (reason) {
      if (recorderRef.current?.state === 'recording' || recorderRef.current?.state === 'paused') recorderRef.current.stop()
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
      setRecording(false)
      setCameraActive(false)
      cameraRef.current?.getTracks().forEach((track) => track.stop())
      cameraRef.current = null
      setRecordError(reason instanceof ApiError ? reason.message : reason instanceof Error ? reason.message : 'The interview could not start. Check your device permissions and try again.')
    }
  }

  function exitInterview() {
    if (session?.has_started && session.status === 'in_progress') {
      if (window.confirm('End this interview now? Your current transcript and any uploaded recording segments will be saved.')) {
        void finishInterview()
      }
      return
    }
    navigate('/app/candidate/interviews')
  }
  async function toggleCameraPreview() {
    setRecordError('')
    if (paused) {
      setRecordError('Resume the session before starting a device preview.')
      return
    }
    if (cameraActive) {
      cameraRef.current?.getTracks().forEach((track) => track.stop())
      cameraRef.current = null
      setCameraActive(false)
      setStatus('Local camera preview stopped. Nothing was saved or sent.')
      return
    }
    if (!consent) {
      setRecordError('Please confirm the local device preview notice before enabling your camera.')
      return
    }
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser does not support camera previews.')
      cameraRef.current = await navigator.mediaDevices.getUserMedia({ audio: false, video: true })
      setCameraActive(true)
      setStatus('Camera preview is local to this tab. Visual appearance is never scored.')
    } catch (reason) {
      setRecordError(reason instanceof Error ? `${reason.name}: Camera preview is unavailable. You can continue without camera.` : 'Camera preview is unavailable. You can continue without camera.')
    }
  }
  async function stopSpeechRecognition() {
    const recognition = speechRecognitionRef.current
    if (!recognition) return
    endingAnswerRef.current = true
    await new Promise<void>((resolve) => {
      const timeout = window.setTimeout(resolve, 1500)
      recognitionStopResolverRef.current = () => {
        window.clearTimeout(timeout)
        resolve()
      }
      try {
        recognition.stop()
      } catch (reason) {
        window.clearTimeout(timeout)
        recognitionStopResolverRef.current = null
        setTranscribing(false)
        if (reason instanceof Error && reason.name !== 'InvalidStateError') {
          setRecordError(`Speech transcription could not stop cleanly: ${reason.message}`)
        }
        resolve()
      }
    })
  }

  function startSpeechRecognition() {
    if (speechRecognitionRef.current || interviewerSpeaking || paused) return
    if (!speechConsentRef.current) {
      setRecordError('Consent to browser speech recognition before starting speech input.')
      return
    }
    if (!languageCode.toLowerCase().startsWith('en')) {
      setRecordError('Speech-to-text is currently available for English interviews only. You can type your answer instead.')
      return
    }
    const speechWindow = window as BrowserSpeechRecognitionWindow
    const SpeechRecognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition
    if (!SpeechRecognition) {
      setRecordError('Speech recognition is not supported in this browser. You can type your answer instead.')
      return
    }
    const recognition = new SpeechRecognition()
    endingAnswerRef.current = false
    recognition.lang = 'en-US'
    recognition.continuous = true
    recognition.interimResults = false
    recognition.onresult = (event) => {
      const transcript = Array.from({ length: event.results.length - event.resultIndex }, (_, index) => {
        const result = event.results[event.resultIndex + index]
        return result.isFinal ? result[0]?.transcript ?? '' : ''
      }).join(' ').trim()
      if (transcript) {
        const nextAnswer = `${answerRef.current}${answerRef.current.trim() ? ' ' : ''}${transcript}`.slice(0, 8000)
        answerRef.current = nextAnswer
        setAnswer(nextAnswer)
        setStatus('Listening. Use “I’m done with my answer” when you have finished speaking.')
      }
    }
    recognition.onerror = (event) => {
      speechRecognitionRef.current = null
      setTranscribing(false)
      endingAnswerRef.current = true
      setRecordError(event.error === 'not-allowed'
        ? 'Microphone access was denied. Allow microphone access or type your answer.'
        : `Speech recognition stopped (${event.error}). You can continue by typing.`)
    }
    recognition.onend = () => {
      if (speechRecognitionRef.current === recognition) speechRecognitionRef.current = null
      setTranscribing(false)
      recognitionStopResolverRef.current?.()
      recognitionStopResolverRef.current = null
      if (!endingAnswerRef.current && interviewStartedRef.current && !paused && speechConsentRef.current && needsMicrophone) {
        window.setTimeout(() => startSpeechRecognition(), 400)
      }
    }
    try {
      recognition.start()
      speechRecognitionRef.current = recognition
      setTranscribing(true)
      setRecordError('')
      setStatus('Listening. Speak naturally; the interview recording continues without interruption.')
    } catch (error) {
      endingAnswerRef.current = true
      setRecordError(error instanceof Error ? `Speech recognition could not start: ${error.message}` : 'Speech recognition could not start.')
    }
  }
  function toggleSpeechInput() {
    if (speechRecognitionRef.current) {
      void stopSpeechRecognition()
      setStatus('Speech input stopped. You can continue typing or finish your answer.')
      return
    }
    startSpeechRecognition()
  }

  async function togglePause() {
    if (!session?.has_started || saving) return
    if (paused && recordingInterrupted) {
      setRecordError('This recording was interrupted when the page closed and cannot resume as one continuous file. End the interview to save your answers and keep the uploaded segments.')
      return
    }
    try {
      const action = paused ? 'resume' : 'pause'
      const updated = await apiRequest<InterviewSessionRecord>(`/candidate/interviews/${session.id}/control/`, {
        method: 'POST',
        body: { action },
      })
      setNow(Date.now())
      if (paused) {
        streamRef.current?.getTracks().forEach((track) => { track.enabled = true })
        if (recorderRef.current?.state === 'paused') recorderRef.current.resume()
        setPaused(false)
        setStatus('Resumed. The same continuous recording is still active.')
      } else {
        if (transcribing) await stopSpeechRecognition()
        if (recorderRef.current?.state === 'recording') recorderRef.current.pause()
        streamRef.current?.getTracks().forEach((track) => { track.enabled = false })
        window.speechSynthesis?.cancel()
        setInterviewerSpeaking(false)
        setPaused(true)
        setStatus('Paused. Your timer is stopped and the continuous recorder will resume with the session.')
      }
      setSession(updated)
    } catch (reason) {
      setRecordError(reason instanceof ApiError ? reason.message : 'The interview could not be paused or resumed.')
    }
  }
  const question = session?.questions[questionIndex]?.text ?? ''
  const questionCategory = session?.questions[questionIndex]?.category ?? 'Practice'
  if (session?.status === 'completed') return <Navigate to={`/app/candidate/report?session=${session.id}`} replace />
  if (!session && !loadError) return <div className="auth-page"><p className="settings-local-note">Loading your saved interview…</p></div>
  if (loadError) return <div className="auth-page"><p className="inline-error" role="alert">{loadError}</p><Link className="button button-secondary" to="/app/candidate/interviews">Back to interviews</Link></div>
  if (!session) return null
  const elapsedSeconds = session.has_started
    ? Math.max(0, Math.floor((now - new Date(session.started_at).getTime()) / 1000)
      - session.paused_duration_seconds
      - (session.paused_at ? Math.floor((now - new Date(session.paused_at).getTime()) / 1000) : 0))
    : 0
  const remainingSeconds = Math.max(0, session.duration_minutes * 60 - elapsedSeconds)
  const progress = Math.round(((questionIndex + 1) / session.questions.length) * 100)
  const recordingAccess = session.interview_id
    ? 'The candidate and assigned recruiter can play this recording.'
    : 'This recording is private to your practice session.'
  const interviewerState = !session.has_started
    ? 'Ready when you are'
    : paused
      ? 'Interview paused'
      : interviewerSpeaking
        ? 'AI interviewer is speaking'
        : transcribing
          ? 'Listening to your answer'
          : 'Your turn to speak'
  return <div className="interview-room interview-room-live">
    <header className="live-room-header">
      <div className="live-room-brand"><Brand compact /><div><strong>{session.role_title}</strong><span>AI-led interview</span></div></div>
      <div className="live-room-timers">
        <div><span>ELAPSED</span><strong>{formatClock(elapsedSeconds)}</strong></div>
        <div><span>REMAINING</span><strong className={remainingSeconds < 60 ? 'timer-warning' : ''}>{formatClock(remainingSeconds)}</strong></div>
      </div>
      <div className="live-room-actions">
        {recording && <span className="live-recording-pill"><i /> Recording continuously</span>}
        {!isOnline && <span className="live-offline-pill"><WifiOff size={13} /> Offline</span>}
        <button className="button button-secondary button-small" onClick={() => setHelpOpen((value) => !value)}><CircleHelp size={15} /> Help</button>
        <button className="button button-quiet button-small" onClick={exitInterview}><X size={14} /> End</button>
      </div>
    </header>
    {helpOpen && <HelpAssistant onClose={() => setHelpOpen(false)} />}
    <main className="live-room-layout">
      <section className="live-stage panel" aria-label="AI interviewer">
        <div className="live-stage-heading">
          <span><span className="live-status-dot" /> INTERVIEWER</span>
          <span>Question {questionIndex + 1} of {session.questions.length}</span>
        </div>
        <div className="live-progress" role="progressbar" aria-label="Interview progress" aria-valuenow={questionIndex + 1} aria-valuemin={0} aria-valuemax={session.questions.length}><span style={{ width: `${progress}%` }} /></div>
        <div className={`interviewer-visual ${interviewerSpeaking ? 'is-speaking' : ''} ${transcribing ? 'is-listening' : ''}`}>
          <div className="interviewer-orb" aria-hidden="true"><div><Sparkles size={35} /></div></div>
          <p>InterviewIQ AI Interviewer</p>
          <span role="status" aria-live="polite">{interviewerState}</span>
          <div className="interviewer-wave" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /></div>
        </div>
        {needsCamera && <div className="candidate-camera-tile">
          {cameraActive && (recording || mode === 'camera-only')
            ? <video className="camera-video" autoPlay muted playsInline ref={(element) => {
              const stream = mode === 'camera-only' ? cameraRef.current : streamRef.current
              if (element && stream && element.srcObject !== stream) element.srcObject = stream
            }} />
            : <div className="camera-tile-placeholder"><Video size={22} /><span>Camera preview</span></div>}
          <span className="camera-tile-label">You</span>
          {mode === 'camera-only' && session.has_started && <button className="camera-toggle" onClick={() => void toggleCameraPreview()}>{cameraActive ? 'Turn camera off' : 'Turn camera on'}</button>}
        </div>}
        {mode === 'camera-only' && <p className="camera-only-note"><Eye size={15} /> Silent camera-only session. Your appearance is not analyzed, scored or recorded.</p>}
        {mode !== 'camera-only' && <div className="continuous-recording-note">
          <div className={`recording-indicator ${recording ? 'is-active' : ''}`}><span /></div>
          <div><strong>{recording ? 'One continuous recording is active' : session.recording?.complete ? 'Session recording saved' : recordingInterrupted ? 'Recording interrupted' : 'Recording starts with the interview'}</strong><span>{recording ? `${uploadedRecordingChunks} secure segment${uploadedRecordingChunks === 1 ? '' : 's'} uploaded so far. It will not stop between questions.` : recordingInterrupted ? 'The recording cannot resume after a browser restart. Saved answers remain available.' : recordingAccess}</span></div>
        </div>}
      </section>

      <section className="live-question-panel panel" aria-label="Current interview question">
        {!isOnline && <div className="connection-warning" role="alert"><WifiOff size={16} /><span><strong>Connection lost.</strong> Reconnect before saving answers or uploading recording segments.</span></div>}
        {paused && <p className="inline-success" role="status">Paused. Your answer, timer and recorder will resume together.</p>}
        <div className="live-question-meta"><span className="question-category"><Code2 size={14} /> {questionCategory}</span><span>{progress}% complete</span></div>
        <h1>{simplifiedQuestion || question}</h1>
        {simplifiedQuestion && <p className="simplifier-note">AI-assisted simplification · the original question remains saved.</p>}
        <p className="live-question-hint">Listen to the interviewer, take a moment to think, and speak naturally. When you are finished, select the button below and the AI will ask the next question.</p>
        <div className="live-question-actions">
          <button className="button button-secondary button-small" disabled={!session.has_started || paused || interviewerSpeaking} onClick={() => speakQuestion(simplifiedQuestion || question)}><Volume2 size={15} /> Repeat question</button>
          <button className="button button-secondary button-small" disabled={simplifying || saving} onClick={() => void simplifyCurrentQuestion()}><Sparkles size={15} /> {simplifying ? 'Simplifying…' : 'Simplify'}</button>
          <label className="playback-speed">Voice<select aria-label="AI voice playback speed" value={speechRate} onChange={(event) => setSpeechRate(event.target.value)}><option value="0.75">Slow</option><option value="0.9">Natural</option><option value="1">Normal</option></select></label>
        </div>
        <label className="live-answer-label">Your answer / live transcript
          <textarea
            readOnly={paused}
            value={answer}
            onChange={(event) => { answerRef.current = event.target.value; setAnswer(event.target.value) }}
            maxLength={8000}
            rows={5}
            placeholder={needsMicrophone ? 'Speak your answer after the interviewer finishes, or type here…' : 'Type your answer here…'}
          />
        </label>
        {needsMicrophone && <div className="live-speech-settings">
          <label className="consent-checkbox"><input type="checkbox" checked={speechConsent} disabled={paused || transcribing} onChange={(event) => {
            const enabled = event.target.checked
            speechConsentRef.current = enabled
            setSpeechConsent(enabled)
            if (enabled && session.has_started && !interviewerSpeaking) window.setTimeout(() => startSpeechRecognition(), 0)
            if (!enabled && transcribing) void stopSpeechRecognition()
          }} /><span>Use browser speech recognition to create an editable transcript. The browser may process speech; only the transcript is saved as an answer.</span></label>
          {session.has_started && <button className={`button ${transcribing ? 'button-danger' : 'button-secondary'} button-small`} disabled={paused || interviewerSpeaking || saving} onClick={toggleSpeechInput}><Mic size={14} /> {transcribing ? 'Stop transcription' : 'Resume transcription'}</button>}
        </div>}
        {mode === 'text' && <section className="code-workspace"><div className="code-workspace-heading"><div><span className="card-overline">OPTIONAL TECHNICAL WORKSPACE</span><h2>Try a sample coding exercise</h2></div><select aria-label="Programming language" value={codeLanguage} onChange={(event) => setCodeLanguage(event.target.value)}><option>JavaScript</option><option>Python</option><option>Java</option><option>TypeScript</option></select></div><p className="code-prompt">Sample prompt: write a function that returns the first non-repeating character in a string.</p><label className="code-label">Code editor<textarea spellCheck={false} aria-label="Code editor" value={code} onChange={(event) => setCode(event.target.value)} rows={5} /></label><div className="code-actions"><span>Code execution is not enabled.</span></div></section>}
        {status && <p className="live-status-message" role="status">{status}</p>}
        {recordError && <p className="inline-error" role="alert">{recordError}</p>}
        {!session.has_started && <div className="live-start-panel">
          {recordsSession && <label className="consent-checkbox"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} /><span>I consent to one continuous {needsCamera ? 'audio/video' : 'audio'} recording for this interview. It uploads in segments, is available to {session.interview_id ? 'me and the assigned recruiter' : 'me'}, and is not used to analyze appearance, voice quality or accent.</span></label>}
          {mode === 'camera-only' && <label className="consent-checkbox"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} /><span>I consent to a local camera preview. The image is not saved or evaluated.</span></label>}
          <button className="button button-primary button-full" disabled={saving || !isOnline} onClick={() => void startInterview()}><Sparkles size={16} /> Start interview — AI asks the first question</button>
          {!recordsSession && mode !== 'camera-only' && <p>Questions are read aloud when the interview starts. You can answer by typing or use speech recognition.</p>}
        </div>}
        {session.has_started && <div className="live-control-bar">
          <button className="button button-secondary" disabled={saving} aria-pressed={paused} onClick={() => void togglePause()}>{paused ? <><Play size={15} /> Resume</> : <><Pause size={15} /> Pause</>}</button>
          <button className="button button-primary live-done-button" disabled={paused || saving || !isOnline || interviewerSpeaking} onClick={() => void saveAnswerAndContinue()}>{saving ? 'Saving answer…' : questionIndex === session.questions.length - 1 ? 'Finish interview' : 'I’m done with my answer'} <ArrowRight size={16} /></button>
          {!answer.trim() && mode !== 'camera-only' && questionIndex < session.questions.length - 1 && <button className="button button-quiet button-small" disabled={paused || saving || !isOnline || interviewerSpeaking} onClick={() => void saveAnswerAndContinue(true)}>Skip question</button>}
        </div>}
      </section>
    </main>
    <footer className="live-room-footer">
      <span><ShieldCheck size={14} /> Answers are saved to your session. AI feedback is optional and cannot decide hiring outcomes.</span>
      <div><span>Question {questionIndex + 1} of {session.questions.length}</span><span className="live-footer-divider" /><span>{formatClock(remainingSeconds)} remaining</span></div>
    </footer>
    {!session.has_started && <div className="live-setup-footer">
      <button className="button button-secondary button-small" onClick={() => void changeMode('text')}><ArrowLeft size={14} /> Use text mode</button>
      <label className="device-mode-select">Interview mode<select aria-label="Interview mode" value={mode} disabled={saving} onChange={(event) => { if (interviewModes.some((item) => item.id === event.target.value)) void changeMode(event.target.value as InterviewModeId) }}>{interviewModes.map((item) => <option value={item.id} key={item.id}>{item.title}</option>)}</select></label>
    </div>}
  </div>
}

function ReportPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const sessionId = searchParams.get('session') ?? ''
  const resource = useApiResource<InterviewSessionRecord>(`/candidate/interviews/${sessionId}/`)
  const [consent, setConsent] = useState(false)
  const [feedback, setFeedback] = useState<{ strengths: string[]; growth_areas: string[]; evidence: string[] }>()
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  async function requestFeedback() {
    if (!resource.data) return
    const answerText = resource.data.answers.map((item) => `${item.question}\n${item.answer}`).join('\n\n').slice(0, 8000)
    const questionText = resource.data.questions.map((item) => item.text).join('\n').slice(0, 2000)
    if (!consent) {
      setNotice('Give explicit consent before sending your interview text to the configured AI provider.')
      return
    }
    if (!answerText.trim()) {
      setNotice('There are no saved text answers to review.')
      return
    }
    setBusy(true)
    setNotice('')
    try {
      const result = await apiRequest<{ strengths: string[]; growth_areas: string[]; evidence: string[]; draft_only: boolean }>('/ai/feedback/', {
        method: 'POST',
        body: { question: questionText, answer: answerText, consent: true },
      })
      setFeedback(result)
    } catch (error) {
      setNotice(error instanceof ApiError ? error.message : 'AI practice feedback is unavailable.')
    } finally {
      setBusy(false)
    }
  }
  const reportSessionId = resource.data?.id ?? ''
  const isAssignedInterview = Boolean(resource.data?.interview)
  const decision = resource.data?.recruiter_decision ?? null
  const decisionLabel = decision === 'selected'
    ? 'Selected'
    : decision === 'rejected'
      ? 'Rejected'
      : decision === 'on_hold'
        ? 'On hold'
        : 'Decision pending'
  return <div className="printable-report candidate-report">
    <PageHeading
      eyebrow={`CANDIDATE WORKSPACE · ${isAssignedInterview ? 'INTERVIEW REPORT' : 'PRACTICE REPORT'}`}
      title={isAssignedInterview ? 'Interview report' : 'Your practice report'}
      description={isAssignedInterview
        ? 'Review your saved answers and the recruiter’s submitted interview outcome.'
        : 'Review your saved answers and optional, consent-based practice feedback.'}
      action={<div className="report-actions no-print"><button className="button button-secondary" disabled={!resource.data} onClick={() => window.print()}><FileText size={15} /> Save as PDF</button><button className="button button-quiet" onClick={() => navigate('/app/candidate/interviews')}><ArrowLeft size={15} /> Back to interviews</button></div>}
    />
    <DataState loading={resource.loading} error={resource.error} />
    {resource.data && <>
      <section className="panel report-overview report-section">
        <div className="report-overview-heading"><div><span className="report-overline">ROLE</span><h2>{resource.data.role_title}</h2></div><span className={`report-session-status status-${resource.data.status}`}>{resource.data.status.replace('_', ' ')}</span></div>
        <div className="report-overview-metrics">
          <div><span>Questions answered</span><strong>{resource.data.answers.filter((answer) => answer.answer.trim() || answer.media).length} <small>of {resource.data.questions.length}</small></strong></div>
          <div><span>Session format</span><strong>{resource.data.interview_mode.replaceAll('-', ' ')}</strong></div>
          <div><span>Started</span><strong>{formatDate(resource.data.started_at)}</strong></div>
          <div><span>Completed</span><strong>{resource.data.completed_at ? formatDate(resource.data.completed_at) : 'Not completed'}</strong></div>
        </div>
      </section>
      {isAssignedInterview && <section className={`report-outcome report-outcome-${decision ?? 'pending'}`} aria-label="Recruiter decision">
        <span className="report-outcome-icon" aria-hidden="true">{decision === 'selected' ? '✓' : decision === 'rejected' ? '!' : '·'}</span>
        <div><span className="report-overline">RECRUITER DECISION</span><h2>{decisionLabel}</h2><p>{decision ? 'This outcome was recorded by the recruiter after reviewing your interview.' : 'A recruiter has not submitted a final outcome yet.'}</p></div>
        <span className="report-outcome-source"><ShieldCheck size={14} /> Human review</span>
      </section>}
      {resource.data.recording && <section className="panel report-section"><PanelTitle title="Continuous interview recording" subtitle="One recording across the session; question transitions do not restart capture." />{resource.data.recording.complete ? <AnswerMediaPlayer src={`/api/v1/candidate/interviews/${reportSessionId}/recording/`} mediaType={resource.data.recording.media_type} label="Full interview recording" /> : <p className="inline-error">The interview recording did not finish uploading. Saved text answers remain available.</p>}</section>}
      <section className="panel report-section report-answers-section">
        <PanelTitle title="Your answers" subtitle="Review the questions and the answers saved during your interview." />
        <div className="report-answer-list">{resource.data.answers.map((item, index) => <article className="report-answer-card" key={`${item.question_id ?? item.question}-${index}`}>
          <span className="report-answer-index">QUESTION {String(index + 1).padStart(2, '0')}</span><h3>{item.question}</h3><p>{item.answer || 'No text answer was saved for this prompt.'}</p>
          {item.media && <AnswerMediaPlayer src={`/api/v1/candidate/interviews/${reportSessionId}/answers/${index}/media/`} mediaType={item.media.media_type} label="Saved recording" />}
        </article>)}</div>
      </section>
      <section className="panel report-section report-feedback-section">
        <PanelTitle title="Optional AI practice feedback" subtitle="Get suggestions for structuring your answers. This feedback is not a hiring decision." />
        <label className="consent-checkbox no-print"><input type="checkbox" checked={consent} onChange={(event) => { setConsent(event.target.checked); setFeedback(undefined); setNotice('') }} /><span>I consent to send the saved interview questions and answers to the configured AI provider, which may use a backup model if needed, for practice feedback.</span></label>
        <div className="report-feedback-actions no-print"><button className="button button-primary" disabled={busy || !consent} onClick={() => void requestFeedback()}>{busy ? 'Requesting feedback…' : 'Request feedback'}</button><span>Only sent after you give consent.</span></div>
        {notice && <p className="inline-error no-print" role="alert">{notice}</p>}
        {feedback && <div className="report-feedback-results">
          <section className="report-feedback-group"><PanelTitle title="Strengths" subtitle="What your answers demonstrated" /><ul>{feedback.strengths.map((item) => <li className="report-feedback-item report-strength-item" key={item}>{item}</li>)}</ul></section>
          <section className="report-feedback-group"><PanelTitle title="Growth areas" subtitle="Ideas to practice next" /><ul>{feedback.growth_areas.map((item) => <li className="report-feedback-item report-growth-item" key={item}>{item}</li>)}</ul></section>
          <section className="report-evidence-group"><PanelTitle title="Evidence referenced" subtitle="Examples from your saved responses" /><ul>{feedback.evidence.map((item) => <li key={item}>{item}</li>)}</ul></section>
        </div>}
        <div className="human-review-note"><ShieldCheck size={15} /> AI feedback can be wrong. Review it critically; only a recruiter records the hiring outcome.</div>
      </section>
    </>}
  </div>
}

function CreateInterview() {
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedInterviewId = searchParams.get('interview') ?? ''
  const requestedTemplateId = searchParams.get('template') ?? ''
  const interviewResource = useApiResource<InterviewRecord[]>('/recruiter/interviews/')
  const templateResource = useApiResource<InterviewTemplateRecord[]>('/recruiter/templates/')
  const candidates = useApiResource<ApiUser[]>('/recruiter/candidates/')
  const [title, setTitle] = useState('')
  const [roleTitle, setRoleTitle] = useState('')
  const [experienceLevel, setExperienceLevel] = useState('Mid-level')
  const [interviewRound, setInterviewRound] = useState('First round')
  const [interviewType, setInterviewType] = useState('structured')
  const [difficulty, setDifficulty] = useState('intermediate')
  const [duration, setDuration] = useState('30')
  const [questionCount, setQuestionCount] = useState('5')
  const [language, setLanguage] = useState('English')
  const [jobDescription, setJobDescription] = useState('')
  const [requiredSkills, setRequiredSkills] = useState('')
  const [candidateExplanation, setCandidateExplanation] = useState('Choose an interview mode that suits your device and access needs. Camera is not required for text or audio-only modes.')
  const [questions, setQuestions] = useState<InterviewDraftQuestion[]>([{
    text: 'Tell me about a project that demonstrates your problem-solving approach.',
    category: 'Problem solving',
    difficulty: 'intermediate',
  }])
  const [candidateId, setCandidateId] = useState('')
  const [candidateEmail, setCandidateEmail] = useState('')
  const [matchedCandidate, setMatchedCandidate] = useState<ApiUser>()
  const [searchingCandidate, setSearchingCandidate] = useState(false)
  const [question, setQuestion] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [savedInterviewId, setSavedInterviewId] = useState('')
  const [allowedModes, setAllowedModes] = useState<InterviewModeId[]>(interviewModes.map((item) => item.id))
  const [loadedInterviewId, setLoadedInterviewId] = useState('')
  const [loadedTemplateId, setLoadedTemplateId] = useState('')
  useEffect(() => {
    if (!requestedTemplateId || !templateResource.data || loadedTemplateId === requestedTemplateId) return
    const template = templateResource.data.find((item) => item.id === requestedTemplateId)
    if (!template) return
    setTitle(template.title)
    setRoleTitle(template.role_title)
    setInterviewType(template.interview_type)
    setQuestions(template.questions.map((item) => ({
      text: item.text,
      category: item.category ?? 'Problem solving',
      difficulty: item.difficulty ?? 'intermediate',
    })))
    setLoadedTemplateId(template.id)
  }, [loadedTemplateId, requestedTemplateId, templateResource.data])
  useEffect(() => {
    if (!requestedInterviewId || !interviewResource.data || loadedInterviewId === requestedInterviewId) return
    const interview = interviewResource.data.find((item) => item.id === requestedInterviewId)
    if (!interview) return
    setTitle(interview.title)
    setRoleTitle(interview.role_title)
    setExperienceLevel(interview.experience_level)
    setInterviewRound(interview.interview_round)
    setInterviewType(interview.interview_type)
    setDifficulty(interview.difficulty)
    setDuration(String(interview.duration_minutes))
    setQuestionCount(String(interview.question_count))
    setLanguage(interview.language)
    setJobDescription(interview.job_description)
    setRequiredSkills(interview.required_skills.join(', '))
    setCandidateExplanation(interview.candidate_explanation)
    setQuestions(interview.questions.map((item) => ({
      text: item.text,
      category: item.category ?? 'Problem solving',
      difficulty: item.difficulty ?? interview.difficulty,
    })))
    setCandidateId(interview.candidate?.id ?? '')
    setAllowedModes(interview.allowed_modes as InterviewModeId[])
    setSavedInterviewId(interview.id)
    setLoadedInterviewId(interview.id)
  }, [interviewResource.data, loadedInterviewId, requestedInterviewId])
  function toggleMode(mode: InterviewModeId, enabled: boolean) {
    if (!enabled && allowedModes.length === 1) {
      setError('At least one interview mode must remain available.')
      return
    }
    setAllowedModes((current) => enabled ? [...current, mode] : current.filter((item) => item !== mode))
    setNotice('')
    setError('')
  }
  function addQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!question.trim()) return
    const category = interviewType === 'behavioral' ? 'Behavioral' : interviewType === 'technical' ? 'Technical' : 'Problem solving'
    setQuestions((items) => [...items, { text: question.trim(), category, difficulty }])
    setQuestion('')
    setNotice('Question added to this draft.')
    setError('')
  }
  async function searchCandidate() {
    if (!candidateEmail.trim()) {
      setError('Enter the candidate email address they use for their InterviewIQ account.')
      return
    }
    setSearchingCandidate(true)
    setError('')
    try {
      const matches = await apiRequest<ApiUser[]>(`/recruiter/candidates/?email=${encodeURIComponent(candidateEmail.trim().toLowerCase())}`)
      if (!matches.length) {
        setMatchedCandidate(undefined)
        setError('Candidate not found. They may need to register or enable recruiter discovery under Settings → Privacy & AI.')
        return
      }
      setMatchedCandidate(matches[0])
      setCandidateId(matches[0].id)
      setNotice('Candidate selected. Assignment is saved with the interview.')
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'Candidate search is unavailable.')
    } finally {
      setSearchingCandidate(false)
    }
  }
  async function saveDraft(nextStatus: InterviewRecord['status'] = 'draft') {
    if (!title.trim() || !roleTitle.trim()) {
      setError('Enter an interview title and job title before saving.')
      return
    }
    if (nextStatus === 'published' && !candidateId) {
      setError('Select a candidate before publishing this interview.')
      return
    }
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const currentId = savedInterviewId || requestedInterviewId
      const saved = await apiRequest<InterviewRecord>(currentId ? `/recruiter/interviews/${currentId}/` : '/recruiter/interviews/', {
        method: currentId ? 'PATCH' : 'POST',
        body: {
          title: title.trim(),
          role_title: roleTitle.trim(),
          experience_level: experienceLevel,
          interview_round: interviewRound,
          interview_type: interviewType,
          difficulty,
          duration_minutes: Number.parseInt(duration, 10),
          question_count: Number.parseInt(questionCount, 10),
          language,
          job_description: jobDescription,
          required_skills: requiredSkills.split(',').map((skill) => skill.trim()).filter(Boolean),
          allowed_modes: allowedModes,
          candidate_explanation: candidateExplanation,
          questions,
          candidate_id: candidateId || null,
          status: nextStatus,
        },
      })
      setSavedInterviewId(saved.id)
      setSearchParams({ interview: saved.id }, { replace: true })
      setNotice(nextStatus === 'published' ? 'Interview published and available to assigned candidates.' : 'Interview saved to your recruiter workspace.')
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'The interview draft could not be saved.')
    } finally {
      setBusy(false)
    }
  }
  async function generateQuestions() {
    if (!roleTitle.trim()) {
      setError('Enter a job title before requesting AI question suggestions.')
      return
    }
    setGenerating(true)
    setError('')
    setNotice('')
    try {
      const result = await apiRequest<{ questions: InterviewDraftQuestion[]; draft_only: boolean }>('/ai/questions/generate/', {
        method: 'POST',
        body: {
          role_title: roleTitle.trim(),
          job_description: jobDescription,
          categories: interviewType === 'behavioral' ? ['Behavioral'] : interviewType === 'technical' ? ['Technical', 'Problem solving'] : ['Technical', 'Behavioral'],
          question_count: Math.min(Number.parseInt(questionCount, 10), 10),
          experience_level: experienceLevel,
          interview_round: interviewRound,
          interview_type: interviewType,
          difficulty,
          language,
          required_skills: requiredSkills.split(',').map((skill) => skill.trim()).filter(Boolean),
        },
      })
      setQuestions(result.questions)
      setNotice('AI suggestions are an unapproved draft. Review each question before saving or publishing.')
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'AI question generation is unavailable.')
    } finally {
      setGenerating(false)
    }
  }
  return <>
    <PageHeading eyebrow="RECRUITER WORKSPACE · INTERVIEW DESIGN" title={savedInterviewId ? 'Edit interview' : 'Create an interview'} description="Build a structured interview plan and assign it to a candidate you manage." action={<button className="button button-secondary" onClick={() => void saveDraft()} disabled={busy}><FileText size={15} /> {busy ? 'Saving…' : savedInterviewId ? 'Update draft' : 'Save draft'}</button>} />
    <DataState loading={interviewResource.loading || templateResource.loading || candidates.loading} error={interviewResource.error || templateResource.error || candidates.error} />
    <div className="create-interview-layout">
      <section className="panel create-form">
        <PanelTitle title="Role details" subtitle="Define the role and interview scope" />
        <div className="config-grid">
          <label>Start from a saved template<select value={requestedTemplateId} onChange={(event) => {
            const id = event.target.value
            setLoadedTemplateId('')
            setSearchParams(id ? { template: id } : {})
          }}><option value="">Blank interview</option>{templateResource.data?.map((template) => <option key={template.id} value={template.id}>{template.title}</option>)}</select></label>
          <label>Interview title<input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} placeholder="e.g. Frontend Engineer · First round" /></label>
          <label>Job title<input value={roleTitle} onChange={(event) => setRoleTitle(event.target.value)} maxLength={120} placeholder="e.g. Senior Frontend Engineer" /></label>
          <label>Experience level<select value={experienceLevel} onChange={(event) => setExperienceLevel(event.target.value)}><option>Entry level</option><option>Mid-level</option><option>Senior</option><option>Lead</option></select></label>
          <label>Interview round<select value={interviewRound} onChange={(event) => setInterviewRound(event.target.value)}><option>First round</option><option>Technical round</option><option>Final round</option></select></label>
          <label>Interview type<select value={interviewType} onChange={(event) => setInterviewType(event.target.value)}><option value="structured">Structured</option><option value="behavioral">Behavioral</option><option value="technical">Technical</option></select></label>
          <label>Difficulty<select value={difficulty} onChange={(event) => setDifficulty(event.target.value)}><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option></select></label>
          <label>Duration<select value={duration} onChange={(event) => setDuration(event.target.value)}><option value="15">15 minutes</option><option value="30">30 minutes</option><option value="45">45 minutes</option><option value="60">60 minutes</option></select></label>
          <label>Question count<select value={questionCount} onChange={(event) => setQuestionCount(event.target.value)}><option value="3">3</option><option value="5">5</option><option value="8">8</option><option value="10">10</option></select></label>
          <label>Interview language<select value={language} onChange={(event) => setLanguage(event.target.value)}>{supportedLanguages.map((item) => <option key={item.code}>{item.label}</option>)}</select></label>
          <label>Assign candidate<select value={candidateId} onChange={(event) => setCandidateId(event.target.value)}><option value="">Unassigned</option>{[...(candidates.data ?? []), ...(matchedCandidate ? [matchedCandidate] : [])].filter((candidate, index, list) => list.findIndex((item) => item.id === candidate.id) === index).map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.full_name} · {candidate.email}</option>)}</select><small>Only assigned candidates and candidates opted in under Settings → Privacy & AI are available.</small></label>
          <div className="field-full table-toolbar"><label>Find an opted-in candidate<input type="email" value={candidateEmail} onChange={(event) => setCandidateEmail(event.target.value)} placeholder="candidate@example.com" /></label><button className="button button-secondary button-small" disabled={searchingCandidate} onClick={() => void searchCandidate()}>{searchingCandidate ? 'Searching…' : 'Find candidate'}</button></div>
          <label className="field-full">Job description<textarea rows={4} value={jobDescription} onChange={(event) => setJobDescription(event.target.value)} maxLength={8000} placeholder="Describe the role, responsibilities and what success looks like…" /></label>
          <label className="field-full">Required skills<input value={requiredSkills} onChange={(event) => setRequiredSkills(event.target.value)} placeholder="Add skills separated by commas" /></label>
        </div>
        <div className="section-divider" />
        <fieldset className="mode-availability">
          <legend>Candidate interview modes</legend>
          <p>Keep camera optional where possible. Mode availability will be saved with this draft.</p>
          <div className="availability-list">{interviewModes.map((item) => <label key={item.id}><input type="checkbox" checked={allowedModes.includes(item.id)} onChange={(event) => toggleMode(item.id, event.target.checked)} /><span><strong>{item.title}</strong><small>{item.devices}</small></span></label>)}</div>
          <label className="candidate-explanation">Candidate-facing explanation<textarea rows={3} value={candidateExplanation} onChange={(event) => setCandidateExplanation(event.target.value)} /></label>
        </fieldset>
        <div className="section-divider" />
        <PanelTitle title="Question plan" subtitle="Review and edit questions before sharing" action={<span className="question-total">{questions.length} question{questions.length === 1 ? '' : 's'}</span>} />
        <div className="question-list">{questions.map((item, index) => <div className="question-editor" key={`${item.text}-${index}`}><span className="question-number">{index + 1}</span><div><strong>{item.text}</strong><small>{item.category} · {item.difficulty}</small></div><button className="icon-button" aria-label={`Remove question ${index + 1}`} onClick={() => setQuestions((items) => items.filter((_, itemIndex) => itemIndex !== index))}><X size={16} /></button></div>)}</div>
        <form className="add-question-form" onSubmit={addQuestion}><input value={question} onChange={(event) => setQuestion(event.target.value)} maxLength={2000} placeholder="Write a question to add…" /><button className="button button-secondary button-small" type="submit"><Plus size={14} /> Add question</button></form>
        <div className="generator-notice"><Sparkles size={16} /><span><strong>Optional AI suggestions</strong> Generated questions are drafts only. Review for role relevance and fairness before use.</span><button className="button button-secondary button-small" disabled={generating} onClick={() => void generateQuestions()}>{generating ? 'Generating…' : 'Generate questions'}</button></div>
        {notice && <p className="inline-success" role="status">{notice}</p>}
        {error && <p className="inline-error" role="alert">{error}</p>}
        <div className="wizard-actions"><button className="button button-secondary" onClick={() => void saveDraft()} disabled={busy}>{busy ? 'Saving…' : savedInterviewId ? 'Update draft' : 'Save as draft'}</button><button className="button button-primary" onClick={() => void saveDraft('published')} disabled={busy}>{busy ? 'Saving…' : 'Publish interview'} <ArrowRight size={15} /></button></div>
      </section>
      <aside className="panel create-aside"><div className="aside-icon"><ListChecks size={18} /></div><h3>Make it structured</h3><p>A consistent set of role-relevant questions helps interviewers compare evidence fairly.</p><div className="aside-divider" /><span className="card-overline">A GOOD QUESTION INCLUDES</span><ul className="plain-list"><li><CheckCircle2 size={15} /> Clear competency focus</li><li><CheckCircle2 size={15} /> Relevant role context</li><li><CheckCircle2 size={15} /> Observable evidence to discuss</li></ul><div className="human-review-note"><ShieldCheck size={15} /> Review every question before you use it.</div></aside>
    </div>
  </>
}

function CandidatesPage() {
  const [query, setQuery] = useState('')
  const candidates = useApiResource<ApiUser[]>('/recruiter/candidates/')
  const interviews = useApiResource<InterviewRecord[]>('/recruiter/interviews/')
  const interviewRecords = interviews.data ?? []
  const filtered = candidates.data?.filter((candidate) => `${candidate.full_name} ${candidate.email}`.toLowerCase().includes(query.toLowerCase())) ?? []
  return <>
    <PageHeading eyebrow="RECRUITER WORKSPACE" title="Candidates" description="Candidates assigned to interviews owned by your account. New registrations appear here after you assign them to an interview." action={<Link className="button button-primary" to="/app/recruiter/create"><Plus size={16} /> Create interview</Link>} />
    <DataState loading={candidates.loading || interviews.loading} error={candidates.error || interviews.error} />
    {candidates.data && interviews.data && <div className="panel candidates-panel">
      <div className="table-toolbar"><div className="table-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search assigned candidates…" /></div><button className="button button-secondary button-small" onClick={() => setQuery('')}>Clear search</button></div>
      {filtered.length ? <div className="table-wrap"><table><thead><tr><th>Candidate</th><th>Email</th><th>Assigned roles</th><th>Interviews</th></tr></thead><tbody>{filtered.map((candidate) => {
        const assigned = interviewRecords.filter((interview) => interview.candidate?.id === candidate.id)
        const initials = candidate.full_name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase()
        return <tr key={candidate.id}><td><div className="table-person"><span className="person-avatar purple-avatar">{initials}</span><strong>{candidate.full_name}</strong></div></td><td>{candidate.email}</td><td>{assigned.map((interview) => interview.role_title).join(', ') || '—'}</td><td>{assigned.length}</td></tr>
      })}</tbody></table></div> : <div className="empty-state"><Users size={22} /><strong>{query ? 'No matching candidates' : 'No candidates assigned yet'}</strong><span>{query ? 'Try another name or email.' : 'Only candidates assigned to your interviews appear here. To assign a new registration, have the candidate opt in under Settings → Privacy & AI, then search their registered email while creating an interview.'}</span></div>}
    </div>}
  </>
}

function StoryBank() {
  const { user } = useAuth()
  const [stories, setStories] = useState<{ id?: string; title: string; category: string; situation: string; task: string; action: string; result: string }[]>([])
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('Project')
  const [star, setStar] = useState({ situation: '', task: '', action: '', result: '' })
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (user?.role !== 'candidate') return
    let active = true
    apiRequest<typeof stories>('/candidate/stories/')
      .then((savedStories) => { if (active) setStories(savedStories) })
      .catch((error: unknown) => { if (active) setNotice(error instanceof ApiError ? error.message : 'Saved stories could not be loaded.') })
    return () => { active = false }
  }, [user])
  async function addStory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!title.trim()) return
    const story = { title: title.trim(), category, ...star }
    if (user?.role === 'candidate') {
      setBusy(true)
      setNotice('')
      try {
        const saved = await apiRequest<(typeof stories)[number]>('/candidate/stories/', { method: 'POST', body: story })
        setStories((items) => [saved, ...items])
        setNotice('Story saved to your candidate account.')
      } catch (error) {
        setNotice(error instanceof ApiError ? error.message : 'The story could not be saved.')
      } finally {
        setBusy(false)
      }
    } else {
      setStories((items) => [...items, story])
      setNotice('Story added to this local session.')
    }
    setTitle('')
    setStar({ situation: '', task: '', action: '', result: '' })
  }
  return <>
    <PageHeading eyebrow="CANDIDATE WORKSPACE · YOUR STORIES" title="Experience story bank" description="Save real examples from your experience and shape them into clear interview stories." action={<a className="button button-secondary" href="#add-story"><Plus size={15} /> Add a story</a>} />
    <div className="story-intro panel"><div className="story-intro-icon"><Star size={20} /></div><div><h2>Your experience is the source.</h2><p>InterviewIQ can help structure your real examples with STAR: Situation, Task, Action and Result. Never add anything you can’t honestly support.</p></div><span className="story-star-badge">STAR method</span></div>
    <div className="story-bank-grid">
      <section className="panel story-form-panel" id="add-story">
        <PanelTitle title="Capture a new story" subtitle="Start with a title; add details at your own pace." />
        <form className="form-stack" onSubmit={addStory}>
          <label>Story title<input value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={160} placeholder="e.g. Improving a checkout flow" /></label>
          <label>Experience type<select value={category} onChange={(event) => setCategory(event.target.value)}><option>Project</option><option>Internship</option><option>Work experience</option><option>Achievement</option><option>Teamwork</option><option>Leadership</option><option>Problem solving</option></select></label>
          <label>Situation<textarea rows={2} value={star.situation} onChange={(event) => setStar((value) => ({ ...value, situation: event.target.value }))} placeholder="What was happening? Use your own experience." /></label>
          <label>Task<textarea rows={2} value={star.task} onChange={(event) => setStar((value) => ({ ...value, task: event.target.value }))} placeholder="What were you responsible for?" /></label>
          <label>Action<textarea rows={2} value={star.action} onChange={(event) => setStar((value) => ({ ...value, action: event.target.value }))} placeholder="What did you do?" /></label>
          <label>Result<textarea rows={2} value={star.result} onChange={(event) => setStar((value) => ({ ...value, result: event.target.value }))} placeholder="What changed? Use real outcomes." /></label>
          <button className="button button-primary button-full" type="submit" disabled={busy}><Plus size={15} /> {busy ? 'Saving…' : user?.role === 'candidate' ? 'Save story to account' : 'Save story locally'}</button>
        </form>
        {notice && <p className={notice.includes('could not') ? 'inline-error' : 'inline-success'} role="status">{notice}</p>}
      </section>
      <section className="story-list-column">
        <div className="story-list-heading"><div><h2>Your saved stories</h2><p>{stories.length} item{stories.length === 1 ? '' : 's'} · {user?.role === 'candidate' ? 'account storage' : 'local session only'}</p></div><button className="select-button">All types <ChevronDown size={14} /></button></div>
        {stories.length === 0 && <div className="panel empty-state"><Star size={22} /><strong>Your story bank is empty</strong><span>Add a real example to build your first STAR story.</span></div>}
        {stories.map((story, index) => <article className="panel saved-story" key={story.id ?? `${story.title}-${index}`}><div className="saved-story-top"><span className="story-type">{story.category}</span><button className="icon-button" aria-label="Story options"><MoreHorizontal size={17} /></button></div><h3>{story.title}</h3><div className="saved-star-details">{[['Situation', story.situation], ['Task', story.task], ['Action', story.action], ['Result', story.result]].map(([label, text]) => <p key={label}><strong>{label}</strong><span>{text || 'Not added yet.'}</span></p>)}</div><div className="star-steps"><span><i>S</i> Situation</span><span><i>T</i> Task</span><span><i>A</i> Action</span><span><i>R</i> Result</span></div></article>)}
        <div className="story-ai-note"><Sparkles size={16} /><span><strong>AI story coaching isn’t connected yet.</strong> This workspace won’t invent stories or achievements.</span></div>
      </section>
    </div>
  </>
}

function Scorecards() {
  const sessions = useApiResource<InterviewSessionRecord[]>('/recruiter/sessions/')
  const scorecards = useApiResource<ScorecardRecord[]>('/recruiter/scorecards/')
  const [searchParams, setSearchParams] = useSearchParams()
  const completedSessions = sessions.data?.filter((session) => session.status === 'completed' && session.interview_id) ?? []
  const interviewIds = Array.from(new Set(completedSessions.map((session) => session.interview_id as string)))
  const selectedInterviewId = searchParams.get('interview') ?? ''
  const selectedSession = completedSessions.find((session) => session.interview_id === selectedInterviewId)
  const existing = scorecards.data?.find((scorecard) => scorecard.interview_key === selectedInterviewId)
  return <>
    <PageHeading eyebrow="RECRUITER WORKSPACE · HUMAN REVIEW" title="Evaluation & scorecards" description="Review completed candidate sessions and record evidence-based human assessments." />
    <DataState loading={sessions.loading || scorecards.loading} error={sessions.error || scorecards.error} />
    {sessions.data && scorecards.data && <>
      <div className="panel scorecard-panel">
        <label className="form-stack">Completed interview<select value={selectedInterviewId} onChange={(event) => setSearchParams(event.target.value ? { interview: event.target.value } : {})}>
          <option value="">Choose a completed interview</option>
          {interviewIds.map((id) => {
            const session = completedSessions.find((item) => item.interview_id === id)
            return <option key={id} value={id}>{session?.candidate?.full_name ?? 'Candidate'} · {session?.interview_title ?? session?.role_title}</option>
          })}
        </select></label>
        {!completedSessions.length && <div className="empty-state"><Target size={22} /><strong>No completed interviews to review</strong><span>Scorecards become available after an assigned candidate completes a session.</span></div>}
        {selectedSession && <ScorecardEditor key={`${selectedInterviewId}-${existing?.id ?? 'new'}`} session={selectedSession} scorecard={existing} />}
      </div>
      <div className="human-review-note"><ShieldCheck size={15} /> Submitted scorecards are immutable. They support discussion; they do not automatically rank or advance candidates.</div>
    </>}
  </>
}

function ScorecardEditor({ session, scorecard }: { session: InterviewSessionRecord; scorecard?: ScorecardRecord }) {
  const [ratings, setRatings] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(scorecard?.ratings ?? {}).map(([key, value]) => [key, String(value)])))
  const [observations, setObservations] = useState(scorecard?.observations ?? '')
  const [decision, setDecision] = useState<ScorecardRecord['recruiter_decision']>(scorecard?.recruiter_decision ?? 'undecided')
  const [scorecardId, setScorecardId] = useState(scorecard?.id)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [submitted, setSubmitted] = useState(scorecard?.status === 'submitted')
  const [scorecardStatus, setScorecardStatus] = useState<ScorecardRecord['status']>(scorecard?.status ?? 'draft')
  const criteria = ['Technical knowledge', 'Problem solving', 'Communication', 'Project understanding', 'Practical knowledge', 'Role-specific skills']
  async function save(status: ScorecardRecord['status']) {
    if (status === 'submitted' && (!Object.values(ratings).some(Boolean) || !observations.trim() || decision === 'undecided')) {
      setNotice('Choose a recruiter outcome, add at least one rating, and include evidence-based observations before submitting.')
      return
    }
    setBusy(true)
    setNotice('')
    const body = {
      ratings: Object.fromEntries(Object.entries(ratings).filter(([, value]) => value).map(([key, value]) => [key, Number(value)])),
      observations: observations.trim(),
      recruiter_decision: decision,
      status,
      ...(!scorecardId ? { interview_id: session.interview_id } : {}),
    }
    try {
      const saved = scorecardId
        ? await apiRequest<ScorecardRecord>(`/recruiter/scorecards/${scorecardId}/`, { method: 'PATCH', body })
        : await apiRequest<ScorecardRecord>('/recruiter/scorecards/', { method: 'POST', body })
      setScorecardId(saved.id)
      setScorecardStatus(saved.status)
      setDecision(saved.recruiter_decision)
      setNotice(status === 'submitted' ? 'Scorecard submitted for human review.' : 'Scorecard draft saved to your account.')
      if (status === 'submitted') setSubmitted(true)
    } catch (error) {
      setNotice(error instanceof ApiError ? error.message : 'The scorecard could not be saved.')
    } finally {
      setBusy(false)
    }
  }
  const initials = session.candidate?.full_name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase() ?? 'C'
  const decisionLabel = decision === 'selected'
    ? 'Selected'
    : decision === 'rejected'
      ? 'Rejected'
      : decision === 'on_hold'
        ? 'On hold'
        : 'Decision pending'
  return <div className="printable-report recruiter-report">
    <PanelTitle title="Structured scorecard" subtitle="Use observable interview evidence, not assumptions." action={<div className="scorecard-actions no-print"><span className="draft-pill">{scorecardStatus}</span><button className="button button-secondary button-small" onClick={() => window.print()}><FileText size={14} /> Save as PDF</button></div>} />
    <div className="scorecard-person"><span className="person-avatar purple-avatar">{initials}</span><span><strong>{session.candidate?.full_name ?? 'Candidate'}</strong><small>{session.interview_title} · {session.role_title} · Completed {formatDate(session.completed_at ?? session.started_at)}</small></span></div>
    <details className="panel" open><summary>Review candidate answers ({session.answers.length})</summary><p className="media-review-note">Review recordings only for job-relevant spoken content. Do not assess appearance, voice characteristics, accent, or other sensitive traits.</p>{session.recording?.complete && <AnswerMediaPlayer src={`/api/v1/candidate/interviews/${session.id}/recording/`} mediaType={session.recording.media_type} label="Continuous interview recording" />}{session.recording && !session.recording.complete && <p className="media-review-note">The candidate’s continuous recording is incomplete or was not fully uploaded. Review the saved written answers only.</p>}{session.answers.map((item, index) => <div className="feedback-card" key={`${item.question_id ?? item.question}-${index}`}><div><strong>{item.question}</strong><p>{item.answer || 'No text answer provided.'}</p>{item.media && <AnswerMediaPlayer src={`/api/v1/candidate/interviews/${session.id}/answers/${index}/media/`} mediaType={item.media.media_type} label="Candidate recording" />}</div></div>)}</details>
    {submitted ? <>
      <div className={`scorecard-outcome-panel scorecard-outcome-${decision}`}><div><span className="report-overline">RECRUITER DECISION</span><strong>{decisionLabel}</strong></div><span><ShieldCheck size={15} /> Submitted by recruiter</span></div>
      <div className="scorecard-submitted-details"><section><h3>Evidence and observations</h3><p>{observations || 'No observations provided.'}</p></section><section><h3>Competency ratings</h3>{Object.entries(ratings).filter(([, rating]) => rating).map(([criterion, rating]) => <p key={criterion}><strong>{criterion}</strong><span>{rating}/5</span></p>)}</section></div>
    </> : <>
      <label className="outcome-field">Recruiter outcome<select value={decision} onChange={(event) => setDecision(event.target.value as ScorecardRecord['recruiter_decision'])}><option value="undecided">Choose an outcome</option><option value="selected">Selected</option><option value="rejected">Rejected</option><option value="on_hold">On hold</option></select><small>This is your human decision. AI does not choose or recommend an outcome.</small></label>
      <div className="score-criteria">{criteria.map((criterion) => <div className="criterion-row" key={criterion}><div><strong>{criterion}</strong><small>Use observable interview evidence</small></div><select aria-label={`Rating for ${criterion}`} value={ratings[criterion] ?? ''} onChange={(event) => setRatings((value) => ({ ...value, [criterion]: event.target.value }))}><option value="">Not rated</option><option value="1">1 · Needs development</option><option value="2">2 · Developing</option><option value="3">3 · Meets expectations</option><option value="4">4 · Strong</option><option value="5">5 · Exceptional</option></select></div>)}</div>
      <label className="observation-field">Evidence and observations<textarea rows={5} maxLength={5000} value={observations} onChange={(event) => setObservations(event.target.value)} placeholder="Add specific examples from the interview that support your ratings…" /><small>Evidence notes are required before you submit an outcome.</small></label>
      <div className="wizard-actions"><button className="button button-secondary" disabled={busy} onClick={() => void save('draft')}>{busy ? 'Saving…' : 'Save draft'}</button><button className="button button-primary" disabled={busy} onClick={() => void save('submitted')}>Submit evaluation <ArrowRight size={15} /></button></div>
    </>}
    {notice && <p className={notice.includes('could not') || notice.startsWith('Choose a recruiter outcome') ? 'inline-error' : 'inline-success'} role="status">{notice}</p>}
  </div>
}

function SessionsPage({ role, base }: { role: Role; base: string }) {
  const isCandidate = role === 'candidate'
  const sessions = useApiResource<InterviewSessionRecord[]>(isCandidate ? '/candidate/interviews/' : '/recruiter/sessions/')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const filtered = sessions.data?.filter((session) => {
    const name = isCandidate ? session.role_title : `${session.candidate?.full_name ?? ''} ${session.role_title} ${session.interview_title ?? ''}`
    return name.toLowerCase().includes(query.toLowerCase()) && (status === 'all' || session.status === status)
  }) ?? []
  return <>
    <PageHeading eyebrow={isCandidate ? 'CANDIDATE WORKSPACE' : 'RECRUITER WORKSPACE'} title={isCandidate ? 'My interviews' : 'Interview sessions'} description={isCandidate ? 'Review your saved practice sessions and resume unfinished work.' : 'Review candidate sessions assigned to interviews you own.'} action={isCandidate ? <Link className="button button-primary" to={`${base}/setup`}><Plus size={15} /> New practice</Link> : <Link className="button button-primary" to={`${base}/create`}><Plus size={15} /> Create interview</Link>} />
    {isCandidate && <CandidateAssignedInterviews />}
    <DataState loading={sessions.loading} error={sessions.error} />
    {sessions.data && <div className="panel session-page-panel">
      <div className="table-toolbar"><div className="table-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search sessions…" /></div><label className="filter-select"><Filter size={15} /><select value={status} onChange={(event) => setStatus(event.target.value)}><option value="all">All statuses</option><option value="in_progress">In progress</option><option value="completed">Completed</option><option value="abandoned">Abandoned</option></select></label></div>
      {filtered.map((session, index) => <div className="session-page-row" key={session.id}>
        <span className={`session-icon ${['purple', 'teal', 'blue'][index % 3]}`}><Video size={17} /></span>
        <div className="session-name"><strong>{isCandidate ? session.role_title : `${session.candidate?.full_name ?? 'Candidate'} · ${session.role_title}`}</strong><small>{session.interview_title ? `${session.interview_title} · ` : ''}{session.interview_mode} · {session.answers.length} answers · {session.status.replace('_', ' ')}</small></div>
        <span className="session-date">{formatDate(session.started_at)}</span>
        {isCandidate ? <Link className="button button-secondary button-small" to={session.status === 'completed' ? `/app/candidate/report?session=${session.id}` : `/app/candidate/interview-room?session=${session.id}`}>{session.status === 'completed' ? 'View report' : 'Continue'} <ArrowRight size={13} /></Link> : session.status === 'completed' && session.interview_id ? <Link className="button button-secondary button-small" to={`/app/recruiter/scorecards?interview=${session.interview_id}`}>Review scorecard</Link> : <span className="status-pill">{session.status.replace('_', ' ')}</span>}
      </div>)}
      {!filtered.length && <div className="empty-state"><Video size={22} /><strong>{query ? 'No matching sessions' : 'No sessions yet'}</strong><span>{query ? 'Try changing your search or status filter.' : isCandidate ? 'Start a practice session to create your saved history.' : 'Sessions will appear after assigned candidates start an interview.'}</span></div>}
    </div>}
  </>
}

function CandidateAssignedInterviews() {
  const assignments = useApiResource<InterviewRecord[]>('/candidate/assignments/')
  return <section className="panel session-page-panel">
    <PanelTitle title="Assigned interviews" subtitle="Published interviews assigned to your account." />
    <DataState loading={assignments.loading} error={assignments.error} />
    {assignments.data?.map((interview) => {
      const mode = interview.allowed_modes.includes('text') ? 'text' : interview.allowed_modes[0] ?? 'text'
      const language = interview.language.toLowerCase().startsWith('hi') ? 'hi-IN' : interview.language.toLowerCase().startsWith('gu') ? 'gu-IN' : 'en-US'
      const query = new URLSearchParams({
        interview: interview.id,
        mode,
        language,
        duration: `${interview.duration_minutes} minutes`,
      })
      return <div className="session-page-row" key={interview.id}>
        <div className="session-name"><strong>{interview.title}</strong><small>{interview.role_title} · {interview.question_count} questions · {interview.duration_minutes} minutes</small></div>
        <span className="session-date">{formatDate(interview.created_at)}</span>
        <Link className="button button-primary button-small" to={`/app/candidate/device-check?${query.toString()}`}>Start interview <ArrowRight size={13} /></Link>
      </div>
    })}
    {assignments.data?.length === 0 && <div className="empty-state"><BriefcaseBusiness size={22} /><strong>No assigned interviews</strong><span>Published interviews assigned to your account will appear here.</span></div>}
  </section>
}

function PracticePage({ base }: { base: string }) {
  return <><PageHeading eyebrow="CANDIDATE WORKSPACE · PRACTICE" title="Question practice" description="Create a saved practice session, answer role-relevant prompts, and revisit your work later." action={<Link className="button button-primary" to={`${base}/setup`}><Sparkles size={15} /> Set up a practice session</Link>} /><div className="practice-focus-grid">{[['Behavioral', 'Describe a time you adapted to an unexpected change.', 'Communication'], ['Problem solving', 'How do you break down an unfamiliar problem?', 'Reasoning'], ['Technical', 'Explain a technical trade-off from a real project.', 'Role knowledge']].map(([category, prompt, focus]) => <article className="panel practice-card" key={category}><span className="practice-category">{category}</span><h2>{prompt}</h2><span className="practice-duration"><ListChecks size={13} /> {focus} · Practice prompt</span><Link className="text-link" to={`${base}/setup`}>Set up this practice <ArrowRight size={14} /></Link></article>)}</div><div className="practice-note"><ShieldCheck size={16} /><span>Answers are saved to your account during the session. Optional AI feedback is requested separately and requires your consent.</span></div></>
}

function AnalyticsPage({ role }: { role: Role }) {
  return role === 'candidate' ? <CandidateAnalytics /> : <RecruiterAnalytics />
}

function CandidateAnalytics() {
  const overview = useApiResource<CandidateOverviewData>('/candidate/overview/')
  const sessions = useApiResource<InterviewSessionRecord[]>('/candidate/interviews/')
  return <>
    <PageHeading eyebrow="CANDIDATE WORKSPACE" title="My performance" description="Review your saved practice activity. No automatic hiring or personality score is produced." />
    <DataState loading={overview.loading || sessions.loading} error={overview.error || sessions.error} />
    {overview.data && sessions.data && <>
      <div className="overview-metrics">
        <MetricCard title="Total sessions" value={String(overview.data.interviews)} meta="Account history" icon={Video} color="purple" />
        <MetricCard title="Completed" value={String(overview.data.completed)} meta="Sessions completed" icon={CheckCircle2} color="teal" />
        <MetricCard title="In progress" value={String(overview.data.in_progress)} meta="Work you can resume" icon={Clock3} color="blue" />
        <MetricCard title="Answers saved" value={String(sessions.data.reduce((count, item) => count + item.answers.length, 0))} meta="Your answer records" icon={ListChecks} color="orange" />
      </div>
      <section className="panel analytics-panels"><PanelTitle title="Your saved practice sessions" subtitle="Activity totals only; no automated candidate ranking or readiness score." />{sessions.data.length ? sessions.data.map((session) => <div className="session-page-row" key={session.id}><div className="session-name"><strong>{session.role_title}</strong><small>{session.answers.length} answers · {session.status.replace('_', ' ')}</small></div><span className="session-date">{formatDate(session.started_at)}</span><Link className="text-link text-link-small" to={session.status === 'completed' ? `/app/candidate/report?session=${session.id}` : `/app/candidate/interview-room?session=${session.id}`}>{session.status === 'completed' ? 'View report' : 'Continue'} <ArrowRight size={14} /></Link></div>) : <div className="empty-state"><BarChart3 size={22} /><strong>No activity to report yet</strong><span>Complete a practice session to see your account history here.</span></div>}</section>
    </>}
  </>
}

function RecruiterAnalytics() {
  const overview = useApiResource<RecruiterOverviewData>('/recruiter/overview/')
  const sessions = useApiResource<InterviewSessionRecord[]>('/recruiter/sessions/')
  const scorecards = useApiResource<ScorecardRecord[]>('/recruiter/scorecards/')
  const submittedCount = scorecards.data?.filter((item) => item.status === 'submitted').length ?? 0
  const pendingCount = sessions.data?.filter((item) => item.status === 'completed' && !scorecards.data?.some((scorecard) => scorecard.interview_key === item.interview_id && scorecard.status === 'submitted')).length ?? 0
  return <>
    <PageHeading eyebrow="RECRUITER WORKSPACE" title="Team analytics" description="Operational counts based on interviews and sessions owned by your account." />
    <DataState loading={overview.loading || sessions.loading || scorecards.loading} error={overview.error || sessions.error || scorecards.error} />
    {overview.data && sessions.data && scorecards.data && <>
      <div className="overview-metrics">
        <MetricCard title="Interview plans" value={String(overview.data.total_interviews)} meta={`${overview.data.drafts} drafts`} icon={BriefcaseBusiness} color="purple" />
        <MetricCard title="Assigned candidates" value={String(overview.data.candidates)} meta="Distinct assigned accounts" icon={Users} color="teal" />
        <MetricCard title="Completed sessions" value={String(sessions.data.filter((item) => item.status === 'completed').length)} meta="Candidate sessions" icon={CheckCircle2} color="blue" />
        <MetricCard title="Submitted scorecards" value={String(submittedCount)} meta={`${pendingCount} completed sessions awaiting review`} icon={FileText} color="orange" />
      </div>
      <section className="panel analytics-panels"><PanelTitle title="Review queue" subtitle="Human review status only; no automatic candidate ranking." />{sessions.data.filter((item) => item.status === 'completed').map((session) => {
        const scorecard = scorecards.data?.find((item) => item.interview_key === session.interview_id)
        return <div className="session-page-row" key={session.id}><div className="session-name"><strong>{session.candidate?.full_name ?? 'Candidate'} · {session.role_title}</strong><small>{session.interview_title} · {scorecard?.status ?? 'No scorecard'}</small></div><span className="session-date">{formatDate(session.completed_at ?? session.started_at)}</span>{session.interview_id && <Link className="text-link text-link-small" to={`/app/recruiter/scorecards?interview=${session.interview_id}`}>Review <ArrowRight size={14} /></Link>}</div>
      })}{!sessions.data.some((item) => item.status === 'completed') && <div className="empty-state"><BarChart3 size={22} /><strong>No completed sessions yet</strong><span>Review metrics will appear when assigned interviews are completed.</span></div>}</section>
    </>}
  </>
}

function QuestionLibrary() {
  const resource = useApiResource<QuestionRecord[]>('/recruiter/questions/')
  const [items, setItems] = useState<QuestionRecord[]>([])
  const [query, setQuery] = useState('')
  const [question, setQuestion] = useState('')
  const [category, setCategory] = useState('Problem solving')
  const [roleTitle, setRoleTitle] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (resource.data) setItems(resource.data) }, [resource.data])
  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!question.trim()) return
    setBusy(true)
    setNotice('')
    try {
      const saved = await apiRequest<QuestionRecord>('/recruiter/questions/', {
        method: 'POST',
        body: { text: question.trim(), category, role_title: roleTitle.trim(), difficulty: 'intermediate' },
      })
      setItems((current) => [saved, ...current])
      setQuestion('')
      setNotice('Question saved to your recruiter account.')
    } catch (error) {
      setNotice(error instanceof ApiError ? error.message : 'The question could not be saved.')
    } finally {
      setBusy(false)
    }
  }
  async function removeQuestion(id: string) {
    setNotice('')
    try {
      await apiRequest(`/recruiter/questions/${id}/`, { method: 'DELETE' })
      setItems((current) => current.filter((item) => item.id !== id))
      setNotice('Question removed from your library.')
    } catch (error) {
      setNotice(error instanceof ApiError ? error.message : 'The question could not be removed.')
    }
  }
  const filtered = items.filter((item) => `${item.text} ${item.role_title} ${item.category}`.toLowerCase().includes(query.toLowerCase()))
  return <>
    <PageHeading eyebrow="RECRUITER WORKSPACE" title="Question library" description="Manage reusable questions stored on your recruiter account." />
    <DataState loading={resource.loading} error={resource.error} />
    <div className="library-layout"><section className="panel">
      <div className="table-toolbar"><div className="table-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search questions…" /></div></div>
      {filtered.map((item, index) => <div className="library-question" key={item.id}><span className="question-number">{index + 1}</span><div><strong>{item.text}</strong><small>{item.category} · {item.difficulty}{item.role_title ? ` · ${item.role_title}` : ''}</small></div><button className="icon-button" aria-label={`Remove ${item.text}`} onClick={() => void removeQuestion(item.id)}><X size={16} /></button></div>)}
      {!filtered.length && !resource.loading && <div className="empty-state"><ListChecks size={22} /><strong>{query ? 'No matching questions' : 'No questions saved'}</strong><span>Add a role-relevant question to your account library.</span></div>}
      <form id="question-add" className="add-question-form" onSubmit={(event) => void add(event)}>
        <input value={question} onChange={(event) => setQuestion(event.target.value)} maxLength={2000} required placeholder="Write a question to add…" />
        <input value={roleTitle} onChange={(event) => setRoleTitle(event.target.value)} maxLength={120} placeholder="Role (optional)" aria-label="Role title for question" />
        <select value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Question category"><option>Problem solving</option><option>Technical</option><option>Behavioral</option><option>Communication</option><option>Role-specific skills</option></select>
        <button className="button button-secondary button-small" type="submit" disabled={busy}><Plus size={14} /> {busy ? 'Saving…' : 'Add'}</button>
      </form>
      {notice && <p className={notice.includes('could not') ? 'inline-error' : 'inline-success'} role="status">{notice}</p>}
    </section><aside className="panel library-aside"><span className="aside-icon"><ShieldCheck size={18} /></span><h3>Review before use</h3><p>Keep questions relevant to the role and consistent across candidates. Questions are saved under your recruiter account and remain subject to human review.</p></aside></div>
  </>
}

type AccessibilityPreferences = {
  simpleMode: boolean
  largeText: boolean
  highContrast: boolean
  reducedMotion: boolean
  voiceHelp: boolean
}

const defaultAccessibilityPreferences: AccessibilityPreferences = {
  simpleMode: false,
  largeText: false,
  highContrast: false,
  reducedMotion: false,
  voiceHelp: false,
}

function readAccessibilityPreferences(): AccessibilityPreferences {
  try {
    const saved = window.localStorage.getItem('interviewiq-accessibility')
    return saved ? { ...defaultAccessibilityPreferences, ...JSON.parse(saved) as Partial<AccessibilityPreferences> } : defaultAccessibilityPreferences
  } catch {
    return defaultAccessibilityPreferences
  }
}

function applyAccessibilityPreferences(preferences: AccessibilityPreferences) {
  const root = document.documentElement
  root.classList.toggle('accessible-simple-mode', preferences.simpleMode)
  root.classList.toggle('accessible-large-text', preferences.largeText || preferences.simpleMode)
  root.classList.toggle('accessible-high-contrast', preferences.highContrast)
  root.classList.toggle('accessible-reduced-motion', preferences.reducedMotion)
}

function SettingsPage() {
  const { user, setUser } = useAuth()
  const [tab, setTab] = useState('Profile')
  const [notice, setNotice] = useState('')
  const [displayName, setDisplayName] = useState(user?.full_name ?? '')
  const [preferences, setPreferences] = useState(readAccessibilityPreferences)
  useEffect(() => setDisplayName(user?.full_name ?? ''), [user])
  useEffect(() => {
    applyAccessibilityPreferences(preferences)
  }, [preferences])
  async function saveProfile() {
    if (!user) {
      setNotice('Sign in to save profile changes to an account.')
      return
    }
    setNotice('')
    try {
      const updated = await apiRequest<ApiUser>('/auth/me/', { method: 'PATCH', body: { full_name: displayName.trim() } })
      setUser(updated)
      setNotice('Profile updated on your account.')
    } catch (error) {
      setNotice(error instanceof ApiError ? error.message : 'Profile changes could not be saved.')
    }
  }
  function updatePreference(name: keyof AccessibilityPreferences, value: boolean) {
    const updated = { ...preferences, [name]: value }
    setPreferences(updated)
    try {
      window.localStorage.setItem('interviewiq-accessibility', JSON.stringify(updated))
      setNotice('Preference saved on this device.')
    } catch (reason) {
      setNotice(reason instanceof Error ? `Preference applied for this visit but could not be saved: ${reason.message}` : 'Preference applied for this visit but could not be saved.')
    }
  }
  function readGuidance() {
    const guidance = 'Your accessibility settings apply across candidate and interviewer workspaces on this device. Choose a setting to turn it on or off. Changes are saved only in this browser.'
    if (!('speechSynthesis' in window)) {
      setNotice('Spoken guidance is not available in this browser.')
      return
    }
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(guidance))
    setNotice('Reading accessibility settings aloud.')
  }
  const accessibilityOptions: { key: keyof AccessibilityPreferences; title: string; detail: string }[] = [
    { key: 'simpleMode', title: 'Simple mode', detail: 'Use simpler labels, larger controls and clearer step-by-step guidance.' },
    { key: 'largeText', title: 'Large text', detail: 'Increase workspace text size for easier reading.' },
    { key: 'highContrast', title: 'High contrast', detail: 'Strengthen text and interface contrast.' },
    { key: 'reducedMotion', title: 'Reduced motion', detail: 'Reduce interface transitions and respect reduced-motion preferences.' },
    { key: 'voiceHelp', title: 'Voice guidance', detail: 'Enable the option to read short help instructions aloud.' },
  ]
  return <>
    <PageHeading eyebrow="WORKSPACE" title="Settings & privacy" description="Manage your account, accessibility preferences and privacy choices." />
    <div className="settings-layout">
      <nav className="settings-tabs" aria-label="Settings sections">{['Profile', 'Accessibility', 'Privacy & AI'].map((item) => <button key={item} className={tab === item ? 'settings-tab-active' : ''} onClick={() => { setTab(item); setNotice('') }}>{item}</button>)}</nav>
      <section className="panel settings-panel">
        <PanelTitle title={tab} subtitle={tab === 'Privacy & AI' ? 'Transparency and control should be built into interviews.' : tab === 'Accessibility' ? 'These preferences are saved in this browser only.' : user ? 'Your account details are stored on the InterviewIQ server.' : 'Sign in to view and update your account profile.'} />
        {tab === 'Profile' && <div className="config-grid">
          <label>Display name<input value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={150} placeholder="Your name" /></label>
          <label>Email<input type="email" value={user?.email ?? ''} readOnly placeholder="Sign in to view your email" /></label>
          <label>Workspace role<input value={user?.role === 'recruiter' ? 'Recruiter' : user?.role === 'candidate' ? 'Candidate' : 'Demo preview'} readOnly /></label>
        </div>}
        {tab === 'Accessibility' && <>
          <div className="accessibility-intro"><p>Choose the settings that make interviews easier for you. You can change them at any time.</p><button className="button button-secondary" disabled={!preferences.voiceHelp} onClick={readGuidance}><Volume2 size={16} /> Read instructions aloud</button></div>
          <div className="preference-list">{accessibilityOptions.map((option) => <label key={option.key}><span><strong>{option.title}</strong><small>{option.detail}</small></span><input type="checkbox" role="switch" checked={preferences[option.key]} onChange={(event) => updatePreference(option.key, event.target.checked)} aria-label={option.title} /></label>)}</div>
          <p className="settings-local-note"><ShieldCheck size={15} /> Screen reader labels, keyboard navigation and status announcements are always available. Settings apply in this browser only.</p>
        </>}
        {tab === 'Privacy & AI' && <div className="privacy-list">
          <PrivacyItem title="Recording consent" text="Recording should remain off until informed, explicit consent is given." />
          <PrivacyItem title="AI usage" text="AI-assisted text features require explicit consent where appropriate. Provider usage and availability are disclosed; responses are drafts for human review." />
          <PrivacyItem title="Hiring decisions" text="Do not infer emotion, personality, accent or suitability from appearance. AI must not make hiring decisions." />
          {user?.role === 'candidate' && <CandidateDiscoverySetting />}
          <PrivacyItem title="Your data" text="Account access is server-enforced. Data retention, export and deletion controls are not yet available." />
        </div>}
        {tab === 'Profile' && <div className="wizard-actions"><button className="button button-primary" onClick={() => void saveProfile()}>Save profile</button></div>}
        {notice && <p className={notice.toLowerCase().includes('could not') || notice.startsWith('Sign in') ? 'inline-error' : 'inline-success'} role="status">{notice}</p>}
      </section>
    </div>
  </>
}

function PrivacyItem({ title, text }: { title: string; text: string }) {
  return <div className="privacy-item"><span><ShieldCheck size={17} /></span><div><strong>{title}</strong><p>{text}</p></div></div>
}

function CandidateDiscoverySetting() {
  const resource = useApiResource<{ discoverable_to_recruiters: boolean }>('/candidate/privacy/')
  const [override, setOverride] = useState<boolean>()
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  async function update(value: boolean) {
    setOverride(value)
    setBusy(true)
    setNotice('')
    try {
      await apiRequest('/candidate/privacy/', { method: 'PATCH', body: { discoverable_to_recruiters: value } })
      setNotice(value ? 'Recruiter discovery enabled.' : 'Recruiter discovery disabled.')
    } catch (error) {
      setOverride(undefined)
      setNotice(error instanceof ApiError ? error.message : 'Privacy preference could not be saved.')
    } finally {
      setBusy(false)
    }
  }
  const value = override ?? resource.data?.discoverable_to_recruiters ?? false
  return <div className="privacy-item"><span><Users size={17} /></span><div><strong>Allow recruiter assignment searches</strong><p>When enabled, verified recruiters can find your name and email by an exact email search to assign you to an interview. It is off by default.</p><DataState loading={resource.loading} error={resource.error} /><label className="consent-checkbox"><input type="checkbox" checked={value} disabled={busy || resource.loading} onChange={(event) => void update(event.target.checked)} /><span>Allow recruiters to find me for interview assignment</span></label>{notice && <small role="status">{notice}</small>}</div></div>
}

export default App
