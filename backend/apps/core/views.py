"""API pública de leitura do pacote de dados offline-first.

Sem login: o app consulta ``api/pacote/versao/`` (resposta pequena, com
ETag), compara com o que já tem no aparelho e só baixa catalogo.json /
pacote.zip / mídias quando a versão muda. Serve os arquivos gerados por
``python manage.py consolidar_dados`` na pasta ``PACOTE_DADOS_DIR``
(o zip fica ao lado dela, ``<pasta>.zip``).
"""
import hashlib
import json
from pathlib import Path

from django.conf import settings
from django.http import FileResponse, HttpResponse, JsonResponse
from django.urls import reverse
from django.views.decorators.http import require_safe

from .consolidacao import NOME_CATALOGO, NOME_MANIFESTO, PASTA_MIDIA

# versao/catalogo/manifesto: revalidar sempre (ETag evita rebaixar o corpo).
CACHE_REVALIDAR = "public, max-age=0, must-revalidate"
# zip/mídias: podem ficar em cache por um dia; o ETag cobre a troca.
CACHE_ARQUIVO = "public, max-age=86400"


def _pasta_pacote():
    return Path(settings.PACOTE_DADOS_DIR)


def _ler_manifesto():
    try:
        return json.loads(
            (_pasta_pacote() / NOME_MANIFESTO).read_text("utf-8"))
    except (OSError, ValueError):
        return None


def _sem_pacote():
    return JsonResponse(
        {"erro": "Nenhum pacote de dados consolidado ainda. "
                 "Rode: python manage.py consolidar_dados"},
        status=404,
    )


def _etag(valor):
    return f'"{valor}"'


def _nao_modificado(request, etag):
    """304 se o If-None-Match do cliente já tem esta versão."""
    candidatos = [t.strip().removeprefix("W/")
                  for t in request.headers.get("If-None-Match", "").split(",")]
    if etag in candidatos or "*" in candidatos:
        resposta = HttpResponse(status=304)
        resposta["ETag"] = etag
        return resposta
    return None


def _servir_arquivo(request, caminho, etag, cache, nome_download=None):
    if not caminho.is_file():
        return _sem_pacote()
    resposta304 = _nao_modificado(request, etag)
    if resposta304:
        resposta304["Cache-Control"] = cache
        return resposta304
    resposta = FileResponse(open(caminho, "rb"), as_attachment=bool(nome_download),
                            filename=nome_download or caminho.name)
    resposta["ETag"] = etag
    resposta["Cache-Control"] = cache
    return resposta


def _etag_arquivo(caminho, manifesto=None):
    """ETag estável: hash do manifesto quando conhecido, senão stat."""
    if manifesto and manifesto.get("hash_conteudo"):
        return _etag(manifesto["hash_conteudo"])
    st = caminho.stat()
    return _etag(f"{st.st_size}-{st.st_mtime_ns}")


@require_safe
def versao(request):
    """GET api/pacote/versao/ — manifesto resumido + URLs de download."""
    manifesto = _ler_manifesto()
    if manifesto is None:
        return _sem_pacote()
    etag = _etag(manifesto.get("hash_conteudo", manifesto.get("versao", "")))
    resposta304 = _nao_modificado(request, etag)
    if resposta304:
        resposta304["Cache-Control"] = CACHE_REVALIDAR
        return resposta304

    pasta = _pasta_pacote()
    caminho_zip = pasta.parent / f"{pasta.name}.zip"
    dados = {
        "versao": manifesto.get("versao"),
        "gerado_em": manifesto.get("gerado_em"),
        "hash_conteudo": manifesto.get("hash_conteudo"),
        "parcial": manifesto.get("parcial", False),
        "ritmos": manifesto.get("ritmos"),
        "midia_incluida": manifesto.get("midia_incluida", True),
        "contagens": manifesto.get("contagens", {}),
        "tamanho_total": manifesto.get("tamanho_total"),
        "tamanho_zip": caminho_zip.stat().st_size
        if caminho_zip.is_file() else None,
        "urls": {
            "catalogo": request.build_absolute_uri(reverse("pacote:catalogo")),
            "manifesto": request.build_absolute_uri(reverse("pacote:manifesto")),
            "pacote_zip": request.build_absolute_uri(reverse("pacote:pacote-zip")),
        },
    }
    resposta = JsonResponse(dados)
    resposta["ETag"] = etag
    resposta["Cache-Control"] = CACHE_REVALIDAR
    return resposta


@require_safe
def catalogo(request):
    """GET api/pacote/catalogo.json"""
    manifesto = _ler_manifesto()
    caminho = _pasta_pacote() / NOME_CATALOGO
    if manifesto is None or not caminho.is_file():
        return _sem_pacote()
    sha = (manifesto.get("catalogo") or {}).get("sha256")
    etag = _etag(sha) if sha else _etag_arquivo(caminho)
    return _servir_arquivo(request, caminho, etag, CACHE_REVALIDAR)


@require_safe
def manifesto(request):
    """GET api/pacote/manifesto.json"""
    caminho = _pasta_pacote() / NOME_MANIFESTO
    if not caminho.is_file():
        return _sem_pacote()
    etag = _etag(hashlib.sha256(caminho.read_bytes()).hexdigest())
    return _servir_arquivo(request, caminho, etag, CACHE_REVALIDAR)


@require_safe
def pacote_zip(request):
    """GET api/pacote/pacote.zip"""
    pasta = _pasta_pacote()
    caminho = pasta.parent / f"{pasta.name}.zip"
    manifesto = _ler_manifesto()
    if manifesto is None or not caminho.is_file():
        return _sem_pacote()
    nome = f"pacote-povaria-{manifesto.get('versao', 'atual')}.zip"
    return _servir_arquivo(request, caminho, _etag_arquivo(caminho, manifesto),
                           CACHE_ARQUIVO, nome_download=nome)


@require_safe
def midia(request, caminho):
    """GET api/pacote/midia/<caminho> — mídia do pacote, sem traversal."""
    raiz = (_pasta_pacote() / PASTA_MIDIA).resolve()
    alvo = (raiz / caminho).resolve()
    if not alvo.is_relative_to(raiz) or not alvo.is_file():
        return JsonResponse({"erro": "Mídia não encontrada no pacote."},
                            status=404)
    manifesto = _ler_manifesto() or {}
    relativo = f"{PASTA_MIDIA}/{alvo.relative_to(raiz).as_posix()}"
    entrada = next((m for m in manifesto.get("midias", [])
                    if m.get("caminho") == relativo), None)
    etag = _etag(entrada["sha256"]) if entrada else _etag_arquivo(alvo)
    return _servir_arquivo(request, alvo, etag, CACHE_ARQUIVO)
