from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import connection, transaction
from django.utils import timezone
from django_mongodb_backend.transaction import atomic as mongodb_atomic
from rest_framework import serializers

from .models import (
    CandidateSetup,
    Interview,
    InterviewQuestion,
    InterviewSession,
    InterviewTemplate,
    PasswordResetChallenge,
    RecruiterInvitation,
    Scorecard,
    Story,
    User,
)
from .security import token_digest


def atomic_for_database():
    return mongodb_atomic() if connection.vendor == "mongodb" else transaction.atomic()


class UserSerializer(serializers.ModelSerializer):
    id = serializers.CharField(source="pk", read_only=True)

    class Meta:
        model = User
        fields = ["id", "email", "full_name", "role"]
        read_only_fields = ["id", "email", "role"]


class RegisterSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=12, max_length=128)
    role = serializers.ChoiceField(choices=User.Role.choices, default=User.Role.CANDIDATE)
    recruiter_invite_code = serializers.CharField(write_only=True, required=False, allow_blank=False)

    def validate_email(self, value):
        normalized = value.strip().lower()
        if User.objects.filter(email=normalized).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return normalized

    def validate(self, attrs):
        invite = None
        if attrs["role"] == User.Role.RECRUITER:
            code = attrs.get("recruiter_invite_code")
            if not code:
                raise serializers.ValidationError({"recruiter_invite_code": "A valid recruiter invitation is required."})
            invite = RecruiterInvitation.objects.filter(
                code_hash=token_digest(code, "recruiter-invite"),
                used_at__isnull=True,
                expires_at__gt=timezone.now(),
            ).first()
            if invite is None:
                raise serializers.ValidationError({"recruiter_invite_code": "This recruiter invitation is invalid or expired."})
        candidate = User(email=attrs["email"], full_name=attrs["full_name"])
        try:
            validate_password(attrs["password"], user=candidate)
        except DjangoValidationError as error:
            raise serializers.ValidationError({"password": list(error.messages)}) from error
        attrs["_invitation_id"] = invite.pk if invite else None
        return attrs

    def create(self, validated_data):
        invitation_id = validated_data.pop("_invitation_id", None)
        validated_data.pop("recruiter_invite_code", None)
        password = validated_data.pop("password")
        role = validated_data.pop("role")
        with atomic_for_database():
            user = User.objects.create_user(
                email=validated_data.pop("email"),
                password=password,
                role=role,
                recruiter_verified=role == User.Role.RECRUITER,
                **validated_data,
            )
            if invitation_id:
                redeemed = RecruiterInvitation.objects.filter(
                    pk=invitation_id,
                    used_at__isnull=True,
                    expires_at__gt=timezone.now(),
                ).update(used_at=timezone.now())
                if redeemed != 1:
                    user.delete()
                    raise serializers.ValidationError({"recruiter_invite_code": "This recruiter invitation has already been used."})
        return user


class CandidateSetupSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)

    class Meta:
        model = CandidateSetup
        exclude = ["user"]
        read_only_fields = ["updated_at"]

    def validate_interview_mode(self, value):
        valid = {"video-audio", "audio-only", "camera-only", "text", "voice-text", "audio-response"}
        if value not in valid:
            raise serializers.ValidationError("Select a supported interview mode.")
        return value

    def validate_language(self, value):
        if value not in {"en-US", "hi-IN", "gu-IN"}:
            raise serializers.ValidationError("Select a supported language.")
        return value

    def validate_categories(self, value):
        if not isinstance(value, list) or len(value) > 10 or any(not isinstance(item, str) or len(item) > 64 for item in value):
            raise serializers.ValidationError("Provide up to 10 valid practice categories.")
        return value

    def validate_duration_minutes(self, value):
        if value < 5 or value > 120:
            raise serializers.ValidationError("Choose a session duration from 5 to 120 minutes.")
        return value

    def validate_question_count(self, value):
        if value < 1 or value > 30:
            raise serializers.ValidationError("Choose between 1 and 30 questions.")
        return value


class StorySerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)

    class Meta:
        model = Story
        exclude = ["user"]
        read_only_fields = ["created_at", "updated_at"]


class InterviewQuestionSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)

    class Meta:
        model = InterviewQuestion
        exclude = ["owner"]
        read_only_fields = ["created_at"]


class InterviewTemplateSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)

    class Meta:
        model = InterviewTemplate
        exclude = ["owner"]
        read_only_fields = ["created_at", "updated_at"]


class AnswerMediaMetadataSerializer(serializers.Serializer):
    media_type = serializers.ChoiceField(choices=["audio", "video"])
    content_type = serializers.CharField(max_length=64)
    size_bytes = serializers.IntegerField(min_value=0)
    duration_ms = serializers.IntegerField(min_value=0, allow_null=True)
    uploaded_at = serializers.DateTimeField()


class InterviewAnswerSerializer(serializers.Serializer):
    question_id = serializers.CharField(max_length=64, required=False)
    question = serializers.CharField(max_length=2000, required=False)
    answer = serializers.CharField(max_length=8000, allow_blank=True)
    media = AnswerMediaMetadataSerializer(read_only=True, allow_null=True)

    def validate(self, attrs):
        if not attrs.get("question_id") and not attrs.get("question"):
            raise serializers.ValidationError("Each answer must identify its question.")
        return attrs

class AnswerMediaUploadSerializer(serializers.Serializer):
    file = serializers.FileField()
    duration_ms = serializers.IntegerField(min_value=0, max_value=900_000, required=False)


class InterviewSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)
    candidate_id = serializers.CharField(required=False, allow_null=True, write_only=True)
    required_skills = serializers.ListField(child=serializers.CharField(max_length=64), max_length=30, required=False, default=list)
    recruiter = UserSerializer(read_only=True)
    candidate = UserSerializer(read_only=True)

    class Meta:
        model = Interview
        fields = [
            "id", "recruiter", "candidate", "candidate_id", "title", "role_title",
            "experience_level", "interview_round", "interview_type", "difficulty",
            "duration_minutes", "question_count", "language", "job_description",
            "required_skills", "allowed_modes", "candidate_explanation", "questions",
            "status", "created_at", "updated_at",
        ]
        read_only_fields = ["created_at", "updated_at"]

    def validate_candidate_id(self, value):
        if value in (None, ""):
            return None
        try:
            return User.objects.get(pk=value, role=User.Role.CANDIDATE)
        except (User.DoesNotExist, ValueError):
            raise serializers.ValidationError("Select an existing candidate account.") from None

    def validate_allowed_modes(self, value):
        valid = {"video-audio", "audio-only", "camera-only", "text", "voice-text", "audio-response"}
        if not isinstance(value, list) or not value or len(value) > len(valid) or any(mode not in valid for mode in value):
            raise serializers.ValidationError("Select one or more supported interview modes.")
        return value

    def validate_questions(self, value):
        if not isinstance(value, list) or len(value) > 30:
            raise serializers.ValidationError("Provide no more than 30 questions.")
        if any(
            not isinstance(item, dict)
            or not isinstance(item.get("text"), str)
            or not item["text"].strip()
            or len(item["text"]) > 2000
            or not isinstance(item.get("category", ""), str)
            or len(item.get("category", "")) > 64
            for item in value
        ):
            raise serializers.ValidationError("Each question must include non-empty text and a valid category.")
        return value

    def validate_duration_minutes(self, value):
        if value < 5 or value > 240:
            raise serializers.ValidationError("Interview duration must be from 5 to 240 minutes.")
        return value

    def validate_question_count(self, value):
        if value < 1 or value > 30:
            raise serializers.ValidationError("Question count must be from 1 to 30.")
        return value

    def validate(self, attrs):
        attrs = super().validate(attrs)
        questions = attrs.get("questions", self.instance.questions if self.instance else [])
        status = attrs.get("status", self.instance.status if self.instance else Interview.Status.DRAFT)
        if status == Interview.Status.PUBLISHED and not questions:
            raise serializers.ValidationError({"questions": "Add at least one question before publishing an interview."})
        return attrs

    def create(self, validated_data):
        candidate = validated_data.pop("candidate_id", None)
        return Interview.objects.create(recruiter=self.context["request"].user, candidate=candidate, **validated_data)

    def update(self, instance, validated_data):
        candidate = validated_data.pop("candidate_id", serializers.empty)
        if candidate is not serializers.empty:
            instance.candidate = candidate
        return super().update(instance, validated_data)


class CandidateAssignmentSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)

    class Meta:
        model = Interview
        fields = [
            "id", "title", "role_title", "experience_level", "interview_round",
            "interview_type", "difficulty", "duration_minutes", "question_count",
            "language", "candidate_explanation", "required_skills", "allowed_modes",
            "questions", "status", "created_at",
        ]


class InterviewSessionSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)
    answers = serializers.ListField(child=InterviewAnswerSerializer(), max_length=30, required=False, default=list)
    recording = serializers.SerializerMethodField()
    recruiter_decision = serializers.SerializerMethodField()

    class Meta:
        model = InterviewSession
        exclude = ["candidate"]
        read_only_fields = [
            "started_at", "completed_at", "duration_minutes", "has_started",
            "paused_at", "paused_duration_seconds",
        ]

    def get_recording(self, obj):
        recording = obj.recording if isinstance(obj.recording, dict) else {}
        return {
            "media_type": recording.get("media_type"),
            "content_type": recording.get("content_type"),
            "size_bytes": recording.get("size_bytes", 0),
            "chunk_count": len(recording.get("chunks", [])),
            "duration_ms": recording.get("duration_ms"),
            "complete": recording.get("complete", False),
            "uploaded_at": recording.get("uploaded_at"),
        } if recording else None

    def get_recruiter_decision(self, obj) -> str | None:
        if (
            not self.context.get("include_recruiter_decision", True)
            or not obj.interview_id
            or obj.status != InterviewSession.Status.COMPLETED
        ):
            return None
        scorecard = Scorecard.objects.filter(
            interview_id=obj.interview_id,
            status=Scorecard.Status.SUBMITTED,
        ).only("recruiter_decision").first()
        return scorecard.recruiter_decision if scorecard else None

    def validate_interview(self, value):
        if value and value.candidate_id != self.context["request"].user.pk:
            raise serializers.ValidationError("This interview is not assigned to your account.")
        if value and value.status != Interview.Status.PUBLISHED:
            raise serializers.ValidationError("This interview is not open for candidate sessions.")
        return value

    def validate(self, attrs):
        attrs = super().validate(attrs)
        interview = attrs.get("interview")
        if interview:
            mode = attrs.get("interview_mode", "text")
            if mode not in interview.allowed_modes:
                raise serializers.ValidationError({"interview_mode": "This mode is not allowed for the assigned interview."})
            if not interview.questions:
                raise serializers.ValidationError({"interview": "This interview has no questions available."})
            attrs["role_title"] = interview.role_title
            attrs["language"] = interview.language
            attrs["questions"] = interview.questions
        elif not attrs.get("questions"):
            raise serializers.ValidationError({"questions": "Add at least one question before starting a practice session."})
        return attrs

    def validate_answers(self, value):
        if len(value) > 30:
            raise serializers.ValidationError("A session can contain no more than 30 answer entries.")
        return value

    def create(self, validated_data):
        interview = validated_data.get("interview")
        setup = validated_data.get("setup") or {}
        duration_minutes = interview.duration_minutes if interview else setup.get("duration_minutes", 20)
        if not isinstance(duration_minutes, int) or not 5 <= duration_minutes <= 240:
            duration_minutes = 20
        validated_data["duration_minutes"] = duration_minutes
        return InterviewSession.objects.create(candidate=self.context["request"].user, **validated_data)


class RecruiterInterviewSessionSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)
    candidate = UserSerializer(read_only=True)
    interview_id = serializers.CharField(source="interview.pk", read_only=True)
    interview_title = serializers.CharField(source="interview.title", read_only=True)
    recording = serializers.SerializerMethodField()

    class Meta:
        model = InterviewSession
        fields = [
            "id", "candidate", "interview_id", "interview_title", "role_title",
            "interview_mode", "language", "questions", "answers", "status",
            "started_at", "completed_at", "recording",
        ]

    def get_recording(self, obj):
        return InterviewSessionSerializer().get_recording(obj)


class ScorecardSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)
    interview_id = serializers.CharField(write_only=True)
    interview_key = serializers.CharField(source="interview.pk", read_only=True)
    interview_title = serializers.CharField(source="interview.title", read_only=True)
    candidate = UserSerializer(source="interview.candidate", read_only=True, allow_null=True)

    class Meta:
        model = Scorecard
        exclude = ["reviewer", "interview"]
        read_only_fields = ["created_at", "updated_at", "submitted_at"]

    def validate_interview_id(self, value):
        try:
            return Interview.objects.get(pk=value, recruiter=self.context["request"].user)
        except (Interview.DoesNotExist, ValueError):
            raise serializers.ValidationError("Interview not found.") from None

    def validate_ratings(self, value):
        if not isinstance(value, dict) or len(value) > 20:
            raise serializers.ValidationError("Ratings must be a valid criteria map.")
        if any(not isinstance(score, int) or isinstance(score, bool) or score < 1 or score > 5 for score in value.values()):
            raise serializers.ValidationError("Each rating must be an integer from 1 to 5.")
        return value

    def validate(self, attrs):
        attrs = super().validate(attrs)
        next_status = attrs.get("status", self.instance.status if self.instance else Scorecard.Status.DRAFT)
        decision = attrs.get(
            "recruiter_decision",
            self.instance.recruiter_decision if self.instance else Scorecard.RecruiterDecision.UNDECIDED,
        )
        observations = attrs.get("observations", self.instance.observations if self.instance else "")
        if next_status == Scorecard.Status.SUBMITTED:
            if decision == Scorecard.RecruiterDecision.UNDECIDED:
                raise serializers.ValidationError({"recruiter_decision": "Record your decision before submitting the review."})
            if not observations.strip():
                raise serializers.ValidationError({"observations": "Add evidence notes before submitting the review."})
        return attrs

    def create(self, validated_data):
        interview = validated_data.pop("interview_id")
        status = validated_data.get("status", Scorecard.Status.DRAFT)
        if status == Scorecard.Status.SUBMITTED:
            validated_data["submitted_at"] = timezone.now()
        return Scorecard.objects.create(interview=interview, reviewer=self.context["request"].user, **validated_data)

    def update(self, instance, validated_data):
        if instance.status == Scorecard.Status.SUBMITTED:
            raise serializers.ValidationError("Submitted scorecards are immutable.")
        if validated_data.get("status") == Scorecard.Status.SUBMITTED:
            validated_data["submitted_at"] = timezone.now()
        return super().update(instance, validated_data)


class ResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()


class ResetVerifySerializer(serializers.Serializer):
    email = serializers.EmailField()
    otp = serializers.RegexField(r"^[0-9]{6}$")


class ResetConfirmSerializer(serializers.Serializer):
    reset_token = serializers.CharField(min_length=32, max_length=128)
    new_password = serializers.CharField(write_only=True, min_length=12, max_length=128)

    def validate_new_password(self, value):
        challenge = self.context.get("challenge")
        user = challenge.user if isinstance(challenge, PasswordResetChallenge) else None
        try:
            validate_password(value, user=user)
        except DjangoValidationError as error:
            raise serializers.ValidationError(list(error.messages)) from error
        return value
