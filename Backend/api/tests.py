import json
import re
import socket
from io import BytesIO
from datetime import timedelta
from unittest.mock import MagicMock, patch

import pytest
from bson import ObjectId
from django.contrib.auth import get_user_model
from django.core import mail
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.utils import timezone
from docx import Document
from urllib.error import HTTPError
from rest_framework.test import APIClient

from .ai_provider import AIServiceUnavailable, sanitize_ai_input, structured_completion
from .models import AuditEvent, Interview, InterviewSession, PasswordResetOTP, RecruiterInvitation, Scorecard
from .security import token_digest
from .serializers import CandidateSetupSerializer


pytestmark = pytest.mark.django_db
User = get_user_model()
VALID_PASSWORD = "PurpleNebulaF0rest!92"


def new_client():
    client = APIClient(enforce_csrf_checks=True)
    response = client.get("/api/v1/auth/csrf/")
    client.csrf_token = response.data["csrfToken"]
    return client


def post(client, path, data):
    token = client.cookies["csrftoken"].value
    return client.post(path, data, format="json", HTTP_X_CSRFTOKEN=token)


def create_user(email="candidate@example.com", role=User.Role.CANDIDATE, **extra_fields):
    return User.objects.create_user(
        email=email,
        full_name="Alex Morgan",
        password=VALID_PASSWORD,
        role=role,
        **extra_fields,
    )


def test_candidate_setup_serializer_supports_mongodb_object_id_primary_keys():
    object_id = ObjectId()

    assert CandidateSetupSerializer().fields["id"].to_representation(object_id) == str(object_id)


def test_registration_login_and_profile_use_secure_password_hash():
    client = new_client()
    response = post(client, "/api/v1/auth/register/", {
        "email": "  candidate@example.com ",
        "full_name": "Alex Morgan",
        "password": VALID_PASSWORD,
        "role": "candidate",
    })

    assert response.status_code == 201
    assert response.data["email"] == "candidate@example.com"
    user = User.objects.get(email="candidate@example.com")
    assert user.password != VALID_PASSWORD
    assert user.check_password(VALID_PASSWORD)
    assert client.get("/api/v1/auth/me/").status_code == 200
    assert client.get("/api/v1/recruiter/interviews/").status_code == 403

    response = post(client, "/api/v1/auth/logout/", {})
    assert response.status_code == 204
    response = post(client, "/api/v1/auth/login/", {"email": user.email, "password": VALID_PASSWORD})
    assert response.status_code == 200


def test_csrf_rejections_use_safe_json_error_shape():
    client = new_client()
    response = client.post(
        "/api/v1/auth/login/",
        {"email": "candidate@example.com", "password": VALID_PASSWORD},
        format="json",
        HTTP_X_CSRFTOKEN="incorrect-token",
    )

    assert response.status_code == 403
    assert response.json() == {
        "error": {
            "code": "csrf_failed",
            "detail": "The request could not be verified. Refresh the page and try again.",
        }
    }


def test_recruiter_registration_requires_single_use_invitation():
    client = new_client()
    rejected = post(client, "/api/v1/auth/register/", {
        "email": "recruiter@example.com",
        "full_name": "Taylor Brooks",
        "password": VALID_PASSWORD,
        "role": "recruiter",
    })
    assert rejected.status_code == 400

    invitation_code = "one-time-test-invitation-code"
    RecruiterInvitation.objects.create(
        code_hash=token_digest(invitation_code, "recruiter-invite"),
        expires_at=timezone.now() + timedelta(days=1),
    )
    accepted = post(client, "/api/v1/auth/register/", {
        "email": "recruiter@example.com",
        "full_name": "Taylor Brooks",
        "password": VALID_PASSWORD,
        "role": "recruiter",
        "recruiter_invite_code": invitation_code,
    })
    assert accepted.status_code == 201
    assert accepted.data["role"] == "recruiter"
    assert User.objects.get(email="recruiter@example.com").recruiter_verified

    reused = post(client, "/api/v1/auth/register/", {
        "email": "another-recruiter@example.com",
        "full_name": "Another Recruiter",
        "password": VALID_PASSWORD,
        "role": "recruiter",
        "recruiter_invite_code": invitation_code,
    })
    assert reused.status_code == 400


@override_settings(EMAIL_ENABLED=True)
def test_password_reset_otp_is_emailed_hashed_verified_and_one_time():
    user = create_user()
    old_session = new_client()
    assert post(old_session, "/api/v1/auth/login/", {"email": user.email, "password": VALID_PASSWORD}).status_code == 200
    reset_client = new_client()

    request_response = post(reset_client, "/api/v1/auth/password-reset/request/", {"email": user.email})
    assert request_response.status_code == 202
    assert "otp" not in request_response.data
    code = re.search(r"\b([0-9]{6})\b", mail.outbox[0].body).group(1)
    otp = PasswordResetOTP.objects.get(user=user, used_at__isnull=True)
    assert otp.code_hash != code

    invalid = post(reset_client, "/api/v1/auth/password-reset/verify/", {"email": user.email, "otp": "000000" if code != "000000" else "000001"})
    assert invalid.status_code == 400
    verified = post(reset_client, "/api/v1/auth/password-reset/verify/", {"email": user.email, "otp": code})
    assert verified.status_code == 200
    reset_token = verified.data["reset_token"]
    assert code not in str(verified.data)
    reused_otp = post(reset_client, "/api/v1/auth/password-reset/verify/", {"email": user.email, "otp": code})
    assert reused_otp.status_code == 400

    new_password = "SilverMapleOcean!740"
    confirmed = post(reset_client, "/api/v1/auth/password-reset/confirm/", {
        "reset_token": reset_token,
        "new_password": new_password,
    })
    assert confirmed.status_code == 200
    user.refresh_from_db()
    assert user.check_password(new_password)
    assert old_session.get("/api/v1/auth/me/").status_code == 403

    reused_challenge = post(reset_client, "/api/v1/auth/password-reset/confirm/", {
        "reset_token": reset_token,
        "new_password": "AnotherNewPassword!740",
    })
    assert reused_challenge.status_code == 400


