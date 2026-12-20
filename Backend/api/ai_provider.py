import json
import logging
import re
import socket
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from django.conf import settings
from rest_framework.exceptions import APIException


logger = logging.getLogger(__name__)

AI_PROVIDER_503_RETRIES = 1
AI_PROVIDER_503_RETRY_DELAY_SECONDS = 1
EMAIL_PATTERN = re.compile(r"\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b", re.IGNORECASE)
PHONE_PATTERN = re.compile(r"(?<!\w)(?:\+?\d{1,3}[-.\s]?)?(?:\(\d{3}\)|\d{3})[-.\s]?\d{3}[-.\s]?\d{4}(?!\w)")


class AIServiceUnavailable(APIException):
    status_code = 503
    default_detail = "AI assistance is temporarily unavailable. Check the backend service logs and try again."
    default_code = "ai_unavailable"


class _TransientAIServiceUnavailable(AIServiceUnavailable):
    pass


def sanitize_ai_input(text: str) -> str:
    text = EMAIL_PATTERN.sub("[email removed]", text)
    return PHONE_PATTERN.sub("[phone removed]", text)


def _request_completion(model: str, system_prompt: str, user_prompt: str, request_timeout: int) -> dict:
    payload = json.dumps({
        "model": model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "response_format": {"type": "json_object"},
    }).encode("utf-8")
    request = Request(
        f"{settings.AI_BASE_URL.rstrip('/')}/chat/completions",
        data=payload,
        headers={
            "Authorization": f"Bearer {settings.AI_API_KEY}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        for attempt in range(AI_PROVIDER_503_RETRIES + 1):
            try:
                with urlopen(request, timeout=request_timeout) as response:
                    response_body = json.loads(response.read())
                break
            except HTTPError as error:
                if error.code == 503 and attempt < AI_PROVIDER_503_RETRIES:
                    logger.warning("AI provider returned HTTP 503; retrying once.")
                    time.sleep(AI_PROVIDER_503_RETRY_DELAY_SECONDS)
                    continue
                raise
    except HTTPError as error:
        logger.warning("AI provider returned HTTP status %s.", error.code)
        if error.code in {401, 403}:
            detail = "The AI provider rejected the configured credentials. Check AI_API_KEY."
        elif error.code == 404:
            detail = "The AI provider endpoint or model was not found. Check AI_BASE_URL and AI_MODEL."
        elif error.code == 429:
            detail = "The AI provider rate limit or quota was reached. Check the provider account."
        elif error.code == 400:
            detail = "The AI provider rejected the request (HTTP 400). Verify the model and endpoint support JSON chat completions."
        elif error.code in {408, 504}:
            detail = f"The AI provider timed out (HTTP {error.code}). Try again or check the provider status."
        elif 500 <= error.code < 600:
            detail = f"The AI provider returned a server error (HTTP {error.code}). Try again later or check the provider status."
        else:
            detail = f"The AI provider rejected the request (HTTP {error.code}). Check the provider configuration and status."
        if error.code in {404, 408, 429, 500, 502, 503, 504}:
            raise _TransientAIServiceUnavailable(detail) from None
        raise AIServiceUnavailable(detail) from None
    except (TimeoutError, socket.timeout):
        logger.warning(
            "AI provider request timed out (payload_bytes=%s, timeout_seconds=%s).",
            len(payload),
            request_timeout,
        )
        raise _TransientAIServiceUnavailable("The AI provider request timed out. Please try again.") from None
    except URLError as error:
        if isinstance(error.reason, (TimeoutError, socket.timeout)):
            logger.warning(
                "AI provider request timed out (payload_bytes=%s, timeout_seconds=%s).",
                len(payload),
                request_timeout,
            )
            raise _TransientAIServiceUnavailable("The AI provider request timed out. Please try again.") from None
        logger.warning("AI provider connection failed.")
        raise AIServiceUnavailable("Could not connect to the AI provider. Check AI_BASE_URL and backend network access.") from None
    except json.JSONDecodeError:
        logger.warning("AI provider returned invalid JSON.")
        raise AIServiceUnavailable("The AI provider returned an invalid response. Check AI_BASE_URL and AI_MODEL compatibility.") from None

    try:
        content = response_body["choices"][0]["message"]["content"]
        result = json.loads(content)
    except (KeyError, IndexError, TypeError, json.JSONDecodeError):
        logger.warning("AI provider returned an unexpected response shape.")
        raise AIServiceUnavailable("The AI provider returned an unsupported response. Check AI_BASE_URL and AI_MODEL compatibility.") from None
    if not isinstance(result, dict):
        raise AIServiceUnavailable("The AI provider returned an unsupported response. Check AI_BASE_URL and AI_MODEL compatibility.")
    return result


def structured_completion(system_prompt: str, user_prompt: str, *, timeout: int | None = None) -> dict:
    if not settings.AI_API_KEY or not settings.AI_BASE_URL or not settings.AI_MODEL:
        raise AIServiceUnavailable("AI assistance is not configured. Check AI_API_KEY, AI_BASE_URL, and AI_MODEL in the backend environment.")

    request_timeout = timeout if timeout is not None else settings.AI_TIMEOUT_SECONDS
    configured_models = getattr(settings, "AI_MODELS", [])
    if not configured_models:
        configured_models = [settings.AI_MODEL]

    models = []
    for model in configured_models:
        if model and model not in models:
            models.append(model)

    fallback_model = getattr(settings, "AI_FALLBACK_MODEL", "")
    if fallback_model and fallback_model not in models:
        models.append(fallback_model)

    for index, model in enumerate(models):
        model_timeout = request_timeout
        if index:
            model_timeout = min(request_timeout, settings.AI_FALLBACK_TIMEOUT_SECONDS)
        try:
            return _request_completion(model, system_prompt, user_prompt, model_timeout)
        except _TransientAIServiceUnavailable:
            if index < len(models) - 1:
                logger.warning(
                    "AI model unavailable; trying the next configured model.",
                    extra={"unavailable_model": model, "next_model": models[index + 1]},
                )
                continue
            raise

    raise AIServiceUnavailable()
