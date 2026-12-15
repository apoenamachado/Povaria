# Frontend — PWA offline-first do App Povaria

Cliente web do App Povaria, focado no celular e instalável como PWA.

**Estado atual:** base offline-first em **JavaScript puro** (ES modules,
sem dependências e sem etapa de build), para o offline funcionar e ser
testável desde o início. A stack planejada continua sendo
**React + TypeScript + Vite**; quando ela entrar, reaproveita desta base
justamente as peças que não dependem de framework:

- `service-worker.js` — cache do app shell e das mídias;
- `src/shared/` — camada de dados (IndexedDB + Cache Storage), módulo de
  pacote com atualização incremental e configuração da API;
- o botão **"Navegar offline"** e seu fluxo (seleção de ritmos, progresso,
  selo Offline, aviso de versão nova).

As telas em `src/modules/` são renderizações mínimas em HTML gerado por
funções puras, espelhando os domínios do servidor:

- `src/modules/catalogo/` — catálogo e busca de ritmos.
- `src/modules/ritmo/` — página de cada ritmo (descrição, história, loops,
  mestres, grupos, professores, espaços).
- `src/modules/player/` — loop tocável, volume/mute por stem.
  Interface simples e minimalista: **Aprender e Comprar só dentro do
  detalhe do instrumento** (`src/modules/fichas/`).
- `src/modules/fichas/` — mestres, grupos, professores, espaços e o
  detalhe do instrumento.
- `src/modules/mapa/` e `src/modules/agenda/` — ainda só o README
  (mapa da cultura popular; rodas, vivências e oficinas).
- `src/shared/` — `config.js` (URL da API), `db.js` (IndexedDB),
  `pacote.js` (download/atualização do pacote offline), `util.js`,
  `styles.css`.

Depois da validação do MVP, o mobile vem em React Native/Expo,
reaproveitando a mesma API e a mesma linguagem.

## Como rodar

Não há build nem `npm install`. Sirva a pasta com qualquer servidor
estático:

```bash
cd frontend
python3 -m http.server 8000
# ou: npm run serve
```

e abra `http://localhost:8000`. Service worker (e portanto a instalação
como PWA e o app shell offline) exige **HTTPS ou localhost**.

A API é buscada, por padrão, na **mesma origem** (`/api/pacote/...`).
Para desenvolver com o backend em outra porta, defina a base antes do
módulo principal — descomente a linha no `index.html`:

```html
<script>window.POVARIA_API_BASE = "http://localhost:8000";</script>
```

ou grave `localStorage.setItem("povaria:apiBase", "http://localhost:8000")`.
Com API em outra origem, o backend precisa liberar CORS. A constante e os
endpoints ficam em `src/shared/config.js`.

## Como o offline funciona

1. **Primeira abertura (online):** o app busca só o `catalogo.json`
   (leve) e guarda no aparelho. Nenhuma mídia baixa sem a pessoa pedir —
   no modo online, áudios e imagens são servidos cache-first pelo
   service worker, então o que ela ouve/vê já fica guardado.
2. **Botão "Navegar offline":** abre a seleção de ritmos (checkboxes,
   todos marcados por padrão, com estimativa de tamanho e de quanto já
   está no aparelho). Ao confirmar, baixa o catálogo e as mídias dos
   ritmos escolhidos, com barra de progresso por arquivo e por bytes e
   botão de cancelar. Terminado, o selo **Offline** aparece e a
   navegação passa a ser 100% do aparelho.
3. **Desligar** volta ao modo online **sem apagar nada**; religar é
   instantâneo, sem baixar de novo. O estado (ligado/desligado, versão,
   data dos dados, tamanho baixado, ritmos selecionados) persiste entre
   aberturas no IndexedDB, com espelho em `localStorage` para o selo
   aparecer já na primeira pintura. O cabeçalho mostra sempre
   online/sem conexão, "dados de \<data\>" e o tamanho baixado.
4. **Versão nova:** com conexão, o app consulta `/api/pacote/versao/`
   (JSON leve — é a única chamada de rede automática) e, se houver
   pacote novo, oferece atualizar mostrando a estimativa de bytes.
   Também há o botão "Verificar atualização" e "Gerenciar download"
   (mudar a seleção de ritmos).