def test_password_reset_console_backend_prints_local_code_and_keeps_generic_response(capsys):
    user = create_user("console-reset@example.com")
    client = new_client()
    console_mailers = {
        "default": {
            "BACKEND": "django.core.mail.backends.console.EmailBackend",
            "OPTIONS": {},
        },
    }
    with override_settings(
        EMAIL_ENABLED=True,
        EMAIL_BACKEND_MODE="console",
        MAILERS=console_mailers,
        DEBUG=True,
    ):
        response = post(client, "/api/v1/auth/password-reset/request/", {"email": user.email})

    output = capsys.readouterr().out
    assert response.status_code == 202
    assert "check the backend terminal" in response.data["detail"]
    assert "Your InterviewIQ verification code is " in output
    assert user.email in output
    assert "reset_token" not in response.data


@override_settings(EMAIL_ENABLED=True)
def test_password_reset_unknown_email_returns_generic_response_and_otp_attempts_lock():
    create_user()
    client = new_client()
    unknown = post(client, "/api/v1/auth/password-reset/request/", {"email": "unknown@example.com"})
    assert unknown.status_code == 202
    assert "unknown@example.com" not in str(unknown.data)
    assert len(mail.outbox) == 0

    user = User.objects.get(email="candidate@example.com")
    known = post(client, "/api/v1/auth/password-reset/request/", {"email": user.email})
    assert known.status_code == unknown.status_code
    assert known.data == unknown.data
    resend = post(client, "/api/v1/auth/password-reset/request/", {"email": user.email})
    assert resend.status_code == 202
    assert len(mail.outbox) == 1
    code = re.search(r"\b([0-9]{6})\b", mail.outbox[0].body).group(1)
    for _ in range(5):
        response = post(client, "/api/v1/auth/password-reset/verify/", {"email": user.email, "otp": "000000" if code != "000000" else "000001"})
    assert response.status_code == 400
    locked = post(client, "/api/v1/auth/password-reset/verify/", {"email": user.email, "otp": code})
    assert locked.status_code == 400


@override_settings(EMAIL_ENABLED=True)
def test_password_reset_rejects_expired_otp():
    user = create_user()
    client = new_client()
    assert post(client, "/api/v1/auth/password-reset/request/", {"email": user.email}).status_code == 202
    code = re.search(r"\b([0-9]{6})\b", mail.outbox[0].body).group(1)
    PasswordResetOTP.objects.filter(user=user, used_at__isnull=True).update(expires_at=timezone.now() - timedelta(seconds=1))

    response = post(client, "/api/v1/auth/password-reset/verify/", {"email": user.email, "otp": code})

    assert response.status_code == 400
    assert "reset_token" not in response.data


def test_unconfigured_password_reset_does_not_consume_rate_limit():
    client = new_client()
    with (
        override_settings(EMAIL_ENABLED=False),
        patch("api.views.enforce_rate_limit") as enforce_limit,
    ):
        responses = [
            post(client, "/api/v1/auth/password-reset/request/", {"email": "candidate@example.com"})
            for _ in range(4)
        ]

    assert all(response.status_code == 503 for response in responses)
    assert all(response.data["error"]["code"] == "email_not_configured" for response in responses)
    enforce_limit.assert_not_called()


def test_missing_smtp_credentials_returns_service_error_without_rate_limiting():
    client = new_client()
    with (
        override_settings(
            EMAIL_ENABLED=True,
            EMAIL_BACKEND_MODE="smtp",
            EMAIL_DELIVERY_CONFIGURED=False,
        ),
        patch("api.views.enforce_rate_limit") as enforce_limit,
    ):
        response = post(client, "/api/v1/auth/password-reset/request/", {"email": "candidate@example.com"})

    assert response.status_code == 503
    assert response.data["error"]["code"] == "email_not_configured"
    enforce_limit.assert_not_called()


def test_candidate_setup_is_owned_and_persisted():
    user = create_user()
    client = new_client()
    client.force_authenticate(user=user)
    payload = {
        "role_title": "Python Developer",
        "experience": "1-3 years",
        "categories": ["Technical", "Behavioral"],
        "interview_mode": "text",
        "language": "en-US",
        "duration_minutes": 20,
        "question_count": 5,
        "warmup": True,
    }
    response = client.put("/api/v1/candidate/setup/", payload, format="json", HTTP_X_CSRFTOKEN=client.csrf_token)
    assert response.status_code == 200
    assert client.get("/api/v1/candidate/setup/").data["role_title"] == "Python Developer"
    payload["interview_mode"] = "invalid-mode"
    invalid = client.put("/api/v1/candidate/setup/", payload, format="json", HTTP_X_CSRFTOKEN=client.csrf_token)
    assert invalid.status_code == 400


def test_candidate_stories_are_scoped_to_the_owner():
    candidate = create_user("story-owner@example.com")
    other_candidate = create_user("other-candidate@example.com")
    client = new_client()
    client.force_authenticate(user=candidate)
    created = client.post("/api/v1/candidate/stories/", {
        "title": "Project delivery",
        "category": "Project",
        "situation": "A delivery milestone was at risk.",
        "task": "Coordinate the scope.",
        "action": "Worked with the team to sequence fixes.",
        "result": "The release met its target.",
    }, format="json", HTTP_X_CSRFTOKEN=client.csrf_token)
    assert created.status_code == 201

    client.force_authenticate(user=other_candidate)
    assert client.get("/api/v1/candidate/stories/").data == []
    denied = client.patch(
        f"/api/v1/candidate/stories/{created.data['id']}/",
        {"title": "Changed"},
        format="json",
        HTTP_X_CSRFTOKEN=client.csrf_token,
    )
    assert denied.status_code == 404


