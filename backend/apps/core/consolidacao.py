"""Consolidação offline-first do catálogo do App Povaria.

Coleta apenas cadastros ativos e gera um pacote de dados autossuficiente:

    <destino>/
        catalogo.json     # todos os dados, referências por slug
        manifesto.json    # versão, contagens, hashes e tamanhos
        midia/...         # cópia das mídias referenciadas (subpastas preservadas)
    <destino>.zip         # o mesmo pacote, zipado, ao lado da pasta

O app baixa ``api/pacote/versao/``, compara a versão/hash com o que já tem
no aparelho e só baixa o pacote novo se o conteúdo mudou.

Decisões de formato:

- Referências entre entidades são por ``slug`` (loop -> ritmo, stem ->
  loop + instrumento, fichas -> ritmos). O modelo ``Loop`` não tem slug,
  então o catálogo deriva um slug determinístico do título (com sufixo
  ``-<pk>`` só em caso de colisão) e também inclui o ``id``.
- Caminhos de mídia no catálogo são relativos ao pacote: ``midia/<caminho>``
  (ou ``None`` quando não há arquivo). O caminho interno preserva o
  ``upload_to`` original, ex.: ``midia/ritmos/capas/jongo.jpg``.
- O JSON é determinístico: listas ordenadas (ordem, nome/título, slug),
  chaves ordenadas, sem carimbos de criação/atualização. O mesmo banco
  gera os mesmos bytes de ``catalogo.json``.
- A versão é ``AAAA.MM.DD-<hash8>``, onde o hash cobre o catálogo e o
  SHA-256 de cada mídia. Se o conteúdo não mudou desde a consolidação
  anterior no mesmo destino, a versão (e o ``gerado_em``) anteriores são
  reutilizados — a versão só muda quando o conteúdo muda, mesmo que o
  comando rode em outro dia.
- ``tamanho_total`` do manifesto = ``catalogo.json`` + mídias incluídas
  no pacote (o manifesto não conta o próprio tamanho nem o do zip).
- Mídia referenciada mas ausente no disco não quebra a consolidação:
  entra em ``midias_ausentes`` no manifesto e o catálogo mantém o
  caminho esperado.
- Com ``incluir_midia=False`` (``--sem-midia``) o pacote leva só os dois
  JSONs e o zip só com eles; o manifesto ainda lista as mídias
  referenciadas com tamanho/hash (lidos da origem) e marca
  ``midia_incluida: false``. A versão é a mesma do pacote completo,
  pois o hash de conteúdo não depende da cópia.
- Pacote parcial (``ritmos_slugs``): só os ritmos pedidos, seus loops e
  stems ativos, os instrumentos usados por esses stems e as fichas
  (pessoas, grupos, professores, espaços) ligadas a esses ritmos — nas
  fichas, a lista de ritmos é recortada para os ritmos do pacote.
"""
import hashlib
import json
import os
import shutil
import zipfile
from datetime import datetime, timezone
from pathlib import Path

from django.conf import settings
from django.utils.text import slugify

from apps.espacos.models import EspacoCultural
from apps.grupos.models import Grupo
from apps.instrumentos.models import Instrumento
from apps.loops.models import InstrumentoDoLoop, Loop
from apps.pessoas.models import Pessoa
from apps.professores.models import Professor
from apps.ritmos.models import Ritmo, Variacao

NOME_CATALOGO = "catalogo.json"
NOME_MANIFESTO = "manifesto.json"
PASTA_MIDIA = "midia"


# ---------------------------------------------------------------------------
# Coleta do catálogo
# ---------------------------------------------------------------------------

def _caminho_midia(campo):
    """Caminho relativo ao pacote ('midia/...') ou None se não há arquivo."""
    nome = getattr(campo, "name", "") or ""
    nome = nome.replace("\\", "/").lstrip("/")
    return f"{PASTA_MIDIA}/{nome}" if nome else None


def _registrar_midia(midias, caminho):
    if caminho:
        midias.add(caminho)
    return caminho


