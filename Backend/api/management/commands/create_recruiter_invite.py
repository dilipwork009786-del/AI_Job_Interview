import secrets
from datetime import timedelta

from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from api.models import RecruiterInvitation
from api.security import token_digest


class Command(BaseCommand):
    help = "Create a single-use recruiter signup invitation and print its code once."

    def add_arguments(self, parser):
        parser.add_argument("--days", type=int, default=7)

    def handle(self, *args, **options):
        days = options["days"]
        if days < 1 or days > 30:
            raise CommandError("--days must be between 1 and 30.")
        code = secrets.token_urlsafe(32)
        RecruiterInvitation.objects.create(
            code_hash=token_digest(code, "recruiter-invite"),
            expires_at=timezone.now() + timedelta(days=days),
        )
        self.stdout.write("Recruiter invitation (shown once):")
        self.stdout.write(code)