def test_candidate_sessions_validate_answers_and_enforce_one_time_completion():
    candidate = create_user("session-owner@example.com")
    other_candidate = create_user("other-session-owner@example.com")
    client = new_client()
    client.force_authenticate(user=candidate)

    invalid = client.post("/api/v1/candidate/interviews/", {
        "role_title": "Backend Engineer",
        "answers": [{"answer": "An answer without a question reference."}],
    }, format="json", HTTP_X_CSRFTOKEN=client.csrf_token)
    assert invalid.status_code == 400

    created = client.post("/api/v1/candidate/interviews/", {
        "role_title": "Backend Engineer",
        "questions": [{"text": "How do you test an API?", "category": "Technical"}],
    }, format="json", HTTP_X_CSRFTOKEN=client.csrf_token)
    assert created.status_code == 201
    session_url = f"/api/v1/candidate/interviews/{created.data['id']}/"
    loaded = client.get(session_url)
    assert loaded.status_code == 200
    assert loaded.data["status"] == "in_progress"

    saved = client.patch(session_url, {
        "answers": [{"question": "How do you test an API?", "answer": "With focused integration tests."}],
        "status": "in_progress",
        "interview_mode": "text",
    }, format="json", HTTP_X_CSRFTOKEN=client.csrf_token)
    assert saved.status_code == 200
    assert saved.data["answers"][0]["answer"] == "With focused integration tests."
    assert saved.data["interview_mode"] == "text"

    completed = client.patch(session_url, {
        "answers": [{"question": "How do you test an API?", "answer": "With focused integration tests."}],
        "status": "completed",
    }, format="json", HTTP_X_CSRFTOKEN=client.csrf_token)
    assert completed.status_code == 200
    assert completed.data["status"] == "completed"

    locked = client.patch(session_url, {"answers": []}, format="json", HTTP_X_CSRFTOKEN=client.csrf_token)
    assert locked.status_code == 409

    client.force_authenticate(user=other_candidate)
    assert client.get(session_url).status_code == 404
    denied = client.patch(session_url, {"answers": []}, format="json", HTTP_X_CSRFTOKEN=client.csrf_token)
    assert denied.status_code == 404


def test_recruiter_can_save_own_draft_but_cannot_read_another_recruiters_draft():
    recruiter = create_user("owner@example.com", User.Role.RECRUITER, recruiter_verified=True)
    other_recruiter = create_user("other@example.com", User.Role.RECRUITER, recruiter_verified=True)
    client = new_client()
    client.force_authenticate(user=recruiter)
    response = client.post("/api/v1/recruiter/interviews/", {
        "title": "Frontend Engineer · First round",
        "role_title": "Frontend Engineer",
        "interview_type": "structured",
        "difficulty": "intermediate",
        "duration_minutes": 30,
        "question_count": 1,
        "language": "English",
        "required_skills": ["React"],
        "allowed_modes": ["text"],
        "questions": [{"text": "Describe a relevant project.", "category": "Problem solving", "difficulty": "intermediate"}],
    }, format="json", HTTP_X_CSRFTOKEN=client.csrf_token)

    assert response.status_code == 201
    assert response.data["status"] == "draft"
    client.force_authenticate(user=other_recruiter)
    denied = client.get(f"/api/v1/recruiter/interviews/{response.data['id']}/")
    assert denied.status_code == 404


def test_recruiter_cannot_read_another_recruiters_interview():
    recruiter_one = create_user("one@example.com", User.Role.RECRUITER, recruiter_verified=True)
    recruiter_two = create_user("two@example.com", User.Role.RECRUITER, recruiter_verified=True)
    interview = Interview.objects.create(recruiter=recruiter_one, title="Frontend", role_title="Frontend Developer")
    client = new_client()
    client.force_authenticate(user=recruiter_two)
    response = client.get(f"/api/v1/recruiter/interviews/{interview.pk}/")
    assert response.status_code == 404


def test_recruiter_decision_requires_human_evidence_and_is_immutable_after_submission():
    recruiter = create_user("decision-recruiter@example.com", User.Role.RECRUITER, recruiter_verified=True)
    candidate = create_user("decision-candidate@example.com")
    interview = Interview.objects.create(
        recruiter=recruiter,
        candidate=candidate,
        title="Backend interview",
        role_title="Backend Engineer",
    )
    client = new_client()
    client.force_authenticate(user=recruiter)

    created = post(client, "/api/v1/recruiter/scorecards/", {
        "interview_id": str(interview.pk),
        "ratings": {"Problem solving": 4},
        "observations": "Explained the trade-offs in a specific project example.",
    })
    assert created.status_code == 201
    scorecard_url = f"/api/v1/recruiter/scorecards/{created.data['id']}/"
    assert created.data["recruiter_decision"] == Scorecard.RecruiterDecision.UNDECIDED

    missing_decision = client.patch(
        scorecard_url,
        {"status": "submitted"},
        format="json",
        HTTP_X_CSRFTOKEN=client.csrf_token,
    )
    assert missing_decision.status_code == 400
    assert "recruiter_decision" in missing_decision.data["error"]["detail"]

    submitted = client.patch(
        scorecard_url,
        {"status": "submitted", "recruiter_decision": "selected"},
        format="json",
        HTTP_X_CSRFTOKEN=client.csrf_token,
    )
    assert submitted.status_code == 200
    assert submitted.data["recruiter_decision"] == "selected"

    immutable = client.patch(
        scorecard_url,
        {"recruiter_decision": "rejected"},
        format="json",
        HTTP_X_CSRFTOKEN=client.csrf_token,
    )
    assert immutable.status_code == 400


def test_candidate_report_only_exposes_submitted_recruiter_decision():
    candidate = create_user("outcome-candidate@example.com")
    recruiter = create_user("outcome-recruiter@example.com", User.Role.RECRUITER, recruiter_verified=True)
    interview = Interview.objects.create(
        recruiter=recruiter,
        candidate=candidate,
        title="Backend interview",
        role_title="Backend Engineer",
        status=Interview.Status.PUBLISHED,
        questions=[{"text": "Describe an API you designed.", "category": "Technical"}],
    )
    session = InterviewSession.objects.create(
        candidate=candidate,
        interview=interview,
        role_title=interview.role_title,
        questions=interview.questions,
        status=InterviewSession.Status.COMPLETED,
    )
    scorecard = Scorecard.objects.create(
        interview=interview,
        reviewer=recruiter,
        ratings={"Technical knowledge": 4},
        observations="Explained the design trade-offs clearly.",
        recruiter_decision=Scorecard.RecruiterDecision.SELECTED,
        status=Scorecard.Status.DRAFT,
    )
    client = new_client()
    client.force_authenticate(user=candidate)
    session_url = f"/api/v1/candidate/interviews/{session.pk}/"

    draft_response = client.get(session_url)
    assert draft_response.status_code == 200
    assert draft_response.data["recruiter_decision"] is None

    scorecard.status = Scorecard.Status.SUBMITTED
    scorecard.save(update_fields=["status"])
    submitted_response = client.get(session_url)
    assert submitted_response.status_code == 200
    assert submitted_response.data["recruiter_decision"] == Scorecard.RecruiterDecision.SELECTED


