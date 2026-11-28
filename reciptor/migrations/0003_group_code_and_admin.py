import secrets

import django.db.models.deletion
from django.db import migrations, models


def populate_group_codes(apps, schema_editor):
    Group = apps.get_model("reciptor", "Group")
    database = schema_editor.connection.alias

    for group in Group.objects.using(database).filter(group_code__isnull=True).iterator():
        code = secrets.token_hex(5).upper()
        while Group.objects.using(database).filter(group_code=code).exists():
            code = secrets.token_hex(5).upper()
        group.group_code = code
        group.save(using=database, update_fields=["group_code"])


class Migration(migrations.Migration):

    dependencies = [
        ("reciptor", "0002_remove_receipt_ocr_data_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="group",
            name="group_code",
            field=models.CharField(max_length=10, null=True),
        ),
        migrations.RunPython(populate_group_codes, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="group",
            name="group_code",
            field=models.CharField(max_length=10, unique=True),
        ),
        migrations.AddField(
            model_name="group",
            name="admin",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="admin_groups",
                to="reciptor.user",
            ),
        ),
    ]
