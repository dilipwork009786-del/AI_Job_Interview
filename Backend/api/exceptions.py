from rest_framework.views import exception_handler


def api_exception_handler(exc, context):
    response = exception_handler(exc, context)
    if response is None:
        return None

    status_code = response.status_code
    detail_code = getattr(response.data, "code", None)
    if isinstance(response.data, dict):
        detail_code = response.data.get("code") or getattr(response.data.get("detail"), "code", detail_code)
    response.data = {
        "error": {
            "code": "validation_error" if status_code == 400 else detail_code or "request_error",
            "detail": response.data,
        }
    }
    return response