def test_candidate_starts_only_published_assigned_interviews_with_server_questions():
    candidate = create_user("assigned-candidate@example.com")
    recruiter = create_user("assigned-recruiter@example.com", User.Role.RECRUITER, recruiter_verified=True)
    interview = Interview.objects.create(
        recruiter=recruiter,
        candidate=candidate,
        title="Backend screening",
        role_title="Backend Engineer",
        language="English",
        allowed_modes=["text"],
        questions=[{"text": "Describe an API you designed.", "category": "Technical"}],
        status=Interview.Status.PUBLISHED,
    )
    client = new_client()
    client.force_authenticate(user=candidate)

    assignments = client.get("/api/v1/candidate/assignments/")
    assert assignments.status_code == 200
    assert [item["id"] for item in assignments.data] == [str(interview.pk)]

    created = client.post("/api/v1/candidate/interviews/", {
        "interview": str(interview.pk),
        "role_title": "Client-provided role",
        "interview_mode": "text",
        "questions": [{"text": "Client-provided question", "category": "Other"}],
    }, format="json", HTTP_X_CSRFTOKEN=client.csrf_token)
    assert created.status_code == 201
    assert created.data["role_title"] == "Backend Engineer"
    assert created.data["questions"] == interview.questions
    assert str(created.data["interview"]) == str(interview.pk)
    rejected_mode_change = client.patch(
        f"/api/v1/candidate/interviews/{created.data['id']}/",
        {"answers": [], "interview_mode": "audio-only"},
        format="json",
        HTTP_X_CSRFTOKEN=client.csrf_token,
    )
    assert rejected_mode_change.status_code == 400

    rejected_mode = client.post("/api/v1/candidate/interviews/", {
        "interview": str(interview.pk),
        "role_title": "Backend Engineer",
        "interview_mode": "audio-only",
    }, format="json", HTTP_X_CSRFTOKEN=client.csrf_token)
    assert rejected_mode.status_code == 400


def test_candidate_media_upload_and_playback_preserve_text_and_enforce_ownership(tmp_path):
    candidate = create_user("media-candidate@example.com")
    recruiter = create_user("media-recruiter@example.com", User.Role.RECRUITER, recruiter_verified=True)
    other_candidate = create_user("other-media-candidate@example.com")
    interview = Interview.objects.create(
        recruiter=recruiter,
        candidate=candidate,
        title="Video interview",
        role_title="Software Engineer",
        allowed_modes=["video-audio"],
        questions=[{"text": "Describe a project.", "category": "Experience"}],
        status=Interview.Status.PUBLISHED,
    )
    session = InterviewSession.objects.create(
        candidate=candidate,
        interview=interview,
        role_title=interview.role_title,
        interview_mode="video-audio",
        questions=interview.questions,
        answers=[{"question": "Describe a project.", "answer": ""}],
    )
    client = new_client()
    client.force_authenticate(user=candidate)
    media_url = f"/api/v1/candidate/interviews/{session.pk}/answers/0/media/"
    storage_settings = {
        "default": {
            "BACKEND": "django.core.files.storage.FileSystemStorage",
            "OPTIONS": {"location": str(tmp_path)},
        },
        "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
    }

    with override_settings(STORAGES=storage_settings):
        uploaded = SimpleUploadedFile(
            "answer.webm",
            b"\x1a\x45\xdf\xa3" + b"\x00" * 24,
            content_type="video/webm",
        )
        response = client.post(
            media_url,
            {"file": uploaded, "duration_ms": "1500"},
            format="multipart",
            HTTP_X_CSRFTOKEN=client.csrf_token,
        )
        assert response.status_code == 200
        assert response.data["answers"][0]["media"]["media_type"] == "video"
        assert "storage_key" not in response.data["answers"][0]["media"]
        assert AuditEvent.objects.filter(
            actor=candidate,
            event_type="interview.answer.media.uploaded",
            metadata={"question_index": 0, "media_type": "video", "size_bytes": 28},
        ).exists()

        playback = client.get(media_url)
        assert playback.status_code == 200
        assert b"".join(playback.streaming_content) == b"\x1a\x45\xdf\xa3" + b"\x00" * 24
        assert playback["Cache-Control"] == "private, no-store"
        assert playback["X-Content-Type-Options"] == "nosniff"

        saved = client.patch(
            f"/api/v1/candidate/interviews/{session.pk}/",
            {"answers": [{"question": "Describe a project.", "answer": "I led a service migration."}]},
            format="json",
            HTTP_X_CSRFTOKEN=client.csrf_token,
        )
        assert saved.status_code == 200
        assert saved.data["answers"][0]["answer"] == "I led a service migration."
        assert saved.data["answers"][0]["media"]["media_type"] == "video"

        client.force_authenticate(user=recruiter)
        assert client.get(media_url).status_code == 200
        client.force_authenticate(user=other_candidate)
        assert client.get(media_url).status_code == 404


