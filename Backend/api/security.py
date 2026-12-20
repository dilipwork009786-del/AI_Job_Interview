import hashlib
import hmac
import math
import secrets
import time
from datetime import timedelta

from django.conf import settings
from django.db import IntegrityError
from django.db.models import F
from django.utils import timezone
from rest_framework.exceptions import Throttled

from .models import RateLimitWindow


def token_digest(value: str, purpose: str) -> str:
    return hmac.new(
        settings.SECRET_KEY.encode("utf-8"),
        f"{purpose}:{value}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()


def generate_otp() -> str:
    return f"{secrets.randbelow(900_000) + 100_000:06d}"


def enforce_rate_limit(scope: str, identity: str, limit: int, window_seconds: int) -> None:
    now = timezone.now()
    bucket = math.floor(time.time() / window_seconds)
    key = token_digest(f"{scope}:{identity}:{bucket}", "rate-limit")
    try:
        _, created = RateLimitWindow.objects.get_or_create(
            bucket_key=key,
            defaults={
                "count": 1,
                "expires_at": now + timedelta(seconds=window_seconds),
            },
        )
    except IntegrityError:
        created = False

    if not created:
        updated = RateLimitWindow.objects.filter(
            bucket_key=key,
            count__lt=limit,
        ).update(count=F("count") + 1)
        if not updated:
            raise Throttled(detail="Too many requests. Please wait before trying again.")


def client_address(request) -> str:
    return request.META.get("REMOTE_ADDR", "unknown")
