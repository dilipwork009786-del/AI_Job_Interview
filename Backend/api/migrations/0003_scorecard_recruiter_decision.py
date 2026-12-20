from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("api", "0002_candidatesetup_discoverable_to_recruiters"),
    ]

    operations = [
        migrations.AddField(
            model_name="scorecard",
            name="recruiter_decision",
            field=models.CharField(
                choices=[
                    ("undecided", "Undecided"),
                    ("selected", "Selected"),
                    ("rejected", "Rejected"),
                    ("on_hold", "On hold"),
                ],
                default="undecided",
                max_length=16,
            ),
        ),
    ]
