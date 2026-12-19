# Ritmo -> Variação -> Loop (v0.17): o campo texto Loop.variacao
# vira FK para ritmos.Variacao, criando uma variação por loop a
# partir do texto que já existia (nada se perde).

import django.db.models.deletion
from django.db import migrations, models
from django.utils.text import slugify


def criar_variacoes(apps, schema_editor):
    Loop = apps.get_model("loops", "Loop")
    Variacao = apps.get_model("ritmos", "Variacao")
    for loop in Loop.objects.select_related("ritmo").all():
        nome = (loop.variacao_texto or "").strip() or "Toque de referência"
        slug = slugify(nome) or "referencia"
        variacao, _ = Variacao.objects.get_or_create(
            ritmo=loop.ritmo, slug=slug,
            defaults={"nome": nome, "ordem": loop.ordem},
        )
        loop.variacao = variacao
        loop.save(update_fields=["variacao"])


class Migration(migrations.Migration):

    dependencies = [
        ("loops", "0001_initial"),
        ("ritmos", "0002_variacao"),
    ]

    operations = [
        migrations.RenameField(
            model_name="loop", old_name="variacao", new_name="variacao_texto",
        ),
        migrations.AddField(
            model_name="loop",
            name="variacao",
            field=models.ForeignKey(
                help_text="Toque/variação do ritmo a que este loop pertence "
                          "(Ritmo -> Variação -> Loop).",
                null=True,
                on_delete=django.db.models.deletion.PROTECT,
                related_name="loops",
                to="ritmos.variacao",
                verbose_name="variação",
            ),
        ),
        migrations.RunPython(criar_variacoes, migrations.RunPython.noop),
        migrations.RemoveField(model_name="loop", name="variacao_texto"),
        migrations.AlterField(
            model_name="loop",
            name="variacao",
            field=models.ForeignKey(
                help_text="Toque/variação do ritmo a que este loop pertence "
                          "(Ritmo -> Variação -> Loop).",
                on_delete=django.db.models.deletion.PROTECT,
                related_name="loops",
                to="ritmos.variacao",
                verbose_name="variação",
            ),
        ),
    ]
