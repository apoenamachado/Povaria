#!/usr/bin/env python3
"""Gera o povaria-teste.html (arquivo único) a partir do frontend.

Embute CSS, JS (módulos concatenados sem import/export), catálogo e
mídias em base64, com fetch interceptado servindo o pacote embutido.
Base: catálogo/mídias do teste anterior + áudios reais do jongo
(frontend/assets/jongo) e ilustrações aprovadas por Apoena em
2026-12-17 (frontend/assets/ilustracoes). Uso:
python3 tools/gerar-teste.py [saida.html]
"""
import base64, hashlib, json, re, sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
FRONT = RAIZ / "frontend"
ANTERIOR = Path.home() / "workspace/your_files/app-povaria-teste-offline/povaria-teste.html"
SAIDA = Path(sys.argv[1]) if len(sys.argv) > 1 else ANTERIOR

def extrair(html, nome):
    i = html.find(f"const {nome} = ")
    linha = html[i:html.find("\n", i)]
    return json.loads(linha.split("=", 1)[1].strip().rstrip(";"))

anterior = ANTERIOR.read_text(encoding="utf-8")
catalogo = extrair(anterior, "__CATALOGO__")
midias = extrair(anterior, "__MIDIAS__")  # caminho -> base64

# --- Jongo: stems reais (candongueiro, caxambu, tambu), sem chocalho ---
for slug in ("candongueiro", "caxambu", "tambu"):
    dados = (FRONT / f"assets/jongo/audios/{slug}.mp3").read_bytes()
    midias[f"midia/loops/stems/jongo-{slug}.mp3"] = base64.b64encode(dados).decode()
    midias.pop(f"midia/loops/stems/jongo-{slug}.wav", None)
midias.pop("midia/loops/stems/jongo-chocalho.wav", None)

catalogo["stems"] = [s for s in catalogo["stems"]
                     if not (s["loop"] == "jongo-toque-de-referencia" and s["instrumento"] == "chocalho")]
for stem in catalogo["stems"]:
    if stem["loop"] == "jongo-toque-de-referencia":
        stem["audio_stem"] = f"midia/loops/stems/jongo-{stem['instrumento']}.mp3"

# BPM do loop real do jongo: os 3 MP3 têm 4,004 s e o padrão se repete
# a cada 2 s — 8 tempos em 4 s em 4/4 = 120 BPM (inferido da duração e
# dos ataques em 2026-12-17; confirmar com Apoena). A v0.4 saiu com 96.
for loop in catalogo["loops"]:
    if loop["slug"] == "jongo-toque-de-referencia":
        loop["andamento_bpm"] = 120

# --- Ilustrações aprovadas (v0.7, 2026-12-17) ---
# Apoena aprovou ilustrações novas de cada ritmo/instrumento e os
# ícones de favorito/notificações, no padrão flat das referências.
# As imagens originais de referência NÃO entram no app (correção
# dele), nem a foto dos tambores como capa: removidas do pacote.
for caminho in ("midia/ilustracoes/retrato-magenta.jpg",
                "midia/ilustracoes/homem-pandeiro.jpg",
                "midia/ilustracoes/mulher-celular.jpg",
                "midia/instrumentos/tambores-jongo.jpg"):
    midias.pop(caminho, None)

from io import BytesIO
from PIL import Image

def embutir_imagem(origem, caminho, largura_max, qualidade):
    img = Image.open(origem).convert("RGB")
    if img.width > largura_max:
        img = img.resize((largura_max, round(img.height * largura_max / img.width)),
                         Image.LANCZOS)
    buf = BytesIO(); img.save(buf, "JPEG", quality=qualidade, optimize=True)
    midias[caminho] = base64.b64encode(buf.getvalue()).decode()

ILUSTRACOES = FRONT / "assets/ilustracoes"
# Capas dos ritmos (máx. 720px) e imagem de cada instrumento
# (máx. 480px), coração/sino como ícone (máx. 160px).
for ritmo in catalogo["ritmos"]:
    caminho = f"midia/ritmos/{ritmo['slug']}.jpg"
    embutir_imagem(ILUSTRACOES / f"ritmo-{ritmo['slug']}.jpg", caminho, 720, 78)
    ritmo["imagem_capa"] = caminho
