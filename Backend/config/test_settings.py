import os

os.environ["DJANGO_TESTING"] = "1"

from .settings import *

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    *INSTALLED_APPS[3:],
]

DATABASES["default"]["NAME"] = os.getenv("DJANGO_TEST_DB_NAME", ":memory:")