def test_candidate_session_recording_uploads_one_continuous_stream_in_order_and_scopes_playback(tmp_path):
    candidate = create_user("continuous-candidate@example.com")
    recruiter = create_user("continuous-recruiter@example.com", User.Role.RECRUITER, recruiter_verified=True)
    other_candidate = create_user("other-continuous@example.com")
    interview = Interview.objects.create(
        recruiter=recruiter,
        candidate=candidate,
        title="Continuous recording interview",
        role_title="Software Engineer",
        allowed_modes=["video-audio"],
        questions=[{"text": "Describe a project.", "category": "Experience"}],
        status=Interview.Status.PUBLISHED,
    )
    session = InterviewSession.objects.create(
        candidate=candidate,
        interview=interview,
        role_title=interview.role_title,
        interview_mode="video-audio",
        questions=interview.questions,
        has_started=True,
    )
    client = new_client()
    client.force_authenticate(user=candidate)
    storage_settings = {
        "default": {
            "BACKEND": "django.core.files.storage.FileSystemStorage",
            "OPTIONS": {"location": str(tmp_path)},
        },
        "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
    }

    with override_settings(STORAGES=storage_settings):
        first_segment = b"\x1a\x45\xdf\xa3" + b"\x00" * 24
        second_segment = b"\x00\x01\x02\x03"
        for index, content in enumerate([first_segment, second_segment]):
            response = client.post(
                f"/api/v1/candidate/interviews/{session.pk}/recording/{index}/",
                {"file": SimpleUploadedFile(f"segment-{index}.webm", content, content_type="video/webm")},
                format="multipart",
                HTTP_X_CSRFTOKEN=client.csrf_token,
            )
            assert response.status_code == 200
            assert response.data["recording"]["chunk_count"] == index + 1
            assert response.data["recording"]["complete"] is False
            assert "storage_key" not in response.data["recording"]

        out_of_order = client.post(
            f"/api/v1/candidate/interviews/{session.pk}/recording/4/",
            {"file": SimpleUploadedFile("segment-4.webm", second_segment, content_type="video/webm")},
            format="multipart",
            HTTP_X_CSRFTOKEN=client.csrf_token,
        )
        assert out_of_order.status_code == 400

        completed = client.post(
            f"/api/v1/candidate/interviews/{session.pk}/recording/complete/",
            {"duration_ms": 23_000},
            format="json",
            HTTP_X_CSRFTOKEN=client.csrf_token,
        )
        assert completed.status_code == 200
        assert completed.data["recording"]["complete"] is True
        assert completed.data["recording"]["size_bytes"] == len(first_segment) + len(second_segment)

        playback_url = f"/api/v1/candidate/interviews/{session.pk}/recording/"
        playback = client.get(playback_url)
        assert playback.status_code == 200
        assert b"".join(playback.streaming_content) == first_segment + second_segment
        assert playback["Cache-Control"] == "private, no-store"
        assert playback["X-Content-Type-Options"] == "nosniff"

        client.force_authenticate(user=recruiter)
        assert client.get(playback_url).status_code == 200
        client.force_authenticate(user=other_candidate)
        assert client.get(playback_url).status_code == 404


def test_candidate_interview_timer_starts_pauses_and_resumes():
    candidate = create_user("timer-candidate@example.com")
    recruiter = create_user("timer-recruiter@example.com", User.Role.RECRUITER, recruiter_verified=True)
    interview = Interview.objects.create(
        recruiter=recruiter,
        candidate=candidate,
        title="Timed interview",
        role_title="Software Engineer",
        duration_minutes=15,
        allowed_modes=["text"],
        questions=[{"text": "Tell me about your experience."}],
        status=Interview.Status.PUBLISHED,
    )
    client = new_client()
    client.force_authenticate(user=candidate)
    created = client.post(
        "/api/v1/candidate/interviews/",
        {"interview": str(interview.pk), "role_title": interview.role_title, "interview_mode": "text"},
        format="json",
        HTTP_X_CSRFTOKEN=client.csrf_token,
    )
    assert created.status_code == 201
    assert created.data["duration_minutes"] == 15
    assert created.data["has_started"] is False
    control_url = f"/api/v1/candidate/interviews/{created.data['id']}/control/"

    started = post(client, control_url, {"action": "start"})
    assert started.status_code == 200
    assert started.data["has_started"] is True
    assert started.data["paused_at"] is None

    paused = post(client, control_url, {"action": "pause"})
    assert paused.status_code == 200
    assert paused.data["paused_at"] is not None

    session = InterviewSession.objects.get(pk=created.data["id"])
    session.paused_at = timezone.now() - timedelta(seconds=5)
    session.save(update_fields=["paused_at"])
    resumed = post(client, control_url, {"action": "resume"})
    assert resumed.status_code == 200
    assert resumed.data["paused_at"] is None
    assert resumed.data["paused_duration_seconds"] >= 4


def test_media_upload_rejects_mismatched_content_and_missing_production_scanner(tmp_path):
    candidate = create_user("media-validation@example.com")
    session = InterviewSession.objects.create(
        candidate=candidate,
        role_title="Software Engineer",
        interview_mode="video-audio",
        questions=[{"text": "Describe a project."}],
    )
    client = new_client()
    client.force_authenticate(user=candidate)
    media_url = f"/api/v1/candidate/interviews/{session.pk}/answers/0/media/"
    storage_settings = {
        "default": {
            "BACKEND": "django.core.files.storage.FileSystemStorage",
            "OPTIONS": {"location": str(tmp_path)},
        },
        "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
    }

    with override_settings(STORAGES=storage_settings):
        invalid = SimpleUploadedFile("answer.webm", b"not a webm file", content_type="video/webm")
        response = client.post(
            media_url,
            {"file": invalid},
            format="multipart",
            HTTP_X_CSRFTOKEN=client.csrf_token,
        )
        assert response.status_code == 400

    with override_settings(DEBUG=False, TESTING=False, MEDIA_SCAN_ENABLED=False, MEDIA_STORAGE_BACKEND="s3"):
        uploaded = SimpleUploadedFile(
            "answer.webm",
            b"\x1a\x45\xdf\xa3" + b"\x00" * 24,
            content_type="video/webm",
        )
        response = client.post(
            media_url,
            {"file": uploaded},
            format="multipart",
            HTTP_X_CSRFTOKEN=client.csrf_token,
        )
        assert response.status_code == 503
        assert response.data["error"]["code"] == "media_service_unavailable"


def test_ai_endpoint_fails_explicitly_when_provider_is_not_configured():
    recruiter = create_user("ai-recruiter@example.com", User.Role.RECRUITER, recruiter_verified=True)
    client = new_client()
    client.force_authenticate(user=recruiter)
    with override_settings(AI_API_KEY="", AI_BASE_URL="", AI_MODEL=""):
        response = post(client, "/api/v1/ai/questions/generate/", {
            "role_title": "Frontend Developer",
            "categories": ["Technical"],
            "question_count": 3,
        })
    assert response.status_code == 503
    assert response.data["error"]["code"] == "ai_unavailable"