for instrumento in catalogo["instrumentos"]:
    caminho = f"midia/instrumentos/{instrumento['slug']}.jpg"
    embutir_imagem(ILUSTRACOES / f"instrumento-{instrumento['slug']}.jpg",
                   caminho, 480, 78)
    instrumento["imagem"] = caminho
embutir_imagem(ILUSTRACOES / "instrumento-icone-favorito.jpg",
               "midia/icones/favorito.jpg", 160, 82)
embutir_imagem(ILUSTRACOES / "instrumento-icone-notificacoes.jpg",
               "midia/icones/notificacoes.jpg", 160, 82)

rhythm = json.loads((FRONT / "assets/jongo/rhythm.json").read_text(encoding="utf-8"))
for ritmo in catalogo["ritmos"]:
    if ritmo["slug"] == "jongo":
        ritmo["descricao"] = rhythm["description"]
        ritmo["historia"] = rhythm["history"]
        ritmo["subgenero"] = "Jongo do Tamandaré"

# Notícias e alertas do painel da Home (estrutura pronta para o
# cadastro no backend: título, texto, imagem, tipo, ativa, ordem,
# link interno p/ tela do app ou externo p/ site).
# Exemplos marcados; a inativa prova que só ativas aparecem.
catalogo["noticias"] = [
    {"slug": "voce-conhece-o-jongo", "tipo": "novidade", "ativa": True, "ordem": 1,
     "exemplo": True, "imagem": "midia/ritmos/jongo.jpg",
     "titulo": "Você conhece o Jongo?",
     "texto": "Tambores, cantos e dança em roda: conheça a história e toque junto.",
     "link": {"tipo": "interno", "destino": "#/ritmo-detalhes/jongo"}},
    {"slug": "saiba-mais-povaria", "tipo": "novidade", "ativa": True, "ordem": 2,
     "exemplo": True, "imagem": "midia/ritmos/samba-de-roda.jpg",
     "titulo": "Saiba mais sobre o App Povaria",
     "texto": "O que é o Povaria, quem faz e o que mudou nas últimas versões.",
     "link": {"tipo": "interno", "destino": "#/sobre"}},
    {"slug": "bem-vindo-povaria", "tipo": "novidade", "ativa": True, "ordem": 3,
     "exemplo": True, "imagem": "midia/ritmos/samba-de-roda.jpg",
     "titulo": "Bem-vindo ao Povaria",
     "texto": "Toque junto com a cultura popular: loops, mestres e espaços de cada ritmo.",
     "link": {"tipo": "interno", "destino": "#/ritmos"}},
    {"slug": "novo-loop-jongo", "tipo": "novidade", "ativa": True, "ordem": 4,
     "exemplo": True, "imagem": "midia/ritmos/jongo.jpg",
     "titulo": "Loop do jongo com tambores reais",
     "texto": "Candongueiro, caxambu e tambu gravados — ajuste o BPM e mute cada tambor.",
     "link": {"tipo": "interno", "destino": "#/ritmo/jongo"}},
    {"slug": "conheca-instrumentos", "tipo": "novidade", "ativa": True, "ordem": 5,
     "exemplo": True, "imagem": "midia/ritmos/capoeira-angola.jpg",
     "titulo": "Conheça os instrumentos",
     "texto": "Berimbau, pandeiro, caxambu e mais: quem ensina e onde comprar.",
     "link": {"tipo": "interno", "destino": "#/instrumentos"}},
    {"slug": "grave-seu-video", "tipo": "novidade", "ativa": True, "ordem": 6,
     "exemplo": True, "imagem": "midia/ritmos/coco.jpg",
     "titulo": "Grave seu vídeo tocando junto",
     "texto": "Entre num ritmo, toque o loop e grave você na roda. Fica em Meus Vídeos.",
     "link": {"tipo": "interno", "destino": "#/meus-videos"}},
    {"slug": "site-jongo-do-cerrado", "tipo": "novidade", "ativa": True, "ordem": 7,
     "exemplo": True, "imagem": "midia/ritmos/jongo.jpg",
     "titulo": "Site do Jongo do Cerrado",
     "texto": "História, galerias, mestres visitantes e mídia do grupo, desde 2014.",
     "link": {"tipo": "externo", "url": "https://povaria.github.io/jongodocerrado/"}},
    {"slug": "aviso-exemplo", "tipo": "alerta", "ativa": True, "ordem": 8,
     "exemplo": True, "imagem": "midia/ritmos/coco.jpg",
     "titulo": "Alerta de exemplo",
     "texto": "Aqui entram avisos e alertas cadastrados por você."},
    {"slug": "noticia-inativa-exemplo", "tipo": "novidade", "ativa": False, "ordem": 9,
     "exemplo": True, "imagem": None,
     "titulo": "Notícia inativa (não aparece)",
     "texto": "Registro desativado de exemplo: não entra no painel nem nas notificações.",
     "link": {"tipo": "interno", "destino": "#/sobre"}},
]