### Atualização incremental (o ponto central)

Áudio e imagem **não são baixados de novo** se já estão no aparelho:

- O manifesto lista cada mídia com `caminho`, `tamanho` e `sha256`.
  `diffManifestos` (em `src/shared/pacote.js`) compara o manifesto local
  com o remoto e só marca para baixar o que é novo ou cujo hash mudou;
  o que saiu do pacote (ou da seleção) é removido do cache.
- Antes de baixar, o plano é conferido contra o **Cache Storage**
  (`planejarDownload`): arquivo já em cache com o hash certo sai da
  lista mesmo se um download anterior foi interrompido antes de gravar
  o manifesto; e arquivo que o sistema limpou do cache volta para a
  lista. Cancelar no meio não perde o que já chegou.
- Cada arquivo baixado tem o `sha256` conferido antes de entrar no
  cache (arquivo corrompido não é guardado) e o hash fica gravado num
  cabeçalho da resposta em cache, para a conferência seguinte não
  precisar reler o arquivo.
- O catálogo só é rebaixado quando a versão do pacote muda.

### Onde cada coisa mora

| Dado | Lugar |
| --- | --- |
| App shell (HTML, CSS, JS, ícone) | Cache Storage `povaria-shell-v1` (service worker) |
| Áudios e imagens baixados | Cache Storage `povaria-midia-v1` |
| `catalogo.json` de trabalho | IndexedDB (`povaria` → `kv` → `catalogo`) |
| Manifesto do que está baixado | IndexedDB (`manifesto`) |
| Estado do modo offline | IndexedDB (`estado`) + espelho em `localStorage` |

O cache de mídias nunca é apagado em atualização do service worker — só
caches de app shell antigos são limpos na ativação. No modo offline, as
mídias da tela são ligadas a partir do cache local (object URL) e mídia
não baixada mostra aviso em vez de buscar rede; por isso os `<img>` e
`<audio>` nascem sem `src` e ganham fonte em `aplicarMidias`
(`src/shared/pacote.js`).

Estratégia do service worker: cache-first para app shell, catálogo e
mídias já baixadas (com suporte a pedidos `Range` a partir do cache,
para buscar dentro do áudio); rede sempre para verificar versão
(`/api/pacote/versao/` e `manifesto.json`, com 503 sem conexão) e para
os downloads explícitos do pacote (`cache: "no-store"`).

## Contrato com o backend — `/api/pacote/`

| Endpoint | Uso no frontend |
| --- | --- |
| `GET /api/pacote/versao/` | Manifesto JSON: `versao`, `gerado_em`, `contagens`, `tamanho_total`, `arquivos` (mídias com `caminho`/`tamanho`/`sha256`), `urls`. Consultado para verificar versão nova e planejar o download. |
| `GET /api/pacote/catalogo.json` | Catálogo único: `ritmos`, `loops`, `instrumentos`, `stems`, `pessoas`, `grupos`, `professores`, `espacos`; referências por slug (`loop.ritmo`, `stem.loop`, `stem.instrumento`, `ficha.ritmos`); mídias em caminhos relativos `midia/...` (`imagem_capa`, `imagem`, `audio_referencia`, `audio_stem`). |
| `GET /api/pacote/manifesto.json` | Mesmo manifesto como arquivo (o frontend usa o de `versao/`). |
| `GET /api/pacote/pacote.zip` | Pacote inteiro; **não usado** aqui — baixar arquivo a arquivo é o que permite a atualização incremental. |
| `GET /api/pacote/midia/<caminho>` | Cada áudio/imagem, baixado e guardado no Cache Storage. |

O frontend é tolerante a variações pequenas do formato (ex.: `midias` em
vez de `arquivos`, caminho com ou sem o prefixo `midia/`, referência como
objeto `{slug}`), mas o formato acima é o combinado.

## Testes

Sem dependências, com o runner do próprio Node (≥ 18):

```bash
cd frontend
npm test          # node --test "testes/*.test.mjs"
```

`testes/pacote.test.mjs` cobre a lógica pura: diff de manifesto (só o
que mudou, remoção do que saiu, seleção por ritmo), plano de download
conferido contra o cache e o mapeamento de mídias por ritmo.