@pytest.mark.parametrize(
    "status_code, expected_detail",
    [
        (401, "rejected the configured credentials"),
        (404, "endpoint or model was not found"),
        (429, "rate limit or quota was reached"),
        (400, "model and endpoint support JSON chat completions"),
        (503, "server error (HTTP 503)"),
    ],
)
def test_ai_provider_errors_explain_configuration_issue_without_exposing_provider_body(status_code, expected_detail):
    error = HTTPError("https://provider.invalid", status_code, "provider response with sensitive details", {}, None)
    with (
        override_settings(AI_API_KEY="test-key", AI_BASE_URL="https://provider.invalid/v1", AI_MODEL="test-model", AI_FALLBACK_MODEL=""),
        patch("api.ai_provider.urlopen", side_effect=error),
        patch("api.ai_provider.time.sleep"),
        pytest.raises(AIServiceUnavailable) as raised,
    ):
        structured_completion("system", "user")

    assert expected_detail in str(raised.value.detail)
    assert "sensitive details" not in str(raised.value.detail)


def test_ai_provider_retries_once_after_http_503():
    unavailable = HTTPError("https://provider.invalid", 503, "provider unavailable", {}, None)
    response = MagicMock()
    response.__enter__.return_value.read.return_value = b'{"choices":[{"message":{"content":"{\\"ok\\": true}"}}]}'
    with (
        override_settings(AI_API_KEY="test-key", AI_BASE_URL="https://provider.invalid/v1", AI_MODEL="test-model", AI_FALLBACK_MODEL=""),
        patch("api.ai_provider.urlopen", side_effect=[unavailable, response]) as send,
        patch("api.ai_provider.time.sleep") as wait,
    ):
        result = structured_completion("system", "user")

    assert result == {"ok": True}
    assert send.call_count == 2
    wait.assert_called_once_with(1)


def test_ai_provider_falls_back_to_configured_model_after_repeated_503():
    unavailable = HTTPError("https://provider.invalid", 503, "provider unavailable", {}, None)
    response = MagicMock()
    response.__enter__.return_value.read.return_value = b'{"choices":[{"message":{"content":"{\\"ok\\": true}"}}]}'
    with (
        override_settings(
            AI_API_KEY="test-key",
            AI_BASE_URL="https://provider.invalid/v1",
            AI_MODEL="primary-model",
            AI_FALLBACK_MODEL="fallback-model",
            AI_FALLBACK_TIMEOUT_SECONDS=45,
        ),
        patch("api.ai_provider.urlopen", side_effect=[unavailable, unavailable, response]) as send,
        patch("api.ai_provider.time.sleep"),
    ):
        result = structured_completion("system", "user", timeout=120)

    sent_models = [json.loads(call.args[0].data)["model"] for call in send.call_args_list]
    assert result == {"ok": True}
    assert sent_models == ["primary-model", "primary-model", "fallback-model"]
    assert send.call_args_list[-1].kwargs["timeout"] == 45


def test_ai_provider_falls_back_after_primary_timeout():
    response = MagicMock()
    response.__enter__.return_value.read.return_value = b'{"choices":[{"message":{"content":"{\\"ok\\": true}"}}]}'
    with (
        override_settings(
            AI_API_KEY="test-key",
            AI_BASE_URL="https://provider.invalid/v1",
            AI_MODEL="primary-model",
            AI_FALLBACK_MODEL="fallback-model",
            AI_FALLBACK_TIMEOUT_SECONDS=45,
        ),
        patch("api.ai_provider.urlopen", side_effect=[socket.timeout, response]) as send,
    ):
        result = structured_completion("system", "user", timeout=120)

    assert result == {"ok": True}
    assert send.call_count == 2
    assert send.call_args_list[0].kwargs["timeout"] == 120
    assert send.call_args_list[1].kwargs["timeout"] == 45


def test_ai_provider_tries_all_configured_models_after_429():
    rate_limited = HTTPError("https://provider.invalid", 429, "rate limited", {}, None)
    response = MagicMock()
    response.__enter__.return_value.read.return_value = b'{"choices":[{"message":{"content":"{\\"ok\\": true}"}}]}'
    with (
        override_settings(
            AI_API_KEY="test-key",
            AI_BASE_URL="https://provider.invalid/v1",
            AI_MODEL="primary-model",
            AI_MODELS=["primary-model", "secondary-model", "fallback-model"],
            AI_FALLBACK_MODEL="",
            AI_FALLBACK_TIMEOUT_SECONDS=45,
        ),
        patch("api.ai_provider.urlopen", side_effect=[rate_limited, rate_limited, response]) as send,
        patch("api.ai_provider.time.sleep"),
    ):
        result = structured_completion("system", "user", timeout=120)

    sent_models = [json.loads(call.args[0].data)["model"] for call in send.call_args_list]
    assert result == {"ok": True}
    assert sent_models == ["primary-model", "secondary-model", "fallback-model"]
    assert send.call_args_list[-1].kwargs["timeout"] == 45


def test_ai_provider_uses_custom_timeout_when_requested():
    response = MagicMock()
    response.__enter__.return_value.read.return_value = b'{"choices":[{"message":{"content":"{}"}}]}'
    with (
        override_settings(AI_API_KEY="test-key", AI_BASE_URL="https://provider.invalid/v1", AI_MODEL="test-model"),
        patch("api.ai_provider.urlopen", return_value=response) as send,
    ):
        structured_completion("system", "user", timeout=120)

    assert send.call_args.kwargs["timeout"] == 120


def test_ai_provider_handles_socket_timeouts_without_logging_prompt_content(caplog):
    with (
        override_settings(AI_API_KEY="test-key", AI_BASE_URL="https://provider.invalid/v1", AI_MODEL="test-model", AI_FALLBACK_MODEL=""),
        patch("api.ai_provider.urlopen", side_effect=socket.timeout),
        pytest.raises(AIServiceUnavailable) as raised,
    ):
        structured_completion("system", "private resume content")

    assert "timed out" in str(raised.value.detail).lower()
    assert "payload_bytes=" in caplog.text
    assert "timeout_seconds=" in caplog.text
    assert "private resume content" not in caplog.text


def test_ai_practice_feedback_uses_its_configured_timeout():
    candidate = create_user("feedback-candidate@example.com")
    client = new_client()
    client.force_authenticate(user=candidate)
    with (
        override_settings(AI_FEEDBACK_TIMEOUT_SECONDS=135),
        patch("api.views.structured_completion", return_value={
            "strengths": ["Clear example"],
            "growth_areas": ["Add a result"],
            "evidence": ["Described a project"],
        }) as generate,
    ):
        response = post(client, "/api/v1/ai/feedback/", {
            "question": "Describe a project.",
            "answer": "I led a project and delivered it.",
            "consent": True,
        })

    assert response.status_code == 200
    assert generate.call_args.kwargs["timeout"] == 135


