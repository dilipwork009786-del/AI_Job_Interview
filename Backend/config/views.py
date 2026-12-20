from django.http import JsonResponse


def csrf_failure(request, reason=""):
    return JsonResponse(
        {"error": {"code": "csrf_failed", "detail": "The request could not be verified. Refresh the page and try again."}},
        status=403,
    )
