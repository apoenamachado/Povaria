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
     "exemplo": True, "imagem": "midia/ritmos/afro-brasileiros.jpg",
     "titulo": "Saiba mais sobre o App Povaria",
     "texto": "O que é o Povaria, quem faz e o que mudou nas últimas versões.",
     "link": {"tipo": "interno", "destino": "#/sobre"}},
    {"slug": "bem-vindo-povaria", "tipo": "novidade", "ativa": True, "ordem": 3,
     "exemplo": True, "imagem": "midia/ritmos/capoeira-angola.jpg",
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
     "exemplo": True, "imagem": "midia/ritmos/jongo.jpg",
     "titulo": "Grave seu vídeo tocando junto",
     "texto": "Entre num ritmo, toque o loop e grave você na roda. Fica em Meus Vídeos.",
     "link": {"tipo": "interno", "destino": "#/meus-videos"}},
    {"slug": "site-jongo-do-cerrado", "tipo": "novidade", "ativa": True, "ordem": 7,
     "exemplo": True, "imagem": "midia/ritmos/jongo.jpg",
     "titulo": "Site do Jongo do Cerrado",
     "texto": "História, galerias, mestres visitantes e mídia do grupo, desde 2014.",
     "link": {"tipo": "externo", "url": "https://povaria.github.io/jongodocerrado/"}},
    {"slug": "aviso-exemplo", "tipo": "alerta", "ativa": True, "ordem": 8,
     "exemplo": True, "imagem": "midia/ritmos/afro-brasileiros.jpg",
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


# --- Lojas reais enviadas por Apoena (2026-12-19) ---
# Dados públicos conferidos nos links enviados e em busca pública
# em 2026-12-19. Ele enviará propostas comerciais a essas lojas:
# NÃO são parceiras confirmadas. Preço só onde o site mostra
# (Busca Longe); nas outras, "consultar na loja". Sem contato
# inventado: contato só o público do site da Busca Longe.
# Instituto Tambor: site não entregou texto legível na conferência;
# dados de busca pública (fundado em 2008 por Luiz Poeira, Vila
# Sônia/SP, fabricação artesanal, cursos e acervo de tambores).
# Instrumentos Pilado: só o perfil do Instagram foi enviado; busca
# pública indica loja de instrumentos musicais em Planaltina/DF,
# sem produtos/preços públicos conferidos.
catalogo["lojas"] = [
    {"slug": "instituto-tambor", "nome": "Instituto Tambor", "real": True,
     "descricao": "Fabricação artesanal de instrumentos de percussão, cursos de percussão afro-brasileira e acervo de tambores brasileiros, africanos e indígenas.",
     "detalhes": "Fundado em 2008 por Luiz Poeira, referência na construção artesanal de tambores sob encomenda, peça a peça, e em práticas educativas que conectam música, ancestralidade e memória.",
     "cidade": "São Paulo", "uf": "SP", "contato": "", "imagem": None,
     "url": "https://www.institutotambor.com.br/",
     "instrumentos": ["candongueiro", "caxambu", "tambu", "atabaque", "zabumba"],
     "produtos": [
         {"nome": "Tambores artesanais sob encomenda", "preco": "Consultar na loja",
          "descricao": "Tambores feitos um a um, sob medida para cada músico."},
         {"nome": "Cursos de percussão afro-brasileira", "preco": "Consultar na loja",
          "descricao": "Cursos online e presenciais, segundo a divulgação do Instituto."},
     ]},
    {"slug": "contemporanea-musical", "nome": "Contemporânea Musical", "real": True,
     "descricao": "Empresa de percussão com linhas próprias de instrumentos e peles, catálogo e rede de onde comprar.",
     "detalhes": "O site apresenta a Contemporânea como a maior empresa de percussão da América Latina, com linhas de instrumentos, estilos musicais, peles, catálogo e loja própria.",
     "cidade": "", "uf": "", "contato": "", "imagem": None,
     "url": "https://contemporaneamusical.com.br/",
     "instrumentos": ["pandeiro", "atabaque", "agogo", "reco-reco", "ganza", "triangulo", "zabumba", "chocalho"],
     "produtos": [
         {"nome": "Pandeiro Contemporânea", "preco": "Consultar na loja",
          "descricao": "Linha de pandeiros da marca; modelos e preços no site."},
         {"nome": "Instrumentos de percussão e peles", "preco": "Consultar na loja",
          "descricao": "Catálogo completo de instrumentos e peles no site da empresa."},
     ]},
    {"slug": "busca-longe", "nome": "Busca Longe Instrumentos", "real": True,
     "descricao": "Instrumentos profissionais para capoeira e percussão, de fabricação própria: atabaques, berimbau, agogô, pandeiro, reco-reco, alfaias, capas e acessórios.",
     "detalhes": "Loja em Santana, São Paulo, aberta de segunda a sexta, das 9h às 18h, segundo o site. Preços abaixo conferidos na página inicial em 19/12/2026 e podem mudar.",
     "cidade": "São Paulo", "uf": "SP",
     "contato": "Telefone (11) 3796-7982 · WhatsApp (11) 98439-6918 · buscalonge@gmail.com",
     "imagem": None, "url": "https://www.buscalonge.com/",
     "instrumentos": ["atabaque", "berimbau", "agogo", "pandeiro", "reco-reco"],
     "produtos": [
         {"nome": "Agogô de Castanha", "preco": "R$ 145,00",
          "descricao": "Agogô de castanha da fabricação da loja."},
         {"nome": "Atabaque tradicional pequeno (75 cm)", "preco": "R$ 1.090,00",
          "descricao": "Atabaque tradicional pequeno, ideal para tocar sentado, segundo o site."},
         {"nome": "Atabaque tradicional de corda com afinação em cunha", "preco": "R$ 1.200,00",
          "descricao": "Atabaque tradicional de corda, afinação em cunha."},
         {"nome": "Caxixi duplo", "preco": "R$ 210,00",
          "descricao": "Caxixi duplo para a bateria da capoeira."},
     ]},
    {"slug": "instrumentos-pilado", "nome": "Instrumentos Pilado", "real": True,
     "descricao": "Loja de instrumentos musicais em Planaltina, no Distrito Federal, com perfil no Instagram.",
     "detalhes": "Cadastro a partir do perfil enviado: produtos, preços e encomendas devem ser consultados direto no perfil da loja.",
     "cidade": "Planaltina", "uf": "DF", "contato": "@instrumentos_pilado no Instagram",
     "imagem": None, "url": "https://www.instagram.com/instrumentos_pilado",
     "instrumentos": [],
     "produtos": [
         {"nome": "Instrumentos musicais", "preco": "Consultar na loja",
          "descricao": "Confira os instrumentos disponíveis no perfil da loja."},
     ]},
]

# --- Informações dos ritmos completadas da Wikipedia (2026-12-19) ---
# Fontes: pt.wikipedia.org/wiki/Jongo, en.wikipedia.org/wiki/
# Capoeira_Angola, pt.wikipedia.org/wiki/Samba_de_roda e
# pt.wikipedia.org/wiki/Coco_(dança). Textos resumidos com as
# próprias palavras; mestres/grupos só os que a fonte sustenta.
_INFO_RITMOS = {
    "jongo": {
        "descricao": "Dança afro-brasileira do Sudeste, também chamada caxambu, corimá, tambu ou batuque: roda com tambores consagrados, cantos em pontos de desafio e um casal dançando no centro.",
        "historia": "Trazido por africanos bantus escravizados, o jongo se formou nas fazendas de café do Vale do Paraíba e do Sudeste, com pontos cantados em metáfora e desafio entre jongueiros. A roda, com um casal ao centro e a umbigada, guarda símbolos de ancestralidade: o fogo afina os tambores e ilumina os antepassados. No Rio, o Morro da Serrinha virou referência, com o Jongo da Serrinha e Mestre Darcy levando a dança a palcos e oficinas a partir dos anos 1970. O jongo influenciou a formação do samba carioca e foi registrado como Patrimônio Cultural Imaterial do Brasil pelo IPHAN.",
        "territorio": "Vale do Paraíba e Sudeste (RJ, SP, MG e ES)",
        "patrimonio": "Patrimônio Cultural Imaterial do Brasil (IPHAN)",
        "fonte": "Wikipedia — Jongo", "fonte_url": "https://pt.wikipedia.org/wiki/Jongo",
    },
    "capoeira-angola": {
        "descricao": "Estilo tradicional da capoeira, jogo baixo, lento e ritual, comandado pela bateria de berimbaus, atabaque, pandeiros, agogô e reco-reco.",
        "historia": "A capoeira angola guarda as formas mais antigas do jogo, de matriz africana. Mestre Pastinha (Vicente Ferreira Pastinha, 1889–1981) organizou e preservou essa tradição em Salvador: em 1941 assumiu o centro que viraria o Centro Esportivo de Capoeira Angola, formalizou a bateria e formou discípulos como Mestre João Grande e Mestre João Pequeno. Do outro lado, Mestre Bimba criou a Capoeira Regional, mais atlética — os dois estilos seguem como as grandes tradições da capoeira.",
        "territorio": "Salvador e Recôncavo Baiano, espalhada pelo Brasil e pelo mundo",
        "patrimonio": "Patrimônio imaterial do Brasil (IPHAN, 2008)",
        "fonte": "Wikipedia — Capoeira Angola", "fonte_url": "https://en.wikipedia.org/wiki/Capoeira_Angola",
    },
    "samba-de-roda": {
        "descricao": "Forma ancestral do samba, nascida no Recôncavo Baiano: uma pessoa samba no meio da roda enquanto o grupo canta, bate palmas e toca prato-e-faca, pandeiro, ganzá e viola.",
        "historia": "Com primeiros registros na década de 1860 e elementos desde o século XVII, o samba de roda é matriz do samba urbano carioca e do samba rural baiano. Divide-se em samba chula, em que a dança começa depois da poesia cantada, e samba corrido, em que todos sambam com canto alternado entre solistas e coro. Ligado ao culto aos orixás e caboclos e à capoeira, foi registrado como patrimônio imaterial pelo IPHAN em 2005 e reconhecido pela UNESCO como obra-prima do patrimônio oral e imaterial da humanidade. Dona Edith do Prato, de Santo Amaro, é nome histórico do prato-e-faca.",
        "territorio": "Recôncavo Baiano (BA)",
        "patrimonio": "Patrimônio imaterial do Brasil (IPHAN, 2005) e da humanidade (UNESCO)",
        "fonte": "Wikipedia — Samba de roda", "fonte_url": "https://pt.wikipedia.org/wiki/Samba_de_roda",
    },
    "coco": {
        "descricao": "Manifestação do litoral e do sertão nordestino, com canto, poesia, dança de roda e sapateado de tamancos marcando a cadência, ao som de ganzá, pandeiro, triângulo e bombo.",
        "historia": "O coco nasceu no século XVIII nos engenhos de açúcar da antiga Capitania de Pernambuco — hoje Pernambuco, Alagoas e Paraíba — do encontro do batuque angolano-conguense com bailados indígenas. Dançado em pares, fileiras ou círculos nas festas populares, o repicar dos tamancos imita o barulho do coco sendo quebrado e funciona quase como um quinto instrumento, junto das palmas. Na Paraíba, grupos como o Coco de Roda Novo Quilombo mantêm a brincadeira com bombo, caixa, ganzá e triângulo.",
        "territorio": "Litoral e sertão do Nordeste (PE, AL, PB e vizinhanças)",
        "patrimonio": "",
        "fonte": "Wikipedia — Coco (dança)", "fonte_url": "https://pt.wikipedia.org/wiki/Coco_(dan%C3%A7a)",
    },
}
for _ritmo in catalogo["ritmos"]:
    _info = _INFO_RITMOS.get(_ritmo["slug"])
    if _info:
        _ritmo.update(_info)

# Título do ritmo (v0.38, pedido dele): "Capoeira Angola" passa a
# ser só "Capoeira" em todas as telas; slug e o conteúdo sobre a
# angola nas informações continuam como estão.
for _ritmo in catalogo["ritmos"]:
    if _ritmo["slug"] == "capoeira-angola":
        _ritmo["nome"] = "Capoeira"

catalogo["pessoas"] += [
    {"slug": "mestre-darcy", "nome": "Mestre Darcy",
     "descricao": "Darcy Monteiro, do Morro da Serrinha (RJ), dedicou-se a partir dos anos 1970 à difusão e recriação do jongo em palcos, centros culturais e oficinas.",
     "cidade": "Rio de Janeiro", "uf": "RJ", "ritmos": ["jongo"], "ordem": 2, "imagem": None, "contato": ""},
    {"slug": "mestre-pastinha", "nome": "Mestre Pastinha",
     "descricao": "Vicente Ferreira Pastinha (1889–1981), codificador da capoeira angola e fundador do Centro Esportivo de Capoeira Angola, em Salvador.",
     "cidade": "Salvador", "uf": "BA", "ritmos": ["capoeira-angola"], "ordem": 1, "imagem": None, "contato": ""},
    {"slug": "mestre-bimba", "nome": "Mestre Bimba",
     "descricao": "Criador da Capoeira Regional, o outro grande estilo da capoeira, ao lado da angola de Mestre Pastinha.",
     "cidade": "Salvador", "uf": "BA", "ritmos": ["capoeira-angola"], "ordem": 2, "imagem": None, "contato": ""},
    {"slug": "dona-edith-do-prato", "nome": "Dona Edith do Prato",
     "descricao": "Nome histórico do samba de roda de Santo Amaro (BA), conhecida por tocar batendo a faca no prato.",
     "cidade": "Santo Amaro", "uf": "BA", "ritmos": ["samba-de-roda"], "ordem": 1, "imagem": None, "contato": ""},
]
catalogo["grupos"] += [
    {"slug": "jongo-da-serrinha", "nome": "Jongo da Serrinha",
     "descricao": "Comunidade jongueira do Morro da Serrinha, no Rio de Janeiro, referência histórica do jongo.",
     "cidade": "Rio de Janeiro", "uf": "RJ", "ritmos": ["jongo"], "ordem": 2, "imagem": None, "contato": ""},
    {"slug": "centro-esportivo-capoeira-angola", "nome": "Centro Esportivo de Capoeira Angola",
     "descricao": "Escola de Mestre Pastinha em Salvador, marco da organização e preservação da capoeira angola.",
     "cidade": "Salvador", "uf": "BA", "ritmos": ["capoeira-angola"], "ordem": 1, "imagem": None, "contato": ""},
    {"slug": "vozes-da-purificacao", "nome": "Vozes da Purificação",
     "descricao": "Coral que gravou sambas de roda com Dona Edith do Prato, em sua maioria de domínio público.",
     "cidade": "Santo Amaro", "uf": "BA", "ritmos": ["samba-de-roda"], "ordem": 1, "imagem": None, "contato": ""},
    {"slug": "coco-novo-quilombo", "nome": "Coco de Roda Novo Quilombo",
     "descricao": "Grupo paraibano de coco de roda, com bombo, caixa e ganzá — em algumas regiões, também triângulo.",
     "cidade": "", "uf": "PB", "ritmos": ["coco"], "ordem": 1, "imagem": None, "contato": ""},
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
    {"slug": "angola", "ritmo": "capoeira-angola", "nome": "Angola",
     "descricao": "Capoeira Angola lenta, a 68 BPM, com berimbau, atabaque, pandeiro e agogô reais, extraídos de reel de André Hosoi (@hosoi_music) — provisório, até a gravação própria. O ciclo tem 2 voltas, para a frase inteira do berimbau. Crédito: André Hosoi (@hosoi_music).",
     "historia": "", "ordem": 2, "exemplo": False, "creditos": "André Hosoi (@hosoi_music) — stems extraídos do reel de Capoeira Angola a 68 BPM (DhIXCEztlax), uso provisório aprovado para teste; publicação depende de autorização do autor."},
    {"slug": "toque-angola", "ritmo": "capoeira-angola", "nome": "Toque Angola",
     "descricao": "O toque da capoeira angola: berimbau, atabaque, pandeiro, agogô e reco-reco. Loop de teste até a gravação própria.",
     "historia": "", "ordem": 3, "exemplo": True},
    {"slug": "toque-cavalaria", "ritmo": "capoeira-angola", "nome": "Toque Cavalaria",
     "descricao": "Loop de teste sintetizado até a gravação própria.",
     "historia": "", "ordem": 4, "exemplo": True},
    {"slug": "toque-iuna", "ritmo": "capoeira-angola", "nome": "Toque Iúna",
     "descricao": "Loop de teste sintetizado até a gravação própria.",
     "historia": "", "ordem": 5, "exemplo": True},
    {"slug": "toque-sao-bento", "ritmo": "capoeira-angola", "nome": "Toque São Bento",
     "descricao": "Loop de teste sintetizado até a gravação própria.",
     "historia": "", "ordem": 6, "exemplo": True},
    {"slug": "regional", "ritmo": "capoeira-angola", "nome": "Regional",
     "descricao": "Capoeira Regional com berimbau, atabaque, pandeiro e agogô reais, extraídos de reel de André Hosoi (@hosoi_music) — provisório, até a gravação própria. Crédito: André Hosoi (@hosoi_music).",
     "historia": "", "ordem": 1, "exemplo": False, "creditos": "André Hosoi (@hosoi_music) — stems extraídos do reel “O tempo do berimbau — Capoeira Regional · Ritmo em estrelas”, uso provisório aprovado para teste; publicação depende de autorização do autor."},
    {"slug": "samba-de-roda-referencia", "ritmo": "samba-de-roda", "nome": "Toque de referência",
     "descricao": "Viola machete, pandeiro, prato-e-faca, atabaque e chocalho. Áudio de teste até a gravação própria.",
     "historia": "", "ordem": 1, "exemplo": True},
    {"slug": "coco-referencia", "ritmo": "coco", "nome": "Toque de referência",
     "descricao": "Zabumba, pandeiro, ganzá e triângulo. Áudio de teste até a gravação própria.",
     "historia": "", "ordem": 1, "exemplo": True},
]
# Imagem própria da variação (v0.24): campo opcional, vazio por
# ora — sem imagem própria, o card usa a ilustração do ritmo.
for _variacao in catalogo["variacoes"]:
    _variacao.setdefault("imagem", "")

# --- Imagens novas do jongo (v0.37) ---
# Ilustrações refeitas a partir das fotos enviadas por Apoena e
# aprovadas por ele em 2026-12-19 ("Pode usar essas mesmo"), com o
# Jongo Carioca refeito deixando as mãos simples e artísticas.
_NOVAS_JONGO = ILUSTRACOES / "novas-jongo"
embutir_imagem(_NOVAS_JONGO / "previa-ritmo-jongo-v036.jpg",
               "midia/ritmos/jongo.jpg", 720, 78)
_IMAGENS_VARIACAO_JONGO = {
    "jongo-do-tamandare": "previa-jongo-tamandare-v036.jpg",
    "jongo-carioca": "jongo-carioca-v037.jpg",
    "jongo-paulista": "previa-jongo-paulista-v036.jpg",
}
for _variacao in catalogo["variacoes"]:
    _arquivo = _IMAGENS_VARIACAO_JONGO.get(_variacao["slug"])
    if _arquivo:
        _caminho = f"midia/variacoes/{_variacao['slug']}.jpg"
        embutir_imagem(_NOVAS_JONGO / _arquivo, _caminho, 720, 78)
        _variacao["imagem"] = _caminho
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
# --- Capoeira Angola: stems reais extraídos de reel (v0.39) ---
# Pedido dele em 2026-12-20, reel DhIXCEztlax do André Hosoi
# (@hosoi_music), 68 BPM. Ciclo de 2 voltas (14,1176 s, 16 tempos)
# para a frase inteira do berimbau; atabaque/pandeiro/agogô com a
# volta solo repetida. Stems em frontend/assets/capoeira-angola/
# (README com origem e crédito). Provisório até ele gravar;
# publicação depende de autorização do autor.
for _inst in ("berimbau", "atabaque", "pandeiro", "agogo"):
    _dados = (FRONT / f"assets/capoeira-angola/{_inst}.mp3").read_bytes()
    midias[f"midia/loops/stems/capoeira-angola-real-{_inst}.mp3"] = \
        base64.b64encode(_dados).decode()
_ANG = "midia/loops/stems/capoeira-angola-real-{}.mp3"
_loop_variacao("capoeira-angola-loop", "capoeira-angola", "angola",
               "Capoeira — Angola (provisório)", 68,
               [("berimbau", _ANG.format("berimbau")),
                ("atabaque", _ANG.format("atabaque")),
                ("pandeiro", _ANG.format("pandeiro")),
                ("agogo", _ANG.format("agogo"))],
               creditos="André Hosoi (@hosoi_music) — stems extraídos do reel de Capoeira Angola a 68 BPM (DhIXCEztlax), uso provisório aprovado para teste; publicação depende de autorização do autor.")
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


# --- Mestres com foto e mais informações (v0.37) ---
# Pesquisa de 2026-12-19 em frontend/assets/mestres/FONTES.md:
# foto só de fonte pública identificável; Mestre Jefinho sem foto
# confiável (capa = ilustração do jongo). ATENÇÃO: nenhuma foto tem
# licença livre confirmada — antes de publicar o app, autorização
# dos detentores ou substituição (detalhe no FONTES.md).
_MESTRES = {
    "mestre-jefinho": {
        "anos": "", "cidade": "Guaratinguetá", "uf": "SP",
        "descricao": "Jéferson Alves de Oliveira, liderança jongueira da comunidade do Tamandaré, no Vale do Paraíba, já recebido em Brasília pelo Jongo do Cerrado.",
        "detalhes": "Presidente/líder da Associação Quilombolas do Tamandaré, ficou conhecido pelo ponto \u201cSaravá jongueiro velho\u201d, criado por volta dos 20 anos para pedir licença aos mais velhos e abrir a roda aos jovens — ponto que virou marco na entrada de crianças e jovens no jongo da comunidade.",
        "fonte": "Educação & Realidade (2019) e estudos sobre o Tamandaré",
        "fonte_url": "https://educa.fcc.org.br/scielo.php?script=sci_arttext&pid=S0100-31432019000200406&lng=pt&nrm=iss&tlng=pt",
    },
    "mestre-darcy": {
        "anos": "1932–2001", "cidade": "Rio de Janeiro", "uf": "RJ",
        "descricao": "Darcy Monteiro, do Morro da Serrinha, dedicou-se a partir dos anos 1970 à difusão e recriação do jongo em palcos, centros culturais e oficinas.",
        "detalhes": "Filho de Vovó Maria Joana, foi percussionista profissional desde os 16 anos e, com a família, fundou o Jongo da Serrinha no fim dos anos 1960, levando o jongo dos quintais para palcos, centros culturais e universidades. Inovou com arranjos com cordas e coro e ao introduzir crianças nas rodas, antes restritas aos mais velhos.",
        "fonte": "Wikipedia — Jongo; Observatório do Patrimônio",
        "fonte_url": "https://pt.wikipedia.org/wiki/Jongo",
        "credito_foto": "Observatório do Patrimônio — Percurso Casa do Jongo",
    },
    "mestre-pastinha": {
        "anos": "1889–1981", "cidade": "Salvador", "uf": "BA",
        "descricao": "Vicente Ferreira Pastinha, codificador da capoeira angola e fundador do Centro Esportivo de Capoeira Angola, em Salvador.",
        "detalhes": "Aprendeu capoeira ainda menino com o africano Benedito e tornou-se o maior propagador da Capoeira Angola, defendendo o jogo como arte e sem violência. Em 1941 fundou o Centro Esportivo de Capoeira Angola (CECA) no Pelourinho, publicou o livro Capoeira Angola em 1964 e formou mestres como João Grande e João Pequeno.",
        "fonte": "Wikipedia — Mestre Pastinha",
        "fonte_url": "https://pt.wikipedia.org/wiki/Mestre_Pastinha",
        "credito_foto": "Pierre Verger, 1946–1947 (via Wikipedia)",
    },
    "mestre-bimba": {
        "anos": "1899/1900–1974", "cidade": "Salvador", "uf": "BA",
        "descricao": "Manoel dos Reis Machado, criador da Capoeira Regional, o outro grande estilo da capoeira, ao lado da angola de Mestre Pastinha.",
        "detalhes": "Criador da Luta Regional Baiana, depois chamada capoeira regional, ao combinar a capoeira tradicional com elementos do batuque e criar método de ensino com sequências e regras. Fundou sua primeira academia em 1932, em Salvador, e ajudou a tirar a capoeira da marginalidade, conquistando reconhecimento oficial e alunos de todas as classes.",
        "fonte": "Wikipedia — Mestre Bimba",
        "fonte_url": "https://pt.wikipedia.org/wiki/Mestre_Bimba",
        "credito_foto": "Portal Capoeira",
    },
    "dona-edith-do-prato": {
        "anos": "1916–2009", "cidade": "Santo Amaro", "uf": "BA",
        "descricao": "Edith Oliveira Nogueira, nome histórico do samba de roda de Santo Amaro, conhecida por tocar batendo a faca no prato de louça.",
        "detalhes": "Percussionista e cantora de samba de roda, aperfeiçoou desde a adolescência a técnica de tocar um prato de louça raspado com faca. Participou do álbum Araçá Azul (1973), de Caetano Veloso, e gravou Vozes da Purificação (2002), com coro de cantoras santo-amarenses, tornando-se uma das grandes guardiãs da tradição musical afro-baiana.",
        "fonte": "Wikipedia — Dona Edith do Prato",
        "fonte_url": "https://pt.wikipedia.org/wiki/Dona_Edith_do_Prato",
        "credito_foto": "Last.fm — página da artista",
    },
}
for _pessoa in catalogo["pessoas"]:
    _extra = _MESTRES.get(_pessoa["slug"])
    if not _extra:
        continue
    _pessoa.update(_extra)
    _foto = FRONT / "assets/mestres" / f"{_pessoa['slug']}.jpg"
    if _foto.exists():
        _caminho = f"midia/mestres/{_pessoa['slug']}.jpg"
        embutir_imagem(_foto, _caminho, 720, 80)
        _pessoa["imagem"] = _caminho

# --- Imagens reais das lojas e dos instrumentos (v0.37) ---
# Extraídas em 2026-12-19 dos sites enviados por Apoena; origem
# arquivo a arquivo em frontend/assets/lojas/FONTES.md. Foto de
# produto de loja entra com o crédito da loja, nunca como foto
# genérica. Instrumento sem foto clara nos sites mantém a
# ilustração (candongueiro, caxambu, tambu, chocalho, viola
# machete, prato-e-faca, ganzá e triângulo). O Instagram da
# Instrumentos Pilado não entregou mídia; a foto veio do site
# oficial da loja.
_LOJAS_ASSETS = FRONT / "assets/lojas"
def _imagem_loja(loja_slug, arquivo, caminho, largura=720):
    embutir_imagem(_LOJAS_ASSETS / loja_slug / arquivo, caminho, largura, 80)
    return caminho

_CAPAS_LOJA = {
    "instituto-tambor": "capa-mao-assinando-tambor.jpg",
    "contemporanea-musical": "kit-percussao-azul.jpg",
    "busca-longe": "capa-cartaz-loja-atabaques.jpg",
    "instrumentos-pilado": "atabaque-pequeno-60cm.jpg",
}
_GALERIA_LOJA = {
    "instituto-tambor": ["atabaque-claro-fundo-preto.jpg", "trio-atabaques-suporte.jpg",
                         "trio-atabaques-escuros.jpg", "zabumba.jpg", "timbal.jpg",
                         "trio-ilu-grafismo.jpg"],
    "contemporanea-musical": ["dois-pandeiros-detalhe.jpg", "dois-pandeiros-brancos.jpg",
                              "tambores-antigos-parede.jpg", "leo-rodrigues-pandeiro.jpg"],
    "busca-longe": ["trio-berimbau.jpg", "berimbau-gunga.jpg", "agogo-castanha.jpg",
                    "atabaque-tradicional-cunha.jpg", "pandeiro-couro-11.jpg",
                    "reco-reco-bambu.jpg", "caxixi-duplo.jpg"],
    "instrumentos-pilado": ["atabaque-pequeno-60cm.jpg"],
}
_PRODUTO_IMAGEM = {
    ("instituto-tambor", "Tambores artesanais sob encomenda"): "trio-atabaques-suporte.jpg",
    ("instituto-tambor", "Cursos de percussão afro-brasileira"): "capa-mao-assinando-tambor.jpg",
    ("contemporanea-musical", "Pandeiro Contemporânea"): "dois-pandeiros-brancos.jpg",
    ("contemporanea-musical", "Instrumentos de percussão e peles"): "tambores-antigos-parede.jpg",
    ("busca-longe", "Agogô de Castanha"): "agogo-castanha.jpg",
    ("busca-longe", "Atabaque tradicional pequeno (75 cm)"): "atabaque-tradicional-cunha.jpg",
    ("busca-longe", "Atabaque tradicional de corda com afinação em cunha"): "atabaque-personalizado-entalhe.jpg",
    ("busca-longe", "Caxixi duplo"): "caxixi-duplo.jpg",
    ("instrumentos-pilado", "Instrumentos musicais"): "atabaque-pequeno-60cm.jpg",
}
for _loja in catalogo["lojas"]:
    _pasta = "buscalonge" if _loja["slug"] == "busca-longe" else _loja["slug"]
    _capa = _CAPAS_LOJA.get(_loja["slug"])
    if _capa:
        _loja["imagem"] = _imagem_loja(_pasta, _capa, f"midia/lojas/{_loja['slug']}-capa.jpg")
    _loja["galeria"] = [
        _imagem_loja(_pasta, _arq, f"midia/lojas/{_loja['slug']}-{_arq}", 640)
        for _arq in _GALERIA_LOJA.get(_loja["slug"], [])
    ]
    for _produto in _loja.get("produtos", []):
        _arq = _PRODUTO_IMAGEM.get((_loja["slug"], _produto["nome"]))
        if _arq:
            _produto["imagem"] = _imagem_loja(
                _pasta, _arq, f"midia/lojas/{_loja['slug']}-{_arq}", 640)

# Foto real no detalhe do instrumento, só onde a foto dos sites é
# claramente daquele instrumento, com crédito da loja.
_FOTO_INSTRUMENTO = {
    "atabaque": ("instituto-tambor", "atabaque-claro-fundo-preto.jpg", "Instituto Tambor"),
    "zabumba": ("instituto-tambor", "zabumba.jpg", "Instituto Tambor"),
    "berimbau": ("buscalonge", "berimbau-gunga.jpg", "Busca Longe Instrumentos"),
    "agogo": ("buscalonge", "agogo-castanha.jpg", "Busca Longe Instrumentos"),
    "pandeiro": ("buscalonge", "pandeiro-couro-11.jpg", "Busca Longe Instrumentos"),
    "reco-reco": ("buscalonge", "reco-reco-bambu.jpg", "Busca Longe Instrumentos"),
}
for _instrumento in catalogo["instrumentos"]:
    _foto = _FOTO_INSTRUMENTO.get(_instrumento["slug"])
    if _foto:
        _pasta, _arq, _credito = _foto
        _instrumento["foto"] = _imagem_loja(
            _pasta, _arq, f"midia/instrumentos/{_instrumento['slug']}-foto.jpg")
        _instrumento["foto_credito"] = _credito


# --- Ritmo Afro-brasileiros (v0.40) ---
# Seis variações extraídas de reels do André Hosoi (@hosoi_music)
# pelo processo dele (solo de cada instrumento, mesmo ciclo e
# andamento medidos), provisórias até o Apoena gravar as dele —
# publicação depende de autorização do autor. Instrumentos novos
# no catálogo: rum, rumpi, lé, gã, bombo e caixa (ganzá já havia).
_INSTRUMENTOS_AFRO = [
    ("rum", "Rum", "O maior dos três atabaques do candomblé, o tambor grave e solista: é ele quem fala e desenha a frase sobre a base de rumpi, lé e gã."),
    ("rumpi", "Rumpi", "Atabaque médio do candomblé: sustenta a base do toque, entre o lé agudo e o rum grave."),
    ("le", "Lé", "O menor e mais agudo dos três atabaques do candomblé: repica sobre a base, em diálogo com o rumpi."),
    ("ga", "Gã", "Sino de metal de uma só campana, o guia do candomblé: marca o desenho rítmico que os atabaques seguem."),
    ("bombo", "Bombo", "Tambor grave de corpo largo da ciranda e de outras rodas do Nordeste: marca o pulso fundo sobre o qual caixa e ganzá desenham."),
    ("caixa", "Caixa", "Tambor raso com esteira, tocado com baquetas: na ciranda, desenha o contratempo sobre o bombo e a ganzá."),
]
_slugs_instrumentos = {i["slug"] for i in catalogo["instrumentos"]}
_ordem_instrumento = max(i.get("ordem", 0) for i in catalogo["instrumentos"])
for _slug, _nome, _descricao in _INSTRUMENTOS_AFRO:
    if _slug in _slugs_instrumentos:
        continue
    _ordem_instrumento += 1
    catalogo["instrumentos"].append({
        "slug": _slug, "nome": _nome, "descricao": _descricao,
        "detalhes": "", "imagem": f"midia/instrumentos/{_slug}.jpg",
        "link_aprender": "", "link_comprar": "",
        "ordem": _ordem_instrumento, "profissionais": [], "lojas": [],
    })
    embutir_imagem(ILUSTRACOES / f"instrumento-{_slug}.jpg",
                   f"midia/instrumentos/{_slug}.jpg", 480, 78)

if not any(r["slug"] == "afro-brasileiros" for r in catalogo["ritmos"]):
    catalogo["ritmos"].append({
        "slug": "afro-brasileiros", "nome": "Afro-brasileiros",
        "descricao": "Toques de matriz africana que vivem no Brasil — do candomblé às rodas populares: Congo de Ouro, Nagô, Batá, Ciranda, Barravento e Aguerê, com rum, rumpi, lé e gã desenhando o ciclo.",
        "historia": "Reúne toques de raiz africana cultivados no Brasil: os do candomblé, com os três atabaques (rum, rumpi e lé) guiados pelo gã, e os das rodas populares, como a ciranda de Pernambuco. Cada variação aqui traz o ciclo medido do material de referência, com o crédito do autor — provisório até as gravações próprias entrarem.",
        "imagem_capa": "midia/ritmos/afro-brasileiros.jpg",
        "matriz": "afro", "ordem": 5, "patrimonio": "",
        "territorio": "Brasil — terreiros e rodas populares",
        "subgenero": "", "aprender": [], "fonte": "", "fonte_url": "",
    })
embutir_imagem(ILUSTRACOES / "ritmo-afro-brasileiros.jpg",
               "midia/ritmos/afro-brasileiros.jpg", 720, 78)

# (slug, nome, bpm, pasta, stems[(instrumento, arquivo)], descrição, reel)
_VARIACOES_AFRO = [
    ("congo-de-ouro", "Congo de Ouro", 110, "afro-congo-de-ouro",
     [("ga", "ga.mp3"), ("le", "le.mp3"), ("rumpi", "rumpi.mp3"), ("rum", "rum.mp3")],
     "Toque de raiz banto, do candomblé de Angola: o gã desenha a “estrela” de cinco toques que guia lé, rumpi e rum. Ciclo de uma volta (4 tempos) a 110 BPM.",
     "Dg8OxSDzDYv"),
    ("nago", "Nagô", 100, "afro-nago",
     [("rum", "rum.mp3"), ("ga", "ga.mp3")],
     "Ciclo longo de 16 tempos a 100 BPM: o rum fala e o gã marca a hora. No material de referência só rum e gã têm trecho solo — rumpi e lé entram quando houver gravação própria.",
     "Dg07iKcNqZE"),
    ("bata", "Batá", 82, "afro-bata",
     [("rum", "rum.mp3"), ("rumpi", "rumpi.mp3"), ("le", "le.mp3"), ("agogo", "agogo.mp3")],
     "Quem manda é o rum: seu ciclo de 4 compassos define o desenho de rumpi, lé e agogô, com o microtempo de cada toque. Ciclo de 11,7 s a 82 BPM.",
     "DgoXyMatAOE"),
    ("ciranda", "Ciranda", 103, "afro-ciranda",
     [("bombo", "bombo.mp3"), ("caixa", "caixa.mp3"), ("ganza", "ganza.mp3")],
     "Roda de Pernambuco: bombo, caixa e ganzá, com o grave mudando de um compasso para o outro. O desenho completo se repete a cada 8 compassos, a 103 BPM.",
     "DgpIFOVP0be"),
    ("barravento", "Barravento", 108, "afro-barravento",
     [("rum", "rum.mp3"), ("rumpi", "rumpi.mp3"), ("le", "le.mp3"), ("ga", "ga.mp3")],
     "Os outros tambores repetem a cada volta; o rum, não: sua frase leva 10 voltas para se repetir, sobre a base de gã, lé e rumpi. Ciclo de 22,2 s.",
     "DgkhaM9xfMC"),
    ("aguere", "Aguerê", 82, "afro-aguere",
     [("rum", "rum.mp3"), ("rumpi", "rumpi.mp3"), ("le", "le.mp3"), ("ga", "ga.mp3")],
     "Gã, lé e rumpi fecham o desenho em um compasso, mas o rum solista leva 4 compassos — 64 semicolcheias — para dizer a frase inteira, a 82 BPM.",
     "DgVYB8EvS-0"),
]
for _ordem, (_slug, _nome, _bpm, _pasta, _stems, _descricao, _reel) in enumerate(_VARIACOES_AFRO, 1):
    if not any(v["slug"] == _slug for v in catalogo["variacoes"]):
        catalogo["variacoes"].append({
            "slug": _slug, "ritmo": "afro-brasileiros", "nome": _nome,
            "descricao": _descricao + " Crédito: André Hosoi (@hosoi_music).",
            "historia": "", "exemplo": False, "ordem": _ordem,
            "imagem": "",
            "creditos": f"André Hosoi (@hosoi_music) — stems extraídos do reel {_nome} ({_reel}), uso provisório aprovado para teste; publicação depende de autorização do autor.",
        })
    _loop_slug = f"afro-{_slug}"
    _stems_loop = []
    for _inst, _arq in _stems:
        _dados = (FRONT / f"assets/{_pasta}/{_arq}").read_bytes()
        _caminho = f"midia/loops/stems/{_loop_slug}-{_inst}.mp3"
        midias[_caminho] = base64.b64encode(_dados).decode()
        _stems_loop.append((_inst, _caminho))
    _loop_variacao(
        _loop_slug, "afro-brasileiros", _slug,
        f"Afro-brasileiros — {_nome} (provisório)", _bpm, _stems_loop,
        creditos=f"André Hosoi (@hosoi_music) — stems extraídos do reel {_nome} ({_reel}), uso provisório aprovado para teste; publicação depende de autorização do autor.")

# --- Foto do Apoena no Sobre (v0.40) ---
# Foto de perfil dele (JPEG conferido), embutida como mídia; o
# Instagram @apoenamachado vai no texto do Sobre (telas.js).
_FOTO_APOENA = Path.home() / "workspace/profile-images/user-profile-reference.jpg"
if _FOTO_APOENA.exists():
    embutir_imagem(_FOTO_APOENA, "midia/sobre/apoena.jpg", 320, 85)


# Autor do loop (v0.40): campo próprio para o card "Sobre este
# loop" (Autor/Tempo) — estrutura pronta para mais campos de
# crédito. Sem autor cadastrado, o app mostra o crédito que
# constar ou "Crédito a cadastrar"/exemplo, sem inventar.
_AUTORES_LOOP = {
    "capoeira-regional": "André Hosoi (@hosoi_music)",
    "capoeira-angola-loop": "André Hosoi (@hosoi_music)",
}
for _loop in catalogo["loops"]:
    if _loop["slug"] in _AUTORES_LOOP:
        _loop["autor"] = _AUTORES_LOOP[_loop["slug"]]
    if _loop["slug"].startswith("afro-"):
        _loop.setdefault("autor", "André Hosoi (@hosoi_music)")


# --- Limpeza de exemplos (v0.41, pedido dele) ---
# Exclui do app todos os ritmos e variações de exemplo (selo
# Exemplo): ficam só os reais/provisórios — Jongo do Tamandaré;
# Capoeira Regional e Angola; Afro-brasileiros (Congo de Ouro,
# Nagô, Batá, Ciranda, Barravento e Aguerê). Ritmo que fica sem
# variação real sai junto (samba de roda e coco), com seus loops,
# stems, capas e fichas ligadas só a ele. Profissionais/lojas de
# exemplo NÃO saem: o pedido foi só ritmos e variações.
catalogo["variacoes"] = [v for v in catalogo["variacoes"] if not v.get("exemplo")]
_variacoes_reais = {v["slug"] for v in catalogo["variacoes"]}
catalogo["loops"] = [l for l in catalogo["loops"]
                     if l.get("variacao") in _variacoes_reais]
_loops_reais = {l["slug"] for l in catalogo["loops"]}
catalogo["stems"] = [s for s in catalogo["stems"] if s["loop"] in _loops_reais]
_ritmos_reais = {v["ritmo"] for v in catalogo["variacoes"]}
catalogo["ritmos"] = [r for r in catalogo["ritmos"] if r["slug"] in _ritmos_reais]
for _colecao in ("pessoas", "grupos", "professores", "espacos"):
    _fichas = []
    for _ficha in catalogo.get(_colecao, []):
        _ligados = [r for r in _ficha.get("ritmos", []) if r in _ritmos_reais]
        if _ficha.get("ritmos") and not _ligados:
            continue
        _ficha["ritmos"] = _ligados
        _fichas.append(_ficha)
    catalogo[_colecao] = _fichas
# Mídias dos exemplos fora do pacote (capas, stems de teste e a
# foto de mestra do ritmo excluído): o app não carrega o que não
# existe mais no catálogo.
for _caminho in list(midias):
    if _caminho.startswith(("midia/ritmos/samba-de-roda", "midia/ritmos/coco",
                            "midia/variacoes/jongo-carioca",
                            "midia/variacoes/jongo-paulista",
                            "midia/mestres/dona-edith-do-prato")):
        midias.pop(_caminho, None)
    elif _caminho.startswith("midia/loops/stems/") and _caminho.endswith(".wav"):
        midias.pop(_caminho, None)

# Ícones flat dos instrumentos (v0.42, aprovados por ele:
# "Perfeito"): substituem a ilustração antiga de cada instrumento
# no card, no mixer e no detalhe. Layout atual mantido.
for _instrumento in catalogo["instrumentos"]:
    _flat = ILUSTRACOES / f"icones-flat/{_instrumento['slug']}.jpg"
    if _flat.exists():
        embutir_imagem(_flat, f"midia/instrumentos/{_instrumento['slug']}.jpg",
                       480, 85)
        _instrumento["imagem"] = f"midia/instrumentos/{_instrumento['slug']}.jpg"
# Resíduo da identidade cancelada fora do pacote.
for _caminho in ("midia/marca/logo-povaria.jpg", "midia/marca/pov-selo.jpg"):
    midias.pop(_caminho, None)

# Logo original aprovada (v0.43): PNG com transparência embutido
# como está, sem redesenhar nem engrossar.
for _nome in ("logo-branco.png", "logo-preto.png",
              "logo-letreiro-branco.png", "logo-letreiro-preto.png"):
    _origem = FRONT / f"assets/marca/{_nome}"
    if _origem.exists():
        midias[f"midia/marca/{_nome}"] = base64.b64encode(
            _origem.read_bytes()).decode()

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
                  ("espacos", "grupos", "instrumentos", "loops", "noticias", "pessoas", "professores", "ritmos", "stems", "variacoes", "lojas")},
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
# Logo do cabeçalho já com src embutido no HTML gerado (v0.44):
# ela aparece na primeira pintura, sem depender da resolução de
# mídias em tempo de execução — foi o que ele viu faltando.
for _nome in ("logo-letreiro-preto.png", "logo-letreiro-branco.png"):
    if f"midia/marca/{_nome}" in midias:
        html = html.replace(
            f'data-midia="midia/marca/{_nome}"',
            f'data-midia="midia/marca/{_nome}" '
            f'src="data:image/png;base64,{midias[f"midia/marca/{_nome}"]}"')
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
