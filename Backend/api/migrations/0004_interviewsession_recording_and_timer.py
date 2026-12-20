from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("api", "0003_scorecard_recruiter_decision"),
    ]

    operations = [
        migrations.AddField(
            model_name="interviewsession",
            name="recording",
            field=models.JSONField(default=dict),
        ),
        migrations.AddField(
            model_name="interviewsession",
            name="duration_minutes",
            field=models.PositiveSmallIntegerField(default=20),
        ),
        migrations.AddField(
            model_name="interviewsession",
            name="has_started",
            field=models.BooleanField(default=False),
        ),
        migrations.AddField(
            model_name="interviewsession",
            name="paused_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="interviewsession",
            name="paused_duration_seconds",
            field=models.PositiveIntegerField(default=0),
        ),
    ]
