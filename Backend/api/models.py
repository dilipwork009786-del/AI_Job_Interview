import uuid

from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.db import models
from django.utils import timezone


class UserManager(BaseUserManager):
    use_in_migrations = True

    def create_user(self, email, password=None, **extra_fields):
        if not email:
            raise ValueError("An email address is required.")
        user = self.model(email=self.normalize_email(email).lower(), **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("is_active", True)
        if extra_fields.get("is_staff") is not True:
            raise ValueError("Superusers must have is_staff=True.")
        if extra_fields.get("is_superuser") is not True:
            raise ValueError("Superusers must have is_superuser=True.")
        return self.create_user(email, password, **extra_fields)


class User(AbstractUser):
    class Role(models.TextChoices):
        CANDIDATE = "candidate", "Candidate"
        RECRUITER = "recruiter", "Recruiter"

    username = None
    email = models.EmailField(unique=True)
    full_name = models.CharField(max_length=150)
    role = models.CharField(max_length=16, choices=Role.choices, default=Role.CANDIDATE)
    recruiter_verified = models.BooleanField(default=False)
    created_at = models.DateTimeField(default=timezone.now)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["full_name"]
    objects = UserManager()

    def __str__(self):
        return self.email


class RecruiterInvitation(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code_hash = models.CharField(max_length=64, unique=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        indexes = [models.Index(fields=["expires_at"])]


class CandidateSetup(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="candidate_setup")
    role_title = models.CharField(max_length=120, blank=True)
    experience = models.CharField(max_length=40, blank=True)
    resume_name = models.CharField(max_length=255, blank=True)
    job_description = models.TextField(blank=True)
    categories = models.JSONField(default=list)
    interview_mode = models.CharField(max_length=24, default="text")
    language = models.CharField(max_length=8, default="en-US")
    duration_minutes = models.PositiveSmallIntegerField(default=20)
    question_count = models.PositiveSmallIntegerField(default=5)
    warmup = models.BooleanField(default=True)
    discoverable_to_recruiters = models.BooleanField(default=False)
    updated_at = models.DateTimeField(auto_now=True)


class Story(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="stories")
    title = models.CharField(max_length=160)
    category = models.CharField(max_length=40)
    situation = models.TextField(blank=True)
    task = models.TextField(blank=True)
    action = models.TextField(blank=True)
    result = models.TextField(blank=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]
        indexes = [models.Index(fields=["user", "-updated_at"])]


class InterviewQuestion(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(User, on_delete=models.CASCADE, related_name="questions")
    role_title = models.CharField(max_length=120, blank=True)
    text = models.TextField(max_length=2000)
    category = models.CharField(max_length=64)
    difficulty = models.CharField(max_length=16, default="intermediate")
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["owner", "category"])]


class InterviewTemplate(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(User, on_delete=models.CASCADE, related_name="interview_templates")
    title = models.CharField(max_length=160)
    description = models.CharField(max_length=500, blank=True)
    role_title = models.CharField(max_length=120)
    interview_type = models.CharField(max_length=32, default="structured")
    questions = models.JSONField(default=list)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["title"]


class Interview(models.Model):
    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        PUBLISHED = "published", "Published"
        SCHEDULED = "scheduled", "Scheduled"
        IN_PROGRESS = "in_progress", "In progress"
        COMPLETED = "completed", "Completed"
        CANCELLED = "cancelled", "Cancelled"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    recruiter = models.ForeignKey(User, on_delete=models.CASCADE, related_name="created_interviews")
    candidate = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="assigned_interviews")
    title = models.CharField(max_length=160)
    role_title = models.CharField(max_length=120)
    experience_level = models.CharField(max_length=40, blank=True)
    interview_round = models.CharField(max_length=40, blank=True)
    interview_type = models.CharField(max_length=32, default="structured")
    difficulty = models.CharField(max_length=16, default="intermediate")
    duration_minutes = models.PositiveSmallIntegerField(default=30)
    question_count = models.PositiveSmallIntegerField(default=5)
    language = models.CharField(max_length=32, default="English")
    job_description = models.TextField(blank=True)
    required_skills = models.JSONField(default=list)
    allowed_modes = models.JSONField(default=list)
    candidate_explanation = models.TextField(blank=True)
    questions = models.JSONField(default=list)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.DRAFT)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]
        indexes = [
            models.Index(fields=["recruiter", "status"]),
            models.Index(fields=["candidate", "status"]),
        ]


class InterviewSession(models.Model):
    class Status(models.TextChoices):
        IN_PROGRESS = "in_progress", "In progress"
        COMPLETED = "completed", "Completed"
        ABANDONED = "abandoned", "Abandoned"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    candidate = models.ForeignKey(User, on_delete=models.CASCADE, related_name="interview_sessions")
    interview = models.ForeignKey(Interview, on_delete=models.SET_NULL, null=True, blank=True, related_name="sessions")
    role_title = models.CharField(max_length=120)
    interview_mode = models.CharField(max_length=24, default="text")
    language = models.CharField(max_length=32, default="English")
    setup = models.JSONField(default=dict)
    questions = models.JSONField(default=list)
    answers = models.JSONField(default=list)
    recording = models.JSONField(default=dict)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.IN_PROGRESS)
    started_at = models.DateTimeField(default=timezone.now)
    completed_at = models.DateTimeField(null=True, blank=True)
    duration_minutes = models.PositiveSmallIntegerField(default=20)
    has_started = models.BooleanField(default=False)
    paused_at = models.DateTimeField(null=True, blank=True)
    paused_duration_seconds = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["-started_at"]
        indexes = [models.Index(fields=["candidate", "-started_at"])]


class Scorecard(models.Model):
    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        SUBMITTED = "submitted", "Submitted"

    class RecruiterDecision(models.TextChoices):
        UNDECIDED = "undecided", "Undecided"
        SELECTED = "selected", "Selected"
        REJECTED = "rejected", "Rejected"
        ON_HOLD = "on_hold", "On hold"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    interview = models.ForeignKey(Interview, on_delete=models.CASCADE, related_name="scorecards")
    reviewer = models.ForeignKey(User, on_delete=models.CASCADE, related_name="scorecards")
    ratings = models.JSONField(default=dict)
    observations = models.TextField(blank=True)
    recruiter_decision = models.CharField(
        max_length=16,
        choices=RecruiterDecision.choices,
        default=RecruiterDecision.UNDECIDED,
    )
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.DRAFT)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)
    submitted_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["interview", "reviewer"], name="unique_reviewer_scorecard")]
        indexes = [models.Index(fields=["reviewer", "status"])]


class PasswordResetOTP(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="password_reset_otps")
    code_hash = models.CharField(max_length=64)
    expires_at = models.DateTimeField()
    attempts = models.PositiveSmallIntegerField(default=0)
    used_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        indexes = [models.Index(fields=["user", "-created_at"])]


class PasswordResetChallenge(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="password_reset_challenges")
    token_hash = models.CharField(max_length=64, unique=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        indexes = [models.Index(fields=["expires_at"])]


class RateLimitWindow(models.Model):
    bucket_key = models.CharField(max_length=64, primary_key=True)
    count = models.PositiveSmallIntegerField(default=0)
    expires_at = models.DateTimeField()

    class Meta:
        indexes = [models.Index(fields=["expires_at"])]


class AuditEvent(models.Model):
    actor = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="audit_events")
    event_type = models.CharField(max_length=64)
    target_type = models.CharField(max_length=64, blank=True)
    target_id = models.CharField(max_length=64, blank=True)
    metadata = models.JSONField(default=dict)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["actor", "-created_at"])]