def test_ai_question_generation_uses_interview_constraints_and_returns_question_metadata():
    recruiter = create_user("question-generator@example.com", User.Role.RECRUITER, recruiter_verified=True)
    client = new_client()
    client.force_authenticate(user=recruiter)
    generated_questions = [
        {"text": "How would you optimize a React page with slow rendering?", "category": "Technical", "difficulty": "advanced"},
        {"text": "Describe how you would investigate a production UI regression.", "category": "Problem solving", "difficulty": "advanced"},
    ]

    with (
        override_settings(AI_QUESTION_TIMEOUT_SECONDS=135),
        patch("api.views.structured_completion", return_value={"questions": generated_questions}) as generate,
    ):
        response = post(client, "/api/v1/ai/questions/generate/", {
            "role_title": "Senior Frontend Engineer",
            "job_description": "Build accessible React applications.",
            "categories": ["Technical", "Problem solving"],
            "question_count": 2,
            "experience_level": "Senior",
            "interview_round": "Technical round",
            "interview_type": "technical",
            "difficulty": "advanced",
            "language": "English",
            "required_skills": ["React", "Accessibility"],
        })

    assert response.status_code == 200
    assert response.data["questions"] == generated_questions
    assert response.data["draft_only"] is True
    prompt = generate.call_args.args[1]
    assert "Senior Frontend Engineer" in prompt
    assert "Technical round" in prompt
    assert "Accessibility" in prompt
    assert "Requested question count: 2" in prompt
    assert generate.call_args.kwargs["timeout"] == 135


def test_candidate_practice_question_generation_requires_consent_and_returns_draft_questions():
    candidate = create_user("practice-question-candidate@example.com")
    client = new_client()
    client.force_authenticate(user=candidate)
    generated_questions = [
        {"text": "How would you test a new API endpoint?", "category": "Technical", "difficulty": "beginner"},
        {"text": "Describe how you would handle an unexpected project change.", "category": "Behavioral", "difficulty": "intermediate"},
    ]
    request_data = {
        "role_title": "Backend Engineer",
        "experience_level": "1–3 years",
        "job_description": "Build Python services for customer accounts. Contact dev@example.com or +1 (415) 555-0132.",
        "categories": ["Technical", "Behavioral"],
        "question_count": 2,
        "language": "en-US",
        "consent": True,
    }

    with (
        override_settings(AI_QUESTION_TIMEOUT_SECONDS=135),
        patch("api.views.structured_completion", return_value={"questions": generated_questions}) as generate,
    ):
        response = post(client, "/api/v1/candidate/practice/questions/generate/", request_data)

    assert response.status_code == 200
    assert response.data == {"draft_only": True, "questions": generated_questions}
    prompt = generate.call_args.args[1]
    assert "Backend Engineer" in prompt
    assert "customer accounts" in prompt
    assert "dev@example.com" not in prompt
    assert "415" not in prompt
    assert "[email removed]" in prompt
    assert "[phone removed]" in prompt
    assert "do not provide ideal answers" in generate.call_args.args[0]
    assert "resume" not in prompt.lower()
    assert generate.call_args.kwargs["timeout"] == 135
    assert AuditEvent.objects.filter(
        actor=candidate,
        event_type="ai.practice.questions.generated",
    ).exists()


def test_candidate_practice_question_generation_rejects_missing_consent_and_recruiters():
    candidate = create_user("practice-question-no-consent@example.com")
    client = new_client()
    client.force_authenticate(user=candidate)
    request_data = {
        "role_title": "Backend Engineer",
        "experience_level": "Fresher",
        "categories": ["Technical"],
        "question_count": 1,
        "language": "en-US",
        "consent": False,
    }

    with patch("api.views.structured_completion") as generate:
        rejected = post(client, "/api/v1/candidate/practice/questions/generate/", request_data)
        assert rejected.status_code == 400
        generate.assert_not_called()

        recruiter = create_user(
            "practice-question-recruiter@example.com",
            User.Role.RECRUITER,
            recruiter_verified=True,
        )
        client.force_authenticate(user=recruiter)
        request_data["consent"] = True
        denied = post(client, "/api/v1/candidate/practice/questions/generate/", request_data)

    assert denied.status_code == 403
    generate.assert_not_called()


def test_candidate_practice_question_generation_rejects_invalid_provider_output():
    candidate = create_user("practice-question-invalid-output@example.com")
    client = new_client()
    client.force_authenticate(user=candidate)
    with patch("api.views.structured_completion", return_value={"questions": [
        {"text": "A valid question?", "category": "Technical", "difficulty": "beginner"},
    ]}):
        response = post(client, "/api/v1/candidate/practice/questions/generate/", {
            "role_title": "Backend Engineer",
            "experience_level": "Fresher",
            "categories": ["Technical"],
            "question_count": 2,
            "language": "en-US",
            "consent": True,
        })

    assert response.status_code == 503
    assert not AuditEvent.objects.filter(
        actor=candidate,
        event_type="ai.practice.questions.generated",
    ).exists()


def test_candidate_practice_question_generation_rejects_categories_not_requested():
    candidate = create_user("practice-question-category@example.com")
    client = new_client()
    client.force_authenticate(user=candidate)
    with patch("api.views.structured_completion", return_value={"questions": [
        {"text": "Describe a team project.", "category": "Behavioral", "difficulty": "beginner"},
    ]}):
        response = post(client, "/api/v1/candidate/practice/questions/generate/", {
            "role_title": "Backend Engineer",
            "experience_level": "Fresher",
            "categories": ["Technical"],
            "question_count": 1,
            "language": "en-US",
            "consent": True,
        })

    assert response.status_code == 503
    assert not AuditEvent.objects.filter(
        actor=candidate,
        event_type="ai.practice.questions.generated",
    ).exists()


def test_ai_inputs_redact_email_and_phone_numbers():
    sanitized = sanitize_ai_input("Contact alex@example.com or call +1 (415) 555-0132 about the role.")
    assert "alex@example.com" not in sanitized
    assert "415" not in sanitized
    assert "[email removed]" in sanitized
    assert "[phone removed]" in sanitized


