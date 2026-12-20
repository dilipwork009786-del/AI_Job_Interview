import os
from pathlib import Path

from dotenv import load_dotenv
from django.core.exceptions import ImproperlyConfigured
from django.core.management.utils import get_random_secret_key

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


def env_bool(name: str, default: bool = False) -> bool:
    return os.getenv(name, str(default)).strip().lower() in {"1", "true", "yes", "on"}


TESTING = env_bool("DJANGO_TESTING")
DEBUG = env_bool("DJANGO_DEBUG", TESTING)
SECRET_KEY = os.getenv("DJANGO_SECRET_KEY")
if not SECRET_KEY:
    if not DEBUG and not TESTING:
        raise ImproperlyConfigured("DJANGO_SECRET_KEY must be configured when DEBUG is disabled.")
    SECRET_KEY = "test-only-secret-key" if TESTING else get_random_secret_key()

ALLOWED_HOSTS = [host.strip() for host in os.getenv("DJANGO_ALLOWED_HOSTS", "127.0.0.1,localhost,testserver").split(",") if host.strip()]

INSTALLED_APPS = [
    "config.apps.MongoAdminConfig",
    "config.apps.MongoAuthConfig",
    "config.apps.MongoContentTypesConfig",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "corsheaders",
    "rest_framework",
    "drf_spectacular",
    "api",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"
TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]
WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

