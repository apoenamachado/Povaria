"""Testes da publicação offline-first: consolidação + API do pacote."""
import hashlib
import io
import json
import tempfile
import zipfile
from datetime import datetime, timezone
from pathlib import Path

from django.core.management import call_command
from django.test import TestCase, override_settings
from django.urls import reverse

from apps.core.consolidacao import consolidar
from apps.pessoas.models import Pessoa
from apps.ritmos.models import Ritmo

CONTEUDO_IMAGEM = b"\xff\xd8\xff imagem falsa do jongo \xff\xd9"


class PublicacaoTestCase(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("loaddata", "dados_iniciais", verbosity=0)

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        raiz = Path(self.tmp.name)
        self.media_root = raiz / "media"
        self.pacote = raiz / "pacote_dados"
        override = override_settings(
            MEDIA_ROOT=self.media_root, PACOTE_DADOS_DIR=self.pacote)
        override.enable()
        self.addCleanup(override.disable)

    def ligar_imagem_falsa_ao_jongo(self):
        arquivo = self.media_root / "ritmos" / "capas" / "jongo.jpg"
        arquivo.parent.mkdir(parents=True)
        arquivo.write_bytes(CONTEUDO_IMAGEM)
        jongo = Ritmo.objects.get(slug="jongo")
        jongo.imagem_capa = "ritmos/capas/jongo.jpg"
        jongo.save()
        return arquivo

    def ler_json(self, nome, pasta=None):
        return json.loads(((pasta or self.pacote) / nome).read_text("utf-8"))


class ConsolidacaoTest(PublicacaoTestCase):
    def test_pacote_completo_com_midia(self):
        self.ligar_imagem_falsa_ao_jongo()
        saida = io.StringIO()
        call_command("consolidar_dados", stdout=saida)

        catalogo = self.ler_json("catalogo.json")
        self.assertEqual(
            [r["slug"] for r in catalogo["ritmos"]],
            ["jongo", "capoeira-angola", "afro-brasileiros"])
        jongo = catalogo["ritmos"][0]
        self.assertEqual(jongo["imagem_capa"], "midia/ritmos/capas/jongo.jpg")
        # Referências por slug: loop -> ritmo, stem -> loop + instrumento.
        loop_jongo = next(l for l in catalogo["loops"]
                          if l["variacao"] == "jongo-do-tamandare")
        stems = [s for s in catalogo["stems"] if s["loop"] == loop_jongo["slug"]]
        self.assertEqual(len(stems), 4)
        slugs_instrumentos = {i["slug"] for i in catalogo["instrumentos"]}
        self.assertTrue(all(s["instrumento"] in slugs_instrumentos for s in stems))

        manifesto = self.ler_json("manifesto.json")
        self.assertRegex(manifesto["versao"], r"^\d{4}\.\d{2}\.\d{2}-[0-9a-f]{8}$")
        self.assertEqual(manifesto["contagens"]["ritmos"], 3)
        self.assertEqual(manifesto["contagens"]["loops"], 9)
        self.assertEqual(manifesto["contagens"]["variacoes"], 9)
        self.assertEqual(manifesto["contagens"]["stems"], 33)
        self.assertEqual(manifesto["contagens"]["midias"], 1)
        self.assertFalse(manifesto["parcial"])
        self.assertEqual(manifesto["midias_ausentes"], [])
        # Hash do catálogo confere com o arquivo.
        bytes_catalogo = (self.pacote / "catalogo.json").read_bytes()
        self.assertEqual(manifesto["catalogo"]["sha256"],
                         hashlib.sha256(bytes_catalogo).hexdigest())
        self.assertEqual(manifesto["catalogo"]["tamanho"], len(bytes_catalogo))
        # Mídia copiada preservando subpastas, com hash e tamanho certos.
        copiada = self.pacote / "midia" / "ritmos" / "capas" / "jongo.jpg"
        self.assertEqual(copiada.read_bytes(), CONTEUDO_IMAGEM)
        entrada = manifesto["midias"][0]
        self.assertEqual(entrada["caminho"], "midia/ritmos/capas/jongo.jpg")
        self.assertEqual(entrada["tamanho"], len(CONTEUDO_IMAGEM))
        self.assertEqual(entrada["sha256"],
                         hashlib.sha256(CONTEUDO_IMAGEM).hexdigest())
        self.assertEqual(manifesto["tamanho_total"],
                         len(bytes_catalogo) + len(CONTEUDO_IMAGEM))

        # Zip ao lado da pasta, com JSONs e mídia na raiz do arquivo.
        caminho_zip = Path(str(self.pacote) + ".zip")
        self.assertTrue(caminho_zip.is_file())
        with zipfile.ZipFile(caminho_zip) as zf:
            nomes = set(zf.namelist())
        self.assertEqual(nomes, {"catalogo.json", "manifesto.json",
                                 "midia/ritmos/capas/jongo.jpg"})
        self.assertIn(manifesto["versao"], saida.getvalue())

    def test_versao_so_muda_quando_conteudo_muda(self):
        dia1 = datetime(2026, 12, 15, tzinfo=timezone.utc)
        dia2 = datetime(2026, 12, 20, tzinfo=timezone.utc)
        primeiro = consolidar(self.pacote, agora=dia1)
        # Mesmo conteúdo em outro dia: mesma versão e mesmo gerado_em.
        segundo = consolidar(self.pacote, agora=dia2)
        self.assertEqual(primeiro["versao"], segundo["versao"])
        self.assertTrue(primeiro["versao"].startswith("2026.12.15-"))
        self.assertEqual(primeiro["gerado_em"], segundo["gerado_em"])
        # Conteúdo mudou: hash (e versão) mudam.
        jongo = Ritmo.objects.get(slug="jongo")
        jongo.descricao += " Texto novo."
        jongo.save()
        terceiro = consolidar(self.pacote, agora=dia2)
        self.assertNotEqual(primeiro["hash_conteudo"], terceiro["hash_conteudo"])
        self.assertTrue(terceiro["versao"].startswith("2026.12.20-"))

    def test_catalogo_deterministico(self):
        consolidar(self.pacote)
        outro = Path(self.tmp.name) / "outro_pacote"
        consolidar(outro)
        self.assertEqual((self.pacote / "catalogo.json").read_bytes(),
                         (outro / "catalogo.json").read_bytes())

    def test_midia_ausente_vira_aviso_sem_quebrar(self):
        capoeira = Ritmo.objects.get(slug="capoeira-angola")
        capoeira.imagem_capa = "ritmos/capas/nao-existe.jpg"
        capoeira.save()
        resultado = consolidar(self.pacote)
        self.assertEqual(resultado["midias_ausentes"],
                         ["midia/ritmos/capas/nao-existe.jpg"])
        catalogo = self.ler_json("catalogo.json")
        capoeira_json = next(r for r in catalogo["ritmos"] if r["slug"] == "capoeira-angola")
        self.assertEqual(capoeira_json["imagem_capa"],
                         "midia/ritmos/capas/nao-existe.jpg")

    def test_sem_midia_so_jsons(self):
        self.ligar_imagem_falsa_ao_jongo()
        call_command("consolidar_dados", "--sem-midia", stdout=io.StringIO())
        self.assertFalse((self.pacote / "midia").exists())
        manifesto = self.ler_json("manifesto.json")
        self.assertFalse(manifesto["midia_incluida"])
        # Manifesto ainda lista a mídia referenciada, com hash da origem.
        self.assertEqual(len(manifesto["midias"]), 1)
        self.assertEqual(manifesto["midias"][0]["sha256"],
                         hashlib.sha256(CONTEUDO_IMAGEM).hexdigest())
        with zipfile.ZipFile(str(self.pacote) + ".zip") as zf:
            self.assertEqual(set(zf.namelist()),
                             {"catalogo.json", "manifesto.json"})

    def test_pacote_parcial_por_ritmo(self):
        jongo = Ritmo.objects.get(slug="jongo")
        afro = Ritmo.objects.get(slug="afro-brasileiros")
        mestra = Pessoa.objects.create(nome="Mestra Teste", slug="mestra-teste")
        mestra.ritmos.add(jongo, afro)
        so_afro = Pessoa.objects.create(nome="Só Afro", slug="so-afro")
        so_afro.ritmos.add(afro)

        call_command("consolidar_dados", "--ritmo", "jongo",
                     stdout=io.StringIO())
        catalogo = self.ler_json("catalogo.json")
        self.assertEqual([r["slug"] for r in catalogo["ritmos"]], ["jongo"])
        self.assertTrue(all(l["ritmo"] == "jongo" for l in catalogo["loops"]))
        # Só os instrumentos usados pelos stems do jongo (4), na
        # única variação dele que ficou (Tamandaré; as de exemplo
        # saíram na v0.41).
        self.assertEqual(len(catalogo["instrumentos"]), 4)
        self.assertEqual(len(catalogo["variacoes"]), 1)
        self.assertEqual(len(catalogo["stems"]), 4)
        # Ficha ligada ao jongo entra (ritmos recortados); a só-afro, não.
        self.assertEqual([p["slug"] for p in catalogo["pessoas"]],
                         ["mestra-teste"])
        self.assertEqual(catalogo["pessoas"][0]["ritmos"], ["jongo"])
        manifesto = self.ler_json("manifesto.json")
        self.assertTrue(manifesto["parcial"])
        self.assertEqual(manifesto["ritmos"], ["jongo"])

    def test_ritmo_inexistente_e_inativo_fora(self):
        with self.assertRaises(ValueError):
            consolidar(self.pacote, ritmos_slugs=["nao-existe"])
        Ritmo.objects.filter(slug="afro-brasileiros").update(ativo=False)
        consolidar(self.pacote)
        catalogo = self.ler_json("catalogo.json")
        self.assertEqual(len(catalogo["ritmos"]), 2)
        self.assertNotIn("afro-brasileiros", [l["ritmo"] for l in catalogo["loops"]])


class ApiPacoteTest(PublicacaoTestCase):
    def test_versao_404_antes_e_200_depois(self):
        resposta = self.client.get(reverse("pacote:versao"))
        self.assertEqual(resposta.status_code, 404)
        self.assertIn("erro", resposta.json())
        self.assertEqual(
            self.client.get(reverse("pacote:catalogo")).status_code, 404)

        self.ligar_imagem_falsa_ao_jongo()
        call_command("consolidar_dados", stdout=io.StringIO())

        resposta = self.client.get(reverse("pacote:versao"))
        self.assertEqual(resposta.status_code, 200)
        dados = resposta.json()
        manifesto = self.ler_json("manifesto.json")
        self.assertEqual(dados["versao"], manifesto["versao"])
        self.assertEqual(dados["contagens"]["ritmos"], 3)
        self.assertEqual(dados["tamanho_total"], manifesto["tamanho_total"])
        self.assertTrue(dados["urls"]["catalogo"].endswith(
            "/api/pacote/catalogo.json"))
        self.assertTrue(dados["urls"]["pacote_zip"].endswith(
            "/api/pacote/pacote.zip"))
        self.assertGreater(dados["tamanho_zip"], 0)
        # ETag: revalidação devolve 304 sem corpo.
        etag = resposta.headers["ETag"]
        self.assertIn("must-revalidate", resposta.headers["Cache-Control"])
        revalidada = self.client.get(reverse("pacote:versao"),
                                     HTTP_IF_NONE_MATCH=etag)
        self.assertEqual(revalidada.status_code, 304)

    def test_downloads_e_midia(self):
        self.ligar_imagem_falsa_ao_jongo()
        call_command("consolidar_dados", stdout=io.StringIO())

        resposta = self.client.get(reverse("pacote:catalogo"))
        self.assertEqual(resposta.status_code, 200)
        catalogo = json.loads(b"".join(resposta.streaming_content))
        self.assertEqual(len(catalogo["ritmos"]), 3)
        self.assertIn("ETag", resposta.headers)

        resposta = self.client.get(reverse("pacote:manifesto"))
        self.assertEqual(resposta.status_code, 200)
        manifesto = json.loads(b"".join(resposta.streaming_content))
        self.assertIn("versao", manifesto)

        resposta = self.client.get(reverse("pacote:pacote-zip"))
        self.assertEqual(resposta.status_code, 200)
        conteudo_zip = b"".join(resposta.streaming_content)
        with zipfile.ZipFile(io.BytesIO(conteudo_zip)) as zf:
            self.assertIn("catalogo.json", zf.namelist())

        resposta = self.client.get(
            "/api/pacote/midia/ritmos/capas/jongo.jpg")
        self.assertEqual(resposta.status_code, 200)
        self.assertEqual(b"".join(resposta.streaming_content),
                         CONTEUDO_IMAGEM)

    def test_midia_bloqueia_path_traversal(self):
        call_command("consolidar_dados", stdout=io.StringIO())
        for url in ("/api/pacote/midia/../catalogo.json",
                    "/api/pacote/midia/..%2Fcatalogo.json",
                    "/api/pacote/midia/%2e%2e%2fmanifesto.json",
                    "/api/pacote/midia/nao-existe.jpg"):
            with self.subTest(url=url):
                self.assertEqual(self.client.get(url).status_code, 404)
