from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("ritmos", "0002_variacao"),
    ]

    operations = [
        migrations.AddField(
            model_name="variacao",
            name="imagem",
            field=models.ImageField(
                blank=True,
                help_text="Opcional (v0.24): sem imagem própria, o app usa a ilustração do ritmo nos cards da variação.",
                null=True,
                upload_to="variacoes/",
                verbose_name="imagem própria da variação",
            ),
        ),
    ]