# "Aprender" de cada ritmo (detalhe, após Locais): pessoas/locais de
# EXEMPLO, marcados, sem contato real — trocar pelos cadastros reais.
for ritmo in catalogo["ritmos"]:
    nome = ritmo["nome"]
    ritmo["aprender"] = [
        {"slug": "professor-exemplo", "nome": "Professor(a) de exemplo", "exemplo": True,
         "descricao": f"Aulas e oficinas de {nome.lower()} (registro de exemplo).",
         "cidade": "Cidade de exemplo", "uf": "UF"},
        {"slug": "espaco-exemplo", "nome": "Espaço cultural de exemplo", "exemplo": True,
         "descricao": f"Rodas e vivências de {nome.lower()} (registro de exemplo).",
         "cidade": "Cidade de exemplo", "uf": "UF"},
    ]

# Fichas reais já conhecidas do projeto (sem inventar contato/preço)
catalogo["grupos"] = [{
    "slug": "jongo-do-cerrado", "nome": "Jongo do Cerrado",
    "descricao": "Grupo de estudos do jongo criado em Brasília em 2014, com oficinas, rodas e vivências.",
    "cidade": "Brasília", "uf": "DF", "ritmos": ["jongo"], "ordem": 1, "imagem": None, "contato": "",
}]
catalogo["pessoas"] = [{
    "slug": "mestre-jefinho", "nome": "Mestre Jefinho",
    "descricao": "Mestre de jongo ligado ao Jongo do Tamandaré, já recebido em Brasília pelo Jongo do Cerrado.",
    "cidade": "", "uf": "", "ritmos": ["jongo"], "ordem": 1, "imagem": None, "contato": "",
}]


