const API_ROOT = '/api/v1'

export interface ApiUser {
  id: string
  email: string
  full_name: string
  role: 'candidate' | 'recruiter'
}

export interface CandidateSetupPayload {
  role_title: string
  experience: string
  resume_name: string
  job_description: string
  categories: string[]
  interview_mode: string
  language: string
  duration_minutes: number
  question_count: number
  warmup: boolean
}

export interface InterviewRecord {
  id: string
  title: string
  role_title: string
  experience_level: string
  interview_round: string
  interview_type: string
  difficulty: string
  duration_minutes: number
  question_count: number
  language: string
  job_description: string
  required_skills: string[]
  allowed_modes: string[]
  candidate_explanation: string
  questions: { text: string; category: string; difficulty?: string }[]
  status: 'draft' | 'published' | 'scheduled' | 'in_progress' | 'completed' | 'cancelled'
  candidate?: ApiUser | null
  created_at: string
  updated_at: string
}

export interface InterviewSessionRecord {
  id: string
  interview: string | null
  role_title: string
  interview_mode: string
  language: string
  setup: Record<string, unknown>
  questions: { text: string; category?: string; difficulty?: string }[]
  answers: { question_id?: string; question: string; answer: string; media?: InterviewAnswerMediaRecord | null }[]
  recording: {
    media_type: 'audio' | 'video'
    content_type: string
    size_bytes: number
    chunk_count: number
    duration_ms: number | null
    complete: boolean
    uploaded_at: string | null
  } | null
  status: 'in_progress' | 'completed' | 'abandoned'
  started_at: string
  completed_at: string | null
  recruiter_decision: 'selected' | 'rejected' | 'on_hold' | null
  duration_minutes: number
  has_started: boolean
  paused_at: string | null
  paused_duration_seconds: number
  candidate?: ApiUser
  interview_id?: string
  interview_title?: string
}

export interface InterviewAnswerMediaRecord {
  media_type: 'audio' | 'video'
  content_type: string
  size_bytes: number
  duration_ms: number | null
  uploaded_at: string
}

export interface CandidateOverviewData {
  interviews: number
  completed: number
  in_progress: number
}

export interface RecruiterOverviewData {
  total_interviews: number
  drafts: number
  published: number
  candidates: number
}

export interface QuestionRecord {
  id: string
  role_title: string
  text: string
  category: string
  difficulty: string
  created_at: string
}

export interface InterviewTemplateRecord {
  id: string
  title: string
  description: string
  role_title: string
  interview_type: string
  questions: { text: string; category?: string; difficulty?: string }[]
  created_at: string
  updated_at: string
}

export interface ResumeAnalysisRecord {
  draft_only: boolean
  summary: string
  skills: string[]
  experience_highlights: string[]
  job_match: {
    matched_requirements: string[]
    missing_or_unclear_requirements: string[]
  }
}

export interface ScorecardRecord {
  id: string
  interview_key: string
  interview_title: string
  candidate?: ApiUser | null
  ratings: Record<string, number>
  observations: string
  recruiter_decision: 'undecided' | 'selected' | 'rejected' | 'on_hold'
  status: 'draft' | 'submitted'
  created_at: string
  updated_at: string
  submitted_at: string | null
}

export class ApiError extends Error {
  readonly status: number
  readonly code?: string

  constructor(
    message: string,
    status: number,
    code?: string,
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

function csrfCookie(): string | null {
  const match = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]*)/)
  return match ? decodeURIComponent(match[1]) : null
}

async function ensureCsrfToken(): Promise<string> {
  const cookie = csrfCookie()
  if (cookie) return cookie

  const response = await fetch(`${API_ROOT}/auth/csrf/`, { credentials: 'include' })
  if (!response.ok) {
    throw new ApiError('Could not establish a secure connection. Please try again.', response.status)
  }
  const payload = await response.json() as { csrfToken?: string }
  const token = csrfCookie() ?? payload.csrfToken
  if (!token) throw new ApiError('Could not establish a secure connection. Please try again.', response.status)
  return token
}

function errorMessage(payload: unknown): { message: string; code?: string } {
  if (payload && typeof payload === 'object' && 'error' in payload) {
    const error = (payload as { error?: unknown }).error
    if (error && typeof error === 'object') {
      const item = error as { code?: unknown; detail?: unknown }
      const detail = item.detail
      if (typeof detail === 'string') return { message: detail, code: typeof item.code === 'string' ? item.code : undefined }
      if (detail && typeof detail === 'object') {
        const values = Object.values(detail).flatMap((value) => Array.isArray(value) ? value : [value])
        const message = values.find((value): value is string => typeof value === 'string')
        if (message) return { message, code: typeof item.code === 'string' ? item.code : undefined }
      }
      if (typeof item.code === 'string') return { message: 'The request could not be completed.', code: item.code }
    }
  }
  if (payload && typeof payload === 'object' && 'detail' in payload) {
    const detail = (payload as { detail?: unknown }).detail
    if (typeof detail === 'string') return { message: detail }
  }
  return { message: 'The request could not be completed. Please try again.' }
}

export async function apiRequest<T>(
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  const method = options.method ?? 'GET'
  const headers = new Headers({ Accept: 'application/json' })
  let body: BodyInit | undefined
  if (options.body !== undefined) {
    if (typeof FormData !== 'undefined' && options.body instanceof FormData) {
      body = options.body
    } else {
      headers.set('Content-Type', 'application/json')
      body = JSON.stringify(options.body)
    }
  }
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase())) {
    headers.set('X-CSRFToken', await ensureCsrfToken())
  }

  const response = await fetch(`${API_ROOT}${path}`, {
    method,
    headers,
    body,
    credentials: 'include',
  })
  if (response.status === 204) return undefined as T

  const payload: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const error = errorMessage(payload)
    throw new ApiError(error.message, response.status, error.code)
  }
  return payload as T
}
