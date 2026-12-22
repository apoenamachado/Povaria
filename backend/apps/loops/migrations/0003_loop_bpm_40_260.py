"""BPM do loop limitado a 40-260 (v0.52)."""
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("loops", "0002_loop_variacao_fk")]
    operations = [
        migrations.AlterField(
            model_name="loop",
            name="andamento_bpm",
            field=models.PositiveIntegerField(
                default=96,
                help_text="Entre 40 e 260 BPM.",
                validators=[MinValueValidator(40), MaxValueValidator(260)],
                verbose_name="andamento (BPM)",
            ),
        ),
    ]