# Profissionais e lojas DE EXEMPLO (pedido do Apoena, só visualização):
# nomes genéricos, sem contato/preço reais, marcados exemplo=True.
for instrumento in catalogo["instrumentos"]:
    nome = instrumento["nome"]
    instrumento["profissionais"] = [
        {"slug": "professor-exemplo", "nome": "Professor(a) de exemplo", "exemplo": True,
         "descricao": f"Aulas de {nome.lower()} para iniciantes e avançados (registro de exemplo).",
         "detalhes": "Texto de exemplo: aqui entram a trajetória, os horários e o local das aulas quando o cadastro real for feito.",
         "cidade": "Cidade de exemplo", "uf": "UF", "contato": "", "imagem": None, "url": ""},
        {"slug": "espaco-exemplo", "nome": "Espaço cultural de exemplo", "exemplo": True,
         "descricao": f"Oficinas e vivências com {nome.lower()} (registro de exemplo).",
         "detalhes": "Texto de exemplo: aqui entram a programação e como participar quando o cadastro real for feito.",
         "cidade": "Cidade de exemplo", "uf": "UF", "contato": "", "imagem": None, "url": ""},
    ]
    instrumento["lojas"] = [
        {"slug": "artesao-exemplo", "nome": "Artesão(ã) de exemplo", "exemplo": True,
         "descricao": f"Fabrica {nome.lower()} sob encomenda (registro de exemplo).",
         "detalhes": "Texto de exemplo: aqui entram os modelos, prazos e como encomendar quando o cadastro real for feito.",
         "cidade": "Cidade de exemplo", "uf": "UF", "contato": "", "imagem": None, "url": "",
         "produtos": [{"nome": f"{nome} (exemplo)", "preco": "R$ 000 — exemplo",
                       "imagem": instrumento["imagem"],
                       "descricao": "Produto de exemplo, só para visualização."}]},
        {"slug": "loja-exemplo", "nome": "Loja de instrumentos de exemplo", "exemplo": True,
         "descricao": f"Vende {nome.lower()} e acessórios (registro de exemplo).",
         "detalhes": "Texto de exemplo: aqui entram o endereço e o catálogo quando o cadastro real for feito.",
         "cidade": "Cidade de exemplo", "uf": "UF", "contato": "", "imagem": None, "url": "",
         "produtos": [{"nome": f"{nome} (exemplo)", "preco": "R$ 000 — exemplo",
                       "imagem": instrumento["imagem"],
                       "descricao": "Produto de exemplo, só para visualização."}]},
    ]


# --- Ritmo -> Variação -> Loop (v0.17) ---
# Decisão do Apoena: um ritmo com variações/toques dentro, não um
# ritmo por toque. O loop atual de cada ritmo vira a variação
# padrão (mesmo slug de loop, para faixas/vídeos já salvos no
# aparelho continuarem na variação certa). Variações novas usam
# áudios de teste (sintetizados/reaproveitados) e vêm marcadas
# exemplo=True, sem história inventada.
catalogo["variacoes"] = [
    {"slug": "jongo-do-tamandare", "ritmo": "jongo", "nome": "Jongo do Tamandaré",
     "descricao": "Toque com os tambores reais gravados: candongueiro, caxambu e tambu.",
     "historia": "", "ordem": 1, "exemplo": False},
    {"slug": "jongo-carioca", "ritmo": "jongo", "nome": "Jongo Carioca",
     "descricao": "Variação de exemplo: áudio de teste reaproveitado até a gravação própria.",
     "historia": "", "ordem": 2, "exemplo": True},
    {"slug": "jongo-paulista", "ritmo": "jongo", "nome": "Jongo Paulista",
     "descricao": "Variação de exemplo: áudio de teste reaproveitado até a gravação própria.",
     "historia": "", "ordem": 3, "exemplo": True},
    {"slug": "toque-angola", "ritmo": "capoeira-angola", "nome": "Toque Angola",
     "descricao": "O toque da capoeira angola: berimbau, atabaque, pandeiro, agogô e reco-reco.",
     "historia": "", "ordem": 1, "exemplo": False},
    {"slug": "toque-cavalaria", "ritmo": "capoeira-angola", "nome": "Toque Cavalaria",
     "descricao": "Variação de exemplo: loop de teste sintetizado até a gravação própria.",
     "historia": "", "ordem": 2, "exemplo": True},
    {"slug": "toque-iuna", "ritmo": "capoeira-angola", "nome": "Toque Iúna",
     "descricao": "Variação de exemplo: loop de teste sintetizado até a gravação própria.",
     "historia": "", "ordem": 3, "exemplo": True},
    {"slug": "toque-sao-bento", "ritmo": "capoeira-angola", "nome": "Toque São Bento",
     "descricao": "Variação de exemplo: loop de teste sintetizado até a gravação própria.",
     "historia": "", "ordem": 4, "exemplo": True},
    {"slug": "regional", "ritmo": "capoeira-angola", "nome": "Regional",
     "descricao": "Capoeira Regional com berimbau, atabaque, pandeiro e agogô reais, extraídos de reel de André Hosoi (@hosoi_music) — provisório, até a gravação própria. Crédito: André Hosoi (@hosoi_music).",
     "historia": "", "ordem": 5, "exemplo": True, "creditos": "André Hosoi (@hosoi_music) — stems extraídos do reel “O tempo do berimbau — Capoeira Regional · Ritmo em estrelas”, uso provisório aprovado para teste; publicação depende de autorização do autor."},
    {"slug": "samba-de-roda-referencia", "ritmo": "samba-de-roda", "nome": "Toque de referência",
     "descricao": "Viola machete, pandeiro, prato-e-faca, atabaque e chocalho.",
     "historia": "", "ordem": 1, "exemplo": False},
    {"slug": "coco-referencia", "ritmo": "coco", "nome": "Toque de referência",
     "descricao": "Zabumba, pandeiro, ganzá e triângulo.",
     "historia": "", "ordem": 1, "exemplo": False},
]
# Imagem própria da variação (v0.24): campo opcional, vazio por
# ora — sem imagem própria, o card usa a ilustração do ritmo.
for _variacao in catalogo["variacoes"]:
    _variacao.setdefault("imagem", "")