def _ficha(obj, ritmos_permitidos, midias):
    """Serializa pessoa/grupo/professor/espaço (mesma estrutura)."""
    slugs = sorted(
        r.slug for r in obj.ritmos.all()
        if r.ativo and (ritmos_permitidos is None or r.slug in ritmos_permitidos)
    )
    return {
        "nome": obj.nome,
        "slug": obj.slug,
        "descricao": obj.descricao,
        "cidade": obj.cidade,
        "uf": obj.uf,
        "contato": obj.contato,
        "imagem": _registrar_midia(midias, _caminho_midia(obj.imagem)),
        "ritmos": slugs,
        "ordem": obj.ordem,
    }


def coletar_catalogo(ritmos_slugs=None):
    """Monta o catálogo (só ativos) e o conjunto de mídias referenciadas.

    Retorna ``(catalogo, midias)``: dict pronto para JSON e conjunto de
    caminhos ``midia/...``. Levanta ``ValueError`` se algum slug pedido
    não existir ou estiver inativo.
    """
    parcial = ritmos_slugs is not None
    permitidos = None
    if parcial:
        permitidos = set(ritmos_slugs)
        encontrados = set(
            Ritmo.objects.filter(slug__in=permitidos, ativo=True)
            .values_list("slug", flat=True)
        )
        faltando = sorted(permitidos - encontrados)
        if faltando:
            raise ValueError(
                "Ritmo(s) inexistente(s) ou inativo(s): " + ", ".join(faltando)
            )

    midias = set()

    ritmos_qs = Ritmo.objects.filter(ativo=True)
    if parcial:
        ritmos_qs = ritmos_qs.filter(slug__in=permitidos)
    ritmos = list(ritmos_qs.order_by("ordem", "nome", "slug"))
    slugs_ritmos = {r.slug for r in ritmos}

    variacoes = list(
        Variacao.objects.filter(ativo=True, ritmo__in=ritmos)
        .select_related("ritmo")
        .order_by("ritmo__ordem", "ritmo__nome", "ordem", "nome", "pk")
    )

    loops = list(
        Loop.objects.filter(ativo=True, ritmo__in=ritmos,
                            variacao__in=variacoes)
        .select_related("ritmo", "variacao")
        .order_by("ritmo__ordem", "ritmo__nome", "ordem", "titulo", "pk")
    )
    # Slug derivado do título, único dentro do catálogo.
    slug_do_loop = {}
    usados = set()
    for loop in loops:
        base = slugify(loop.titulo) or f"loop-{loop.pk}"
        slug = base
        if slug in usados:
            slug = f"{base}-{loop.pk}"
        usados.add(slug)
        slug_do_loop[loop.pk] = slug

    stems = list(
        InstrumentoDoLoop.objects.filter(
            ativo=True, loop__in=loops, instrumento__ativo=True
        )
        .select_related("loop", "instrumento")
        .order_by("loop__ritmo__ordem", "loop__ordem", "ordem",
                  "instrumento__nome", "pk")
    )

    if parcial:
        instrumentos_qs = Instrumento.objects.filter(
            ativo=True, pk__in={s.instrumento_id for s in stems}
        )
    else:
        instrumentos_qs = Instrumento.objects.filter(ativo=True)
    instrumentos = list(instrumentos_qs.order_by("ordem", "nome", "slug"))

    def fichas(modelo):
        qs = modelo.objects.filter(ativo=True).prefetch_related("ritmos")
        if parcial:
            qs = qs.filter(ritmos__slug__in=slugs_ritmos).distinct()
        return [
            _ficha(obj, slugs_ritmos if parcial else None, midias)
            for obj in qs.order_by("ordem", "nome", "slug")
        ]

    catalogo = {
        "ritmos": [
            {
                "nome": r.nome,
                "slug": r.slug,
                "descricao": r.descricao,
                "historia": r.historia,
                "territorio": r.territorio,
                "matriz": r.matriz,
                "patrimonio": r.patrimonio,
                "imagem_capa": _registrar_midia(
                    midias, _caminho_midia(r.imagem_capa)),
                "ordem": r.ordem,
            }
            for r in ritmos
        ],
        "instrumentos": [
            {
                "nome": i.nome,
                "slug": i.slug,
                "descricao": i.descricao,
                "detalhes": i.detalhes,
                "imagem": _registrar_midia(midias, _caminho_midia(i.imagem)),
                "link_aprender": i.link_aprender,
                "link_comprar": i.link_comprar,
                "ordem": i.ordem,
            }
            for i in instrumentos
        ],
        "variacoes": [
            {
                "slug": v.slug,
                "ritmo": v.ritmo.slug,
                "nome": v.nome,
                "descricao": v.descricao,
                "historia": v.historia,
                # Imagem própria opcional (v0.24); sem ela, o app
                # usa a ilustração do ritmo.
                "imagem": _registrar_midia(midias, _caminho_midia(v.imagem)),
                "ordem": v.ordem,
            }
            for v in variacoes
        ],
        "loops": [
            {
                "id": loop.pk,
                "slug": slug_do_loop[loop.pk],
                "ritmo": loop.ritmo.slug,
                "titulo": loop.titulo,
                "andamento_bpm": loop.andamento_bpm,
                "compasso": loop.compasso,
                "variacao": loop.variacao.slug,
                "audio_referencia": _registrar_midia(
                    midias, _caminho_midia(loop.audio_referencia)),
                "creditos": loop.creditos,
                "ordem": loop.ordem,
            }
            for loop in loops
        ],
        "stems": [
            {
                "loop": slug_do_loop[s.loop_id],
                "instrumento": s.instrumento.slug,
                "funcao": s.funcao,
                "audio_stem": _registrar_midia(
                    midias, _caminho_midia(s.audio_stem)),
                "volume_padrao": s.volume_padrao,
                "pan_padrao": s.pan_padrao,
                "ordem": s.ordem,
            }
            for s in stems
        ],
        "pessoas": fichas(Pessoa),
        "grupos": fichas(Grupo),
        "professores": fichas(Professor),
        "espacos": fichas(EspacoCultural),
    }
    return catalogo, midias


