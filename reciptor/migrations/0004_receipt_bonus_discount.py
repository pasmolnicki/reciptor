from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("reciptor", "0003_group_code_and_admin"),
    ]

    operations = [
        migrations.AddField(
            model_name="receipt",
            name="bonus_discount",
            field=models.DecimalField(
                decimal_places=2,
                default=Decimal("0"),
                max_digits=12,
                validators=[MinValueValidator(0)],
            ),
        ),
    ]