_VARIACAO_PADRAO = {
    "jongo-toque-de-referencia": "jongo-do-tamandare",
    "capoeira-angola-toque-de-referencia": "toque-angola",
    "samba-de-roda-toque-de-referencia": "samba-de-roda-referencia",
    "coco-toque-de-referencia": "coco-referencia",
}
for loop in catalogo["loops"]:
    if loop["slug"] in _VARIACAO_PADRAO:
        loop["variacao"] = _VARIACAO_PADRAO[loop["slug"]]

def _loop_variacao(slug, ritmo, variacao, titulo, bpm, stems, creditos=""):
    """Loop de variação nova reaproveitando stems de teste já
    embutidos (mesmos arquivos, outra combinação/BPM)."""
    existente = next((l for l in catalogo["loops"] if l["slug"] == slug), None)
    if existente is not None:
        if creditos:
            existente["creditos"] = creditos
        return
    catalogo["loops"].append({
        "id": max(l["id"] for l in catalogo["loops"]) + 1,
        "slug": slug, "ritmo": ritmo, "variacao": variacao,
        "titulo": titulo, "andamento_bpm": bpm, "compasso": "4/4",
        "audio_referencia": None, "creditos": creditos, "ordem": 1,
    })
    for ordem, (instrumento, audio) in enumerate(stems, start=1):
        catalogo["stems"].append({
            "loop": slug, "instrumento": instrumento, "funcao": "",
            "audio_stem": audio, "volume_padrao": 0.8,
            "pan_padrao": 0.0, "ordem": ordem,
        })

_CAP = "midia/loops/stems/capoeira-angola-{}"
_loop_variacao("capoeira-cavalaria", "capoeira-angola", "toque-cavalaria",
               "Capoeira — Toque Cavalaria (exemplo)", 120,
               [("berimbau", _CAP.format("berimbau.wav")),
                ("atabaque", _CAP.format("atabaque.wav")),
                ("pandeiro", _CAP.format("pandeiro.wav"))])
_loop_variacao("capoeira-iuna", "capoeira-angola", "toque-iuna",
               "Capoeira — Toque Iúna (exemplo)", 84,
               [("berimbau", _CAP.format("berimbau.wav")),
                ("pandeiro", _CAP.format("pandeiro.wav")),
                ("reco-reco", _CAP.format("reco-reco.wav"))])
_loop_variacao("capoeira-sao-bento", "capoeira-angola", "toque-sao-bento",
               "Capoeira — Toque São Bento (exemplo)", 108,
               [("berimbau", _CAP.format("berimbau.wav")),
                ("atabaque", _CAP.format("atabaque.wav")),
                ("pandeiro", _CAP.format("pandeiro.wav")),
                ("agogo", _CAP.format("agogo.wav"))])