# ---------------------------------------------------------------------------
# Hashes e mídia
# ---------------------------------------------------------------------------

def _sha256_bytes(dados):
    return hashlib.sha256(dados).hexdigest()


def _copiar_e_hashear(origem, destino=None):
    """SHA-256 e tamanho de um arquivo; copia para destino se dado."""
    h = hashlib.sha256()
    tamanho = 0
    saida = None
    try:
        if destino is not None:
            destino.parent.mkdir(parents=True, exist_ok=True)
            saida = open(destino, "wb")
        with open(origem, "rb") as entrada:
            for bloco in iter(lambda: entrada.read(1024 * 256), b""):
                h.update(bloco)
                tamanho += len(bloco)
                if saida:
                    saida.write(bloco)
    finally:
        if saida:
            saida.close()
    return h.hexdigest(), tamanho


def _processar_midias(midias, media_root, pasta_pacote, incluir_midia):
    """Copia (opcional) e hasheia as mídias referenciadas.

    Retorna ``(lista, ausentes)``: entradas {caminho, tamanho, sha256}
    ordenadas por caminho e caminhos referenciados sem arquivo no disco
    (ou fora de MEDIA_ROOT).
    """
    media_root = Path(media_root).resolve()
    lista, ausentes = [], []
    for caminho in sorted(midias):
        relativo = caminho[len(PASTA_MIDIA) + 1:]
        origem = (media_root / relativo).resolve()
        if not origem.is_relative_to(media_root) or not origem.is_file():
            ausentes.append(caminho)
            continue
        destino = pasta_pacote / caminho if incluir_midia else None
        sha256, tamanho = _copiar_e_hashear(origem, destino)
        lista.append({"caminho": caminho, "tamanho": tamanho, "sha256": sha256})
    return lista, ausentes


# ---------------------------------------------------------------------------
# Consolidação
# ---------------------------------------------------------------------------

def _json_bytes(obj):
    texto = json.dumps(obj, ensure_ascii=False, indent=2, sort_keys=True)
    return (texto + "\n").encode("utf-8")


def _manifesto_anterior(destino):
    try:
        return json.loads((destino / NOME_MANIFESTO).read_text("utf-8"))
    except (OSError, ValueError):
        return None


