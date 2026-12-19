"""Smoke test do admin: login, listas e formulários principais."""
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase
from django.urls import reverse


class AdminSmokeTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("loaddata", "dados_iniciais", verbosity=0)
        get_user_model().objects.create_superuser(
            username="apoena", email="", password="teste-admin")

    def setUp(self):
        self.client.force_login(get_user_model().objects.get(username="apoena"))

    def test_dados_iniciais(self):
        from apps.instrumentos.models import Instrumento
        from apps.loops.models import Loop
        from apps.ritmos.models import Ritmo, Variacao
        self.assertEqual(Ritmo.objects.count(), 4)
        self.assertEqual(Variacao.objects.count(), 9)
        self.assertEqual(Loop.objects.count(), 9)
        self.assertGreaterEqual(Instrumento.objects.count(), 14)
        jongo = Ritmo.objects.get(slug="jongo")
        tamandare = jongo.variacoes.get(slug="jongo-do-tamandare")
        nomes = [s.instrumento.nome
                 for s in tamandare.loops.first().stems.all()]
        self.assertIn("Candongueiro", nomes)

    def test_paginas_do_admin(self):
        urls = [
            reverse("admin:index"),
            reverse("admin:ritmos_ritmo_changelist"),
            reverse("admin:ritmos_ritmo_add"),
            reverse("admin:ritmos_ritmo_change", args=[1]),
            reverse("admin:ritmos_variacao_changelist"),
            reverse("admin:ritmos_variacao_change", args=[1]),
            reverse("admin:loops_loop_changelist"),
            reverse("admin:loops_loop_change", args=[1]),
            reverse("admin:instrumentos_instrumento_changelist"),
            reverse("admin:pessoas_pessoa_changelist"),
            reverse("admin:grupos_grupo_changelist"),
            reverse("admin:professores_professor_changelist"),
            reverse("admin:espacos_espacocultural_changelist"),
        ]
        for url in urls:
            with self.subTest(url=url):
                self.assertEqual(self.client.get(url).status_code, 200)