# --- Capoeira Regional: stems reais extraídos de reel (v0.22) ---
# Aprovação dele em 2026-12-18. Ciclo de 4,800 s exatos, BPM 100,
# 4 stems (berimbau, atabaque, pandeiro, agogô) em
# frontend/assets/capoeira-regional/ (README com origem e crédito).
# Provisório até ele gravar; publicação depende de autorização do
# autor André Hosoi (@hosoi_music).
for _inst in ("berimbau", "atabaque", "pandeiro", "agogo"):
    _dados = (FRONT / f"assets/capoeira-regional/{_inst}.mp3").read_bytes()
    midias[f"midia/loops/stems/capoeira-regional-{_inst}.mp3"] = \
        base64.b64encode(_dados).decode()
_REG = "midia/loops/stems/capoeira-regional-{}.mp3"
_loop_variacao("capoeira-regional", "capoeira-angola", "regional",
               "Capoeira — Regional (provisório)", 100,
               [("berimbau", _REG.format("berimbau")),
                ("atabaque", _REG.format("atabaque")),
                ("pandeiro", _REG.format("pandeiro")),
                ("agogo", _REG.format("agogo"))],
               creditos="André Hosoi (@hosoi_music) — stems extraídos do reel “O tempo do berimbau — Capoeira Regional · Ritmo em estrelas”, uso provisório aprovado para teste; publicação depende de autorização do autor.")
_JON = "midia/loops/stems/jongo-{}.mp3"
_loop_variacao("jongo-carioca-loop", "jongo", "jongo-carioca",
               "Jongo Carioca (exemplo)", 112,
               [("caxambu", _JON.format("caxambu")),
                ("candongueiro", _JON.format("candongueiro")),
                ("tambu", _JON.format("tambu"))])
_loop_variacao("jongo-paulista-loop", "jongo", "jongo-paulista",
               "Jongo Paulista (exemplo)", 104,
               [("candongueiro", _JON.format("candongueiro")),
                ("tambu", _JON.format("tambu"))])

# --- Manifesto recalculado ---
lista_midias = []
for caminho in sorted(midias):
    bruto = base64.b64decode(midias[caminho])
    lista_midias.append({"caminho": caminho, "sha256": hashlib.sha256(bruto).hexdigest(),
                         "tamanho": len(bruto)})
cat_json = json.dumps(catalogo, ensure_ascii=False, sort_keys=True)
hash_conteudo = hashlib.sha256((cat_json + "".join(m["sha256"] for m in lista_midias)).encode()).hexdigest()
manifesto = {
    "catalogo": {"arquivo": "catalogo.json",
                 "sha256": hashlib.sha256(cat_json.encode()).hexdigest(),
                 "tamanho": len(cat_json.encode())},
    "contagens": {k: len(catalogo.get(k, [])) for k in
                  ("espacos", "grupos", "instrumentos", "loops", "noticias", "pessoas", "professores", "ritmos", "stems", "variacoes")},
    "gerado_em": "2026-12-17T23:00:00+00:00",
    "hash_conteudo": hash_conteudo,
    "midia_incluida": True,
    "midias": lista_midias,
    "versao": f"2026.12.17-{hash_conteudo[:8]}",
}
manifesto["contagens"]["midias"] = len(lista_midias)

# --- Bundle JS: módulos em ordem de dependência, sem import/export ---
ORDEM = ["src/shared/util.js", "src/shared/config.js",
         "src/shared/avisos.js", "src/shared/microfone.js",
         "src/shared/latencia.js",
         "src/shared/db.js", "src/shared/zip.js",
         "src/modules/desenvolvedor/desenvolvedor.js",
         "src/shared/icones.js", "src/shared/pacote.js",
         "src/modules/app/telas.js", "src/modules/catalogo/catalogo.js",
         "src/modules/videos/videos.js",
         "src/modules/player/player.js", "src/modules/fichas/fichas.js",
         "src/modules/ritmo/ritmo.js", "src/main.js"]