def consolidar(destino, ritmos_slugs=None, incluir_midia=True,
               media_root=None, agora=None):
    """Gera o pacote em ``destino`` e o zip ao lado (``<destino>.zip``).

    Retorna o manifesto (dict) acrescido de ``pasta``, ``zip`` e
    ``tamanho_zip`` — essas três chaves não vão para o manifesto.json.
    """
    destino = Path(destino).expanduser()
    if not destino.is_absolute():
        destino = Path.cwd() / destino
    destino = destino.resolve()
    media_root = Path(media_root or settings.MEDIA_ROOT)
    proibidos = {Path("/"), Path(settings.BASE_DIR).resolve(),
                 media_root.resolve()}
    if destino in proibidos:
        raise ValueError(f"Destino inseguro para o pacote: {destino}")
    if destino.exists() and not destino.is_dir():
        raise ValueError(f"Destino existe e não é pasta: {destino}")

    catalogo, midias = coletar_catalogo(ritmos_slugs)
    catalogo_bytes = _json_bytes(catalogo)
    catalogo_sha = _sha256_bytes(catalogo_bytes)

    # Monta numa pasta temporária vizinha e só troca no fim: um pacote
    # anterior válido nunca fica pela metade se algo falhar no caminho.
    destino.parent.mkdir(parents=True, exist_ok=True)
    staging = destino.parent / f".{destino.name}.tmp-{os.getpid()}"
    if staging.exists():
        shutil.rmtree(staging)
    staging.mkdir(parents=True)
    try:
        lista_midias, ausentes = _processar_midias(
            midias, media_root, staging, incluir_midia)

        h = hashlib.sha256()
        h.update(catalogo_bytes)
        for entrada in lista_midias:
            h.update(entrada["caminho"].encode("utf-8"))
            h.update(bytes.fromhex(entrada["sha256"]))
        for caminho in ausentes:
            h.update(b"ausente:")
            h.update(caminho.encode("utf-8"))
        hash_conteudo = h.hexdigest()

        agora = agora or datetime.now(timezone.utc)
        anterior = _manifesto_anterior(destino)
        if anterior and anterior.get("hash_conteudo") == hash_conteudo \
                and anterior.get("versao"):
            # Conteúdo igual: mantém versão e data da consolidação original.
            versao = anterior["versao"]
            gerado_em = anterior.get("gerado_em") or agora.isoformat()
        else:
            versao = f"{agora:%Y.%m.%d}-{hash_conteudo[:8]}"
            gerado_em = agora.isoformat()

        contagens = {chave: len(catalogo[chave]) for chave in catalogo}
        contagens["midias"] = len(lista_midias)
        tamanho_midias = sum(e["tamanho"] for e in lista_midias)
        manifesto = {
            "versao": versao,
            "gerado_em": gerado_em,
            "hash_conteudo": hash_conteudo,
            "parcial": ritmos_slugs is not None,
            "ritmos": sorted(ritmos_slugs) if ritmos_slugs else None,
            "midia_incluida": incluir_midia,
            "contagens": contagens,
            "catalogo": {
                "arquivo": NOME_CATALOGO,
                "tamanho": len(catalogo_bytes),
                "sha256": catalogo_sha,
            },
            "midias": lista_midias,
            "midias_ausentes": ausentes,
            "tamanho_total": len(catalogo_bytes)
            + (tamanho_midias if incluir_midia else 0),
        }

        (staging / NOME_CATALOGO).write_bytes(catalogo_bytes)
        (staging / NOME_MANIFESTO).write_bytes(_json_bytes(manifesto))

        caminho_zip = destino.parent / f"{destino.name}.zip"
        zip_tmp = destino.parent / f".{destino.name}.zip.tmp-{os.getpid()}"
        arquivos = sorted(
            p.relative_to(staging).as_posix()
            for p in staging.rglob("*") if p.is_file()
        )
        with zipfile.ZipFile(zip_tmp, "w", zipfile.ZIP_DEFLATED) as zf:
            for nome in arquivos:
                # Data fixa: zip reproduzível para o mesmo conteúdo.
                info = zipfile.ZipInfo(nome, date_time=(1980, 1, 1, 0, 0, 0))
                info.compress_type = zipfile.ZIP_DEFLATED
                info.external_attr = 0o644 << 16
                zf.writestr(info, (staging / nome).read_bytes())
        os.replace(zip_tmp, caminho_zip)

        if destino.exists():
            shutil.rmtree(destino)
        os.replace(staging, destino)
    finally:
        if staging.exists():
            shutil.rmtree(staging)

    return {
        **manifesto,
        "pasta": str(destino),
        "zip": str(caminho_zip),
        "tamanho_zip": caminho_zip.stat().st_size,
    }