def make_text_pdf(text):
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    stream = f"BT /F1 12 Tf 72 720 Td ({text}) Tj ET".encode()
    objects.append(b"<< /Length " + str(len(stream)).encode() + b" >>\nstream\n" + stream + b"\nendstream")
    content = b"%PDF-1.4\n"
    offsets = [0]
    for index, value in enumerate(objects, start=1):
        offsets.append(len(content))
        content += f"{index} 0 obj\n".encode() + value + b"\nendobj\n"
    xref_offset = len(content)
    content += f"xref\n0 {len(objects) + 1}\n".encode() + b"0000000000 65535 f \n"
    content += b"".join(f"{offset:010} 00000 n \n".encode() for offset in offsets[1:])
    content += f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref_offset}\n%%EOF".encode()
    return content


def make_docx_resume(text):
    output = BytesIO()
    document = Document()
    document.add_paragraph(text)
    document.save(output)
    return output.getvalue()


def test_candidate_resume_analysis_requires_consent_and_validates_upload_before_ai():
    candidate = create_user("resume-candidate@example.com")
    client = new_client()
    client.force_authenticate(user=candidate)
    resume = SimpleUploadedFile("resume.pdf", make_text_pdf("Python developer"), content_type="application/pdf")

    with patch("api.views.structured_completion") as generate:
        response = client.post(
            "/api/v1/candidate/resume/analyze/",
            {"resume": resume, "consent": "false"},
            format="multipart",
            HTTP_X_CSRFTOKEN=client.csrf_token,
        )

    assert response.status_code == 400
    assert "consent" in response.data["error"]["detail"]
    generate.assert_not_called()


@pytest.mark.parametrize(
    "filename, content, expected_text",
    [
        ("resume.pdf", make_text_pdf("Experienced Python developer"), "Experienced Python developer"),
        ("resume.docx", make_docx_resume("Experienced React engineer"), "Experienced React engineer"),
    ],
)
def test_candidate_resume_analysis_parses_in_memory_and_returns_reviewable_draft(filename, content, expected_text):
    candidate = create_user(f"resume-{filename.replace('.', '-')}@example.com")
    client = new_client()
    client.force_authenticate(user=candidate)
    resume = SimpleUploadedFile(filename, content)
    analysis = {
        "summary": "Experience supported by the resume.",
        "skills": ["Python"],
        "experience_highlights": ["Built backend services."],
        "job_match": {
            "matched_requirements": ["Python"],
            "missing_or_unclear_requirements": ["Cloud experience"],
        },
    }

    with (
        override_settings(AI_RESUME_TIMEOUT_SECONDS=135),
        patch("api.views.structured_completion", return_value=analysis) as generate,
    ):
        response = client.post(
            "/api/v1/candidate/resume/analyze/",
            {
                "resume": resume,
                "job_description": "Python and cloud experience",
                "consent": "true",
            },
            format="multipart",
            HTTP_X_CSRFTOKEN=client.csrf_token,
        )

    assert response.status_code == 200
    assert response.data == {"draft_only": True, **analysis}
    prompt = generate.call_args.args[1]
    assert expected_text in prompt
    assert "Python and cloud experience" in prompt
    assert generate.call_args.kwargs["timeout"] == 135
    assert AuditEvent.objects.filter(actor=candidate, event_type="ai.resume.analyzed").exists()


def test_resume_analysis_rejects_recruiters_and_unreadable_files():
    recruiter = create_user("resume-recruiter@example.com", User.Role.RECRUITER, recruiter_verified=True)
    client = new_client()
    client.force_authenticate(user=recruiter)
    rejected_role = client.post(
        "/api/v1/candidate/resume/analyze/",
        {"resume": SimpleUploadedFile("resume.pdf", make_text_pdf("Python")), "consent": "true"},
        format="multipart",
        HTTP_X_CSRFTOKEN=client.csrf_token,
    )
    assert rejected_role.status_code == 403

    candidate = create_user("resume-invalid@example.com")
    client.force_authenticate(user=candidate)
    unreadable = client.post(
        "/api/v1/candidate/resume/analyze/",
        {"resume": SimpleUploadedFile("resume.pdf", b"not a PDF"), "consent": "true"},
        format="multipart",
        HTTP_X_CSRFTOKEN=client.csrf_token,
    )
    assert unreadable.status_code == 400
    assert "resume" in unreadable.data["error"]["detail"]


def test_resume_analysis_reports_invalid_provider_schema_without_returning_unverified_data(caplog):
    candidate = create_user("resume-schema@example.com")
    client = new_client()
    client.force_authenticate(user=candidate)
    invalid_analysis = {
        "summary": "Experience supported by the resume.",
        "skills": "Python",
        "experience_highlights": [],
        "job_match": {"matched_requirements": [], "missing_or_unclear_requirements": []},
    }

    with patch("api.views.structured_completion", return_value=invalid_analysis):
        response = client.post(
            "/api/v1/candidate/resume/analyze/",
            {
                "resume": SimpleUploadedFile("resume.pdf", make_text_pdf("Python developer")),
                "consent": "true",
            },
            format="multipart",
            HTTP_X_CSRFTOKEN=client.csrf_token,
        )

    assert response.status_code == 503
    assert "did not match the expected format" in str(response.data["error"]["detail"])
    assert any("invalid resume-analysis fields" in record.message for record in caplog.records)
    assert not AuditEvent.objects.filter(actor=candidate, event_type="ai.resume.analyzed").exists()


def test_resume_analysis_reports_unconfigured_ai_provider():
    candidate = create_user("resume-provider@example.com")
    client = new_client()
    client.force_authenticate(user=candidate)

    with override_settings(AI_API_KEY="", AI_BASE_URL="", AI_MODEL=""):
        response = client.post(
            "/api/v1/candidate/resume/analyze/",
            {
                "resume": SimpleUploadedFile("resume.pdf", make_text_pdf("Python developer")),
                "consent": "true",
            },
            format="multipart",
            HTTP_X_CSRFTOKEN=client.csrf_token,
        )

    assert response.status_code == 503
    assert response.data["error"]["code"] == "ai_unavailable"
    assert not AuditEvent.objects.filter(actor=candidate, event_type="ai.resume.analyzed").exists()