partes = []
for rel in ORDEM:
    codigo = (FRONT / rel).read_text(encoding="utf-8")
    codigo = re.sub(r"^import[\s\S]*?;\s*$", "", codigo, flags=re.M)
    codigo = re.sub(r"^export\s+(?=(?:async\s+)?function|const|let|class)", "", codigo, flags=re.M)
    codigo = re.sub(r"^export\s*\{[^}]*\};?\s*$", "", codigo, flags=re.M)
    partes.append(f"// ---- {rel} ----\n{codigo}")
bundle = "\n".join(partes)
assert "</script" not in bundle.replace("<\\/script", ""), "script fechado literal no bundle"

interceptador = """
// fetch interceptado: o "servidor" é o próprio arquivo (pacote embutido).
const __fetchOriginal = window.fetch ? window.fetch.bind(window) : async () => { throw new Error('sem rede'); };
window.fetch = async (entrada, opcoes) => {
  const url = String(entrada?.url || entrada);
  const json = (obj) => new Response(JSON.stringify(obj),
    { headers: { "Content-Type": "application/json" } });
  if (url.includes("/api/pacote/versao/") || url.endsWith("manifesto.json"))
    return json(__MANIFESTO__);
  if (url.endsWith("catalogo.json")) return json(__CATALOGO__);
  const m = url.match(/api\\/pacote\\/(midia\\/.+)$/);
  if (m && __MIDIAS__[decodeURIComponent(m[1])]) {
    const caminho = decodeURIComponent(m[1]);
    const tipo = caminho.endsWith(".mp3") ? "audio/mpeg"
      : caminho.endsWith(".jpg") ? "image/jpeg" : "audio/wav";
    const bin = atob(__MIDIAS__[caminho]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Response(new Blob([bytes], { type: tipo }),
      { headers: { "Content-Type": tipo } });
  }
  return __fetchOriginal(entrada, opcoes);
};
"""

html = (FRONT / "index.html").read_text(encoding="utf-8")
css = (FRONT / "src/shared/styles.css").read_text(encoding="utf-8")
html = html.replace('<link rel="stylesheet" href="src/shared/styles.css">',
                    f"<style>\n{css}\n</style>")
html = html.replace('<link rel="manifest" href="manifest.webmanifest">\n', "")
html = html.replace('<link rel="icon" href="icons/icon.svg" type="image/svg+xml">\n', "")
# Mídias como data URI em tempo de execução (a partir do base64 já
# embutido, sem dobrar o tamanho): é assim que <img>/<audio> carregam
# dentro do WebView em file://, sem servidor e sem caminho relativo.
embutido = """
window.__POVARIA_CATALOGO__ = __CATALOGO__;
window.__POVARIA_MIDIAS__ = {};
for (const [caminho, b64] of Object.entries(__MIDIAS__)) {
  const tipo = caminho.endsWith(".mp3") ? "audio/mpeg"
    : caminho.endsWith(".jpg") || caminho.endsWith(".jpeg") ? "image/jpeg"
    : caminho.endsWith(".png") ? "image/png" : "audio/wav";
  window.__POVARIA_MIDIAS__[caminho] = `data:${tipo};base64,${b64}`;
}
"""
script = ("<script>\n"
          f"const __CATALOGO__ = {json.dumps(catalogo, ensure_ascii=False)};\n"
          f"const __MANIFESTO__ = {json.dumps(manifesto, ensure_ascii=False)};\n"
          f"const __MIDIAS__ = {json.dumps(midias)};\n"
          f"{embutido}\n{interceptador}\n{bundle}\n</script>")
# Encoder MP3 (lamejs, v0.13) embutido: Exportar Áudio gera MP3 de
# verdade offline, sem rede. ~156 KB minificados.
lame = (FRONT / "vendor/lame.min.js").read_text(encoding="utf-8")
assert "</script" not in lame, "script fechado literal no lamejs"
html = html.replace('<script src="vendor/lame.min.js"></script>',
                    f"<script>\n{lame}\n</script>")
html = html.replace('<script type="module" src="src/main.js"></script>', script)
SAIDA.write_text(html, encoding="utf-8")
print(f"{SAIDA} {SAIDA.stat().st_size} bytes; midias={len(midias)} versao={manifesto['versao']}")