if TESTING:
    DATABASES = {"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}}
else:
    DATABASES = {
        "default": {
            "ENGINE": "django_mongodb_backend",
            "HOST": os.getenv("MONGODB_URI", "mongodb://127.0.0.1:27017"),
            "NAME": os.getenv("MONGODB_NAME", "interviewiq"),
        }
    }

AUTH_USER_MODEL = "api.User"
AUTHENTICATION_BACKENDS = ["django.contrib.auth.backends.ModelBackend"]
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField" if TESTING else "django_mongodb_backend.fields.ObjectIdAutoField"
if not TESTING:
    MIGRATION_MODULES = {
        "admin": "mongo_migrations.admin",
        "auth": "mongo_migrations.auth",
        "contenttypes": "mongo_migrations.contenttypes",
    }
if TESTING:
    MIGRATION_MODULES = {
        "admin": None,
        "auth": None,
        "contenttypes": None,
        "sessions": None,
        "api": None,
    }

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator", "OPTIONS": {"min_length": 12}},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]
PASSWORD_HASHERS = [
    "django.contrib.auth.hashers.Argon2PasswordHasher",
    "django.contrib.auth.hashers.PBKDF2PasswordHasher",
    "django.contrib.auth.hashers.PBKDF2SHA1PasswordHasher",
]

LANGUAGE_CODE = "en-us"
TIME_ZONE = "UTC"
USE_I18N = True
USE_TZ = True
STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"

EMAIL_ENABLED = env_bool("EMAIL_ENABLED")
EMAIL_BACKEND_MODE = os.getenv("EMAIL_BACKEND", "smtp").strip().lower()
if EMAIL_BACKEND_MODE not in {"smtp", "console"}:
    raise ImproperlyConfigured("EMAIL_BACKEND must be either smtp or console.")

if TESTING:
    email_backend = "django.core.mail.backends.locmem.EmailBackend"
    email_options = {}
elif EMAIL_BACKEND_MODE == "console":
    email_backend = "django.core.mail.backends.console.EmailBackend"
    email_options = {}
else:
    email_backend = "django.core.mail.backends.smtp.EmailBackend"
    email_options = {
        "host": os.getenv("EMAIL_HOST", ""),
        "port": int(os.getenv("EMAIL_PORT", "587")),
        "username": os.getenv("EMAIL_HOST_USER") or None,
        "password": os.getenv("EMAIL_HOST_PASSWORD") or None,
        "use_tls": env_bool("EMAIL_USE_TLS", True),
        "use_ssl": env_bool("EMAIL_USE_SSL"),
        "timeout": 10,
    }

MAILERS = {
    "default": {
        "BACKEND": email_backend,
        "OPTIONS": email_options,
    }
}
DEFAULT_FROM_EMAIL = os.getenv("DEFAULT_FROM_EMAIL") or os.getenv("EMAIL_HOST_USER") or "no-reply@example.com"
if EMAIL_ENABLED and not TESTING and EMAIL_BACKEND_MODE == "console" and not DEBUG:
    raise ImproperlyConfigured("The console email backend is allowed only when DJANGO_DEBUG=true.")
email_host = email_options.get("host", "").strip().lower()
email_username = email_options.get("username")
email_password = email_options.get("password")
smtp_is_configured = (
    bool(email_host)
    and email_host != "smtp.example.com"
    and bool(email_username) == bool(email_password)
    and (email_host != "smtp.gmail.com" or bool(email_username and email_password))
)
EMAIL_DELIVERY_CONFIGURED = TESTING or (
    (EMAIL_BACKEND_MODE == "console" and DEBUG)
    or (EMAIL_BACKEND_MODE == "smtp" and smtp_is_configured)
)
PASSWORD_RESET_OTP_TTL_SECONDS = 300
PASSWORD_RESET_RESEND_COOLDOWN_SECONDS = 60
PASSWORD_RESET_CHALLENGE_TTL_SECONDS = 600
PASSWORD_RESET_MAX_ATTEMPTS = 5

FRONTEND_ORIGINS = [origin.strip() for origin in os.getenv("FRONTEND_ORIGINS", "http://127.0.0.1:5173,http://localhost:5173").split(",") if origin.strip()]
CORS_ALLOWED_ORIGINS = FRONTEND_ORIGINS
CORS_ALLOW_CREDENTIALS = True
CSRF_TRUSTED_ORIGINS = FRONTEND_ORIGINS
CSRF_COOKIE_HTTPONLY = False
CSRF_COOKIE_SECURE = not DEBUG
CSRF_FAILURE_VIEW = "config.views.csrf_failure"
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SECURE = not DEBUG
SESSION_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_SAMESITE = "Lax"
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "strict-origin-when-cross-origin"
X_FRAME_OPTIONS = "DENY"
if not DEBUG:
    SECURE_SSL_REDIRECT = True
    SECURE_HSTS_SECONDS = 31536000
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SECURE_HSTS_PRELOAD = True

AI_API_KEY = os.getenv("AI_API_KEY", "")
AI_BASE_URL = os.getenv("AI_BASE_URL", "")
AI_MODEL = os.getenv("AI_MODEL", "")
AI_MODELS = [
    model.strip()
    for model in os.getenv("AI_MODELS", "").split(",")
    if model.strip()
]
if "AI_FALLBACK_MODEL" in os.environ:
    AI_FALLBACK_MODEL = os.getenv("AI_FALLBACK_MODEL", "").strip()
else:
    AI_FALLBACK_MODEL = (
        "gemini-3.5-flash-lite"
        if AI_BASE_URL.lower().startswith("https://generativelanguage.googleapis.com/")
        else ""
    )
AI_FALLBACK_TIMEOUT_SECONDS = int(os.getenv("AI_FALLBACK_TIMEOUT_SECONDS", "45"))
AI_TIMEOUT_SECONDS = int(os.getenv("AI_TIMEOUT_SECONDS", "30"))
AI_QUESTION_TIMEOUT_SECONDS = int(os.getenv("AI_QUESTION_TIMEOUT_SECONDS", "120"))
AI_FEEDBACK_TIMEOUT_SECONDS = int(os.getenv("AI_FEEDBACK_TIMEOUT_SECONDS", "120"))
AI_RESUME_TIMEOUT_SECONDS = int(os.getenv("AI_RESUME_TIMEOUT_SECONDS", "120"))

MEDIA_STORAGE_BACKEND = os.getenv("MEDIA_STORAGE_BACKEND", "local").strip().lower()
MEDIA_ROOT = BASE_DIR / "private_media"
MEDIA_STORAGE_BUCKET = os.getenv("MEDIA_STORAGE_BUCKET", "")
MEDIA_STORAGE_REGION = os.getenv("MEDIA_STORAGE_REGION", "")
MEDIA_SCAN_ENABLED = env_bool("MEDIA_SCAN_ENABLED")
MEDIA_SCAN_HOST = os.getenv("MEDIA_SCAN_HOST", "127.0.0.1")
MEDIA_SCAN_PORT = int(os.getenv("MEDIA_SCAN_PORT", "3310"))
MEDIA_SCAN_TIMEOUT_SECONDS = int(os.getenv("MEDIA_SCAN_TIMEOUT_SECONDS", "15"))
if MEDIA_STORAGE_BACKEND not in {"local", "s3"}:
    raise ImproperlyConfigured("MEDIA_STORAGE_BACKEND must be either local or s3.")
STORAGES = {
    "default": {
        "BACKEND": "django.core.files.storage.FileSystemStorage",
        "OPTIONS": {"location": MEDIA_ROOT},
    },
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
}
if MEDIA_STORAGE_BACKEND == "s3":
    if not MEDIA_STORAGE_BUCKET:
        raise ImproperlyConfigured("MEDIA_STORAGE_BUCKET must be configured when MEDIA_STORAGE_BACKEND=s3.")
    STORAGES["default"] = {
        "BACKEND": "storages.backends.s3.S3Storage",
        "OPTIONS": {
            "bucket_name": MEDIA_STORAGE_BUCKET,
            "region_name": MEDIA_STORAGE_REGION or None,
            "default_acl": "private",
            "querystring_auth": True,
            "file_overwrite": False,
            "location": "interview-media",
            "object_parameters": {
                "ServerSideEncryption": "AES256",
                "CacheControl": "private, no-store",
            },
        },
    }

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": ["rest_framework.authentication.SessionAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "EXCEPTION_HANDLER": "api.exceptions.api_exception_handler",
}
SPECTACULAR_SETTINGS = {
    "TITLE": "InterviewIQ API",
    "DESCRIPTION": "Versioned InterviewIQ API for candidate preparation and human-led recruiting workflows.",
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
    "ENUM_NAME_OVERRIDES": {
        "InterviewSessionStatusEnum": [
            ("in_progress", "In progress"),
            ("completed", "Completed"),
            ("abandoned", "Abandoned"),
        ],
    },
}
