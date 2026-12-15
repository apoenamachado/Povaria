"""Consolida o catálogo ativo num pacote de dados offline-first.

Exemplos:
    python manage.py consolidar_dados
    python manage.py consolidar_dados --sem-midia
    python manage.py consolidar_dados --ritmo jongo --ritmo coco \\
        --saida /tmp/pacote-jongo-coco
    python manage.py consolidar_dados --ritmo jongo,coco

Sem ``--saida``, usa o setting ``PACOTE_DADOS_DIR``. O zip é gerado ao
lado da pasta do pacote (``<pasta>.zip``). Com ``--sem-midia`` o pacote
e o zip levam só catalogo.json + manifesto.json (o manifesto continua
listando as mídias referenciadas com tamanho e SHA-256).
"""
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from apps.core.consolidacao import consolidar


def _formatar_tamanho(n):
    for unidade in ("B", "KB", "MB", "GB"):
        if n < 1024 or unidade == "GB":
            return f"{n:.0f} {unidade}" if unidade == "B" else f"{n:.1f} {unidade}"
        n /= 1024


class Command(BaseCommand):
    help = "Gera o pacote de dados offline (catalogo.json, manifesto.json, mídias e zip)."

    def add_arguments(self, parser):
        parser.add_argument(
            "--saida", default=None,
            help="Pasta do pacote (padrão: setting PACOTE_DADOS_DIR).")
        parser.add_argument(
            "--sem-midia", action="store_true",
            help="Não copia as mídias; pacote e zip só com os JSONs.")
        parser.add_argument(
            "--ritmo", action="append", default=[], metavar="SLUG",
            help="Pacote parcial só com este ritmo (repetível; "
                 "aceita lista separada por vírgula).")

    def handle(self, *args, **options):
        slugs = []
        for item in options["ritmo"]:
            slugs.extend(s.strip() for s in item.split(",") if s.strip())
        destino = options["saida"] or settings.PACOTE_DADOS_DIR
        try:
            resultado = consolidar(
                destino,
                ritmos_slugs=slugs or None,
                incluir_midia=not options["sem_midia"],
            )
        except ValueError as exc:
            raise CommandError(str(exc)) from exc

        c = resultado["contagens"]
        tipo = ("parcial (" + ", ".join(resultado["ritmos"]) + ")"
                if resultado["parcial"] else "completo")
        self.stdout.write(self.style.SUCCESS(
            f"Pacote {tipo} consolidado — versão {resultado['versao']}"))
        self.stdout.write(
            "Contagens: "
            + ", ".join(f"{k}={v}" for k, v in c.items()))
        self.stdout.write(
            f"Catálogo: {_formatar_tamanho(resultado['catalogo']['tamanho'])}"
            f" | pacote: {_formatar_tamanho(resultado['tamanho_total'])}"
            f" | zip: {_formatar_tamanho(resultado['tamanho_zip'])}")
        if resultado["midias_ausentes"]:
            self.stdout.write(self.style.WARNING(
                f"Aviso: {len(resultado['midias_ausentes'])} mídia(s) "
                "referenciada(s) ausente(s) no disco: "
                + ", ".join(resultado["midias_ausentes"])))
        self.stdout.write(f"Pasta: {resultado['pasta']}")
        self.stdout.write(f"Zip:   {resultado['zip']}")
